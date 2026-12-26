import { createFileRoute, Link } from "@tanstack/react-router";
import { AdminShell } from "@/components/layout/AdminShell";
import { LegalPageEditor } from "@/components/admin/LegalPageEditor";
import { LEGAL_PAGE_META, type LegalPageSlug } from "@/lib/legal-content";
import { privateHead } from "@/lib/seo";

const VALID_SLUGS = new Set<LegalPageSlug>(["privacy-policy", "terms", "refund-policy"]);

export const Route = createFileRoute("/admin/settings_/legal-pages_/$slug")({
  head: ({ params }) => {
    const slug = params.slug as LegalPageSlug;
    const label = VALID_SLUGS.has(slug) ? LEGAL_PAGE_META[slug].label : "Legal Page";
    return privateHead(
      `Admin — Edit ${label} | House of Munch`,
      `Edit and publish ${label} content.`,
    );
  },
  component: AdminLegalPageEditorRoute,
});

function AdminLegalPageEditorRoute() {
  const { slug } = Route.useParams();
  const normalized = slug as LegalPageSlug;

  if (!VALID_SLUGS.has(normalized)) {
    return (
      <AdminShell active="legalPages" page="legalPages">
        <main className="p-gutter-lg max-w-3xl flex flex-col gap-gutter-md">
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Legal page not found
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Unknown legal page slug "{slug}". Choose one of the managed legal documents below.
          </p>
          <div>
            <Link
              to="/admin/settings/legal-pages"
              className="inline-flex items-center px-gutter-lg py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Back to Legal Pages
            </Link>
          </div>
        </main>
      </AdminShell>
    );
  }

  return (
    <AdminShell active="legalPages" page="legalPages">
      <LegalPageEditor slug={normalized} />
    </AdminShell>
  );
}
