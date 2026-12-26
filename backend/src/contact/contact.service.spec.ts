import { BadRequestException, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Model } from "mongoose";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import type { EmailProvider, SendTransactionalEmailInput } from "../email/email-provider.interface";
import { EmailService } from "../email/email.service";
import { PricingService } from "../pricing/pricing.service";
import type { StoreSettingsDocument } from "../settings/schemas/store-settings.schema";
import { SettingsService } from "../settings/settings.service";
import { ContactService } from "./contact.service";
import type { ContactInquiryDocument } from "./schemas/contact-inquiry.schema";

describe("ContactService", () => {
  let inquiryModel: InMemoryModel;
  let settingsModel: InMemoryModel;
  let sentEmails: SendTransactionalEmailInput[];
  let providerConfigured: boolean;
  let shouldFailEmail: boolean;
  let contactService: ContactService;

  beforeEach(async () => {
    inquiryModel = new InMemoryModel(["idempotencyKey"]);
    settingsModel = new InMemoryModel(["key"]);
    sentEmails = [];
    providerConfigured = true;
    shouldFailEmail = false;

    await settingsModel.create({
      key: "default",
      storeOpen: true,
      businessName: "House Of Munch",
      supportEmail: "support@houseofmunch.in",
      supportPhone: "+91 98765 43210",
    });

    const configService = {
      get: () => undefined,
    } as unknown as ConfigService;

    const pricingService = new PricingService(configService);
    const settingsService = new SettingsService(
      settingsModel as unknown as Model<StoreSettingsDocument>,
      pricingService,
    );

    const mockProvider: EmailProvider = {
      isConfigured: () => providerConfigured,
      sendTransactionalEmail: async (input) => {
        if (shouldFailEmail) {
          throw new ServiceUnavailableException("Brevo API temporary outage");
        }
        sentEmails.push(input);
      },
    };
    const emailService = new EmailService(mockProvider);

    contactService = new ContactService(
      inquiryModel as unknown as Model<ContactInquiryDocument>,
      settingsService,
      emailService,
    );
  });

  it("persists inquiry before sending sanitized HTML email to configured support email", async () => {
    const res = await contactService.submitInquiry({
      name: '  Aarav <script>alert("xss")</script>  ',
      phone: "98765 43210",
      orderId: "#hom-4299",
      message: "Need allergy info & <img src=x onerror=alert(1)>\nSecond line",
    });

    expect(res.status).toBe("NEW");
    expect(res.notificationStatus).toBe("SENT");
    expect(res.emailSent).toBe(true);
    expect(res.message).toContain("Your message has been submitted successfully");

    // Verify MongoDB document
    expect(inquiryModel.items).toHaveLength(1);
    const savedDoc = inquiryModel.items[0]!;
    expect(savedDoc["phone"]).toBe("+919876543210");
    expect(savedDoc["orderId"]).toBe("HOM-4299");
    expect(savedDoc["status"]).toBe("NEW");
    expect(savedDoc["notificationStatus"]).toBe("SENT");
    expect(savedDoc["notificationAttempts"]).toBe(1);
    expect(savedDoc["notificationRecipient"]).toBe("support@houseofmunch.in");

    // Verify Brevo email notification escaped HTML and preserved details
    expect(sentEmails).toHaveLength(1);
    const mail = sentEmails[0]!;
    expect(mail.toEmail).toBe("support@houseofmunch.in");
    expect(mail.subject).toBe("New Contact Inquiry — House Of Munch");
    expect(mail.htmlContent).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(mail.htmlContent).toContain("&lt;img src=x onerror=alert(1)&gt;");
    expect(mail.htmlContent).not.toContain("<script>");
    expect(mail.htmlContent).not.toContain("<img ");
    expect(mail.htmlContent).toContain("+919876543210");
    expect(mail.htmlContent).toContain("HOM-4299");
    expect(mail.htmlContent).toContain("<br />Second line");
  });

  it("validates Indian mobile numbers and whitespace/oversized messages before DB write", async () => {
    await expect(
      contactService.submitInquiry({
        name: "Aarav",
        phone: "1234567890", // invalid Indian prefix (<6)
        message: "Hello",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      contactService.submitInquiry({
        name: "Aarav",
        phone: "+1 555 234 5678",
        message: "Hello",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      contactService.submitInquiry({
        name: "Aarav",
        phone: "9876543210",
        message: "   ",
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      contactService.submitInquiry({
        name: "Aarav",
        phone: "9876543210",
        message: "x".repeat(501),
      }),
    ).rejects.toThrow(BadRequestException);

    expect(inquiryModel.items).toHaveLength(0);
    expect(sentEmails).toHaveLength(0);
  });

  it("retains inquiry with SKIPPED_UNCONFIGURED status when store support email is missing", async () => {
    settingsModel.items[0]!["supportEmail"] = "";

    const res = await contactService.submitInquiry({
      name: "Meera",
      phone: "09876543210",
      message: "Catering inquiry for Saturday.",
    });

    expect(res.notificationStatus).toBe("SKIPPED_UNCONFIGURED");
    expect(res.emailSent).toBe(false);
    expect(inquiryModel.items).toHaveLength(1);
    expect(inquiryModel.items[0]!["notificationStatus"]).toBe("SKIPPED_UNCONFIGURED");
    expect(sentEmails).toHaveLength(0);
  });

  it("retains inquiry and marks FAILED with retry attempts when Brevo email delivery fails", async () => {
    shouldFailEmail = true;

    const res = await contactService.submitInquiry({
      name: "Meera",
      phone: "+919876543210",
      message: "Order packaging question.",
    });

    expect(res.status).toBe("NEW");
    expect(res.notificationStatus).toBe("FAILED");
    expect(res.emailSent).toBe(false);
    expect(res.message).toContain("email notification failed");

    expect(inquiryModel.items).toHaveLength(1);
    expect(inquiryModel.items[0]!["notificationStatus"]).toBe("FAILED");
    expect(inquiryModel.items[0]!["notificationAttempts"]).toBe(3);
    expect(inquiryModel.items[0]!["notificationError"]).toContain("Brevo API temporary outage");
  });

  it("prevents duplicate inquiry creation and duplicate email delivery on repeated idempotencyKey or rapid replay", async () => {
    const first = await contactService.submitInquiry(
      {
        name: "Kabir",
        phone: "9876543210",
        message: "Double click test message",
      },
      "idem-contact-1",
    );

    const second = await contactService.submitInquiry(
      {
        name: "Kabir",
        phone: "9876543210",
        message: "Double click test message",
      },
      "idem-contact-1",
    );

    expect(second.inquiryId).toBe(first.inquiryId);
    expect(inquiryModel.items).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
  });
});
