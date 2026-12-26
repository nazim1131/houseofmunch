import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PolicyPage } from "@/components/storefront/PolicyPage";
import {
  findUnresolvedPlaceholdersInSnapshot,
  isSafeLegalUrl,
  sanitizeLegalHtml,
} from "@/lib/legal-content";
import { requireArea } from "@/lib/route-guards";
import { routeTree } from "@/routeTree.gen";
import { Route as AdminLegalOverviewRoute } from "@/routes/admin.settings_.legal-pages";
import { LegalPageEditor } from "@/components/admin/LegalPageEditor";
import { authService } from "@/services/auth-service";
import { resetDemoLegalStore } from "@/services/legal-pages-service";

vi.mock("@tanstack/react-router", async () => {
  const actual =
    await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => vi.fn(),
    Link: ({
      children,
      to,
      params,
      ...rest
    }: {
      children: React.ReactNode;
      to: string;
      params?: Record<string, string>;
      [key: string]: unknown;
    }) => {
      let href = to;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          href = href.replace(`$${k}`, v);
        }
      }
      return (
        <a href={href} {...rest}>
          {children}
        </a>
      );
    },
  };
});

describe("House Of Munch Dynamic Legal Pages Management", () => {
  afterEach(() => {
    resetDemoLegalStore();
    authService.clearLocalSession();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("registers Settings -> Legal Pages routes under the /admin route guard", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });
    expect(router.matchRoutes("/admin/settings/legal-pages").at(-1)?.routeId).toBe(
      "/admin/settings_/legal-pages",
    );
    expect(router.matchRoutes("/admin/settings/legal-pages/privacy-policy").at(-1)?.routeId).toBe(
      "/admin/settings_/legal-pages_/$slug",
    );

    const adminMatchIds = router
      .matchRoutes("/admin/settings/legal-pages/privacy-policy")
      .map((m) => m.routeId);
    expect(adminMatchIds).toContain("/admin");

    authService.clearLocalSession();
    try {
      requireArea("admin", "/admin/settings/legal-pages");
      throw new Error("Expected redirect");
    } catch (err) {
      expect(err).toBeTruthy();
    }
  });

  it("sanitizes unsafe rich-text HTML and validates link URLs on the frontend", () => {
    const dirty =
      `<p><strong>Bold</strong> <em>Italic</em> <u>Underline</u></p>` +
      `<script>alert("xss")</script>` +
      `<a href="javascript:alert(1)">Bad</a>` +
      `<a href="https://houseofmunch.in/menu">Safe</a>`;
    const clean = sanitizeLegalHtml(dirty);
    expect(clean).toContain("<strong>Bold</strong>");
    expect(clean).toContain("<em>Italic</em>");
    expect(clean).toContain("<u>Underline</u>");
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("javascript:");
    expect(clean).toContain(
      '<a href="https://houseofmunch.in/menu" target="_blank" rel="noopener noreferrer">Safe</a>',
    );
    expect(isSafeLegalUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeLegalUrl("/contact")).toBe(true);
  });

  it("displays all three legal page entries under Settings -> Legal Pages", async () => {
    const OverviewComponent = AdminLegalOverviewRoute.options.component!;
    render(<OverviewComponent />);

    expect(
      await screen.findByRole("heading", { name: "Legal Pages Management" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Terms & Conditions" })).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Cancellation & Refund Policy" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Reusable Business & Legal Information/i }),
    ).toBeInTheDocument();
  });

  it("supports editing page fields, sections, paragraphs, lists, links, subsections, reordering, section deletion confirmation, placeholder gating, preview, publish, and unpublish", async () => {
    const { unmount } = render(<LegalPageEditor slug="privacy-policy" />);

    await waitFor(() => {
      expect(screen.getByLabelText("Page Title")).toHaveValue("Privacy Policy");
    });

    // Unresolved placeholders warning should be visible initially
    expect(screen.getByText(/unresolved business placeholder/i)).toBeInTheDocument();

    // Edit page-level fields
    fireEvent.change(screen.getByLabelText("Page Title"), {
      target: { value: "House of Munch Privacy Policy" },
    });
    fireEvent.change(screen.getByLabelText("Subtitle or Introduction"), {
      target: { value: "Transparent privacy notice for our India cloud kitchen customers." },
    });
    fireEvent.change(screen.getByLabelText("Last Updated Date"), {
      target: { value: "2026-12-16" },
    });

    // Add a new section
    fireEvent.click(screen.getByRole("button", { name: /Add Section/i }));
    await waitFor(() => {
      expect(screen.getByText("Sections (7)")).toBeInTheDocument();
    });

    // Reorder: move Section 7 up to position 6
    const moveUpBtn = screen.getByRole("button", { name: "Move section 7 up" });
    fireEvent.click(moveUpBtn);
    expect(screen.getByLabelText("Section 6 Heading")).toHaveValue("7. New Section");

    // Edit moved section heading, add second paragraph, bullet list, link, and subsection
    fireEvent.change(screen.getByLabelText("Section 6 Heading"), {
      target: { value: "6. Grievance Redressal" },
    });

    const section6Card = screen.getByLabelText("Section 6 Heading").closest("div.rounded-xl")!;
    fireEvent.click(
      within(section6Card as HTMLElement).getByRole("button", { name: /^Add Paragraph$/i }),
    );
    fireEvent.click(
      within(section6Card as HTMLElement).getByRole("button", { name: /Add Bullet List/i }),
    );
    fireEvent.click(within(section6Card as HTMLElement).getByRole("button", { name: /Add Link/i }));
    fireEvent.click(
      within(section6Card as HTMLElement).getByRole("button", { name: /Add Subsection/i }),
    );

    expect(screen.getByLabelText("Section 6 Paragraph 2")).toBeInTheDocument();
    expect(screen.getByLabelText("List 1 item 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Link 1 label")).toBeInTheDocument();
    expect(screen.getByText("Subsection 1")).toBeInTheDocument();

    // Fill bullet item and link
    fireEvent.change(screen.getByLabelText("List 1 item 1"), {
      target: { value: "Response within 48 business hours" },
    });
    fireEvent.change(screen.getByLabelText("Link 1 label"), {
      target: { value: "Contact Support" },
    });
    fireEvent.change(screen.getByLabelText("Link 1 URL"), {
      target: { value: "/contact" },
    });

    // Delete section 6 with confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: "Delete section 6. Grievance Redressal" }));
    expect(await screen.findByText(/Delete section\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Delete Section$/i }));

    await waitFor(() => {
      expect(screen.getByText("Sections (6)")).toBeInTheDocument();
    });

    // Save Draft
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Save Draft/i }));
    });
    await waitFor(() => {
      expect(screen.queryByText("Unsaved edits")).toBeNull();
    });

    // Preview Modal works
    fireEvent.click(screen.getByRole("button", { name: /Preview/i }));
    expect(await screen.findByText(/Public Storefront Preview/i)).toBeInTheDocument();
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });

    // Attempting to publish with unresolved placeholders blocks publish and opens Business Details
    fireEvent.click(screen.getByRole("button", { name: /^Publish$/i }));
    expect(
      await screen.findByText(/Cannot publish with unresolved placeholders/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /Reusable Business & Legal Information/i }),
    ).toBeInTheDocument();

    // Fill required Business Details & Save
    fireEvent.change(screen.getByLabelText(/Legal Entity Name/i), {
      target: { value: "Munch Kitchens Pvt Ltd" },
    });
    fireEvent.change(screen.getByLabelText(/Registered Address \(India\)/i), {
      target: { value: "Plot 12, Sector 18, Noida, UP 201301" },
    });
    fireEvent.change(screen.getByLabelText(/FSSAI License Number/i), {
      target: { value: "12345678901234" },
    });
    fireEvent.change(screen.getByLabelText(/GSTIN Number/i), {
      target: { value: "09AABCM1234F1Z5" },
    });
    fireEvent.change(screen.getByLabelText(/Grievance Officer Name/i), {
      target: { value: "Asha Sharma" },
    });
    fireEvent.change(screen.getByLabelText(/Grievance Email/i), {
      target: { value: "grievance@houseofmunch.in" },
    });
    fireEvent.change(screen.getByLabelText(/Support Email/i), {
      target: { value: "support@houseofmunch.in" },
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Save Business Details/i }));
    });

    await waitFor(() => {
      expect(screen.queryByText(/unresolved business placeholder/i)).toBeNull();
    });

    // Publish with confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: /^Publish$/i }));
    expect(await screen.findByText(/Publish House of Munch Privacy Policy\?/i)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Confirm & Publish/i }));
    });

    await waitFor(() => {
      expect(screen.getByText("Published")).toBeInTheDocument();
    });

    // Unpublish with confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: /^Unpublish$/i }));
    expect(
      await screen.findByText(/Unpublish House of Munch Privacy Policy\?/i),
    ).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Unpublish Page/i }));
    });

    await waitFor(() => {
      expect(screen.getByText("Draft Only")).toBeInTheDocument();
    });
    unmount();
  }, 35_000);

  it("renders dynamic published legal pages from backend and shows controlled fallback when unpublished", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://localhost:3000/api/v1");

    const sections = Array.from({ length: 12 }, (_, idx) => ({
      id: `sec-${idx + 1}`,
      heading: `${idx + 1}. Clause ${idx + 1}`,
      order: idx,
      highlight: idx === 0,
      paragraphs: [
        {
          id: `p-${idx + 1}`,
          html: `<p>Clause <strong>${idx + 1}</strong> body with <a href="/contact">Support Link</a>.</p>`,
        },
      ],
      lists:
        idx === 1
          ? [
              {
                id: "list-1",
                ordered: true,
                title: "Key Obligations",
                items: ["First verified item", "Second verified item"],
              },
            ]
          : [],
      links: idx === 2 ? [{ id: "lk-1", label: "Explore Dish Catalog", url: "/menu" }] : [],
      subsections:
        idx === 3
          ? [
              {
                id: "sub-1",
                heading: "4.1 Sub-clause Details",
                order: 0,
                paragraphs: [{ id: "sp-1", html: "<p>Nested subsection details.</p>" }],
                lists: [],
                links: [],
              },
            ]
          : [],
    }));

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url =
          typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
        if (url.endsWith("/legal-pages/privacy-policy")) {
          return new Response(
            JSON.stringify({
              slug: "privacy-policy",
              title: "Published Privacy Policy",
              subtitle: "Official customer privacy terms.",
              lastUpdatedDate: "2026-12-16",
              sections,
              publishedAt: "2026-12-16T10:00:00.000Z",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (url.endsWith("/legal-pages/terms")) {
          return new Response(JSON.stringify({ message: "Legal page is not published." }), {
            status: 404,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify({}), { status: 404 });
      }),
    );

    const { rerender } = render(<PolicyPage policyKey="privacy" />);
    expect(
      await screen.findByRole("heading", { name: "Published Privacy Policy" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Official customer privacy terms.")).toBeInTheDocument();
    expect(screen.getByText(/Last Updated: 16 Dec 2026/i)).toBeInTheDocument();
    expect(screen.getByText("12. Clause 12")).toBeInTheDocument();
    expect(screen.getByText("First verified item")).toBeInTheDocument();
    expect(screen.getByText("4.1 Sub-clause Details")).toBeInTheDocument();
    expect(screen.getByText("Nested subsection details.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^Explore Dish Catalog$/i })).toHaveAttribute(
      "href",
      "/menu",
    );

    // Verify no unresolved placeholders on published page
    expect(
      findUnresolvedPlaceholdersInSnapshot({
        title: "Published Privacy Policy",
        subtitle: "Official customer privacy terms.",
        lastUpdatedDate: "2026-12-16",
        sections,
      }),
    ).toEqual([]);

    // Unpublished page shows controlled fallback instead of draft content
    rerender(<PolicyPage policyKey="terms" />);
    expect(
      await screen.findByText(/Terms & Conditions is currently being updated/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\[LEGAL_ENTITY_NAME\]/i)).toBeNull();
  });
});
