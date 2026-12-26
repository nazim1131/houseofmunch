import type { OrderNotificationEventType } from "../notifications/schemas/notification-log.schema";
import type { OrderView } from "../orders/orders.service";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatInrFromPaise(paise: number): string {
  const rupees = (paise / 100).toLocaleString("en-IN", {
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `₹${rupees}`;
}

export function buildOrderLifecycleEmail(input: {
  eventType: OrderNotificationEventType;
  order: OrderView;
  reason?: string;
  refundId?: string;
  refundAmountPaise?: number;
}): { subject: string; htmlContent: string; textContent: string } {
  const { eventType, order } = input;
  const customerName = escapeHtml(order.customer.name || "Customer");
  const orderNumber = escapeHtml(order.orderNumber);
  const totalFormatted = formatInrFromPaise(order.totalPaise);

  let headline = `Order #${order.orderNumber} Update`;
  let summary = `Your order status is now ${order.displayStatus}.`;

  switch (eventType) {
    case "ORDER_CREATED":
      headline = `Order #${order.orderNumber} Created`;
      summary = `Your order for ${totalFormatted} is created and awaiting payment verification.`;
      break;
    case "PAYMENT_CONFIRMED":
      headline = `Payment Confirmed — Order #${order.orderNumber}`;
      summary = `Thank you! Payment of ${totalFormatted} is verified and your order has been sent to our kitchen.`;
      break;
    case "ORDER_PREPARING":
      headline = `Preparing Your Order #${order.orderNumber}`;
      summary = `Our kitchen is freshly preparing your order (est. ${order.prepMinutes + order.prepExtensionMinutes} mins).`;
      break;
    case "ORDER_READY":
      headline = `Order #${order.orderNumber} Is Ready`;
      summary = `Your order is packed and ready for delivery handoff.`;
      break;
    case "ORDER_COMPLETED":
      headline = `Order #${order.orderNumber} Completed`;
      summary = `Your order has been handed off/completed. Enjoy your meal from House Of Munch!`;
      break;
    case "ORDER_REJECTED":
      headline = `Order #${order.orderNumber} Could Not Be Fulfilled`;
      summary = `Your order was rejected by the kitchen.${input.reason ? ` Reason: ${input.reason}` : ""}`;
      break;
    case "ORDER_CANCELLED":
      headline = `Order #${order.orderNumber} Cancelled`;
      summary = `Your order has been cancelled.${input.reason ? ` Reason: ${input.reason}` : ""}`;
      break;
    case "REFUND_INITIATED":
      headline = `Refund Initiated — Order #${order.orderNumber}`;
      summary = `A refund of ${formatInrFromPaise(input.refundAmountPaise ?? order.totalPaise)} has been initiated${input.refundId ? ` (Ref: ${input.refundId})` : ""}.`;
      break;
    case "REFUND_PROCESSED":
      headline = `Refund Processed — Order #${order.orderNumber}`;
      summary = `Your refund of ${formatInrFromPaise(input.refundAmountPaise ?? order.totalPaise)} has been processed${input.refundId ? ` (Ref: ${input.refundId})` : ""}.`;
      break;
    case "REFUND_FAILED":
      headline = `Refund Attention Required — Order #${order.orderNumber}`;
      summary = `We could not complete your automatic refund yet${input.refundId ? ` (Ref: ${input.refundId})` : ""}. Our support team will reconcile it promptly.`;
      break;
  }

  const itemLinesHtml = (order.items ?? [])
    .map(
      (item) =>
        `<li>${item.quantity} × ${escapeHtml(item.name)} — ${formatInrFromPaise(item.lineTotalPaise)}</li>`,
    )
    .join("");
  const itemLinesText = (order.items ?? [])
    .map((item) => `- ${item.quantity} x ${item.name} (${formatInrFromPaise(item.lineTotalPaise)})`)
    .join("\n");

  const htmlContent = [
    `<div style="font-family: Arial, sans-serif; color: #1f1a17; max-width: 560px; margin: 0 auto;">`,
    `  <h2 style="color: #8c1d18; margin-bottom: 8px;">${escapeHtml(headline)}</h2>`,
    `  <p>Hello ${customerName},</p>`,
    `  <p>${escapeHtml(summary)}</p>`,
    itemLinesHtml ? `  <p><strong>Items:</strong></p><ul>${itemLinesHtml}</ul>` : "",
    `  <p><strong>Order Total:</strong> ${escapeHtml(totalFormatted)}</p>`,
    `  <p style="font-size: 12px; color: #6b625c;">House Of Munch — Order #${orderNumber}</p>`,
    `</div>`,
  ]
    .filter(Boolean)
    .join("\n");

  const textContent = [
    headline,
    "",
    `Hello ${order.customer.name || "Customer"},`,
    summary,
    itemLinesText ? `\nItems:\n${itemLinesText}` : "",
    `\nOrder Total: ${totalFormatted}`,
    `Order Number: #${order.orderNumber}`,
  ]
    .filter(Boolean)
    .join("\n");

  return {
    subject: headline,
    htmlContent,
    textContent,
  };
}
