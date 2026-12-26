import { apiClient, createIdempotencyKey } from "@/services/api";

export type ContactInquiryStatus = "NEW" | "REVIEWED" | "RESOLVED";
export type ContactNotificationStatus = "PENDING" | "SENT" | "SKIPPED_UNCONFIGURED" | "FAILED";

export interface SubmitContactInquiryPayload {
  name: string;
  phone: string;
  orderId?: string;
  message: string;
}

export interface SubmitContactInquiryResponse {
  inquiryId: string;
  status: ContactInquiryStatus;
  notificationStatus: ContactNotificationStatus;
  emailSent: boolean;
  submittedAt: string;
  message: string;
}

const INDIAN_MOBILE_RE = /^(?:(?:\+?91)|0)?[6-9]\d{9}$/;

/**
 * Validates Indian mobile numbers (e.g. `9876543210`, `09876543210`, `+91 98765 43210`).
 */
export function validIndianMobile(raw: string): boolean {
  const stripped = raw.trim().replace(/[\s().-]+/g, "");
  const normalized = stripped.startsWith("00") ? `+${stripped.slice(2)}` : stripped;
  return INDIAN_MOBILE_RE.test(normalized);
}

export const contactService = {
  async submitInquiry(
    payload: SubmitContactInquiryPayload,
    idempotencyKey: string = createIdempotencyKey(),
  ): Promise<SubmitContactInquiryResponse> {
    const body: SubmitContactInquiryPayload = {
      name: payload.name.trim(),
      phone: payload.phone.trim(),
      message: payload.message.trim(),
      ...(payload.orderId?.trim() ? { orderId: payload.orderId.trim() } : {}),
    };
    return apiClient.post<SubmitContactInquiryResponse>("/contact/inquiries", body, {
      idempotencyKey,
    });
  },
};
