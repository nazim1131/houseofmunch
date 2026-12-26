// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface DashboardKpi {
  label: string;
  value: string;
  valueClass: string;
  note: string;
  noteClass: string;
}
export interface DashboardBar {
  className: string;
  labelClass: string;
  label: string;
}
export interface DashboardPopularItem {
  className: string;
  name: string;
  sold: string;
  pillClass: string;
}

export const dashboardKpis: readonly DashboardKpi[] = [
  {
    label: "Today's Orders",
    value: "142",
    valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
    note: "+14% vs avg",
    noteClass: "font-label text-label-sm text-success",
  },
  {
    label: "Total Revenue",
    value: "₹3,842",
    valueClass: "font-headline text-headline-md text-light-primary tabular-nums mt-gutter-xs",
    note: "100% Online",
    noteClass: "font-label text-label-sm text-success",
  },
  {
    label: "Pending",
    value: "7",
    valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
    note: "Needs Action",
    noteClass: "font-label text-label-sm text-error",
  },
  {
    label: "Accepted",
    value: "5",
    valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
    note: "In queue",
    noteClass: "font-label text-label-sm text-light-on-surface-variant",
  },
  {
    label: "Preparing",
    value: "6",
    valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
    note: "On Grill",
    noteClass:
      "px-gutter-sm py-gutter-xs rounded-full bg-warning text-on-warning font-label text-label-sm",
  },
  {
    label: "Completed",
    value: "124",
    valueClass: "font-headline text-headline-md text-light-on-surface tabular-nums mt-gutter-xs",
    note: "Dispatched",
    noteClass: "font-label text-label-sm text-success",
  },
];
export const dashboardBars: readonly DashboardBar[] = [
  {
    className: "bg-light-secondary-container rounded-t-md h-1/4",
    labelClass: "font-label text-label-sm text-light-on-surface-variant",
    label: "12p",
  },
  {
    className: "bg-primary-yellow rounded-t-md h-2/4",
    labelClass: "font-label text-label-sm text-light-on-surface-variant",
    label: "2p",
  },
  {
    className: "bg-light-secondary-container rounded-t-md h-1/3",
    labelClass: "font-label text-label-sm text-light-on-surface-variant",
    label: "4p",
  },
  {
    className: "bg-primary-yellow rounded-t-md h-3/5",
    labelClass: "font-label text-label-sm text-light-on-surface-variant",
    label: "6p",
  },
  {
    className: "bg-primary-red rounded-t-md h-5/6",
    labelClass: "font-label text-label-sm text-light-on-surface",
    label: "8p",
  },
  {
    className: "bg-primary-red rounded-t-md h-full",
    labelClass: "font-label text-label-sm text-light-on-surface",
    label: "9p",
  },
  {
    className: "bg-primary-yellow rounded-t-md h-2/3",
    labelClass: "font-label text-label-sm text-light-on-surface-variant",
    label: "10p",
  },
];
export const dashboardPopular: readonly DashboardPopularItem[] = [
  {
    className: "pt-gutter-xs flex items-center justify-between",
    name: "Double Smash Melt",
    sold: "48 sold",
    pillClass:
      "font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-primary-yellow text-light-on-secondary tabular-nums",
  },
  {
    className: "pt-gutter-sm flex items-center justify-between",
    name: "Crispy Peri Fries",
    sold: "41 sold",
    pillClass:
      "font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container tabular-nums",
  },
  {
    className: "pt-gutter-sm flex items-center justify-between",
    name: "Charred Margherita",
    sold: "32 sold",
    pillClass:
      "font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container tabular-nums",
  },
  {
    className: "pt-gutter-sm flex items-center justify-between",
    name: "Paneer Kathi Roll",
    sold: "29 sold",
    pillClass:
      "font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-light-secondary-container text-light-on-secondary-container tabular-nums",
  },
];

export const dashboardRecentOrderIds: readonly string[] = ["HOM-4099", "HOM-4097"];
