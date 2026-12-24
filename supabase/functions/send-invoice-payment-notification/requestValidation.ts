export interface PaymentNotificationRequest {
  paymentId: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export const parsePaymentNotificationRequest = (
  value: unknown,
): PaymentNotificationRequest | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record);
  if (keys.length !== 1 || keys[0] !== "paymentId") return null;
  if (typeof record.paymentId !== "string" || !UUID_PATTERN.test(record.paymentId)) return null;

  return { paymentId: record.paymentId };
};