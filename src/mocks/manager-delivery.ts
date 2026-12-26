// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface ManagerDelivery {
  orderId: string;
  address: string;
  status: string;
  collected: boolean;
}
export const managerDeliveries: readonly ManagerDelivery[] = [
  {
    orderId: "HOM-4099",
    address: "Flat 4B, Sample Residency, Sector 12 (Opposite Park Gate)",
    status: "Preparing for Handoff",
    collected: false,
  },
  {
    orderId: "HOM-4095",
    address: "301 Station Road, Suite 2",
    status: "Picked Up by Partner",
    collected: true,
  },
];
