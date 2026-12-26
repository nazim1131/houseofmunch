/**
 * Core backend enums & DTO shapes mirrored from `backend/src/orders/enums/order.enum.ts`,
 * `backend/src/auth/services/auth.service.ts`, `backend/src/dashboard/dashboard.service.ts`,
 * and `backend/src/orders/orders.service.ts`.
 * No business logic is duplicated here — backend remains the single source of truth.
 */

export type BackendRole = "ADMIN" | "MANAGER" | "CUSTOMER";

export type OrderLifecycleStatus =
  | "PENDING_PAYMENT"
  | "PENDING_ACCEPTANCE"
  | "CONFIRMED"
  | "PREPARING"
  | "READY"
  | "COMPLETED"
  | "CANCELLED"
  | "REJECTED";

export type OrderPaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "REFUND_PENDING"
  | "REFUNDED";

export interface OwnerSessionView {
  id: string;
  name: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  role: "admin";
  roleLabel: string;
  permissions: string[];
}

export interface ApiErrorPayload {
  message?: string | string[];
  error?: string;
  statusCode?: number;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface DashboardDateRangeParams {
  from?: string;
  to?: string;
}

export interface PublicStoreStatusView {
  storeOpen: boolean;
  manualStoreOpen: boolean;
  withinScheduledHours: boolean | null;
  timezone: string;
  businessName: string;
  openingTime: string;
  closingTime: string;
  supportPhone: string;
  supportEmail: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  state: string;
  pinCode: string;
  country: string;
}

export interface OrdersStatusCountsSummary {
  totalOrders: number;
  pendingPaymentCount: number;
  pendingAcceptanceCount?: number;
  confirmedCount: number;
  preparingCount: number;
  readyCount: number;
  completedCount: number;
  cancelledCount: number;
  rejectedCount: number;
  activeKitchenCount: number;
}

export interface RevenueSummaryView {
  currency: "INR";
  paidOrdersCount: number;
  paidRevenuePaise: number;
  paidRevenue: number;
  grossOrderValuePaise?: number;
  grossOrderValue?: number;
  netCollectedPaise?: number;
  netCollected?: number;
  averageOrderValuePaise: number;
  averageOrderValue: number;
  refundedOrdersCount: number;
  refundedAmountPaise: number;
  refundedAmount: number;
  refundPendingCount: number;
  refundPendingAmountPaise?: number;
  refundPendingAmount?: number;
  failedPaymentsCount: number;
  pendingPaymentsCount?: number;
}

export interface MenuInventorySummaryView {
  totalCategories: number;
  activeCategories: number;
  totalProducts: number;
  availableProducts: number;
  unavailableProducts: number;
  approvedPriceProducts: number;
}

export interface PopularItemStat {
  productId: string;
  name: string;
  quantitySold: number;
  revenuePaise: number;
  revenue: number;
}

export interface OrderItemAddOnView {
  optionId: string;
  groupId: string;
  groupName: string;
  name: string;
  shortName?: string;
  pricePaise: number;
  price: number;
}

export interface OrderLineItemView {
  productId: string;
  productSlug: string;
  name: string;
  veg: boolean;
  quantity: number;
  unitBasePricePaise: number;
  unitAddOnsPricePaise: number;
  unitPricePaise: number;
  lineTotalPaise: number;
  unitPrice: number;
  lineTotal: number;
  note: string;
  addOns: OrderItemAddOnView[];
}

export interface OrderTaxLineView {
  id: string;
  label: string;
  shortLabel: string;
  ratePercent: number;
  amountPaise: number;
  amount: number;
}

export interface OrderDeliveryView {
  address: string;
  landmark: string;
  contact: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  mapPinLabel?: string;
  deliveryInstructions?: string;
}

export interface OrderManualDispatchView {
  booked: boolean;
  partnerLabel?: string;
  trackingReference?: string;
  notes?: string;
  updatedAt?: string;
}

export interface OrderView {
  _id: string;
  id: string;
  orderNumber: string;
  customerId: string;
  customer: {
    name: string;
    email: string;
    phone: string;
  };
  delivery?: OrderDeliveryView;
  manualDispatch?: OrderManualDispatchView;
  items?: OrderLineItemView[];
  currency: "INR";
  itemsSubtotalPaise?: number;
  addOnsSubtotalPaise?: number;
  subtotalPaise?: number;
  deliveryFeePaise?: number;
  taxTotalPaise?: number;
  totalPaise: number;
  itemsSubtotal?: number;
  addOnsSubtotal?: number;
  subtotal?: number;
  deliveryFee?: number;
  taxTotal?: number;
  total: number;
  taxLines?: OrderTaxLineView[];
  orderNotes?: string;
  prepMinutes: number;
  prepExtensionMinutes: number;
  preparingAt?: string;
  estimatedReadyAt?: string;
  readyAt?: string;
  serverTime?: string;
  status: OrderLifecycleStatus;
  displayStatus: string;
  paymentStatus: OrderPaymentStatus;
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

export interface ListOrdersQueryParams {
  status?: OrderLifecycleStatus;
  archived?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}

export interface UpdateOrderStatusPayload {
  status: OrderLifecycleStatus;
  reason?: string;
  note?: string;
}

export interface UpdateManualDeliveryPayload {
  booked: boolean;
  partnerLabel?: string;
  trackingReference?: string;
  notes?: string;
}

export interface OrderArchiveResult {
  archived: boolean;
  alreadyArchived?: boolean;
  alreadyRestored?: boolean;
  order: OrderView;
}

export interface AdminDashboardView {
  range: { from: string | null; to: string | null };
  store: PublicStoreStatusView;
  ordersSummary: OrdersStatusCountsSummary;
  revenueSummary: RevenueSummaryView;
  menuSummary: MenuInventorySummaryView;
  customerSummary: {
    totalCustomers: number;
    activeCustomers: number;
    pendingVerificationCustomers: number;
    disabledCustomers: number;
  };
  popularItems: PopularItemStat[];
  recentOrders: OrderView[];
}

export interface AdminAnalyticsCategoryStat {
  categoryName: string;
  ordersCount: number;
  quantitySold?: number;
  revenuePaise: number;
  revenue: number;
  sharePercent: number;
}

export interface AdminAnalyticsDailyPoint {
  date: string;
  paidOrderCount: number;
  revenuePaise: number;
  revenue: number;
}

export interface AdminAnalyticsHourlyPoint {
  hour: string;
  paidOrderCount: number;
  revenuePaise: number;
  revenue: number;
}

export interface AdminAnalyticsView {
  range: { from: string | null; to: string | null };
  summary: OrdersStatusCountsSummary & RevenueSummaryView;
  categoryBreakdown: AdminAnalyticsCategoryStat[];
  topProducts: PopularItemStat[];
  topProductsByRevenue?: PopularItemStat[];
  dailySeries: AdminAnalyticsDailyPoint[];
  hourlySeries?: AdminAnalyticsHourlyPoint[];
}

export interface AdminPaymentLedgerRow {
  orderId: string;
  orderNumber: string;
  customerName: string;
  currency: "INR";
  totalPaise: number;
  total: number;
  orderStatus: OrderLifecycleStatus;
  paymentStatus: OrderPaymentStatus;
  paymentMethod?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpayRefundId?: string;
  refundAmountPaise?: number;
  refundStatus?: string;
  paymentFailureReason?: string;
  createdAt?: string;
}

export interface AdminPaymentsLedgerView {
  summary: RevenueSummaryView;
  items: AdminPaymentLedgerRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface ListAdminPaymentsParams extends DashboardDateRangeParams {
  paymentStatus?: OrderPaymentStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export interface CustomerInsightRow {
  customerId: string;
  name: string;
  paidOrdersCount: number;
  totalSpentPaise: number;
  totalSpent: number;
  lastOrderAt?: string;
}

export interface PaginatedCustomerInsightsView {
  items: CustomerInsightRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface CustomerInsightsQueryParams extends DashboardDateRangeParams {
  sortBy?: "frequency" | "spending" | "recent";
  page?: number;
  limit?: number;
}

export interface AdminCustomerAnalyticsView {
  range: {
    from: string | null;
    to: string | null;
    previousFrom: string | null;
    previousTo: string | null;
  };
  customerOverview: {
    totalRegisteredCustomers: number;
    newCustomersInPeriod: number;
    newBuyingCustomers: number;
    returningCustomers: number;
    customersWithPaidOrders: number;
    customersWithNoPaidOrders: number;
    unlinkedPaidOrdersCount: number;
  };
  repeatPurchase: {
    repeatCustomerRatePercent: number;
    customersWith2PlusOrders: number;
    customersWith3PlusOrders: number;
    customersWith5PlusOrders: number;
    averagePaidOrdersPerCustomer: number;
    returningCustomerRevenuePaise: number;
    returningCustomerRevenue: number;
  };
  orderingBehaviour: {
    peakHours: {
      hour: string;
      orderCount: number;
      revenuePaise: number;
      revenue: number;
    }[];
    weekdayBreakdown: {
      weekday: string;
      weekdayIndex: number;
      orderCount: number;
      revenuePaise: number;
      revenue: number;
    }[];
    avgHoursBetweenPurchases: number | null;
    newCustomerOrdersCount: number;
    returningCustomerOrdersCount: number;
    newCustomerRevenuePaise: number;
    newCustomerRevenue: number;
    returningCustomerRevenuePaise: number;
    returningCustomerRevenue: number;
  };
  growthComparison: {
    hasPreviousPeriod: boolean;
    current: {
      revenuePaise: number;
      revenue: number;
      ordersCount: number;
      buyingCustomersCount: number;
      newCustomersCount: number;
    };
    previous: {
      revenuePaise: number;
      revenue: number;
      ordersCount: number;
      buyingCustomersCount: number;
      newCustomersCount: number;
    } | null;
    revenueGrowthPercent: number | null;
    ordersGrowthPercent: number | null;
    customersGrowthPercent: number | null;
    newCustomersGrowthPercent: number | null;
  };
}

export interface RealtimeOrderEventPayload {
  order?: OrderView;
}

export interface RealtimeKitchenEventPayload {
  event?: string;
  order?: Partial<OrderView> & {
    _id: string;
    id: string;
    orderNumber: string;
    status: OrderLifecycleStatus;
    updatedAt?: string;
  };
}

export interface RealtimeNotificationEventPayload {
  notification?: {
    id?: string;
    _id?: string;
    type?: string;
    title?: string;
    createdAt?: string;
  };
}

export type InAppNotificationCategory = "Orders" | "Kitchen" | "System" | "Payments";

export interface InAppNotificationView {
  id: string;
  targetRole: BackendRole;
  category: InAppNotificationCategory;
  eventType: string;
  title: string;
  description: string;
  orderId?: string;
  orderNumber?: string;
  actionable: boolean;
  read: boolean;
  createdAt?: string;
}

export interface PaginatedInAppNotificationsView {
  items: InAppNotificationView[];
  unreadCount: number;
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface RegisterPushTokenPayload {
  token: string;
  platform: "android";
  deviceId?: string;
  deviceName?: string;
  appVersion?: string;
}

export interface DevicePushTokenView {
  id: string;
  platform: "android";
  deviceId?: string;
  deviceName?: string;
  appVersion?: string;
  active: boolean;
  lastSeenAt: string;
}

export type StoreOverrideMode = "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED";

export interface StoreSettingsView extends PublicStoreStatusView {
  overrideMode?: StoreOverrideMode;
  effectiveSource?: "SCHEDULE" | "MANUAL_OVERRIDE" | "DEFAULT";
  nextOpeningAt?: string | null;
  nextClosingAt?: string | null;
  nextOpeningLabel?: string | null;
  nextClosingLabel?: string | null;
  overrideExpiresAt?: string | null;
  closedMessage?: string;
  maxPrepExtensionMinutes: number;
  taxRatePercent: number | null;
  taxLabel: string;
  taxShortLabel: string;
  autoAcceptPaidOrders: boolean;
  deliveryNotes: string;
  configurationGaps: string[];
  updatedBy?: string;
  updatedAt?: string;
}

export interface UpdateStoreSettingsPayload {
  storeOpen?: boolean;
  overrideMode?: StoreOverrideMode;
  openingTime?: string;
  closingTime?: string;
}

export interface CategoryView {
  _id: string;
  id: string;
  slug: string;
  name: string;
  displayName: string;
  description: string;
  image: string;
  active: boolean;
  displayOrder: number;
  itemCount: number;
}

export interface ProductView {
  _id: string;
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  categoryObjectId: string;
  categoryName?: string;
  description: string;
  shortDescription?: string;
  price: number | null;
  priceApproved: boolean;
  discountedPrice: number | null;
  veg: boolean;
  image: string;
  available: boolean;
  featured: boolean;
  displayOrder: number;
}

export interface ListProductsQueryParams {
  category?: string;
  search?: string;
  available?: boolean;
  page?: number;
  limit?: number;
}

export interface ChangeStaffPasswordPayload {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}


