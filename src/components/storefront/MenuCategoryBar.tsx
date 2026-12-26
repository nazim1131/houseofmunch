import { Icon } from "@/components/common/Icon";
import { getCategoryIconKey, type CategoryIconKey } from "@/lib/category-showcase";
import type { Category } from "@/types";

function CategoryPillIcon({ kind, active }: { kind: CategoryIconKey; active: boolean }) {
  const cls = `w-4 h-4 shrink-0 ${active ? "text-light-on-primary" : "text-primary-red"}`;
  switch (kind) {
    case "bread":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M5.5 10.5C4.5 9.6 4.5 7.7 5.8 6.5C7.4 5 9.6 4.5 12 4.5C14.4 4.5 16.6 5 18.2 6.5C19.5 7.7 19.5 9.6 18.5 10.5V17.5C18.5 18.6 17.6 19.5 16.5 19.5H7.5C6.4 19.5 5.5 18.6 5.5 17.5V10.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "pizza":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M5 19L12 4l8 13.5L5 19Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="11.5" cy="12" r="1.1" fill="currentColor" />
          <circle cx="14.5" cy="14.5" r="1.1" fill="currentColor" />
          <circle cx="9.5" cy="15.2" r="1" fill="currentColor" />
        </svg>
      );
    case "burger":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M5 11a7 5.5 0 0 1 14 0H5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M4.5 14h15M5 17h14a1.5 1.5 0 0 1-1.5 2h-11A1.5 1.5 0 0 1 5 17Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "fries":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M6.5 11l1.5 9h8l1.5-9h-11Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8.5 11V6M12 11V4.5M15.5 11V6.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "roll":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M7 17L16.5 7.5a2.8 2.8 0 0 1 4 4L11 21a2.8 2.8 0 0 1-4-4Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M11 13l2 2M14 10l2 2"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case "shake":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M8 9h8l-1.2 10.5H9.2L8 9Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M7 9c0-2 2.2-3.5 5-3.5S17 7 17 9M14.5 5.5L16.5 3"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      );
    case "meal":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M5 16a7 7 0 0 1 14 0H5ZM4 19h16M12 9V7"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "noodles":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M5 13h14a6.5 6.5 0 0 1-14 0Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M8 13V8M11.5 13V7M15 13V8.5M6 7l12 2.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case "egg":
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <path
            d="M12 4.5C8.9 4.5 6.5 9.2 6.5 13.5a5.5 5.5 0 0 0 11 0C17.5 9.2 15.1 4.5 12 4.5Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="14" r="2.2" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
    default:
      return (
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={cls}>
          <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="12" cy="12" r="3.5" stroke="currentColor" strokeWidth="1.6" />
        </svg>
      );
  }
}

function DividerChefHatIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 28 24"
      fill="none"
      className="w-6 h-5 sm:w-7 sm:h-6 text-primary-red shrink-0"
    >
      <path
        d="M6.5 12.2C4.8 11.4 4.2 9.2 5.3 7.4C6.4 5.7 8.6 5.2 10.3 5.9C11.2 4.1 12.6 3.2 14 3.2C15.4 3.2 16.8 4.1 17.7 5.9C19.4 5.2 21.6 5.7 22.7 7.4C23.8 9.2 23.2 11.4 21.5 12.2V19.5C21.5 20.3 20.8 21 20 21H8C7.2 21 6.5 20.3 6.5 19.5V12.2Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface MenuCategoryBarProps {
  categories: readonly Category[];
  selectedCategory: string;
  onSelectCategory: (categoryId: string) => void;
  search: string;
  onSearchChange: (value: string) => void;
  vegOnly: boolean;
  onVegOnlyChange: (value: boolean) => void;
}

/**
 * Sticky category pill navigation, search input, Veg Only toggle, and decorative
 * chef-hat divider placed immediately below the Menu hero section.
 */
