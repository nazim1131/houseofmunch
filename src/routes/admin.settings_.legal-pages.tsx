import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import { LegalBusinessDetailsPanel } from "@/components/admin/LegalBusinessDetailsPanel";
import { OpsError } from "@/components/admin/OpsControls";
import { Icon } from "@/components/common/Icon";
import {
  formatLegalDate,
  LEGAL_PAGE_META,
  type AdminLegalPagesOverview,
} from "@/lib/legal-content";
import { privateHead } from "@/lib/seo";
import { legalPagesService } from "@/services/legal-pages-service";

export const Route = createFileRoute("/admin/settings_/legal-pages")({
  head: () =>
    privateHead(
      "Admin — Legal Pages | House of Munch",
      "Manage Privacy Policy, Terms & Conditions, and Cancellation & Refund Policy.",
    ),
  component: AdminLegalPagesOverviewPage,
});

function AdminLegalPagesOverviewPage() {
  const [overview, setOverview] = useState<AdminLegalPagesOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await legalPagesService.listAdminPages();
      setOverview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load legal pages.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  return (
    <AdminShell active="legalPages" page="legalPages">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
        <div>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant mb-1"
          >
            <Link to="/admin/settings" className="hover:text-light-primary">
              Settings
            </Link>
            <Icon name="chevron_right" className="text-body-sm" />
            <span className="text-light-on-surface">Legal Pages</span>
          </nav>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Legal Pages Management
          </h1>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <Link
            to="/admin/settings"
            className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container"
          >
            Store Settings
          </Link>
          <span className="px-gutter-md py-1.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm">
            Legal Pages
          </span>
        </div>
      </header>

      <main className="p-gutter-lg max-w-5xl flex flex-col gap-gutter-lg">
        {loading ? (
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading legal pages...
          </p>
        ) : null}

        <OpsError message={error} />

        {overview ? (
          <>
            <section
              aria-label="Legal policy pages"
              className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md"
            >
              {overview.pages.map((page) => {
                const meta = LEGAL_PAGE_META[page.slug];
                const unresolvedCount = Array.from(
                  new Set(page.unresolvedPlaceholders.map((p) => p.key)),
                ).length;

                return (
                  <article
                    key={page.slug}
                    className="rounded-xl bg-light-surface-lowest border border-light-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
                  >
                    <div className="flex flex-col gap-gutter-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span
                          className={`px-gutter-md py-0.5 rounded-full font-label text-label-sm ${
                            page.status === "PUBLISHED"
                              ? "bg-success text-on-success"
                              : "bg-light-secondary-container text-light-on-secondary-container"
                          }`}
                        >
                          {page.status === "PUBLISHED" ? "Published" : "Draft"}
                        </span>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                          {page.sectionCount} sections
                        </span>
                      </div>

                      <h2 className="font-headline text-headline-md text-light-on-surface">
                        {page.title || meta.label}
                      </h2>
                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {meta.description}
                      </p>

                      {unresolvedCount > 0 ? (
                        <div className="rounded-lg bg-light-secondary-container text-light-on-secondary-container px-gutter-sm py-1.5 font-label text-label-sm inline-flex items-center gap-1.5">
                          <Icon name="warning" className="text-body-sm shrink-0" />
                          <span>
                            {unresolvedCount} missing business detail
                            {unresolvedCount === 1 ? "" : "s"}
                          </span>
                        </div>
                      ) : null}

                      {page.status === "PUBLISHED" && page.hasUnpublishedChanges ? (
                        <p className="font-label text-label-sm text-light-primary">
                          Draft has unpublished changes
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                      <div className="font-body text-body-sm text-light-on-surface-variant">
                        Updated:{" "}
                        {page.lastUpdatedDate ? formatLegalDate(page.lastUpdatedDate) : "Not set"}
                        {page.updatedByName ? ` • ${page.updatedByName}` : ""}
                      </div>
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <Link
                          to="/admin/settings/legal-pages/$slug"
                          params={{ slug: page.slug }}
                          className="flex-1 text-center min-h-10 px-gutter-md py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm inline-flex items-center justify-center gap-1.5"
                        >
                          <Icon name="edit" className="text-body-sm" />
                          Edit {meta.label}
                        </Link>
                        {page.status === "PUBLISHED" ? (
                          <a
                            href={meta.publicPath}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`View live ${meta.label}`}
                            className="min-h-10 px-gutter-md py-2 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm text-light-on-surface hover:bg-light-surface-container inline-flex items-center justify-center"
                          >
                            <Icon name="open_in_new" className="text-body-sm" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>

            <LegalBusinessDetailsPanel
              businessDetails={overview.businessDetails}
              storeSettingsSuggestion={overview.storeSettingsSuggestion}
              onUpdated={() => {
                void loadOverview();
              }}
            />

            {overview.recentAuditLogs.length > 0 ? (
              <section className="rounded-xl bg-light-surface-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
                <div className="flex items-center gap-2">
                  <Icon name="history" className="text-title-lg text-light-primary" />
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Recent Legal Audit Activity
                  </h2>
                </div>
                <ul className="divide-y divide-light-outline-variant">
                  {overview.recentAuditLogs.map((log) => (
                    <li
                      key={log.id}
                      className="py-gutter-xs flex flex-wrap items-center justify-between gap-2 font-body text-body-sm"
                    >
                      <span>
                        <strong className="font-label text-label-sm mr-2">{log.action}</strong>
                        {log.summary}
                      </span>
                      <span className="text-light-on-surface-variant">
                        {log.actorName} • {formatLegalDate(log.createdAt.slice(0, 10))}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </>
        ) : null}
      </main>
    </AdminShell>
  );
}
