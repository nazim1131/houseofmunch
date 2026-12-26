import { Icon } from "@/components/common/Icon";
import {
  formatLegalDate,
  isSafeLegalUrl,
  sanitizeLegalHtml,
  type LegalLinkItem,
  type LegalListBlock,
  type LegalPageSnapshot,
  type LegalParagraphBlock,
  type LegalSubsection,
} from "@/lib/legal-content";

const RICH_TEXT_CLASSES =
  "font-body text-body-md text-light-on-surface-variant max-w-prose leading-relaxed " +
  "[&_p]:mb-3 [&_p:last-child]:mb-0 " +
  "[&_h3]:font-title [&_h3]:text-title-lg [&_h3]:text-light-on-surface [&_h3]:mt-4 [&_h3]:mb-2 " +
  "[&_h4]:font-title [&_h4]:text-title-md [&_h4]:text-light-on-surface [&_h4]:mt-3 [&_h4]:mb-1.5 " +
  "[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-2 [&_ul]:space-y-1.5 " +
  "[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-2 [&_ol]:space-y-1.5 " +
  "[&_strong]:font-bold [&_strong]:text-light-on-surface " +
  "[&_u]:underline [&_u]:underline-offset-2 " +
  "[&_a]:text-light-primary [&_a]:underline [&_a]:underline-offset-2 hover:[&_a]:opacity-80";

function SafeRichHtml({ html, className = "" }: { html: string; className?: string }) {
  const safe = sanitizeLegalHtml(html);
  if (!safe) return null;
  return (
    <div
      className={`${RICH_TEXT_CLASSES} ${className}`}
      // HTML is strictly allowlist-sanitized on both backend and frontend.
      dangerouslySetInnerHTML={{ __html: safe }}
    />
  );
}

function ListBlockView({ list }: { list: LegalListBlock }) {
  if (!list.items.length) return null;
  const ListTag = list.ordered ? "ol" : "ul";
  const listStyle = list.ordered ? "list-decimal" : "list-disc";

  return (
    <div className="flex flex-col gap-gutter-xs max-w-prose">
      {list.title ? (
        <p className="font-title text-title-md text-light-on-surface">{list.title}</p>
      ) : null}
      <ListTag
        className={`${listStyle} pl-6 space-y-1.5 font-body text-body-md text-light-on-surface-variant leading-relaxed`}
      >
        {list.items.map((item, idx) => {
          const safeItem = sanitizeLegalHtml(item);
          if (!safeItem) return null;
          return (
            <li
              key={`${list.id}-item-${idx}`}
              className="[&_a]:text-light-primary [&_a]:underline [&_strong]:font-bold [&_strong]:text-light-on-surface"
              dangerouslySetInnerHTML={{ __html: safeItem }}
            />
          );
        })}
      </ListTag>
    </div>
  );
}

function LinksBlockView({ links }: { links: LegalLinkItem[] }) {
  const validLinks = links.filter((l) => l.label.trim() && isSafeLegalUrl(l.url));
  if (!validLinks.length) return null;

  return (
    <ul className="flex flex-wrap gap-gutter-sm pt-1">
      {validLinks.map((link) => {
        const isExternal = link.url.startsWith("http://") || link.url.startsWith("https://");
        return (
          <li key={link.id}>
            <a
              href={link.url}
              {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-full bg-light-surface border border-light-outline-variant font-label text-label-sm text-light-primary hover:bg-light-surface-container transition-colors"
            >
              <Icon name="link" className="text-body-sm" />
              <span>{link.label}</span>
              {isExternal ? <Icon name="open_in_new" className="text-body-sm" /> : null}
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function ParagraphsView({
  paragraphs,
  highlight = false,
}: {
  paragraphs: LegalParagraphBlock[];
  highlight?: boolean;
}) {
  return (
    <div className="flex flex-col gap-gutter-sm">
      {paragraphs.map((paragraph) => (
        <SafeRichHtml
          key={paragraph.id}
          html={paragraph.html}
          className={highlight ? "text-light-on-secondary-container" : ""}
        />
      ))}
    </div>
  );
}

function SubsectionView({ subsection }: { subsection: LegalSubsection }) {
  return (
    <div className="pl-gutter-md border-l-2 border-light-outline-variant flex flex-col gap-gutter-sm mt-gutter-xs">
      <h3 className="font-title text-title-lg text-light-on-surface">{subsection.heading}</h3>
      <ParagraphsView paragraphs={subsection.paragraphs} />
      {(subsection.lists ?? []).map((list) => (
        <ListBlockView key={list.id} list={list} />
      ))}
      <LinksBlockView links={subsection.links ?? []} />
    </div>
  );
}

export function LegalDocumentRenderer({
  document,
  badgePrefix = "Last Updated",
}: {
  document: LegalPageSnapshot;
  badgePrefix?: string;
}) {
  const formattedDate = formatLegalDate(document.lastUpdatedDate);

  return (
    <div className="flex flex-col gap-gutter-lg">
      <div className="border-b border-light-outline-variant pb-gutter-md">
        {formattedDate ? (
          <span className="font-label text-label-sm text-light-primary">
            {badgePrefix}: {formattedDate}
          </span>
        ) : null}
        <h1 className="font-display text-display-md-mobile md:text-display-md text-light-on-surface mt-gutter-xs">
          {document.title}
        </h1>
        {document.subtitle?.trim() ? (
          <p className="font-body text-body-lg text-light-on-surface-variant mt-gutter-sm max-w-prose">
            {document.subtitle}
          </p>
        ) : null}
      </div>

      {document.sections.map((section) =>
        section.highlight ? (
          <section
            key={section.id}
            className="p-gutter-lg rounded-xl bg-light-secondary-container text-light-on-secondary-container flex flex-col gap-gutter-sm"
          >
            <h2 className="font-headline text-headline-md">{section.heading}</h2>
            <ParagraphsView paragraphs={section.paragraphs} highlight />
            {(section.lists ?? []).map((list) => (
              <ListBlockView key={list.id} list={list} />
            ))}
            <LinksBlockView links={section.links ?? []} />
            {(section.subsections ?? []).map((sub) => (
              <SubsectionView key={sub.id} subsection={sub} />
            ))}
          </section>
        ) : (
          <section key={section.id} className="flex flex-col gap-gutter-sm">
            <h2 className="font-headline text-headline-md text-light-on-surface">
              {section.heading}
            </h2>
            <ParagraphsView paragraphs={section.paragraphs} />
            {(section.lists ?? []).map((list) => (
              <ListBlockView key={list.id} list={list} />
            ))}
            <LinksBlockView links={section.links ?? []} />
            {(section.subsections ?? []).map((sub) => (
              <SubsectionView key={sub.id} subsection={sub} />
            ))}
          </section>
        ),
      )}
    </div>
  );
}
