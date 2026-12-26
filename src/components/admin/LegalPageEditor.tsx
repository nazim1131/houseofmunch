import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Icon } from "@/components/common/Icon";
import { LegalBusinessDetailsPanel } from "@/components/admin/LegalBusinessDetailsPanel";
import { LegalRichTextEditor } from "@/components/admin/LegalRichTextEditor";
import { OpsError } from "@/components/admin/OpsControls";
import { LegalDocumentRenderer } from "@/components/legal/LegalDocumentRenderer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  createLocalId,
  findUnresolvedPlaceholdersInSnapshot,
  formatLegalDate,
  isSafeLegalUrl,
  LEGAL_PAGE_META,
  resolvePlaceholdersInSnapshot,
  type AdminLegalPageDetail,
  type LegalBusinessDetails,
  type LegalLinkItem,
  type LegalListBlock,
  type LegalPageSlug,
  type LegalPageSnapshot,
  type LegalParagraphBlock,
  type LegalSection,
  type LegalSubsection,
} from "@/lib/legal-content";
import { legalPagesService } from "@/services/legal-pages-service";

function reorderArray<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (toIndex < 0 || toIndex >= list.length || fromIndex === toIndex) return [...list];
  const copy = [...list];
  const [moved] = copy.splice(fromIndex, 1);
  if (moved !== undefined) {
    copy.splice(toIndex, 0, moved);
  }
  return copy;
}