export function MenuCategoryBar({
  categories,
  selectedCategory,
  onSelectCategory,
  search,
  onSearchChange,
  vegOnly,
  onVegOnlyChange,
}: MenuCategoryBarProps) {
  return (
    <section
      aria-label="Menu categories and filters"
      className="sticky top-16 z-30 bg-light-surface/95 backdrop-blur-xs"
    >
      <div className="max-w-7xl mx-auto px-gutter-lg pt-3 pb-2.5 flex flex-col gap-3">
        {/* Single Horizontal Row on Desktop; Stacks Search + Veg Cleanly on Tablet/Mobile */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 lg:gap-3">
          {/* Category Pills (Scrollable Horizontally with Visually Hidden Scrollbar) */}
          <div
            id="category-tabs"
            className="flex-1 min-w-0 flex items-center gap-2 overflow-x-auto py-0.5 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden"
          >
            <button
              type="button"
              onClick={() => onSelectCategory("all")}
              aria-pressed={selectedCategory === "all"}
              className={`cat-btn min-h-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                selectedCategory === "all"
                  ? "bg-primary-red text-light-on-primary border-primary-red shadow-sm"
                  : "bg-light-surface-lowest text-light-on-surface border-light-outline-variant/80 shadow-xs hover:bg-light-surface-container"
              }`}
            >
              <Icon
                name="category"
                className={`text-body-md ${
                  selectedCategory === "all" ? "text-light-on-primary" : "text-primary-red"
                }`}
              />
              <span>All Items</span>
            </button>

            {categories.map((cat) => {
              const active =
                selectedCategory === cat.id ||
                (Boolean(cat.slug) && selectedCategory === cat.slug) ||
                (Boolean(cat._id) && selectedCategory === cat._id);
              const iconKey = getCategoryIconKey(cat);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => onSelectCategory(cat.id)}
                  aria-pressed={active}
                  className={`cat-btn min-h-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border font-label text-label-sm transition-colors duration-state-change whitespace-nowrap shrink-0 ${
                    active
                      ? "bg-primary-red text-light-on-primary border-primary-red shadow-sm"
                      : "bg-light-surface-lowest text-light-on-surface border-light-outline-variant/80 shadow-xs hover:bg-light-surface-container"
                  }`}
                >
                  <CategoryPillIcon kind={iconKey} active={active} />
                  <span>{cat.active ? cat.name : `${cat.name} (Inactive)`}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar & Veg Only Pill (Right Side on Desktop, Clean Row on Mobile/Tablet) */}
          <div className="flex items-center gap-2 w-full lg:w-auto shrink-0">
            <div className="relative flex items-center flex-1 min-w-0 lg:flex-initial">
              <Icon
                name="search"
                className="text-body-lg text-light-on-surface-variant absolute left-3.5 pointer-events-none"
              />
              <input
                id="menu-search"
                aria-label="Search dishes"
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                type="search"
                placeholder="Search dishes..."
                className="min-h-10 w-full lg:w-48 xl:w-56 rounded-full border border-light-outline-variant/80 bg-light-surface-lowest pl-9 pr-3.5 py-1.5 font-body text-body-sm text-light-on-surface shadow-xs placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-2 focus:ring-light-primary-container"
              />
            </div>

            <label
              className={`min-h-10 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border font-label text-label-sm cursor-pointer transition-colors duration-state-change whitespace-nowrap shrink-0 shadow-xs ${
                vegOnly
                  ? "bg-veg/12 border-veg text-veg"
                  : "bg-light-surface-lowest border-light-outline-variant/80 text-light-on-surface hover:bg-light-surface-container"
              }`}
            >
              <input
                id="veg-only-toggle"
                checked={vegOnly}
                onChange={(e) => onVegOnlyChange(e.target.checked)}
                type="checkbox"
                className="sr-only"
              />
              <Icon name="eco" className="text-body-md text-veg" />
              <span>Veg Only</span>
            </label>
          </div>
        </div>

        {/* Decorative Chef-Hat Divider */}
        <div
          aria-hidden="true"
          data-testid="menu-category-divider"
          className="flex items-center gap-2 sm:gap-3 pt-0.5"
        >
          <span className="h-px flex-1 bg-primary-yellow/35" />
          <span className="w-5 sm:w-8 h-[2.5px] rounded-full bg-primary-yellow shrink-0" />
          <DividerChefHatIcon />
          <span className="w-5 sm:w-8 h-[2.5px] rounded-full bg-primary-yellow shrink-0" />
          <span className="h-px flex-1 bg-primary-yellow/35" />
        </div>
      </div>
    </section>
  );
}
