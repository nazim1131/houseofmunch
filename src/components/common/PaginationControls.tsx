import { DEFAULT_PAGE_SIZES } from "@/lib/pagination";

interface PaginationControlsProps {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
}

export function PaginationControls({
  page,
  pageSize,
  totalItems,
  totalPages,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  itemLabel = "records",
}: PaginationControlsProps) {
  return (
    <nav
      aria-label={`Pagination for ${itemLabel}`}
      className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-md border-t border-light-outline-variant"
    >
      <p className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
        {totalItems === 0
          ? `Showing 0 of 0 ${itemLabel}`
          : `Showing ${startIndex}–${endIndex} of ${totalItems} ${itemLabel}`}
      </p>

      <div className="flex flex-wrap items-center gap-gutter-sm">
        <label className="inline-flex items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
          <span>Rows</span>
          <select
            aria-label={`Rows per page for ${itemLabel}`}
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="min-h-11 min-w-16 rounded-lg border border-light-outline-variant bg-light-surface-lowest pl-3 pr-8 py-1 font-body text-body-sm text-light-on-surface"
          >
            {pageSizeOptions.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <div className="inline-flex items-center gap-gutter-xs">
          <button
            type="button"
            disabled={page <= 1 || totalItems === 0}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="min-h-11 px-gutter-sm py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Previous
          </button>
          <span className="px-gutter-xs font-label text-label-sm text-light-on-surface tabular-nums">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages || totalItems === 0}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            className="min-h-11 px-gutter-sm py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-lowest font-label text-label-sm text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Next
          </button>
        </div>
      </div>
    </nav>
  );
}
