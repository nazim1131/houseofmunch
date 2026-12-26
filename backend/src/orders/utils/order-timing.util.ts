import { OrderLifecycleStatus } from "../enums/order.enum";

export interface PrepTimingFields {
  preparingAt?: string;
  estimatedReadyAt?: string;
  readyAt?: string;
  serverTime: string;
}

export function computeEstimatedReadyAt(
  preparingAt: Date,
  prepMinutes: number,
  prepExtensionMinutes: number,
): Date {
  const totalMinutes = Math.max(1, prepMinutes) + Math.max(0, prepExtensionMinutes);
  return new Date(preparingAt.getTime() + totalMinutes * 60_000);
}

export function serializeOrderPrepTiming(doc: {
  status: OrderLifecycleStatus;
  prepMinutes?: number;
  prepExtensionMinutes?: number;
  preparingAt?: Date | string;
  estimatedReadyAt?: Date | string;
  readyAt?: Date | string;
}): PrepTimingFields {
  const preparingAtDate = doc.preparingAt ? new Date(doc.preparingAt) : undefined;
  const estimatedReadyAtDate = doc.estimatedReadyAt
    ? new Date(doc.estimatedReadyAt)
    : doc.status === OrderLifecycleStatus.PREPARING && preparingAtDate
      ? computeEstimatedReadyAt(
          preparingAtDate,
          doc.prepMinutes ?? 15,
          doc.prepExtensionMinutes ?? 0,
        )
      : undefined;
  const readyAtDate = doc.readyAt ? new Date(doc.readyAt) : undefined;

  return {
    ...(preparingAtDate ? { preparingAt: preparingAtDate.toISOString() } : {}),
    ...(estimatedReadyAtDate ? { estimatedReadyAt: estimatedReadyAtDate.toISOString() } : {}),
    ...(readyAtDate ? { readyAt: readyAtDate.toISOString() } : {}),
    serverTime: new Date().toISOString(),
  };
}
