function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function stripLineBreaks(raw: string): string {
  return raw.replace(/[\r\n]+/g, " ").trim();
}

export interface ContactInquiryEmailContent {
  subject: string;
  htmlContent: string;
  textContent: string;
}

export function buildContactInquiryEmail(input: {
  inquiryId: string;
  name: string;
  phone: string;
  orderId?: string;
  message: string;
  submittedAt: Date;
}): ContactInquiryEmailContent {
  const safeNameSingle = stripLineBreaks(input.name);
  const safePhoneSingle = stripLineBreaks(input.phone);
  const safeOrderIdSingle = input.orderId ? stripLineBreaks(input.orderId) : "";

  const istTimestamp = input.submittedAt.toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "medium",
  });
  const isoTimestamp = input.submittedAt.toISOString();

  const escapedName = escapeHtml(safeNameSingle);
  const escapedPhone = escapeHtml(safePhoneSingle);
  const escapedOrderId = safeOrderIdSingle ? escapeHtml(safeOrderIdSingle) : "";
  const escapedMessageHtml = escapeHtml(input.message).replace(/\r?\n/g, "<br />");
  const escapedTimestamp = escapeHtml(`${istTimestamp} IST (${isoTimestamp})`);
  const escapedInquiryId = escapeHtml(input.inquiryId);

  const subject = "New Contact Inquiry — House Of Munch";

  const textLines = [
    "New Contact Inquiry — House Of Munch",
    "",
    `Inquiry ID: ${input.inquiryId}`,
    `Customer Name: ${safeNameSingle}`,
    `Mobile Number: ${safePhoneSingle}`,
    ...(safeOrderIdSingle ? [`Order ID: ${safeOrderIdSingle}`] : []),
    `Submitted At: ${istTimestamp} IST (${isoTimestamp})`,
    "",
    "Message:",
    input.message,
  ];

  const htmlContent = `
    <div style="font-family: 'Nunito', Arial, sans-serif; background-color: #FFF9ED; padding: 24px; color: #171717;">
      <div style="max-width: 580px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E5E2E1; overflow: hidden;">
        <div style="background-color: #C92E22; padding: 20px 24px; color: #FFFFFF;">
          <strong style="font-size: 20px; letter-spacing: -0.2px;">House Of Munch</strong>
          <p style="margin: 4px 0 0; font-size: 13px; color: #FFEFD4;">New Customer Support Inquiry</p>
        </div>
        <div style="padding: 24px;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 14px;">
            <tr>
              <td style="padding: 6px 0; color: #5F5E5E; width: 140px;"><strong>Inquiry ID:</strong></td>
              <td style="padding: 6px 0; color: #171717;">${escapedInquiryId}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #5F5E5E;"><strong>Customer Name:</strong></td>
              <td style="padding: 6px 0; color: #171717;">${escapedName}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; color: #5F5E5E;"><strong>Mobile Number:</strong></td>
              <td style="padding: 6px 0; color: #171717;">${escapedPhone}</td>
            </tr>
            ${
              escapedOrderId
                ? `<tr>
              <td style="padding: 6px 0; color: #5F5E5E;"><strong>Order ID:</strong></td>
              <td style="padding: 6px 0; color: #171717;">${escapedOrderId}</td>
            </tr>`
                : ""
            }
            <tr>
              <td style="padding: 6px 0; color: #5F5E5E;"><strong>Submitted At:</strong></td>
              <td style="padding: 6px 0; color: #171717;">${escapedTimestamp}</td>
            </tr>
          </table>
          <div style="background-color: #FFF9ED; border: 1px solid #E5E2E1; border-radius: 12px; padding: 16px;">
            <p style="margin: 0 0 8px; font-size: 13px; color: #5F5E5E;"><strong>Message</strong></p>
            <p style="margin: 0; font-size: 15px; line-height: 1.55; color: #171717;">${escapedMessageHtml}</p>
          </div>
        </div>
      </div>
    </div>
  `.trim();

  return {
    subject,
    htmlContent,
    textContent: textLines.join("\n"),
  };
}
