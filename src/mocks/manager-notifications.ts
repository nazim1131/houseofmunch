// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface ManagerNotification {
  id: string;
  title: string;
  description: string;
  actionable: boolean;
}
export const managerNotifications: readonly ManagerNotification[] = [
  {
    id: "incoming-4098",
    title: "Incoming Order #HOM-4098",
    description: "Requires manager acceptance • Just now",
    actionable: true,
  },
  {
    id: "partner-4095",
    title: "External Partner Arrived for #HOM-4095",
    description: "MetroCourier partner at pickup counter • 4 mins ago",
    actionable: false,
  },
];