function ListsEditor({
  lists,
  onChange,
}: {
  lists: LegalListBlock[];
  onChange: (next: LegalListBlock[]) => void;
}) {
  if (lists.length === 0) return null;

  return (
    <div className="flex flex-col gap-gutter-sm">
      {lists.map((list, listIdx) => (
        <div
          key={list.id}
          className="rounded-lg border border-light-outline-variant bg-light-surface p-gutter-md flex flex-col gap-gutter-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm flex-1 min-w-48">
              <Icon
                name={list.ordered ? "format_list_numbered" : "format_list_bulleted"}
                className="text-body-md text-light-primary"
              />
              <input
                type="text"
                aria-label={`List ${listIdx + 1} optional heading`}
                placeholder="Optional list heading..."
                value={list.title ?? ""}
                onChange={(e) =>
                  onChange(
                    lists.map((l) => (l.id === list.id ? { ...l, title: e.target.value } : l)),
                  )
                }
                className="flex-1 rounded border border-light-outline-variant bg-light-surface-lowest px-gutter-sm py-1 font-body text-body-sm"
              />
            </div>
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() =>
                  onChange(lists.map((l) => (l.id === list.id ? { ...l, ordered: !l.ordered } : l)))
                }
                className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm hover:bg-light-surface-container"
              >
                {list.ordered ? "Numbered (1, 2, 3)" : "Bulleted (•)"}
              </button>
              <button
                type="button"
                aria-label={`Delete list ${listIdx + 1}`}
                onClick={() => onChange(lists.filter((l) => l.id !== list.id))}
                className="p-1.5 rounded-full text-error hover:bg-error/10"
              >
                <Icon name="delete" className="text-body-md" />
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            {list.items.map((item, itemIdx) => (
              <div key={`${list.id}-item-${itemIdx}`} className="flex items-center gap-gutter-xs">
                <span className="font-label text-label-sm text-light-on-surface-variant w-6 text-right shrink-0">
                  {list.ordered ? `${itemIdx + 1}.` : "•"}
                </span>
                <input
                  type="text"
                  aria-label={`List ${listIdx + 1} item ${itemIdx + 1}`}
                  value={item.replace(/<\/?p>/gi, "")}
                  onChange={(e) =>
                    onChange(
                      lists.map((l) =>
                        l.id === list.id
                          ? {
                              ...l,
                              items: l.items.map((it, idx) =>
                                idx === itemIdx ? e.target.value : it,
                              ),
                            }
                          : l,
                      ),
                    )
                  }
                  placeholder="List item text..."
                  className="flex-1 rounded border border-light-outline-variant bg-light-surface-lowest px-gutter-sm py-1.5 font-body text-body-sm"
                />
                <button
                  type="button"
                  aria-label={`Remove list item ${itemIdx + 1}`}
                  disabled={list.items.length <= 1}
                  onClick={() =>
                    onChange(
                      lists.map((l) =>
                        l.id === list.id
                          ? { ...l, items: l.items.filter((_, idx) => idx !== itemIdx) }
                          : l,
                      ),
                    )
                  }
                  className="p-1.5 rounded text-light-on-surface-variant hover:text-error disabled:opacity-30"
                >
                  <Icon name="close" className="text-body-sm" />
                </button>
              </div>
            ))}
          </div>

          <div>
            <button
              type="button"
              onClick={() =>
                onChange(
                  lists.map((l) => (l.id === list.id ? { ...l, items: [...l.items, ""] } : l)),
                )
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm hover:bg-light-surface-container"
            >
              <Icon name="add" className="text-body-sm" />
              Add List Item
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

function LinksEditor({
  links,
  onChange,
}: {
  links: LegalLinkItem[];
  onChange: (next: LegalLinkItem[]) => void;
}) {
  if (links.length === 0) return null;

  return (
    <div className="flex flex-col gap-gutter-xs">
      {links.map((link, idx) => {
        const urlInvalid = link.url.trim().length > 0 && !isSafeLegalUrl(link.url.trim());
        return (
          <div
            key={link.id}
            className="rounded-lg border border-light-outline-variant bg-light-surface p-gutter-sm flex flex-wrap items-center gap-gutter-sm"
          >
            <Icon name="link" className="text-body-md text-light-primary shrink-0" />
            <input
              type="text"
              aria-label={`Link ${idx + 1} label`}
              placeholder="Link label (e.g. Contact Support)"
              value={link.label}
              onChange={(e) =>
                onChange(
                  links.map((lk) => (lk.id === link.id ? { ...lk, label: e.target.value } : lk)),
                )
              }
              className="flex-1 min-w-36 rounded border border-light-outline-variant bg-light-surface-lowest px-gutter-sm py-1.5 font-body text-body-sm"
            />
            <input
              type="text"
              aria-label={`Link ${idx + 1} URL`}
              placeholder="https://... or /contact or mailto:..."
              value={link.url}
              onChange={(e) =>
                onChange(
                  links.map((lk) => (lk.id === link.id ? { ...lk, url: e.target.value } : lk)),
                )
              }
              className={`flex-1 min-w-44 rounded border px-gutter-sm py-1.5 font-body text-body-sm ${
                urlInvalid
                  ? "border-error bg-light-primary-container/25"
                  : "border-light-outline-variant bg-light-surface-lowest"
              }`}
            />
            <button
              type="button"
              aria-label={`Remove link ${idx + 1}`}
              onClick={() => onChange(links.filter((lk) => lk.id !== link.id))}
              className="p-1.5 rounded text-light-on-surface-variant hover:text-error"
            >
              <Icon name="delete" className="text-body-sm" />
            </button>
            {urlInvalid ? (
              <p role="alert" className="w-full font-body text-body-sm text-error">
                Unsafe or invalid URL. Use https://, http://, /, mailto:, or tel:.
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function SubsectionCard({
  subsection,
  index,
  total,
  onChange,
  onMove,
  onDelete,
}: {
  subsection: LegalSubsection;
  index: number;
  total: number;
  onChange: (next: LegalSubsection) => void;
  onMove: (delta: number) => void;
  onDelete: () => void;
}) {
  return (
    <div className="rounded-lg border border-light-outline-variant bg-light-surface-lowest p-gutter-md flex flex-col gap-gutter-sm ml-gutter-md border-l-4 border-l-primary-yellow">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <span className="font-label text-label-sm text-light-on-surface-variant">
          Subsection {index + 1}
        </span>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            aria-label={`Move subsection ${index + 1} up`}
            disabled={index === 0}
            onClick={() => onMove(-1)}
            className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-30"
          >
            <Icon name="arrow_upward" className="text-body-sm" />
          </button>
          <button
            type="button"
            aria-label={`Move subsection ${index + 1} down`}
            disabled={index === total - 1}
            onClick={() => onMove(1)}
            className="p-1.5 rounded border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-30"
          >
            <Icon name="arrow_downward" className="text-body-sm" />
          </button>
          <button
            type="button"
            aria-label={`Delete subsection ${index + 1}`}
            onClick={onDelete}
            className="p-1.5 rounded text-error hover:bg-error/10"
          >
            <Icon name="delete" className="text-body-sm" />
          </button>
        </div>
      </div>

      <label className="flex flex-col gap-1">
        <span className="font-label text-label-sm">Subsection Heading</span>
        <input
          type="text"
          value={subsection.heading}
          placeholder="e.g. A. Essential Session Cookies"
          onChange={(e) => onChange({ ...subsection, heading: e.target.value })}
          className="min-h-10 rounded-md border border-light-outline-variant px-gutter-md py-1.5 font-body text-body-md"
        />
      </label>

      {subsection.paragraphs.map((p, pIdx) => (
        <div key={p.id} className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <span className="font-label text-label-sm text-light-on-surface-variant">
              Subsection Paragraph {pIdx + 1}
            </span>
            <button
              type="button"
              aria-label={`Delete subsection paragraph ${pIdx + 1}`}
              onClick={() =>
                onChange({
                  ...subsection,
                  paragraphs: subsection.paragraphs.filter((item) => item.id !== p.id),
                })
              }
              className="text-error font-label text-label-sm hover:underline"
            >
              Remove paragraph
            </button>
          </div>
          <LegalRichTextEditor
            label={`Subsection ${index + 1} Paragraph ${pIdx + 1}`}
            value={p.html}
            minHeightClass="min-h-20"
            onChange={(html) =>
              onChange({
                ...subsection,
                paragraphs: subsection.paragraphs.map((item) =>
                  item.id === p.id ? { ...item, html } : item,
                ),
              })
            }
          />
        </div>
      ))}

      <ListsEditor
        lists={subsection.lists}
        onChange={(lists) => onChange({ ...subsection, lists })}
      />
      <LinksEditor
        links={subsection.links}
        onChange={(links) => onChange({ ...subsection, links })}
      />

      <div className="flex flex-wrap gap-gutter-xs pt-1">
        <button
          type="button"
          onClick={() =>
            onChange({
              ...subsection,
              paragraphs: [
                ...subsection.paragraphs,
                { id: createLocalId("subp"), html: "<p></p>" },
              ],
            })
          }
          className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container"
        >
          + Add Paragraph
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...subsection,
              lists: [
                ...subsection.lists,
                { id: createLocalId("sublist"), ordered: false, items: [""] },
              ],
            })
          }
          className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container"
        >
          + Add Bullet List
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...subsection,
              lists: [
                ...subsection.lists,
                { id: createLocalId("sublist"), ordered: true, items: [""] },
              ],
            })
          }
          className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container"
        >
          + Add Numbered List
        </button>
        <button
          type="button"
          onClick={() =>
            onChange({
              ...subsection,
              links: [...subsection.links, { id: createLocalId("sublink"), label: "", url: "" }],
            })
          }
          className="px-2.5 py-1 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container"
        >
          + Add Link
        </button>
      </div>
    </div>
  );
}

export function LegalPageEditor({ slug }: { slug: LegalPageSlug }) {
  const [record, setRecord] = useState<AdminLegalPageDetail | null>(null);
  const [draft, setDraft] = useState<LegalPageSnapshot | null>(null);
  const [businessDetails, setBusinessDetails] = useState<LegalBusinessDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [unpublishing, setUnpublishing] = useState(false);
  const [error, setError] = useState("");
  const [dirty, setDirty] = useState(false);

  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [businessPanelOpen, setBusinessPanelOpen] = useState(false);
  const [sectionToDelete, setSectionToDelete] = useState<LegalSection | null>(null);
  const [publishConfirmOpen, setPublishConfirmOpen] = useState(false);
  const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false);

  const loadPage = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await legalPagesService.getAdminPage(slug);
      setRecord(data);
      setDraft(structuredClone(data.draft));
      setBusinessDetails(data.businessDetails);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load legal page.");
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void loadPage();
  }, [loadPage]);

  const liveUnresolvedPlaceholders = useMemo(() => {
    if (!draft) return [];
    return findUnresolvedPlaceholdersInSnapshot(draft, businessDetails);
  }, [draft, businessDetails]);

  const missingPlaceholderKeys = useMemo(
    () => Array.from(new Set(liveUnresolvedPlaceholders.map((p) => p.key))),
    [liveUnresolvedPlaceholders],
  );

  const resolvedPreviewSnapshot = useMemo(() => {
    if (!draft) return null;
    return resolvePlaceholdersInSnapshot(draft, businessDetails);
  }, [draft, businessDetails]);

  function updateDraft(updater: (prev: LegalPageSnapshot) => LegalPageSnapshot) {
    setDraft((prev) => {
      if (!prev) return prev;
      setDirty(true);
      return updater(prev);
    });
  }

  function updateSection(sectionId: string, updater: (sec: LegalSection) => LegalSection) {
    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? updater(s) : s)),
    }));
  }

  function addSection() {
    updateDraft((prev) => {
      const nextIndex = prev.sections.length;
      const newSection: LegalSection = {
        id: createLocalId("sec"),
        heading: `${nextIndex + 1}. New Section`,
        order: nextIndex,
        paragraphs: [{ id: createLocalId("p"), html: "<p></p>" }],
        lists: [],
        links: [],
        subsections: [],
      };
      return { ...prev, sections: [...prev.sections, newSection] };
    });
  }

  function moveSection(index: number, delta: number) {
    updateDraft((prev) => {
      const reordered = reorderArray(prev.sections, index, index + delta).map((s, idx) => ({
        ...s,
        order: idx,
      }));
      return { ...prev, sections: reordered };
    });
  }

  function dropSection(targetIndex: number) {
    if (dragIndex === null || dragIndex === targetIndex) {
      setDragIndex(null);
      return;
    }
    updateDraft((prev) => {
      const reordered = reorderArray(prev.sections, dragIndex, targetIndex).map((s, idx) => ({
        ...s,
        order: idx,
      }));
      return { ...prev, sections: reordered };
    });
    setDragIndex(null);
  }

  function validateBeforeSave(snapshot: LegalPageSnapshot): string | null {
    if (snapshot.title.trim().length < 2) {
      return "Page title must be at least 2 characters.";
    }
    if (!snapshot.lastUpdatedDate.trim()) {
      return "Last updated date is required.";
    }
    for (const sec of snapshot.sections) {
      if (!sec.heading.trim()) {
        return "Every section must have a heading.";
      }
      for (const link of sec.links ?? []) {
        if (!link.label.trim() || !isSafeLegalUrl(link.url.trim())) {
          return `Invalid link in section "${sec.heading}". Enter a label and safe URL.`;
        }
      }
      for (const sub of sec.subsections ?? []) {
        if (!sub.heading.trim()) {
          return `Every subsection in "${sec.heading}" must have a heading.`;
        }
        for (const link of sub.links ?? []) {
          if (!link.label.trim() || !isSafeLegalUrl(link.url.trim())) {
            return `Invalid link in subsection "${sub.heading}". Enter a label and safe URL.`;
          }
        }
      }
    }
    return null;
  }

  async function handleSaveDraft(): Promise<AdminLegalPageDetail | null> {
    if (!draft || saving) return null;
    const validationError = validateBeforeSave(draft);
    if (validationError) {
      setError(validationError);
      return null;
    }
    setError("");
    setSaving(true);
    try {
      const saved = await legalPagesService.saveDraft(slug, {
        title: draft.title.trim(),
        subtitle: draft.subtitle.trim(),
        lastUpdatedDate: draft.lastUpdatedDate.trim(),
        sections: draft.sections.map((s, idx) => ({ ...s, order: idx })),
      });
      setRecord(saved);
      setDraft(structuredClone(saved.draft));
      setBusinessDetails(saved.businessDetails);
      setDirty(false);
      toast.success("Draft saved. Live published page was not changed.");
      return saved;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save draft.");
      return null;
    } finally {
      setSaving(false);
    }
  }

  async function confirmDeleteSection() {
    if (!sectionToDelete || !draft) return;
    const target = sectionToDelete;
    setSectionToDelete(null);

    const existsInSaved = record?.draft.sections.some((s) => s.id === target.id);
    if (!dirty && existsInSaved) {
      setSaving(true);
      try {
        const updated = await legalPagesService.deleteSection(slug, target.id);
        setRecord(updated);
        setDraft(structuredClone(updated.draft));
        setDirty(false);
        toast.success(`Section "${target.heading}" deleted from draft.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not delete section.");
      } finally {
        setSaving(false);
      }
      return;
    }

    updateDraft((prev) => ({
      ...prev,
      sections: prev.sections
        .filter((s) => s.id !== target.id)
        .map((s, idx) => ({ ...s, order: idx })),
    }));
    toast.success(`Section "${target.heading}" removed from draft. Save Draft to persist.`);
  }

  async function handlePublishRequest() {
    if (!draft) return;
    const validationError = validateBeforeSave(draft);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (draft.sections.length === 0) {
      setError("Add at least one section before publishing.");
      return;
    }
    if (liveUnresolvedPlaceholders.length > 0) {
      setError(
        `Cannot publish with unresolved placeholders (${missingPlaceholderKeys.join(", ")}). Configure Business Details or edit the text first.`,
      );
      setBusinessPanelOpen(true);
      return;
    }
    setPublishConfirmOpen(true);
  }

  async function confirmPublish() {
    setPublishConfirmOpen(false);
    if (!draft || publishing) return;
    setError("");
    setPublishing(true);
    try {
      if (dirty) {
        const saved = await legalPagesService.saveDraft(slug, {
          title: draft.title.trim(),
          subtitle: draft.subtitle.trim(),
          lastUpdatedDate: draft.lastUpdatedDate.trim(),
          sections: draft.sections.map((s, idx) => ({ ...s, order: idx })),
        });
        setRecord(saved);
        setDraft(structuredClone(saved.draft));
        setDirty(false);
      }
      const published = await legalPagesService.publishPage(slug);
      setRecord(published);
      setDraft(structuredClone(published.draft));
      setBusinessDetails(published.businessDetails);
      setDirty(false);
      toast.success(`${published.title} is now published and live on the website.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not publish legal page.");
    } finally {
      setPublishing(false);
    }
  }

  async function confirmUnpublish() {
    setUnpublishConfirmOpen(false);
    if (unpublishing) return;
    setError("");
    setUnpublishing(true);
    try {
      const unpublished = await legalPagesService.unpublishPage(slug);
      setRecord(unpublished);
      setDraft(structuredClone(unpublished.draft));
      toast.success(`${unpublished.title} unpublished. Public visitors now see the fallback.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not unpublish legal page.");
    } finally {
      setUnpublishing(false);
    }
  }

  const meta = LEGAL_PAGE_META[slug];

  return (
    <div className="flex flex-col">
      <header className="bg-light-surface-lowest border-b border-light-outline-variant px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md sticky top-0 z-20">
        <div className="flex flex-col gap-1">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant"
          >
            <Link to="/admin/settings" className="hover:text-light-primary">
              Settings
            </Link>
            <Icon name="chevron_right" className="text-body-sm" />
            <Link to="/admin/settings/legal-pages" className="hover:text-light-primary">
              Legal Pages
            </Link>
            <Icon name="chevron_right" className="text-body-sm" />
            <span className="text-light-on-surface">{meta.label}</span>
          </nav>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <h1 className="font-headline text-headline-md text-light-on-surface">
              {draft?.title || meta.label}
            </h1>
            {record ? (
              <span
                className={`px-gutter-md py-0.5 rounded-full font-label text-label-sm ${
                  record.status === "PUBLISHED"
                    ? "bg-success text-on-success"
                    : "bg-light-secondary-container text-light-on-secondary-container"
                }`}
              >
                {record.status === "PUBLISHED" ? "Published" : "Draft Only"}
              </span>
            ) : null}
            {dirty ? (
              <span className="px-gutter-sm py-0.5 rounded-full bg-primary-yellow/30 text-light-on-secondary font-label text-label-sm">
                Unsaved edits
              </span>
            ) : record?.status === "PUBLISHED" && record.hasUnpublishedChanges ? (
              <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm">
                Unpublished draft changes
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <button
            type="button"
            disabled={loading || !draft}
            onClick={() => setPreviewOpen(true)}
            className="min-h-10 px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1.5"
          >
            <Icon name="visibility" className="text-body-md" />
            Preview
          </button>
          <button
            type="button"
            disabled={loading || saving || !draft}
            onClick={() => void handleSaveDraft()}
            className="min-h-10 px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Icon name="save" className="text-body-md" />
            {saving ? "Saving..." : "Save Draft"}
          </button>
          {record?.status === "PUBLISHED" ? (
            <button
              type="button"
              disabled={loading || unpublishing}
              onClick={() => setUnpublishConfirmOpen(true)}
              className="min-h-10 px-gutter-md py-1.5 rounded-full border border-error text-error font-label text-label-sm hover:bg-error/10 inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {unpublishing ? "Unpublishing..." : "Unpublish"}
            </button>
          ) : null}
          <button
            type="button"
            disabled={loading || publishing || !draft}
            onClick={() => void handlePublishRequest()}
            className="min-h-10 px-gutter-lg py-1.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Icon name="publish" className="text-body-md" />
            {publishing ? "Publishing..." : "Publish"}
          </button>
        </div>
      </header>

      <main className="p-gutter-lg max-w-5xl flex flex-col gap-gutter-lg">
        {/* Switcher between the 3 legal pages */}
        <nav aria-label="Switch legal page" className="flex flex-wrap items-center gap-gutter-sm">
          {(["privacy-policy", "terms", "refund-policy"] as const).map((itemSlug) => (
            <Link
              key={itemSlug}
              to="/admin/settings/legal-pages/$slug"
              params={{ slug: itemSlug }}
              className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm ${
                itemSlug === slug
                  ? "bg-primary-red text-light-on-primary"
                  : "bg-light-surface-lowest border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              {LEGAL_PAGE_META[itemSlug].label}
            </Link>
          ))}
          {record?.status === "PUBLISHED" ? (
            <a
              href={meta.publicPath}
              target="_blank"
              rel="noopener noreferrer"
              className="ml-auto inline-flex items-center gap-1 font-label text-label-sm text-light-primary hover:underline"
            >
              View Live Page
              <Icon name="open_in_new" className="text-body-sm" />
            </a>
          ) : null}
        </nav>

        {loading ? (
          <p role="status" className="font-body text-body-md text-light-on-surface-variant">
            Loading legal page editor...
          </p>
        ) : null}

        <OpsError message={error} />

        {/* Unresolved placeholder warning banner */}
        {!loading && liveUnresolvedPlaceholders.length > 0 ? (
          <div
            role="alert"
            className="rounded-xl border border-warning bg-light-secondary-container text-light-on-secondary-container p-gutter-md flex flex-col gap-gutter-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-2 font-title text-title-md">
                <Icon name="warning" className="text-title-lg" />
                <span>
                  {missingPlaceholderKeys.length} unresolved business placeholder
                  {missingPlaceholderKeys.length === 1 ? "" : "s"} must be filled before publishing
                </span>
              </div>
              <button
                type="button"
                onClick={() => setBusinessPanelOpen((open) => !open)}
                className="px-gutter-md py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm"
              >
                {businessPanelOpen ? "Hide Business Details" : "Configure Business Details"}
              </button>
            </div>
            <ul className="list-disc pl-6 font-body text-body-sm space-y-1">
              {liveUnresolvedPlaceholders.map((ref) => (
                <li key={`${ref.key}-${ref.location}`}>
                  <strong>{ref.label}</strong> (<code className="font-mono">{ref.token}</code>) in{" "}
                  <em>{ref.location}</em>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {businessPanelOpen && businessDetails ? (
          <LegalBusinessDetailsPanel
            businessDetails={businessDetails}
            storeSettingsSuggestion={record?.storeSettingsSuggestion}
            highlightedKeys={missingPlaceholderKeys}
            onUpdated={(next) => {
              setBusinessDetails(next);
              setRecord((prev) => (prev ? { ...prev, businessDetails: next } : prev));
            }}
          />
        ) : null}

        {draft ? (
          <>
            {/* Page-Level Fields */}
            <section className="rounded-xl bg-light-surface-lowest border border-light-outline-variant p-gutter-lg grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                  Page-Level Details
                </h2>
                <button
                  type="button"
                  onClick={() => setBusinessPanelOpen((open) => !open)}
                  className="font-label text-label-sm text-light-primary hover:underline"
                >
                  {businessPanelOpen
                    ? "Hide Reusable Business Info"
                    : "Manage Reusable Business Info"}
                </button>
              </div>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Page Title</span>
                <input
                  type="text"
                  aria-label="Page Title"
                  value={draft.title}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, title: e.target.value }))}
                  className="min-h-11 rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm">Last Updated Date</span>
                <input
                  type="date"
                  aria-label="Last Updated Date"
                  value={draft.lastUpdatedDate}
                  onChange={(e) =>
                    updateDraft((prev) => ({ ...prev, lastUpdatedDate: e.target.value }))
                  }
                  className="min-h-11 rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs md:col-span-2">
                <span className="font-label text-label-sm">
                  Subtitle / Introductory Description (Optional)
                </span>
                <textarea
                  rows={2}
                  aria-label="Subtitle or Introduction"
                  placeholder="Optional concise summary displayed beneath the page heading..."
                  value={draft.subtitle}
                  onChange={(e) => updateDraft((prev) => ({ ...prev, subtitle: e.target.value }))}
                  className="rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-body text-body-md"
                />
              </label>
            </section>

            {/* Section-Level Management */}
            <section className="flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Sections ({draft.sections.length})
                  </h2>
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Drag sections or use Up/Down controls to reorder. Each section supports
                    rich-text paragraphs, lists, links, and nested subsections.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addSection}
                  className="min-h-10 px-gutter-lg py-1.5 rounded-full bg-primary-yellow text-light-on-secondary font-label text-label-sm inline-flex items-center gap-1.5"
                >
                  <Icon name="add" className="text-body-md" />
                  Add Section
                </button>
              </div>

              {draft.sections.length === 0 ? (
                <div className="rounded-xl bg-light-surface-lowest border border-dashed border-light-outline-variant p-gutter-xl text-center flex flex-col items-center gap-gutter-sm">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    No sections in this document yet.
                  </p>
                  <button
                    type="button"
                    onClick={addSection}
                    className="px-gutter-lg py-2 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
                  >
                    + Add First Section
                  </button>
                </div>
              ) : null}

              {draft.sections.map((section, idx) => (
                <div
                  key={section.id}
                  draggable
                  onDragStart={() => setDragIndex(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => dropSection(idx)}
                  onDragEnd={() => setDragIndex(null)}
                  className={`rounded-xl bg-light-surface-lowest border p-gutter-lg flex flex-col gap-gutter-md transition-colors ${
                    dragIndex === idx
                      ? "border-primary-red ring-2 ring-primary-red/20"
                      : "border-light-outline-variant"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm pb-gutter-sm border-b border-light-outline-variant">
                    <div className="flex items-center gap-gutter-sm">
                      <span
                        title="Drag to reorder section"
                        className="cursor-grab text-light-on-surface-variant"
                      >
                        <Icon name="drag_indicator" className="text-title-lg" />
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-light-surface font-label text-label-sm text-light-on-surface">
                        Section {idx + 1}
                      </span>
                      <label className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface-variant cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(section.highlight)}
                          onChange={(e) =>
                            updateSection(section.id, (s) => ({
                              ...s,
                              highlight: e.target.checked,
                            }))
                          }
                        />
                        Highlight callout
                      </label>
                    </div>

                    <div className="flex items-center gap-gutter-xs">
                      <button
                        type="button"
                        aria-label={`Move section ${idx + 1} up`}
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="p-2 rounded-lg border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-30"
                      >
                        <Icon name="arrow_upward" className="text-body-sm" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Move section ${idx + 1} down`}
                        disabled={idx === draft.sections.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="p-2 rounded-lg border border-light-outline-variant hover:bg-light-surface-container disabled:opacity-30"
                      >
                        <Icon name="arrow_downward" className="text-body-sm" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete section ${section.heading || idx + 1}`}
                        onClick={() => setSectionToDelete(section)}
                        className="px-gutter-sm py-1.5 rounded-lg border border-error/40 text-error font-label text-label-sm hover:bg-error/10 inline-flex items-center gap-1"
                      >
                        <Icon name="delete" className="text-body-sm" />
                        Delete Section
                      </button>
                    </div>
                  </div>

                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm">Section Heading</span>
                    <input
                      type="text"
                      aria-label={`Section ${idx + 1} Heading`}
                      value={section.heading}
                      onChange={(e) =>
                        updateSection(section.id, (s) => ({ ...s, heading: e.target.value }))
                      }
                      className="min-h-11 rounded-md border border-light-outline-variant px-gutter-md py-gutter-sm font-title text-title-md"
                    />
                  </label>

                  {/* Paragraphs inside section */}
                  <div className="flex flex-col gap-gutter-sm">
                    {section.paragraphs.map((paragraph, pIdx) => (
                      <div key={paragraph.id} className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-sm text-light-on-surface-variant">
                            Paragraph {pIdx + 1}
                          </span>
                          <div className="flex items-center gap-gutter-xs">
                            <button
                              type="button"
                              aria-label={`Move section ${idx + 1} paragraph ${pIdx + 1} up`}
                              disabled={pIdx === 0}
                              onClick={() =>
                                updateSection(section.id, (s) => ({
                                  ...s,
                                  paragraphs: reorderArray(s.paragraphs, pIdx, pIdx - 1),
                                }))
                              }
                              className="p-1 rounded border border-light-outline-variant disabled:opacity-30"
                            >
                              <Icon name="arrow_upward" className="text-body-sm" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Move section ${idx + 1} paragraph ${pIdx + 1} down`}
                              disabled={pIdx === section.paragraphs.length - 1}
                              onClick={() =>
                                updateSection(section.id, (s) => ({
                                  ...s,
                                  paragraphs: reorderArray(s.paragraphs, pIdx, pIdx + 1),
                                }))
                              }
                              className="p-1 rounded border border-light-outline-variant disabled:opacity-30"
                            >
                              <Icon name="arrow_downward" className="text-body-sm" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete section ${idx + 1} paragraph ${pIdx + 1}`}
                              onClick={() =>
                                updateSection(section.id, (s) => ({
                                  ...s,
                                  paragraphs: s.paragraphs.filter(
                                    (item) => item.id !== paragraph.id,
                                  ),
                                }))
                              }
                              className="px-2 py-0.5 rounded text-error font-label text-label-sm hover:bg-error/10"
                            >
                              Delete Paragraph
                            </button>
                          </div>
                        </div>
                        <LegalRichTextEditor
                          label={`Section ${idx + 1} Paragraph ${pIdx + 1}`}
                          value={paragraph.html}
                          onChange={(html) =>
                            updateSection(section.id, (s) => ({
                              ...s,
                              paragraphs: s.paragraphs.map((item) =>
                                item.id === paragraph.id ? { ...item, html } : item,
                              ),
                            }))
                          }
                        />
                      </div>
                    ))}
                  </div>

                  {/* Structured lists */}
                  <ListsEditor
                    lists={section.lists}
                    onChange={(lists) => updateSection(section.id, (s) => ({ ...s, lists }))}
                  />

                  {/* Structured links */}
                  <LinksEditor
                    links={section.links}
                    onChange={(links) => updateSection(section.id, (s) => ({ ...s, links }))}
                  />

                  {/* Nested subsections */}
                  {section.subsections.length > 0 ? (
                    <div className="flex flex-col gap-gutter-sm pt-1">
                      {section.subsections.map((sub, subIdx) => (
                        <SubsectionCard
                          key={sub.id}
                          subsection={sub}
                          index={subIdx}
                          total={section.subsections.length}
                          onChange={(nextSub) =>
                            updateSection(section.id, (s) => ({
                              ...s,
                              subsections: s.subsections.map((item) =>
                                item.id === sub.id ? nextSub : item,
                              ),
                            }))
                          }
                          onMove={(delta) =>
                            updateSection(section.id, (s) => ({
                              ...s,
                              subsections: reorderArray(s.subsections, subIdx, subIdx + delta).map(
                                (item, orderIdx) => ({ ...item, order: orderIdx }),
                              ),
                            }))
                          }
                          onDelete={() =>
                            updateSection(section.id, (s) => ({
                              ...s,
                              subsections: s.subsections
                                .filter((item) => item.id !== sub.id)
                                .map((item, orderIdx) => ({ ...item, order: orderIdx })),
                            }))
                          }
                        />
                      ))}
                    </div>
                  ) : null}

                  {/* Section add-block controls */}
                  <div className="flex flex-wrap items-center gap-gutter-xs pt-gutter-xs border-t border-light-outline-variant">
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(section.id, (s) => ({
                          ...s,
                          paragraphs: [
                            ...s.paragraphs,
                            { id: createLocalId("p"), html: "<p></p>" } as LegalParagraphBlock,
                          ],
                        }))
                      }
                      className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container inline-flex items-center gap-1"
                    >
                      <Icon name="add" className="text-body-sm" />
                      Add Paragraph
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(section.id, (s) => ({
                          ...s,
                          lists: [
                            ...s.lists,
                            { id: createLocalId("list"), ordered: false, items: [""] },
                          ],
                        }))
                      }
                      className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container inline-flex items-center gap-1"
                    >
                      <Icon name="format_list_bulleted" className="text-body-sm" />
                      Add Bullet List
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(section.id, (s) => ({
                          ...s,
                          lists: [
                            ...s.lists,
                            { id: createLocalId("list"), ordered: true, items: [""] },
                          ],
                        }))
                      }
                      className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container inline-flex items-center gap-1"
                    >
                      <Icon name="format_list_numbered" className="text-body-sm" />
                      Add Numbered List
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(section.id, (s) => ({
                          ...s,
                          links: [...s.links, { id: createLocalId("link"), label: "", url: "" }],
                        }))
                      }
                      className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container inline-flex items-center gap-1"
                    >
                      <Icon name="link" className="text-body-sm" />
                      Add Link
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSection(section.id, (s) => ({
                          ...s,
                          subsections: [
                            ...s.subsections,
                            {
                              id: createLocalId("sub"),
                              heading: `${idx + 1}.${s.subsections.length + 1} Subsection`,
                              order: s.subsections.length,
                              paragraphs: [{ id: createLocalId("subp"), html: "<p></p>" }],
                              lists: [],
                              links: [],
                            },
                          ],
                        }))
                      }
                      className="px-gutter-md py-1.5 rounded-full border border-light-outline-variant bg-light-surface font-label text-label-sm hover:bg-light-surface-container inline-flex items-center gap-1"
                    >
                      <Icon name="add" className="text-body-sm" />
                      Add Subsection
                    </button>
                  </div>
                </div>
              ))}
            </section>
          </>
        ) : null}

        {/* Audit History */}
        {record && record.auditLogs.length > 0 ? (
          <section className="rounded-xl bg-light-surface-lowest border border-light-outline-variant p-gutter-lg flex flex-col gap-gutter-sm">
            <div className="flex items-center gap-2">
              <Icon name="history" className="text-title-lg text-light-primary" />
              <h2 className="font-headline text-headline-md text-light-on-surface">
                Change &amp; Publish Audit Log
              </h2>
            </div>
            <ul className="divide-y divide-light-outline-variant">
              {record.auditLogs.map((log) => (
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
      </main>

      {/* Preview Dialog */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="bg-light-surface text-light-on-surface rounded-2xl border border-light-outline-variant p-gutter-lg max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogTitle className="font-headline text-headline-md">
            Public Storefront Preview — {draft?.title}
          </DialogTitle>
          <DialogDescription className="font-body text-body-sm text-light-on-surface-variant">
            Previewing how this draft will render on {meta.publicPath} with configured business
            details applied.
          </DialogDescription>
          {liveUnresolvedPlaceholders.length > 0 ? (
            <div
              role="note"
              className="rounded-xl bg-light-secondary-container text-light-on-secondary-container p-gutter-sm font-body text-body-sm"
            >
              Unresolved placeholders highlighted before publishing:{" "}
              {missingPlaceholderKeys.join(", ")}
            </div>
          ) : null}
          <div className="rounded-2xl bg-light-surface-lowest p-gutter-xl shadow-sm">
            {resolvedPreviewSnapshot ? (
              <LegalDocumentRenderer document={resolvedPreviewSnapshot} />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Section Confirmation Dialog */}
      <AlertDialog
        open={Boolean(sectionToDelete)}
        onOpenChange={(open) => {
          if (!open) setSectionToDelete(null);
        }}
      >
        <AlertDialogContent className="bg-light-surface-lowest text-light-on-surface border border-light-outline-variant">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete section?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete{" "}
              <strong>{sectionToDelete?.heading || "this section"}</strong> from the draft? This
              removes all paragraphs, lists, links, and subsections inside it. Your live published
              page remains unchanged until you publish.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmDeleteSection()}
              className="bg-error text-on-error hover:bg-error/90"
            >
              Delete Section
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Publish Confirmation Dialog */}
      <AlertDialog open={publishConfirmOpen} onOpenChange={setPublishConfirmOpen}>
        <AlertDialogContent className="bg-light-surface-lowest text-light-on-surface border border-light-outline-variant">
          <AlertDialogHeader>
            <AlertDialogTitle>Publish {draft?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Publishing makes your current draft live immediately at{" "}
              <code className="font-mono">{meta.publicPath}</code> for all House of Munch customers
              without requiring a frontend deployment.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmPublish()}
              className="bg-primary-red text-light-on-primary hover:bg-primary-red/90"
            >
              Confirm &amp; Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unpublish Confirmation Dialog */}
      <AlertDialog open={unpublishConfirmOpen} onOpenChange={setUnpublishConfirmOpen}>
        <AlertDialogContent className="bg-light-surface-lowest text-light-on-surface border border-light-outline-variant">
          <AlertDialogHeader>
            <AlertDialogTitle>Unpublish {draft?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Unpublishing removes this page from the public website ({meta.publicPath}) and shows
              customers a controlled unavailable notice. Your draft content remains safely saved for
              future edits.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void confirmUnpublish()}
              className="bg-error text-on-error hover:bg-error/90"
            >
              Unpublish Page
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
