import { parsePaymentNotificationRequest } from "./requestValidation.ts";

Deno.test("payment notification accepts a saved payment identifier only", () => {
  const paymentId = "123e4567-e89b-12d3-a456-426614174000";
  const valid = parsePaymentNotificationRequest({ paymentId });
  if (valid?.paymentId !== paymentId) throw new Error("Valid payment ID was rejected");

  const forged = parsePaymentNotificationRequest({ paymentId, paymentAmount: 999999 });
  if (forged !== null) throw new Error("Caller-supplied payment details were accepted");

  const malformed = parsePaymentNotificationRequest({ paymentId: "invalid" });
  if (malformed !== null) throw new Error("Malformed payment ID was accepted");
});