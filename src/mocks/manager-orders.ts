// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
import type { OrderStatus } from "@/types";
export interface ManagerStatusFilter {
  value: "All" | OrderStatus;
  label: string;
}
export const managerStatusFilters: readonly ManagerStatusFilter[] = [
  { value: "All", label: "All orders" },
  { value: "New", label: "New / Awaiting Acceptance" },
  { value: "Pending", label: "Pending Payment" },
  { value: "Accepted", label: "Accepted" },
  { value: "Preparing", label: "Preparing" },
  { value: "Ready for Pickup", label: "Ready for Pickup" },
  { value: "Completed", label: "Completed" },
  { value: "Cancelled", label: "Cancelled" },
  { value: "Rejected", label: "Rejected" },
];
export const managerStations: Readonly<Record<string, string>> = {
  "Double Smash Melt": "Grill Station",
  "Crispy Peri Fries": "Fryer Station",
  "Peri Fries": "Fryer Station",
  "Belgian Choco Shake": "Cold Bar",
  "Belgian Shake": "Cold Bar",
  "Charred Basil Margherita": "Pizza Station",
  "Charred Margherita": "Pizza Station",
  "Smoky Paneer Kathi Roll": "Grill Station",
  "Nashville Hot Crunch Burger": "Grill Station",
  "Grilled Club": "Grill Station",
  "Aloo Pyaaz Stuffed Paratha": "Grill Station",
};
