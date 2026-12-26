// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface ManagerCustomer {
  name: string;
  phone: string;
  orderId: string;
  area: string;
}
export const managerCustomers: readonly ManagerCustomer[] = [
  {
    name: "Maya Lin",
    phone: "+91 98000 00001",
    orderId: "HOM-4099",
    area: "Sector 12 (Sample Zone)",
  },
  {
    name: "Devon Brooks",
    phone: "+91 98000 00002",
    orderId: "HOM-4097",
    area: "Sector 18 (Sample Zone)",
  },
];
