import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/common/Icon";
import {
  isSafeLegalUrl,
  LEGAL_PLACEHOLDER_DEFINITIONS,
  sanitizeLegalHtml,
} from "@/lib/legal-content";

interface LegalRichTextEditorProps {
  value: string;
  onChange: (sanitizedHtml: string) => void;
  label?: string;
  placeholder?: string;
  minHeightClass?: string;
}

/**
 * Safe rich-text editor supporting Bold, Italic, Underline, Headings (H3), Paragraphs,
 * Ordered Lists, Unordered Lists, Links (URL-validated), and Business Placeholder insertion.
 * Always sanitizes HTML before committing changes.
 */
export function LegalRichTextEditor({
  value,
  onChange,
  label = "Rich text content",
  placeholder = "Write paragraph content...",
  minHeightClass = "min-h-28",
}: LegalRichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const editorId = useId();
  const [linkModalOpen, setLinkModalOpen] = useState(false);
  const [linkText, setLinkText] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [linkError, setLinkError] = useState("");
  const [selectedPlaceholder, setSelectedPlaceholder] = useState("");
  const savedRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const safe = sanitizeLegalHtml(value);
    if (el.innerHTML !== safe) {
      el.innerHTML = safe;
    }
  }, [value]);

  function commitEditorHtml() {
    const el = editorRef.current;
    if (!el) return;
    const sanitized = sanitizeLegalHtml(el.innerHTML);
    if (el.innerHTML !== sanitized) {
      el.innerHTML = sanitized;
    }
    onChange(sanitized);
  }

  function execCommandSafe(command: string, commandValue?: string) {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    try {
      if (typeof document.execCommand === "function") {
        document.execCommand(command, false, commandValue);
      }
    } catch {
      // Fallback handled below if execCommand is unavailable in headless environments
    }
    commitEditorHtml();
  }

  function saveSelection() {
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0) {
      savedRangeRef.current = sel.getRangeAt(0).cloneRange();
    } else {
      savedRangeRef.current = null;
    }
  }

  function restoreSelection() {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection?.();
    if (sel && savedRangeRef.current) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }

  function openLinkPrompt() {
    saveSelection();
    const sel = window.getSelection?.();
    setLinkText(sel?.toString() ?? "");
    setLinkUrl("");
    setLinkError("");
    setLinkModalOpen(true);
  }

  function applyLink(event: React.FormEvent) {
    event.preventDefault();
    const trimmedUrl = linkUrl.trim();
    if (!isSafeLegalUrl(trimmedUrl)) {
      setLinkError("Enter a safe URL starting with https://, http://, /, mailto:, or tel:.");
      return;
    }
    const labelText = linkText.trim() || trimmedUrl;
    restoreSelection();
    const el = editorRef.current;
    if (!el) return;

    const anchor = document.createElement("a");
    anchor.setAttribute("href", trimmedUrl);
    if (trimmedUrl.startsWith("http://") || trimmedUrl.startsWith("https://")) {
      anchor.setAttribute("target", "_blank");
      anchor.setAttribute("rel", "noopener noreferrer");
    }
    anchor.textContent = labelText;

    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(anchor);
      range.setStartAfter(anchor);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      el.appendChild(anchor);
    }

    setLinkModalOpen(false);
    commitEditorHtml();
  }

  function insertPlaceholderToken(key: string) {
    if (!key) return;
    const token = `{{${key}}}`;
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection?.();
    if (sel && sel.rangeCount > 0 && el.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      const textNode = document.createTextNode(token);
      range.insertNode(textNode);
      range.setStartAfter(textNode);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      el.innerHTML = sanitizeLegalHtml(`${el.innerHTML}${el.innerHTML ? " " : ""}${token}`);
    }
    setSelectedPlaceholder("");
    commitEditorHtml();
  }

  return (
    <div className="rounded-lg border border-light-outline-variant bg-light-surface-lowest overflow-hidden">
      <div
        role="toolbar"
        aria-label={`${label} formatting toolbar`}
        className="flex flex-wrap items-center gap-1 px-gutter-sm py-1.5 bg-light-surface border-b border-light-outline-variant"
      >
        <button
          type="button"
          title="Bold"
          aria-label="Bold"
          onClick={() => execCommandSafe("bold")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="format_bold" className="text-body-md" />
        </button>
        <button
          type="button"
          title="Italic"
          aria-label="Italic"
          onClick={() => execCommandSafe("italic")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="format_italic" className="text-body-md" />
        </button>
        <button
          type="button"
          title="Underline"
          aria-label="Underline"
          onClick={() => execCommandSafe("underline")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="format_underlined" className="text-body-md" />
        </button>
        <span aria-hidden="true" className="w-px h-4 bg-light-outline-variant mx-1" />
        <button
          type="button"
          title="Subheading (H3)"
          aria-label="Subheading"
          onClick={() => execCommandSafe("formatBlock", "h3")}
          className="px-2 py-1 rounded hover:bg-light-surface-container font-label text-label-sm text-light-on-surface"
        >
          H3
        </button>
        <button
          type="button"
          title="Paragraph"
          aria-label="Paragraph"
          onClick={() => execCommandSafe("formatBlock", "p")}
          className="px-2 py-1 rounded hover:bg-light-surface-container font-label text-label-sm text-light-on-surface"
        >
          P
        </button>
        <span aria-hidden="true" className="w-px h-4 bg-light-outline-variant mx-1" />
        <button
          type="button"
          title="Bulleted list"
          aria-label="Bulleted list"
          onClick={() => execCommandSafe("insertUnorderedList")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="format_list_bulleted" className="text-body-md" />
        </button>
        <button
          type="button"
          title="Numbered list"
          aria-label="Numbered list"
          onClick={() => execCommandSafe("insertOrderedList")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="format_list_numbered" className="text-body-md" />
        </button>
        <span aria-hidden="true" className="w-px h-4 bg-light-outline-variant mx-1" />
        <button
          type="button"
          title="Insert link"
          aria-label="Insert link"
          onClick={openLinkPrompt}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="link" className="text-body-md" />
        </button>
        <button
          type="button"
          title="Remove link"
          aria-label="Remove link"
          onClick={() => execCommandSafe("unlink")}
          className="p-1.5 rounded hover:bg-light-surface-container text-light-on-surface"
        >
          <Icon name="link_off" className="text-body-md" />
        </button>
        <div className="ml-auto flex items-center gap-1">
          <select
            aria-label="Insert business field"
            value={selectedPlaceholder}
            onChange={(e) => insertPlaceholderToken(e.target.value)}
            className="rounded border border-light-outline-variant bg-light-surface-lowest px-2 py-1 font-label text-label-sm text-light-on-surface"
          >
            <option value="">+ Insert Business Field</option>
            {LEGAL_PLACEHOLDER_DEFINITIONS.map((def) => (
              <option key={def.key} value={def.key}>
                {def.label} ({`{{${def.key}}}`})
              </option>
            ))}
          </select>
        </div>
      </div>

      {linkModalOpen ? (
        <form
          onSubmit={applyLink}
          className="p-gutter-sm bg-light-surface-container border-b border-light-outline-variant flex flex-wrap items-end gap-gutter-sm"
        >
          <label className="flex flex-col gap-0.5 flex-1 min-w-36">
            <span className="font-label text-label-sm">Link Text</span>
            <input
              type="text"
              value={linkText}
              onChange={(e) => setLinkText(e.target.value)}
              placeholder="e.g. Contact Support"
              className="rounded border border-light-outline-variant bg-light-surface-lowest px-2 py-1 font-body text-body-sm"
            />
          </label>
          <label className="flex flex-col gap-0.5 flex-1 min-w-48">
            <span className="font-label text-label-sm">URL</span>
            <input
              type="text"
              value={linkUrl}
              onChange={(e) => {
                setLinkUrl(e.target.value);
                setLinkError("");
              }}
              placeholder="https://... or /contact or mailto:..."
              className="rounded border border-light-outline-variant bg-light-surface-lowest px-2 py-1 font-body text-body-sm"
            />
          </label>
          <div className="flex items-center gap-1">
            <button
              type="submit"
              className="px-3 py-1.5 rounded-full bg-primary-red text-light-on-primary font-label text-label-sm"
            >
              Add Link
            </button>
            <button
              type="button"
              onClick={() => setLinkModalOpen(false)}
              className="px-3 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm"
            >
              Cancel
            </button>
          </div>
          {linkError ? (
            <p role="alert" className="w-full font-body text-body-sm text-error">
              {linkError}
            </p>
          ) : null}
        </form>
      ) : null}

      <div
        id={editorId}
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={label}
        contentEditable
        suppressContentEditableWarning
        data-placeholder={placeholder}
        onInput={commitEditorHtml}
        onBlur={commitEditorHtml}
        className={`${minHeightClass} p-gutter-md font-body text-body-md text-light-on-surface focus:outline-none [&_p]:mb-2 [&_p:last-child]:mb-0 [&_h3]:font-title [&_h3]:text-title-lg [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-light-primary [&_a]:underline`}
      />
    </div>
  );
}
