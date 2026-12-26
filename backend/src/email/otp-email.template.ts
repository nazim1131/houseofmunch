function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export interface OtpEmailContent {
  subject: string;
  htmlContent: string;
  textContent: string;
}

export function buildVerificationOtpEmail(input: {
  recipientName: string;
  code: string;
  expiryMinutes: number;
}): OtpEmailContent {
  const safeName = escapeHtml(input.recipientName || "Customer");
  const safeCode = escapeHtml(input.code);
  const mins = input.expiryMinutes;

  return {
    subject: "Verify your House Of Munch email address",
    textContent: [
      `Hi ${input.recipientName || "there"},`,
      "",
      `Your House Of Munch verification code is: ${input.code}`,
      `This code expires in ${mins} minute${mins === 1 ? "" : "s"}.`,
      "",
      "Security notice: Never share this code with anyone. House Of Munch team members will never ask for your verification code.",
      "If you did not create a House Of Munch account, please ignore this email.",
    ].join("\n"),
    htmlContent: `
      <div style="font-family: 'Nunito', Arial, sans-serif; background-color: #FFF9ED; padding: 24px; color: #171717;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E5E2E1; overflow: hidden;">
          <div style="background-color: #C92E22; padding: 20px 24px; color: #FFFFFF;">
            <strong style="font-size: 20px; letter-spacing: -0.2px;">House Of Munch</strong>
          </div>
          <div style="padding: 24px;">
            <h1 style="margin: 0 0 12px; font-size: 22px; color: #171717;">Verify Your Email Address</h1>
            <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #5F5E5E;">
              Hi ${safeName}, use the one-time verification code below to activate your House Of Munch customer account:
            </p>
            <div style="background-color: #FFEFD4; border-radius: 12px; padding: 16px; text-align: center; margin: 20px 0;">
              <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #171717;">${safeCode}</span>
            </div>
            <p style="margin: 0 0 16px; font-size: 14px; color: #5F5E5E;">
              This code will expire in <strong>${mins} minute${mins === 1 ? "" : "s"}</strong> and can only be used once.
            </p>
            <div style="border-top: 1px solid #E5E2E1; padding-top: 16px; font-size: 13px; color: #5F5E5E;">
              <strong>Security warning:</strong> Never share this code with anyone. House Of Munch staff will never ask for this OTP. If you did not request this verification, you can safely ignore this message.
            </div>
          </div>
        </div>
      </div>
    `.trim(),
  };
}

export function buildPasswordResetOtpEmail(input: {
  recipientName: string;
  code: string;
  expiryMinutes: number;
}): OtpEmailContent {
  const safeName = escapeHtml(input.recipientName || "Customer");
  const safeCode = escapeHtml(input.code);
  const mins = input.expiryMinutes;

  return {
    subject: "Reset your House Of Munch password",
    textContent: [
      `Hi ${input.recipientName || "there"},`,
      "",
      `Your House Of Munch password reset code is: ${input.code}`,
      `This code expires in ${mins} minute${mins === 1 ? "" : "s"}.`,
      "",
      "Security notice: Never share this code with anyone. If you did not request a password reset, ignore this email — your password will remain unchanged.",
    ].join("\n"),
    htmlContent: `
      <div style="font-family: 'Nunito', Arial, sans-serif; background-color: #FFF9ED; padding: 24px; color: #171717;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E5E2E1; overflow: hidden;">
          <div style="background-color: #C92E22; padding: 20px 24px; color: #FFFFFF;">
            <strong style="font-size: 20px; letter-spacing: -0.2px;">House Of Munch</strong>
          </div>
          <div style="padding: 24px;">
            <h1 style="margin: 0 0 12px; font-size: 22px; color: #171717;">Password Reset Request</h1>
            <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.5; color: #5F5E5E;">
              Hi ${safeName}, enter the verification code below to reset your House Of Munch account password:
            </p>
            <div style="background-color: #FFEFD4; border-radius: 12px; padding: 16px; text-align: center; margin: 20px 0;">
              <span style="font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 6px; color: #171717;">${safeCode}</span>
            </div>
            <p style="margin: 0 0 16px; font-size: 14px; color: #5F5E5E;">
              This reset code expires in <strong>${mins} minute${mins === 1 ? "" : "s"}</strong>. After resetting your password, all existing sessions will be signed out.
            </p>
            <div style="border-top: 1px solid #E5E2E1; padding-top: 16px; font-size: 13px; color: #5F5E5E;">
              <strong>Security warning:</strong> Never share this reset code with anyone. If you did not request this password reset, ignore this email.
            </div>
          </div>
        </div>
      </div>
    `.trim(),
  };
}
