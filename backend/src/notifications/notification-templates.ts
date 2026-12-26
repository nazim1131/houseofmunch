import type { OrderView } from "../orders/orders.service";
import type { OrderNotificationEventType } from "./schemas/notification-log.schema";

function formatInrPlain(paise: number): string {
  const rupees = (paise / 100).toFixed(paise % 100 === 0 ? 0 : 2);
  return `INR ${rupees}`;
}

export interface ApprovedMessageTemplate {
  templateId: string;
  smsMessage: string;
  variables: Record<string, string>;
  whatsappParameters: string[];
}

export function buildApprovedNotificationTemplate(input: {
  eventType: OrderNotificationEventType;
  order: OrderView;
  reason?: string;
  refundId?: string;
  refundAmountPaise?: number;
}): ApprovedMessageTemplate {
  const orderNumber = input.order.orderNumber;
  const amount = formatInrPlain(input.refundAmountPaise ?? input.order.totalPaise);

  switch (input.eventType) {
    case "ORDER_CREATED":
      return {
        templateId: "hom_order_created",
        smsMessage: `House Of Munch: Order #${orderNumber} (${amount}) created and awaiting payment.`,
        variables: { orderNumber, amount },
        whatsappParameters: [orderNumber, amount],
      };
    case "PAYMENT_CONFIRMED":
    case "NEW_ORDER_REMINDER":
      return {
        templateId: "hom_payment_confirmed",
        smsMessage: `House Of Munch: Payment ${amount} confirmed for Order #${orderNumber}. Kitchen notified.`,
        variables: { orderNumber, amount },
        whatsappParameters: [orderNumber, amount],
      };
    case "ORDER_PREPARING":
      return {
        templateId: "hom_order_status_update",
        smsMessage: `House Of Munch: Order #${orderNumber} is now being prepared.`,
        variables: { orderNumber, status: "Preparing" },
        whatsappParameters: [orderNumber, "Preparing"],
      };
    case "ORDER_READY":
      return {
        templateId: "hom_order_status_update",
        smsMessage: `House Of Munch: Order #${orderNumber} is ready for pickup/handoff.`,
        variables: { orderNumber, status: "Ready" },
        whatsappParameters: [orderNumber, "Ready for Pickup"],
      };
    case "ORDER_COMPLETED":
      return {
        templateId: "hom_order_status_update",
        smsMessage: `House Of Munch: Order #${orderNumber} completed. Enjoy your meal!`,
        variables: { orderNumber, status: "Completed" },
        whatsappParameters: [orderNumber, "Completed"],
      };
    case "ORDER_REJECTED":
      return {
        templateId: "hom_order_cancelled",
        smsMessage: `House Of Munch: Order #${orderNumber} could not be accepted.${input.reason ? ` Reason: ${input.reason}` : ""}`,
        variables: { orderNumber, status: "Rejected" },
        whatsappParameters: [orderNumber, "Rejected"],
      };
    case "ORDER_CANCELLED":
      return {
        templateId: "hom_order_cancelled",
        smsMessage: `House Of Munch: Order #${orderNumber} has been cancelled.`,
        variables: { orderNumber, status: "Cancelled" },
        whatsappParameters: [orderNumber, "Cancelled"],
      };
    case "REFUND_INITIATED":
      return {
        templateId: "hom_refund_status",
        smsMessage: `House Of Munch: Refund of ${amount} initiated for Order #${orderNumber}.`,
        variables: { orderNumber, amount, status: "Initiated" },
        whatsappParameters: [orderNumber, amount, "Initiated"],
      };
    case "REFUND_PROCESSED":
      return {
        templateId: "hom_refund_status",
        smsMessage: `House Of Munch: Refund of ${amount} processed for Order #${orderNumber}.`,
        variables: { orderNumber, amount, status: "Processed" },
        whatsappParameters: [orderNumber, amount, "Processed"],
      };
    case "REFUND_FAILED":
      return {
        templateId: "hom_refund_status",
        smsMessage: `House Of Munch: Refund for Order #${orderNumber} needs attention. Support notified.`,
        variables: { orderNumber, amount, status: "Attention Required" },
        whatsappParameters: [orderNumber, amount, "Failed"],
      };
  }
}
