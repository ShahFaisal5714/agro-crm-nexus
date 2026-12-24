import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.0";
import { parsePaymentNotificationRequest } from "./requestValidation.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    console.log("Starting invoice payment notification...");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const resendApiKey = Deno.env.get("RESEND_API_KEY");

    // Authentication check - verify caller identity
    const authHeader = req.headers.get("Authorization");
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      console.error("Missing or invalid authorization header");
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Create client with user's auth token to verify identity
    const supabaseAuth = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    // Verify the JWT and get claims
    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } = await supabaseAuth.auth.getClaims(token);
    
    if (claimsError || !claimsData?.claims) {
      console.error("Authentication failed:", claimsError?.message);
      return new Response(
        JSON.stringify({ error: "Unauthorized" }),
        { status: 401, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const userId = claimsData.claims.sub;
    console.log(`Authenticated user: ${userId}`);

    // Create admin client for privileged operations
    const supabaseAdmin = createClient(supabaseUrl, supabaseServiceKey);

    // Verify user has permission (admin, finance, or territory_sales_manager)
    const [adminRole, financeRole, territoryManagerRole] = await Promise.all([
      supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" }),
      supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "finance" }),
      supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "territory_sales_manager" }),
    ]);
    const isAdmin = adminRole.error ? false : adminRole.data === true;
    const isFinance = financeRole.error ? false : financeRole.data === true;
    const isTSM = territoryManagerRole.error ? false : territoryManagerRole.data === true;

    if (!isAdmin && !isFinance && !isTSM) {
      console.error("User lacks required permissions");
      return new Response(
        JSON.stringify({ error: "Forbidden" }),
        { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    if (!resendApiKey) {
      console.error("RESEND_API_KEY not configured");
      return new Response(
        JSON.stringify({ success: false, error: "Email service not configured" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    let requestBody: unknown;
    try {
      requestBody = await req.json();
    } catch {
      requestBody = null;
    }
    const notificationRequest = parsePaymentNotificationRequest(requestBody);

    if (!notificationRequest) {
      return new Response(
        JSON.stringify({ error: "Invalid request data" }),
        { status: 400, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // Payment details come only from the saved payment record, never the request body.
    const { data: payment, error: paymentError } = await supabaseAdmin
      .from("invoice_payments")
      .select("id, invoice_id, amount, payment_date, payment_method, reference_number")
      .eq("id", notificationRequest.paymentId)
      .maybeSingle();

    if (paymentError || !payment) {
      console.error("Payment record unavailable for notification");
      // Return generic error to prevent information disclosure
      return new Response(
        JSON.stringify({ success: false, error: "Failed to process request" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const { data: invoice, error: invoiceError } = await supabaseAdmin
      .from("invoices")
      .select("invoice_number, total_amount, paid_amount, dealer_id")
      .eq("id", payment.invoice_id)
      .maybeSingle();

    const { data: dealer, error: dealerError } = invoice
      ? await supabaseAdmin
          .from("dealers")
          .select("dealer_name, email, territory_id")
          .eq("id", invoice.dealer_id)
          .maybeSingle()
      : { data: null, error: invoiceError };

    if (invoiceError || dealerError || !invoice || !dealer) {
      console.error("Payment notification records unavailable");
      return new Response(
        JSON.stringify({ success: false, error: "Failed to process request" }),
        { status: 404, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    // The service-role lookup must still honor a territory manager's assigned territory.
    if (isTSM && !isAdmin && !isFinance) {
      const { data: role, error: roleError } = await supabaseAdmin
        .from("user_roles")
        .select("territory")
        .eq("user_id", userId)
        .eq("role", "territory_sales_manager")
        .maybeSingle();

      const { data: territory, error: territoryError } = dealer.territory_id
        ? await supabaseAdmin
            .from("territories")
            .select("code")
            .eq("id", dealer.territory_id)
            .maybeSingle()
        : { data: null, error: null };

      if (roleError || territoryError || !role?.territory || !territory?.code || role.territory !== territory.code) {
        return new Response(
          JSON.stringify({ error: "Forbidden" }),
          { status: 403, headers: { "Content-Type": "application/json", ...corsHeaders } }
        );
      }
    }

    const paymentAmount = Number(payment.amount);
    const invoiceTotal = Number(invoice.total_amount);
    const invoicePaid = Number(invoice.paid_amount);
    const dealerEmail = dealer.email;
    if (!dealerEmail) {
      console.log("No dealer email found, skipping notification");
      return new Response(
        JSON.stringify({ success: true, message: "No dealer email, notification skipped" }),
        { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    const formattedDate = new Date(`${payment.payment_date}T00:00:00`).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

    const emailHtml = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="text-align: center; margin-bottom: 30px;">
          <h1 style="color: #2d5a27; margin-bottom: 5px;">Agraicy Life Sciences</h1>
          <p style="color: #666; font-size: 14px;">Payment Confirmation</p>
        </div>
        
        <h2 style="color: #333; border-bottom: 2px solid #2d5a27; padding-bottom: 10px;">Payment Received</h2>
        
        <p>Dear ${dealer.dealer_name || "Valued Customer"},</p>
        
        <p>Thank you for your payment. This email confirms that we have received your payment for the following invoice:</p>
        
        <div style="background: #f5f5f5; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0; color: #666;">Invoice Number:</td>
              <td style="padding: 8px 0; text-align: right; font-weight: bold;">${invoice.invoice_number}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;">Payment Date:</td>
              <td style="padding: 8px 0; text-align: right;">${formattedDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #666;">Payment Method:</td>
              <td style="padding: 8px 0; text-align: right;">${payment.payment_method.charAt(0).toUpperCase() + payment.payment_method.slice(1)}</td>
            </tr>
            ${payment.reference_number ? `
            <tr>
              <td style="padding: 8px 0; color: #666;">Reference Number:</td>
              <td style="padding: 8px 0; text-align: right;">${payment.reference_number}</td>
            </tr>
            ` : ""}
            <tr style="border-top: 2px solid #ddd;">
              <td style="padding: 12px 0; color: #333; font-weight: bold;">Amount Paid:</td>
              <td style="padding: 12px 0; text-align: right; font-weight: bold; color: #2d5a27; font-size: 18px;">PKR ${paymentAmount.toLocaleString()}</td>
            </tr>
          </table>
        </div>
        
        <div style="background: #e8f5e9; padding: 15px; border-radius: 8px; margin: 20px 0;">
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 4px 0; color: #666;">Invoice Total:</td>
              <td style="padding: 4px 0; text-align: right;">PKR ${invoiceTotal.toLocaleString()}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; color: #666;">Total Paid:</td>
              <td style="padding: 4px 0; text-align: right; color: #2d5a27;">PKR ${invoicePaid.toLocaleString()}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-weight: bold;">Remaining Balance:</td>
              <td style="padding: 4px 0; text-align: right; font-weight: bold; color: ${(invoiceTotal - invoicePaid) > 0 ? '#e65100' : '#2d5a27'};">
                PKR ${(invoiceTotal - invoicePaid).toLocaleString()}
              </td>
            </tr>
          </table>
        </div>
        
        <p>If you have any questions regarding this payment, please don't hesitate to contact us.</p>
        
        <p style="margin-top: 30px;">
          Best regards,<br>
          <strong>Agraicy Life Sciences</strong><br>
          <span style="font-size: 12px; color: #666;">
            📞 +923251852232 | ✉️ Contact@Agraicylifesciences.com
          </span>
        </p>
        
        <hr style="margin-top: 40px; border: none; border-top: 1px solid #ddd;">
        <p style="font-size: 12px; color: #999; text-align: center;">
          This is an automated confirmation. Please keep this email for your records.
        </p>
      </div>
    `;

    console.log(`Sending payment notification to ${dealerEmail}`);

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${resendApiKey}`,
      },
      body: JSON.stringify({
        from: "Agraicy Life Sciences <onboarding@resend.dev>",
        to: [dealerEmail],
        subject: `Payment Confirmation - Invoice ${invoice.invoice_number}`,
        html: emailHtml,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("Email error:", errorText);
      return new Response(
        JSON.stringify({ success: false, error: "Failed to send notification" }),
        { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
      );
    }

    console.log("Payment notification sent successfully");

    return new Response(
      JSON.stringify({ success: true, message: "Notification sent" }),
      { status: 200, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  } catch (error) {
    console.error("Error in send-invoice-payment-notification:", error);
    return new Response(
      JSON.stringify({
        success: false,
        error: "An error occurred processing your request",
      }),
      { status: 500, headers: { "Content-Type": "application/json", ...corsHeaders } }
    );
  }
});
