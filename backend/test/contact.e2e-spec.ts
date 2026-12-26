import { INestApplication } from "@nestjs/common";
import { getModelToken } from "@nestjs/mongoose";
import { Test } from "@nestjs/testing";
import * as request from "supertest";
import { AddOnGroup } from "../src/addons/schemas/addon-group.schema";
import { AddOnOption } from "../src/addons/schemas/addon-option.schema";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/app.setup";
import { OtpChallenge } from "../src/auth/schemas/otp-challenge.schema";
import { RefreshSession } from "../src/auth/schemas/refresh-session.schema";
import { Cart } from "../src/cart/schemas/cart.schema";
import { Category } from "../src/categories/schemas/category.schema";
import { ContactInquiry } from "../src/contact/schemas/contact-inquiry.schema";
import {
  EMAIL_PROVIDER_TOKEN,
  EmailProvider,
  type SendTransactionalEmailInput,
} from "../src/email/email-provider.interface";
import {
  LegalAuditLog,
  LegalBusinessDetails,
  LegalPage,
} from "../src/legal/schemas/legal-page.schema";
import { Order } from "../src/orders/schemas/order.schema";
import { PaymentWebhookEvent } from "../src/payments/schemas/payment-webhook-event.schema";
import { Product } from "../src/products/schemas/product.schema";
import { StoreSettings } from "../src/settings/schemas/store-settings.schema";
import { User } from "../src/users/schemas/user.schema";
import { InMemoryModel } from "./helpers/in-memory-auth-models";

describe("Public Contact Inquiries API (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);

  let app: INestApplication;
  let inquiryModel: InMemoryModel;
  let settingsModel: InMemoryModel;
  let sentEmails: SendTransactionalEmailInput[];
  let failEmailProvider: boolean;

  beforeEach(async () => {
    process.env = {
      ...originalEnv,
      NODE_ENV: "test",
      MONGODB_URI: "",
      FRONTEND_URL: "http://localhost:5173",
      CUSTOMER_APP_URL: "http://localhost:5173",
      ADMIN_APP_URL: "http://localhost:5173",
      JWT_ACCESS_SECRET: ACCESS_SECRET,
      JWT_REFRESH_SECRET: REFRESH_SECRET,
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    inquiryModel = new InMemoryModel(["idempotencyKey"]);
    settingsModel = new InMemoryModel(["key"]);
    sentEmails = [];
    failEmailProvider = false;

    await settingsModel.create({
      key: "default",
      storeOpen: true,
      businessName: "House Of Munch",
      supportEmail: "kitchen-support@houseofmunch.in",
    });

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => true,
      sendTransactionalEmail: async (input) => {
        if (failEmailProvider) {
          throw new Error("Simulated Brevo failure");
        }
        sentEmails.push(input);
      },
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(new InMemoryModel(["email", "phone"]))
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(new InMemoryModel())
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(new InMemoryModel(["sessionId"]))
      .overrideProvider(getModelToken(Category.name))
      .useValue(new InMemoryModel(["slug", "nameNormalized"]))
      .overrideProvider(getModelToken(Product.name))
      .useValue(new InMemoryModel(["slug"]))
      .overrideProvider(getModelToken(AddOnGroup.name))
      .useValue(new InMemoryModel())
      .overrideProvider(getModelToken(AddOnOption.name))
      .useValue(new InMemoryModel())
      .overrideProvider(getModelToken(Cart.name))
      .useValue(new InMemoryModel(["customerId"]))
      .overrideProvider(getModelToken(Order.name))
      .useValue(new InMemoryModel(["orderNumber"]))
      .overrideProvider(getModelToken(PaymentWebhookEvent.name))
      .useValue(new InMemoryModel(["eventId"]))
      .overrideProvider(getModelToken(StoreSettings.name))
      .useValue(settingsModel)
      .overrideProvider(getModelToken(LegalPage.name))
      .useValue(new InMemoryModel(["slug"]))
      .overrideProvider(getModelToken(LegalBusinessDetails.name))
      .useValue(new InMemoryModel(["key"]))
      .overrideProvider(getModelToken(LegalAuditLog.name))
      .useValue(new InMemoryModel())
      .overrideProvider(getModelToken(ContactInquiry.name))
      .useValue(inquiryModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();
  });

  afterEach(async () => {
    await app.close();
    process.env = originalEnv;
  });

  it("persists public inquiry without auth, sends escaped Brevo email to StoreSettings supportEmail, and hides public GET", async () => {
    const res = await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({
        name: "Riya <script>alert(1)</script>",
        phone: "+91 98765 43210",
        orderId: "#HOM-4299",
        message: "Checking vegan cheese option for pizza.",
      })
      .expect(201);

    expect(res.body.status).toBe("NEW");
    expect(res.body.notificationStatus).toBe("SENT");
    expect(res.body.emailSent).toBe(true);
    expect(inquiryModel.items).toHaveLength(1);
    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]!.toEmail).toBe("kitchen-support@houseofmunch.in");
    expect(sentEmails[0]!.htmlContent).not.toContain("<script>");

    // Never expose inquiries over public GET
    await request(app.getHttpServer()).get("/api/v1/contact/inquiries").expect(404);
  });

  it("rejects missing fields, invalid Indian mobile, >500 chars, extra fields, and preserves inquiry on email error", async () => {
    // Missing message
    await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({ name: "Riya", phone: "9876543210", message: "   " })
      .expect(400);

    // Invalid phone
    await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({ name: "Riya", phone: "1234567890", message: "Valid msg" })
      .expect(400);

    // >500 chars message
    await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({ name: "Riya", phone: "9876543210", message: "a".repeat(501) })
      .expect(400);

    // Disallow client-supplied recipient override (forbidNonWhitelisted)
    await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({
        name: "Riya",
        phone: "9876543210",
        message: "Valid msg",
        toEmail: "attacker@evil.example",
      })
      .expect(400);

    expect(inquiryModel.items).toHaveLength(0);

    // Brevo failure retains inquiry and returns FAILED status without lying
    failEmailProvider = true;
    const failedMailRes = await request(app.getHttpServer())
      .post("/api/v1/contact/inquiries")
      .send({
        name: "Riya",
        phone: "9876543210",
        message: "Checking when email provider is down.",
      })
      .expect(201);

    expect(failedMailRes.body.notificationStatus).toBe("FAILED");
    expect(failedMailRes.body.emailSent).toBe(false);
    expect(inquiryModel.items).toHaveLength(1);
    expect(inquiryModel.items[0]!["notificationStatus"]).toBe("FAILED");
  });

  it("enforces IP rate limiting (429 Too Many Requests after 5 submissions in 60s)", async () => {
    const server = app.getHttpServer();
    for (let i = 1; i <= 5; i += 1) {
      await request(server)
        .post("/api/v1/contact/inquiries")
        .send({
          name: `Customer ${i}`,
          phone: "9876543210",
          message: `Unique rate limit test message ${i}`,
        })
        .expect(201);
    }

    await request(server)
      .post("/api/v1/contact/inquiries")
      .send({
        name: "Customer 6",
        phone: "9876543210",
        message: "This sixth inquiry should be rate limited.",
      })
      .expect(429);
  });
});
