import {
  formatPaymentStatus,
  type AddOnGroup,
  type BackendOrderStatus,
  type Category,
  type Order,
  type OrderStatus,
  type PaymentStatus,
  type Product,
  type ProductMediaAsset,
} from "@/types";

export interface BackendCategoryView {
  _id: string;
  id: string;
  slug: string;
  name: string;
  displayName: string;
  description?: string;
  image?: string;
  displayOrder: number;
  active: boolean;
  menuSectionVisible: boolean;
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface BackendAddOnOptionView {
  id: string;
  _id?: string;
  groupId: string;
  name: string;
  shortName?: string;
  price: number;
  available: boolean;
  displayOrder: number;
}

export interface BackendAddOnGroupView {
  id: string;
  _id?: string;
  name: string;
  description?: string;
  required: boolean;
  minSelect?: number;
  maxSelect?: number;
  minSelections?: number;
  maxSelections?: number;
  displayOrder: number;
  active: boolean;
  options: BackendAddOnOptionView[];
}

export interface BackendProductView {
  _id: string;
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryObjectId: string;
  categoryName?: string;
  description: string;
  shortDescription?: string;
  longDescription: string;
  price: number | null;
  priceApproved: boolean;
  discountedPrice: number | null;
  veg: boolean;
  image: string;
  gallery: string[];
  mediaAssets?: ProductMediaAsset[];
  defaultNote: string;
  badge?: string;
  prepMinutes: number;
  available: boolean;
  featured: boolean;
  displayOrder: number;
  pairsWith: string[];
  addOnGroups: BackendAddOnGroupView[];
  addOns: Array<{
    id: string;
    name: string;
    shortName?: string;
    price: number;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

export interface BackendOrderView {
  _id: string;
  id: string;
  orderNumber: string;
  customerId?: string;
  customer?: {
    name: string;
    email?: string;
    phone?: string;
  };
  delivery?: {
    address: string;
    landmark?: string;
    contact?: string;
    latitude?: number;
    longitude?: number;
    formattedAddress?: string;
    mapPinLabel?: string;
    deliveryInstructions?: string;
  };
  manualDispatch?: {
    booked: boolean;
    partnerLabel?: string;
    trackingReference?: string;
    notes?: string;
    updatedAt?: string;
  };
  items: Array<{
    productId?: string;
    productSlug?: string;
    name: string;
    veg?: boolean;
    quantity: number;
    unitPrice?: number;
    lineTotal?: number;
    lineTotalPaise?: number;
    note?: string;
    addOns?: Array<{
      optionId: string;
      name: string;
      shortName?: string;
    }>;
  }>;
  subtotal?: number;
  taxTotal?: number;
  total?: number;
  totalPaise?: number;
  taxLines?: Array<{
    id: string;
    label: string;
    shortLabel: string;
    ratePercent?: number;
    amount: number;
  }>;
  orderNotes?: string;
  prepMinutes?: number;
  prepExtensionMinutes?: number;
  preparingAt?: string;
  estimatedReadyAt?: string;
  readyAt?: string;
  serverTime?: string;
  status: BackendOrderStatus;
  displayStatus?: string;
  paymentStatus?: string;
  canCancel?: boolean;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  paymentMethod?: string;
  paymentFailureReason?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  refundedAt?: string;
  cancellationReason?: string;
  cancelledBy?: string;
  rejectionReason?: string;
  isArchived?: boolean;
  archivedAt?: string;
  archivedBy?: string;
  archivedByName?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function mapOrderStatusToFrontend(status: BackendOrderStatus): OrderStatus {
  switch (status) {
    case "PENDING_PAYMENT":
      return "Pending";
    case "PENDING_ACCEPTANCE":
      return "New";
    case "CONFIRMED":
      return "Accepted";
    case "PREPARING":
      return "Preparing";
    case "READY":
      return "Ready for Pickup";
    case "COMPLETED":
      return "Completed";
    case "CANCELLED":
      return "Cancelled";
    case "REJECTED":
      return "Rejected";
  }
}

export function mapFrontendStatusToBackend(status: OrderStatus): BackendOrderStatus {
  switch (status) {
    case "Pending":
      return "PENDING_PAYMENT";
    case "New":
      return "PENDING_ACCEPTANCE";
    case "Accepted":
      return "CONFIRMED";
    case "Preparing":
      return "PREPARING";
    case "Ready for Pickup":
      return "READY";
    case "Completed":
      return "COMPLETED";
    case "Cancelled":
      return "CANCELLED";
    case "Rejected":
      return "REJECTED";
  }
}

export function mapPaymentStatusToFrontend(raw?: string): PaymentStatus {
  switch ((raw ?? "").toUpperCase()) {
    case "PAID":
      return "paid";
    case "FAILED":
      return "failed";
    case "REFUND_PENDING":
      return "refund_pending";
    case "REFUNDED":
      return "refunded";
    default:
      return "pending";
  }
}

export function mapBackendCategory(raw: BackendCategoryView): Category {
  return {
    id: raw.slug || raw.id,
    _id: raw._id,
    slug: raw.slug,
    name: raw.name,
    displayName: raw.displayName || raw.name,
    description: raw.description ?? "",
    displayOrder: raw.displayOrder,
    image: raw.image?.trim() ? raw.image : "",
    active: Boolean(raw.active),
    menuSectionVisible: Boolean(raw.menuSectionVisible),
    itemCount: raw.itemCount ?? 0,
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

export function mapBackendProduct(raw: BackendProductView): Product {
  const groups: AddOnGroup[] = (raw.addOnGroups ?? []).map((g) => ({
    id: g.id,
    name: g.name,
    ...(g.description ? { description: g.description } : {}),
    required: g.required,
    minSelect: g.minSelections ?? g.minSelect ?? 0,
    maxSelect: g.maxSelections ?? g.maxSelect ?? 1,
    displayOrder: g.displayOrder,
    active: g.active,
    options: (g.options ?? []).map((opt) => ({
      id: opt.id,
      groupId: g.id,
      name: opt.name,
      ...(opt.shortName ? { shortName: opt.shortName } : {}),
      price: opt.price,
      available: opt.available,
      displayOrder: opt.displayOrder,
    })),
  }));

  const approved = Boolean(raw.priceApproved) && raw.price !== null && raw.price > 0;

  return {
    id: raw.slug || raw.id,
    _id: raw._id,
    slug: raw.slug,
    name: raw.name,
    categoryId: raw.categoryId,
    categoryObjectId: raw.categoryObjectId,
    ...(raw.categoryName ? { categoryName: raw.categoryName } : {}),
    description: raw.description,
    ...(raw.shortDescription ? { shortDescription: raw.shortDescription } : {}),
    longDescription: raw.longDescription || raw.description,
    price: raw.price !== null && raw.price !== undefined ? raw.price : 0,
    rawPrice: raw.price,
    priceApproved: approved,
    discountedPrice: raw.discountedPrice,
    veg: Boolean(raw.veg),
    image: raw.image || raw.mediaAssets?.find((a) => a.isPrimary)?.secureUrl || "",
    gallery: [...(raw.gallery ?? [])],
    mediaAssets: raw.mediaAssets ? [...raw.mediaAssets] : [],
    addOns: (raw.addOns ?? []).map((a) => ({
      id: a.id,
      name: a.name,
      ...(a.shortName ? { shortName: a.shortName } : {}),
      price: a.price,
    })),
    addOnGroups: groups,
    defaultNote: raw.defaultNote || "Regular size",
    ...(raw.badge ? { badge: raw.badge } : {}),
    prepMinutes: raw.prepMinutes ?? 15,
    available: Boolean(raw.available) && approved,
    featured: Boolean(raw.featured),
    displayOrder: raw.displayOrder,
    pairsWith: [...(raw.pairsWith ?? [])],
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
  };
}

function formatDateParts(iso?: string): { placedDate: string; placedTime: string } {
  if (!iso) return { placedDate: "", placedTime: "" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { placedDate: "", placedTime: "" };
  return {
    placedDate: date.toLocaleDateString("en-IN", {
      year: "numeric",
      month: "short",
      day: "numeric",
    }),
    placedTime: date.toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export function mapBackendOrder(raw: BackendOrderView): Order {
  const paymentStatus = mapPaymentStatusToFrontend(raw.paymentStatus);
  const status = mapOrderStatusToFrontend(raw.status);
  const { placedDate, placedTime } = formatDateParts(raw.createdAt);
  const parsedServerMs = raw.serverTime ? Date.parse(raw.serverTime) : Number.NaN;
  const serverClockOffsetMs = Number.isFinite(parsedServerMs)
    ? parsedServerMs - Date.now()
    : undefined;

  return {
    id: raw.orderNumber || raw.id,
    _id: raw._id,
    ...(raw.customerId ? { customerId: raw.customerId } : {}),
    customerName: raw.customer?.name ?? "Customer",
    customerPhone: raw.delivery?.contact ?? raw.customer?.phone ?? "",
    ...(raw.customer?.email ? { customerEmail: raw.customer.email } : {}),
    address: raw.delivery?.address ?? "",
    landmark: raw.delivery?.landmark ?? "",
    ...(raw.delivery?.deliveryInstructions
      ? { deliveryInstructions: raw.delivery.deliveryInstructions }
      : {}),
    ...(raw.delivery?.latitude !== undefined ? { latitude: raw.delivery.latitude } : {}),
    ...(raw.delivery?.longitude !== undefined ? { longitude: raw.delivery.longitude } : {}),
    ...(raw.delivery?.formattedAddress ? { formattedAddress: raw.delivery.formattedAddress } : {}),
    ...(raw.delivery?.mapPinLabel ? { mapPinLabel: raw.delivery.mapPinLabel } : {}),
    items: (raw.items ?? []).map((item) => ({
      ...(item.productSlug || item.productId
        ? { productId: item.productSlug || item.productId }
        : {}),
      addOnIds: (item.addOns ?? []).map((a) => a.optionId),
      name: item.name,
      quantity: item.quantity,
      ...(item.unitPrice !== undefined ? { unitPrice: item.unitPrice } : {}),
      total:
        item.lineTotal !== undefined
          ? item.lineTotal
          : item.lineTotalPaise !== undefined
            ? item.lineTotalPaise / 100
            : 0,
      ...(item.note ? { note: item.note } : {}),
    })),
    subtotal: raw.subtotal ?? 0,
    tax: raw.taxTotal ?? 0,
    taxLines: (raw.taxLines ?? []).map((line) => ({
      id: line.id,
      label: line.label,
      shortLabel: line.shortLabel,
      ...(line.ratePercent !== undefined ? { ratePercent: line.ratePercent } : {}),
      amount: line.amount,
    })),
    total: raw.total ?? (raw.totalPaise !== undefined ? raw.totalPaise / 100 : 0),
    ...(raw.totalPaise !== undefined ? { totalPaise: raw.totalPaise } : {}),
    placedDate,
    placedTime,
    ...(raw.createdAt ? { createdAt: raw.createdAt } : {}),
    ...(raw.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    paymentStatus,
    payment: formatPaymentStatus(paymentStatus),
    ...(raw.paymentMethod ? { paymentMethod: raw.paymentMethod } : {}),
    ...(raw.paymentFailureReason ? { paymentFailureReason: raw.paymentFailureReason } : {}),
    ...(raw.razorpayOrderId ? { razorpayOrderId: raw.razorpayOrderId } : {}),
    ...(raw.razorpayPaymentId ? { razorpayPaymentId: raw.razorpayPaymentId } : {}),
    ...(raw.razorpayRefundId ? { razorpayRefundId: raw.razorpayRefundId } : {}),
    ...(raw.refundAmountPaise !== undefined ? { refundAmountPaise: raw.refundAmountPaise } : {}),
    ...(raw.refundStatus ? { refundStatus: raw.refundStatus } : {}),
    ...(raw.refundedAt ? { refundedAt: raw.refundedAt } : {}),
    status,
    backendStatus: raw.status,
    ...(raw.canCancel !== undefined ? { canCancel: raw.canCancel } : {}),
    ...(raw.cancellationReason ? { cancellationReason: raw.cancellationReason } : {}),
    ...(raw.cancelledBy ? { cancelledBy: raw.cancelledBy } : {}),
    ...(raw.rejectionReason ? { rejectionReason: raw.rejectionReason } : {}),
    ...(raw.isArchived !== undefined ? { isArchived: Boolean(raw.isArchived) } : {}),
    ...(raw.archivedAt ? { archivedAt: raw.archivedAt } : {}),
    ...(raw.archivedBy ? { archivedBy: raw.archivedBy } : {}),
    ...(raw.archivedByName ? { archivedByName: raw.archivedByName } : {}),
    ...(raw.manualDispatch ? { manualDispatch: raw.manualDispatch } : {}),
    prepMinutes: raw.prepMinutes ?? 15,
    prepExtension: raw.prepExtensionMinutes ?? 0,
    ...(raw.preparingAt ? { preparingAt: raw.preparingAt } : {}),
    ...(raw.estimatedReadyAt ? { estimatedReadyAt: raw.estimatedReadyAt } : {}),
    ...(raw.readyAt ? { readyAt: raw.readyAt } : {}),
    ...(serverClockOffsetMs !== undefined ? { serverClockOffsetMs } : {}),
    notification:
      raw.displayStatus || (raw.status === "CANCELLED" ? "Order Cancelled" : `Status: ${status}`),
  };
}
