// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
import { customerProfile } from "@/mocks/customer";
export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  landmark: string;
  contact: string;
}
export const savedAddresses: SavedAddress[] = [
  {
    id: "home",
    label: "Home",
    address: customerProfile.address,
    landmark: customerProfile.landmark,
    contact: customerProfile.phone,
  },
];
export interface TrackingStep {
  label: string;
  detail: string;
  icon: string;
  containerClass: string;
  iconClass: string;
  titleClass: string;
  detailClass: string;
}
export const trackingSteps: TrackingStep[] = [
  {
    label: "Order Placed",
    detail: "9:14 PM",
    icon: "check",
    containerClass: "bg-light-primary-container",
    iconClass: "bg-success text-on-success",
    titleClass: "text-light-on-surface",
    detailClass: "text-light-on-surface-variant tabular-nums",
  },
  {
    label: "Order Accepted",
    detail: "9:15 PM",
    icon: "check",
    containerClass: "bg-light-primary-container",
    iconClass: "bg-success text-on-success",
    titleClass: "text-light-on-surface",
    detailClass: "text-light-on-surface-variant tabular-nums",
  },
  {
    label: "Preparing",
    detail: "In Kitchen Now",
    icon: "skillet",
    containerClass: "bg-primary-yellow",
    iconClass: "bg-primary-red text-light-on-primary",
    titleClass: "text-light-on-secondary",
    detailClass: "text-light-on-secondary-container",
  },
  {
    label: "Ready for Pickup",
    detail: "Pending",
    icon: "takeout_dining",
    containerClass: "bg-light-surface",
    iconClass: "bg-light-surface-container-high text-light-on-surface-variant",
    titleClass: "text-light-on-surface-variant",
    detailClass: "text-light-on-surface-variant",
  },
  {
    label: "Completed",
    detail: "Pending",
    icon: "done_all",
    containerClass: "bg-light-surface",
    iconClass: "bg-light-surface-container-high text-light-on-surface-variant",
    titleClass: "text-light-on-surface-variant",
    detailClass: "text-light-on-surface-variant",
  },
];

/** Timing and payment labels supplied by the static storefront design. */
export const orderPresentation = {
  "HOM-4101": {
    acceptedTime: "9:19 PM",
    remainingMinutes: 20,
    paymentLabel: "Visa ending 8891 (Paid)",
  },
  "HOM-4099": {
    acceptedTime: "9:15 PM",
    remainingMinutes: 14,
    paymentLabel: "Visa ending 8891 (Paid)",
  },
  "HOM-3941": {
    acceptedTime: "7:46 PM",
    remainingMinutes: 0,
    paymentLabel: "Visa ending 8891 (Paid)",
  },
} satisfies Record<
  string,
  { acceptedTime: string; remainingMinutes: number; paymentLabel: string }
>;
