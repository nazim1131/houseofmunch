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
import { PasswordService } from "../src/auth/services/password.service";
import { Cart } from "../src/cart/schemas/cart.schema";
import { Category } from "../src/categories/schemas/category.schema";
import { DEFAULT_ROLE_PERMISSIONS } from "../src/common/enums/permission.enum";
import { AccountStatus, Role } from "../src/common/enums/role.enum";
import { EMAIL_PROVIDER_TOKEN, EmailProvider } from "../src/email/email-provider.interface";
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

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  const row = list.find((entry) => entry.startsWith(`${name}=`));
  if (!row) return null;
  return row.split(";")[0]?.slice(name.length + 1) ?? null;
}

describe("Dynamic Legal Pages Management API (e2e)", () => {
  const originalEnv = { ...process.env };
  const ACCESS_SECRET = "x".repeat(64);
  const REFRESH_SECRET = "y".repeat(64);

  let app: INestApplication;
  let userModel: InMemoryModel;
  let otpModel: InMemoryModel;
  let sessionModel: InMemoryModel;
  let categoryModel: InMemoryModel;
  let productModel: InMemoryModel;
  let groupModel: InMemoryModel;
  let optionModel: InMemoryModel;
  let cartModel: InMemoryModel;
  let orderModel: InMemoryModel;
  let webhookEventModel: InMemoryModel;
  let settingsModel: InMemoryModel;
  let legalPageModel: InMemoryModel;
  let legalBusinessDetailsModel: InMemoryModel;
  let legalAuditLogModel: InMemoryModel;

  let adminCookie: string;
  let managerCookie: string;
  let customerCookie: string;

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
      JWT_ACCESS_TTL: "15m",
      JWT_REFRESH_TTL: "7d",
      COOKIE_SECURE: "false",
      COOKIE_SAME_SITE: "lax",
    };

    userModel = new InMemoryModel(["email", "phone"]);
    otpModel = new InMemoryModel();
    sessionModel = new InMemoryModel(["sessionId"]);
    categoryModel = new InMemoryModel(["slug", "nameNormalized"]);
    productModel = new InMemoryModel(["slug"]);
    groupModel = new InMemoryModel();
    optionModel = new InMemoryModel();
    cartModel = new InMemoryModel(["customerId"]);
    orderModel = new InMemoryModel(["orderNumber"]);
    webhookEventModel = new InMemoryModel(["eventId"]);
    settingsModel = new InMemoryModel(["key"]);
    legalPageModel = new InMemoryModel(["slug"]);
    legalBusinessDetailsModel = new InMemoryModel(["key"]);
    legalAuditLogModel = new InMemoryModel();

    const mockEmailProvider: EmailProvider = {
      isConfigured: () => false,
      sendTransactionalEmail: async () => undefined,
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule.register({ ignoreEnvFile: true, skipDatabase: true })],
    })
      .overrideProvider(getModelToken(User.name))
      .useValue(userModel)
      .overrideProvider(getModelToken(OtpChallenge.name))
      .useValue(otpModel)
      .overrideProvider(getModelToken(RefreshSession.name))
      .useValue(sessionModel)
      .overrideProvider(getModelToken(Category.name))
      .useValue(categoryModel)
      .overrideProvider(getModelToken(Product.name))
      .useValue(productModel)
      .overrideProvider(getModelToken(AddOnGroup.name))
      .useValue(groupModel)
      .overrideProvider(getModelToken(AddOnOption.name))
      .useValue(optionModel)
      .overrideProvider(getModelToken(Cart.name))
      .useValue(cartModel)
      .overrideProvider(getModelToken(Order.name))
      .useValue(orderModel)
      .overrideProvider(getModelToken(PaymentWebhookEvent.name))
      .useValue(webhookEventModel)
      .overrideProvider(getModelToken(StoreSettings.name))
      .useValue(settingsModel)
      .overrideProvider(getModelToken(LegalPage.name))
      .useValue(legalPageModel)
      .overrideProvider(getModelToken(LegalBusinessDetails.name))
      .useValue(legalBusinessDetailsModel)
      .overrideProvider(getModelToken(LegalAuditLog.name))
      .useValue(legalAuditLogModel)
      .overrideProvider(EMAIL_PROVIDER_TOKEN)
      .useValue(mockEmailProvider)
      .compile();

    app = moduleRef.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    const passwordService = moduleRef.get(PasswordService);
    const adminHash = await passwordService.hash("AdminPass123!");
    const custHash = await passwordService.hash("CustPass123!");

    await userModel.create({
      name: "Arjun Mehta",
      email: "admin@houseofmunch.in",
      phone: "+919800000010",
      passwordHash: adminHash,
      role: Role.ADMIN,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.ADMIN]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    await userModel.create({
      name: "Rohan Verma",
      email: "manager@houseofmunch.in",
      phone: "+919800000011",
      passwordHash: adminHash,
      role: Role.MANAGER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.MANAGER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    });

    await userModel.create({
      name: "Priya Nair",
      email: "priya@example.com",
      phone: "+919800000012",
      passwordHash: custHash,
      role: Role.CUSTOMER,
      permissions: [...DEFAULT_ROLE_PERMISSIONS[Role.CUSTOMER]],
      status: AccountStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: false,
    });

    const adminLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/admin/login")
      .send({ email: "admin@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    adminCookie = `hom_access=${extractCookie(adminLogin.headers["set-cookie"], "hom_access")}`;

    const mgrLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/manager/login")
      .send({ email: "manager@houseofmunch.in", password: "AdminPass123!" })
      .expect(200);
    managerCookie = `hom_access=${extractCookie(mgrLogin.headers["set-cookie"], "hom_access")}`;

    const custLogin = await request(app.getHttpServer())
      .post("/api/v1/auth/customer/login")
      .send({ email: "priya@example.com", password: "CustPass123!" })
      .expect(200);
    customerCookie = `hom_access=${extractCookie(custLogin.headers["set-cookie"], "hom_access")}`;
  });

  afterEach(async () => {
    await app.close();
    process.env = originalEnv;
  });

  it("enforces Admin-only RBAC and rejects Manager, Customer, and unauthenticated callers", async () => {
    await request(app.getHttpServer()).get("/api/v1/admin/legal-pages").expect(401);

    await request(app.getHttpServer())
      .get("/api/v1/admin/legal-pages")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);

    await request(app.getHttpServer())
      .put("/api/v1/admin/legal-pages/privacy-policy")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .send({
        title: "Privacy Policy",
        subtitle: "",
        lastUpdatedDate: "2026-12-16",
        sections: [],
      })
      .expect(403);

    await request(app.getHttpServer())
      .post("/api/v1/admin/legal-pages/privacy-policy/publish")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [managerCookie])
      .expect(403);

    await request(app.getHttpServer())
      .post("/api/v1/admin/legal-pages/privacy-policy/publish")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [customerCookie])
      .expect(403);
  });

  it("supports full lifecycle: seeded drafts, rich-text sanitization, placeholder gating, publish, draft isolation, section delete, and unpublish", async () => {
    // 1. Public endpoints hide unpublished drafts
    await request(app.getHttpServer()).get("/api/v1/legal-pages/privacy-policy").expect(404);
    await request(app.getHttpServer()).get("/api/v1/legal-pages/terms").expect(404);
    await request(app.getHttpServer()).get("/api/v1/legal-pages/refund-policy").expect(404);

    // 2. Admin lists all 3 migrated legal pages as DRAFT
    const overview = await request(app.getHttpServer())
      .get("/api/v1/admin/legal-pages")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(overview.body.pages.map((p: { slug: string }) => p.slug)).toEqual([
      "privacy-policy",
      "terms",
      "refund-policy",
    ]);
    expect(overview.body.pages[0].status).toBe("DRAFT");
    expect(overview.body.pages[0].sectionCount).toBe(6);

    // 3. Cannot publish with unresolved placeholders
    await request(app.getHttpServer())
      .post("/api/v1/admin/legal-pages/privacy-policy/publish")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(400);

    // 4. Rejects unsafe javascript: link URLs in DTO validation
    await request(app.getHttpServer())
      .put("/api/v1/admin/legal-pages/privacy-policy")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        title: "Privacy Policy",
        subtitle: "Intro",
        lastUpdatedDate: "2026-12-16",
        sections: [
          {
            id: "s-1",
            heading: "1. Bad Link Section",
            order: 0,
            paragraphs: [{ id: "p-1", html: "<p>Hello</p>" }],
            lists: [],
            links: [{ id: "lk-1", label: "Click", url: "javascript:alert(1)" }],
            subsections: [],
          },
        ],
      })
      .expect(400);

    // 5. Save rich structured draft with XSS payload to verify sanitization, lists, links, subsections, and order
    const saveRes = await request(app.getHttpServer())
      .put("/api/v1/admin/legal-pages/terms")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        title: "Terms & Conditions",
        subtitle: "Customer ordering terms for {{LEGAL_ENTITY_NAME}}",
        lastUpdatedDate: "2026-12-16",
        sections: [
          {
            id: "sec-2",
            heading: "2. Second Section Moved First",
            order: 1,
            paragraphs: [
              {
                id: "p-1",
                html: '<p onclick="alert(1)"><strong>Verified</strong> orders only.<script>evil()</script> <a href="javascript:alert(2)">Bad</a> <a href="/menu">Menu</a></p>',
              },
            ],
            lists: [
              {
                id: "list-1",
                ordered: true,
                title: "Order Steps",
                items: ["Select dishes", "Complete Razorpay checkout"],
              },
            ],
            links: [{ id: "lk-1", label: "Browse Menu", url: "/menu" }],
            subsections: [
              {
                id: "sub-1",
                heading: "2.1 Prepaid Policy",
                order: 0,
                paragraphs: [{ id: "sp-1", html: "<p>Prepaid orders only.</p>" }],
                lists: [],
                links: [],
              },
            ],
          },
          {
            id: "sec-1",
            heading: "1. Operator Identity",
            order: 0,
            paragraphs: [
              {
                id: "p-op",
                html: "<p>Operated by {{LEGAL_ENTITY_NAME}} in {{CITY_STATE}}.</p>",
              },
            ],
            lists: [],
            links: [],
            subsections: [],
          },
        ],
      })
      .expect(200);

    expect(saveRes.body.draft.sections[0].heading).toBe("1. Operator Identity");
    expect(saveRes.body.draft.sections[1].paragraphs[0].html).not.toContain("<script");
    expect(saveRes.body.draft.sections[1].paragraphs[0].html).not.toContain("onclick");
    expect(saveRes.body.draft.sections[1].paragraphs[0].html).not.toContain("javascript:");
    expect(saveRes.body.draft.sections[1].paragraphs[0].html).toContain('<a href="/menu">Menu</a>');

    // 6. Configure reusable business details and publish Terms
    await request(app.getHttpServer())
      .put("/api/v1/admin/legal-pages/business-details")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .send({
        legalEntityName: "Munch Kitchens Pvt Ltd",
        registeredAddress: "Plot 12, Sector 18, Noida",
        fssaiLicenseNumber: "12345678901234",
        gstinNumber: "09AABCM1234F1Z5",
        grievanceOfficerName: "Asha Sharma",
        grievanceEmail: "grievance@houseofmunch.in",
        supportEmail: "support@houseofmunch.in",
        supportPhone: "+919811122233",
        cityState: "Noida, Uttar Pradesh",
        refundTimelineBusinessDays: "5–7 business days",
        claimWindowHours: "24 hours",
      })
      .expect(200);

    const pubRes = await request(app.getHttpServer())
      .post("/api/v1/admin/legal-pages/terms/publish")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(pubRes.body.status).toBe("PUBLISHED");

    // 7. Public endpoint returns published content with placeholders resolved and NO draft exposure
    const publicTerms = await request(app.getHttpServer())
      .get("/api/v1/legal-pages/terms")
      .expect(200);
    expect(publicTerms.body.title).toBe("Terms & Conditions");
    expect(publicTerms.body.subtitle).toContain("Munch Kitchens Pvt Ltd");
    expect(publicTerms.body.sections[0].paragraphs[0].html).toContain("Noida, Uttar Pradesh");
    expect(publicTerms.body.draft).toBeUndefined();

    // 8. Delete a section from draft -> live public page stays unchanged until published
    const delRes = await request(app.getHttpServer())
      .delete("/api/v1/admin/legal-pages/terms/sections/sec-2")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    expect(delRes.body.draft.sections).toHaveLength(1);
    expect(
      delRes.body.auditLogs.some((l: { action: string }) => l.action === "SECTION_DELETE"),
    ).toBe(true);

    const publicStillTwoSections = await request(app.getHttpServer())
      .get("/api/v1/legal-pages/terms")
      .expect(200);
    expect(publicStillTwoSections.body.sections).toHaveLength(2);

    // 9. Unpublish hides page publicly again
    await request(app.getHttpServer())
      .post("/api/v1/admin/legal-pages/terms/unpublish")
      .set("Origin", "http://localhost:5173")
      .set("Cookie", [adminCookie])
      .expect(200);
    await request(app.getHttpServer()).get("/api/v1/legal-pages/terms").expect(404);
  });
});
