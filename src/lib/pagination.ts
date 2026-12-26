export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

export const DEFAULT_PAGE_SIZES = [5, 10, 25, 50] as const;

export function paginateItems<T>(
  list: readonly T[],
  requestedPage: number,
  requestedPageSize: number,
): PaginatedResult<T> {
  const pageSize = Math.max(1, Math.floor(requestedPageSize || 10));
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const page = Math.min(Math.max(1, Math.floor(requestedPage || 1)), totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      page: 1,
      pageSize,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const zeroStart = (page - 1) * pageSize;
  const items = list.slice(zeroStart, zeroStart + pageSize);
  return {
    items,
    page,
    pageSize,
    totalItems,
    totalPages,
    startIndex: zeroStart + 1,
    endIndex: zeroStart + items.length,
  };
}
