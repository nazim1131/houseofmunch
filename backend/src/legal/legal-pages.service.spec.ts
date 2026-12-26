import { BadRequestException, NotFoundException } from "@nestjs/common";
import { InMemoryModel } from "../../test/helpers/in-memory-auth-models";
import { Role } from "../common/enums/role.enum";
import { INITIAL_LEGAL_PAGE_SEEDS, migrateLegalPagesData } from "./legal-seed-data";
import { LegalPagesService } from "./legal-pages.service";
import {
  findUnresolvedPlaceholders,
  isSafeLegalUrl,
  sanitizeLegalHtml,
} from "./utils/legal-sanitizer";

describe("LegalPagesService & Sanitizer", () => {
  let legalPageModel: InMemoryModel;
  let businessDetailsModel: InMemoryModel;
  let auditLogModel: InMemoryModel;
  let storeSettingsModel: InMemoryModel;
  let service: LegalPagesService;

  const adminActor = {
    id: "admin-1",
    name: "Owner Admin",
    role: Role.ADMIN,
    permissions: [],
    sessionId: "sess-1",
  };

  beforeEach(() => {
    legalPageModel = new InMemoryModel(["slug"]);
    businessDetailsModel = new InMemoryModel(["key"]);
    auditLogModel = new InMemoryModel();
    storeSettingsModel = new InMemoryModel(["key"]);
    service = new LegalPagesService(
      legalPageModel as never,
      businessDetailsModel as never,
      auditLogModel as never,
      storeSettingsModel as never,
    );
  });

  it("sanitizes unsafe HTML, scripts, event handlers, and obfuscated javascript URLs", () => {
    const dirty =
      `<p onclick="alert(1)">Hello <strong>world</strong> <em>italic</em> <u>line</u></p>` +
      `<script>alert('xss')</script>` +
      `<svg onload="alert(2)"><circle /></svg>` +
      `<iframe src="https://evil.test"></iframe>` +
      `<a href="java&#x09;script:alert(3)">Bad Link</a> ` +
      `<a href="https://houseofmunch.in/menu" onclick="steal()">Menu</a> ` +
      `<a href="/contact">Contact</a> ` +
      `<ul><li>Item 1</li></ul><ol><li>Step 1</li></ol>`;

    const clean = sanitizeLegalHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("alert(");
    expect(clean).not.toContain("<svg");
    expect(clean).not.toContain("<iframe");
    expect(clean).not.toContain("onclick");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain("<strong>world</strong>");
    expect(clean).toContain("<em>italic</em>");
    expect(clean).toContain("<u>line</u>");
    expect(clean).toContain("Bad Link");
    expect(clean).toContain(
      '<a href="https://houseofmunch.in/menu" target="_blank" rel="noopener noreferrer">Menu</a>',
    );
    expect(clean).toContain('<a href="/contact">Contact</a>');
    expect(clean).toContain("<ul><li>Item 1</li></ul>");
    expect(clean).toContain("<ol><li>Step 1</li></ol>");

    expect(isSafeLegalUrl("https://houseofmunch.in")).toBe(true);
    expect(isSafeLegalUrl("/privacy-policy")).toBe(true);
    expect(isSafeLegalUrl("mailto:support@houseofmunch.in")).toBe(true);
    expect(isSafeLegalUrl("tel:+919800000000")).toBe(true);
    expect(isSafeLegalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLegalUrl("&#106;avascript:alert(1)")).toBe(false);
    expect(isSafeLegalUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
    expect(isSafeLegalUrl("//evil.example.com")).toBe(false);
  });

  it("migrates all three existing legal pages idempotently without overwriting Admin edits", async () => {
    const first = await migrateLegalPagesData({
      legalPageModel: legalPageModel as never,
      auditLogModel: auditLogModel as never,
    });
    expect(first.insertedSlugs).toEqual(["privacy-policy", "terms", "refund-policy"]);
    expect(first.skippedSlugs).toEqual([]);

    const privacy = await service.getAdminPage("privacy-policy");
    expect(privacy.status).toBe("DRAFT");
    expect(privacy.published).toBeNull();
    expect(privacy.draft.sections).toHaveLength(INITIAL_LEGAL_PAGE_SEEDS[0]!.draft.sections.length);
    expect(privacy.unresolvedPlaceholders.length).toBeGreaterThan(0);

    // Public endpoint must reject unpublished draft
    await expect(service.getPublicPage("privacy-policy")).rejects.toThrow(NotFoundException);

    // Admin edits Privacy Policy
    await service.saveDraft(
      "privacy-policy",
      {
        title: "Custom Privacy Policy Title",
        subtitle: "Updated introduction",
        lastUpdatedDate: "2026-12-16",
        sections: [
          {
            id: "custom-1",
            heading: "1. Custom Heading",
            order: 0,
            paragraphs: [{ id: "cp-1", html: "<p>Custom edited body.</p>" }],
            lists: [],
            links: [],
            subsections: [],
          },
        ],
      },
      adminActor,
    );

    // Re-running migration must skip all 3 and preserve Admin's edit
    const second = await migrateLegalPagesData({
      legalPageModel: legalPageModel as never,
      auditLogModel: auditLogModel as never,
    });
    expect(second.insertedSlugs).toEqual([]);
    expect(second.skippedSlugs).toEqual(["privacy-policy", "terms", "refund-policy"]);

    const afterSecond = await service.getAdminPage("privacy-policy");
    expect(afterSecond.draft.title).toBe("Custom Privacy Policy Title");
    expect(afterSecond.draft.sections).toHaveLength(1);
  });

  it("blocks publishing until placeholders are resolved and isolates draft edits from published view", async () => {
    await expect(service.publishPage("privacy-policy", adminActor)).rejects.toThrow(
      BadRequestException,
    );

    await service.updateBusinessDetails(
      {
        legalEntityName: "Munch Kitchens Pvt Ltd",
        registeredAddress: "Plot 12, Sector 18, Noida, UP 201301",
        fssaiLicenseNumber: "12345678901234",
        gstinNumber: "09AABCM1234F1Z5",
        grievanceOfficerName: "Asha Sharma",
        grievanceEmail: "grievance@houseofmunch.in",
        supportEmail: "support@houseofmunch.in",
        supportPhone: "+91 98111 22233",
        cityState: "Noida, Uttar Pradesh",
        refundTimelineBusinessDays: "5–7 business days",
        claimWindowHours: "24 hours",
      },
      adminActor,
    );

    const published = await service.publishPage("privacy-policy", adminActor);
    expect(published.status).toBe("PUBLISHED");
    expect(published.published).not.toBeNull();
    expect(findUnresolvedPlaceholders(published.published!)).toEqual([]);

    const publicDoc = await service.getPublicPage("privacy-policy");
    expect(publicDoc.title).toBe("Privacy Policy");
    expect(publicDoc.sections[0]?.paragraphs[0]?.html).toContain("Munch Kitchens Pvt Ltd");
    expect(publicDoc.sections[0]?.paragraphs[0]?.html).not.toContain("[LEGAL_ENTITY_NAME]");

    // Saving a new draft edit must NOT change publicDoc
    await service.saveDraft(
      "privacy-policy",
      {
        ...published.draft,
        title: "Privacy Policy v2 Draft",
      },
      adminActor,
    );
    const stillPublicV1 = await service.getPublicPage("privacy-policy");
    expect(stillPublicV1.title).toBe("Privacy Policy");

    // Unpublish hides from public immediately
    await service.unpublishPage("privacy-policy", adminActor);
    await expect(service.getPublicPage("privacy-policy")).rejects.toThrow(NotFoundException);
  });
});
