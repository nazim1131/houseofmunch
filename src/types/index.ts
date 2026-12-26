import type { MediaSource } from "@/lib/images";

export type CategoryId = string;

export interface ProductMediaAsset {
  publicId: string;
  url: string;
  secureUrl: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  bytes?: number;
  format?: string;
  isPrimary: boolean;
}

export interface AddOnGroup {
  id: string;
  name: string;
  description?: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  displayOrder: number;
  active: boolean;
  options: AddOn[];
}

export interface Category {
  id: CategoryId;
  _id?: string;
  slug?: string;
  name: string;
  /** Longer marketing name used on the home page. */
  displayName: string;
  description?: string;
  displayOrder?: number;
  image: MediaSource;
  active: boolean;
  menuSectionVisible?: boolean;
  /** Number of dishes in the kitchen catalogue. */
  itemCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface AddOn {
  id: string;
  groupId?: string;
  name: string;
  /** Short name for tight summaries, e.g. "Cheddar". */
  shortName?: string;
  price: number;
  available?: boolean;
  displayOrder?: number;
}

export interface Product {
  id: string;
  _id?: string;
  slug?: string;
  name: string;
  categoryId: CategoryId;
  categoryObjectId?: string;
  categoryName?: string;
  description: string;
  /** One-line version used on small "pairs with" cards. */
  shortDescription?: string;
  longDescription: string;
  price: number;
  rawPrice?: number | null;
  priceApproved?: boolean;
  discountedPrice?: number | null;
  veg: boolean;
  image: MediaSource;
  gallery: MediaSource[];
  mediaAssets?: ProductMediaAsset[];
  addOns: AddOn[];
  addOnGroups?: AddOnGroup[];
  /** Default cart note shown when no add-on is picked, e.g. "Regular size". */
  defaultNote: string;
  badge?: string;
  prepMinutes: number;
  available: boolean;
  featured?: boolean;
  displayOrder?: number;
  pairsWith: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CartLine {
  /** Unique per product + add-on combination. */
  lineId: string;
  productId: string;
  productSlug?: string;
  addOnIds: string[];
  quantity: number;
  /** Authoritative backend display fields populated when synced with `/cart`. */
  serverSynced?: boolean;
  name?: string;
  image?: string;
  veg?: boolean;
  unitPrice?: number;
  lineTotal?: number;
  note?: string;
  orderable?: boolean;
  unavailableReason?: string | null;
}

export type OrderStatus =
  | "New"
  | "Pending"
  | "Accepted"
  | "Preparing"
  | "Ready for Pickup"
  | "Completed"
  | "Cancelled"
  | "Rejected";

export type BackendOrderStatus =
  | "PENDING_PAYMENT"
  | "PENDING_ACCEPTANCE"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "COMPLETED"
  | "CANCELLED"
  | "REJECTED";

/** Authoritative payment states owned by the backend + Razorpay webhook/signature verification. */
export type PaymentStatus = "pending" | "paid" | "failed" | "refund_pending" | "refunded";

export interface OrderItem {
  productId?: string;
  addOnIds?: string[];
  name: string;
  quantity: number;
  unitPrice?: number;
  /** Line total for this item. */
  total: number;
  note?: string;
}

export interface OrderTaxLine {
  id: string;
  label: string;
  shortLabel: string;
  ratePercent?: number;
  amount: number;
}

export interface ManualDispatchInfo {
  booked: boolean;
  partnerLabel?: string;
  trackingReference?: string;
  notes?: string;
  updatedAt?: string;
}

export interface Order {
  id: string;
  _id?: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  address: string;
  landmark: string;
  deliveryInstructions?: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  mapPinLabel?: string;
  items: OrderItem[];
  subtotal: number;
  tax: number;
  taxLines?: OrderTaxLine[];
  total: number;
  totalPaise?: number;
  placedDate: string;
  placedTime: string;
  createdAt?: string;
  updatedAt?: string;
  /** Gateway-verified payment state (never set to "paid" by client code). */
  paymentStatus: PaymentStatus;
  payment: string;
  paymentMethod?: string;
  paymentFailureReason?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  refundedAt?: string;
  idempotencyKey?: string;
  status: OrderStatus;
  backendStatus?: BackendOrderStatus;
  canCancel?: boolean;
  cancellationReason?: string;
  cancelledBy?: string;
  rejectionReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archivedByName?: string;
  manualDispatch?: ManualDispatchInfo;
  /** Suggested preparation time in minutes. */
  prepMinutes: number;
  /** Minutes already added on top of the suggested time (capped by MAX_PREP_EXTENSION). */
  prepExtension: number;
  /** Server ISO timestamp when kitchen preparation started. */
  preparingAt?: string;
  /** Authoritative server ISO deadline when food is estimated to be ready. */
  estimatedReadyAt?: string;
  /** Server ISO timestamp when marked ready for pickup. */
  readyAt?: string;
  /** Clock offset (`serverTimeMs - clientReceivedMs`) so multi-device countdowns match server time. */
  serverClockOffsetMs?: number;
  /** Latest customer notification note shown on the order screen. */
  notification: string;
}

export function formatPaymentStatus(status: PaymentStatus): string {
  switch (status) {
    case "pending":
      return "Payment Pending";
    case "paid":
      return "Paid Online";
    case "failed":
      return "Payment Failed";
    case "refund_pending":
      return "Refund Pending";
    case "refunded":
      return "Refunded";
  }
}
