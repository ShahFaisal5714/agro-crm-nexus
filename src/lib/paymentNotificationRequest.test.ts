import { describe, expect, it } from "vitest";
import { parsePaymentNotificationRequest } from "../../supabase/functions/send-invoice-payment-notification/requestValidation";

describe("parsePaymentNotificationRequest", () => {
  it("accepts only a valid saved-payment identifier", () => {
    expect(parsePaymentNotificationRequest({ paymentId: "123e4567-e89b-12d3-a456-426614174000" })).toEqual({
      paymentId: "123e4567-e89b-12d3-a456-426614174000",
    });
  });

  it("rejects caller-supplied payment details", () => {
    expect(parsePaymentNotificationRequest({
      paymentId: "123e4567-e89b-12d3-a456-426614174000",
      paymentAmount: 999999,
      paymentMethod: "forged",
    })).toBeNull();
  });

  it("rejects malformed or missing payment identifiers", () => {
    expect(parsePaymentNotificationRequest({ paymentId: "not-a-uuid" })).toBeNull();
    expect(parsePaymentNotificationRequest({ invoiceId: "123e4567-e89b-12d3-a456-426614174000" })).toBeNull();
  });
});