// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
import type { Order } from "@/types";

/** The signed-in demo customer used across the storefront account screens. */
export const customerProfile = {
  name: "Aarav Sharma",
  phone: "+91 98000 00001",
  email: "customer.demo@example.in",
  address: "Flat 4B, Sample Residency, Sector 12",
  landmark: "Opposite Park Gate (Demo Address)",
};

/** The customer's own order history (storefront "My Orders"). */
export const customerOrders: Order[] = [
  {
    id: "HOM-4099",
    customerName: customerProfile.name,
    customerPhone: customerProfile.phone,
    address: customerProfile.address,
    landmark: customerProfile.landmark,
    items: [
      { name: "Double Smash Melt", quantity: 2, total: 30, note: "+Cheddar" },
      { name: "Crispy Peri Fries", quantity: 1, total: 5.5 },
      { name: "Belgian Choco Shake", quantity: 1, total: 6.75 },
    ],
    subtotal: 42.25,
    tax: 3.38,
    total: 45.63,
    placedDate: "Dec 9, 2026",
    placedTime: "9:14 PM",
    paymentStatus: "paid",
    payment: "Paid Online",
    status: "Preparing",
    prepMinutes: 20,
    prepExtension: 0,
    notification: "Customer notified via SMS at 9:15 PM",
  },
  {
    id: "HOM-3941",
    customerName: customerProfile.name,
    customerPhone: customerProfile.phone,
    address: customerProfile.address,
    landmark: customerProfile.landmark,
    items: [
      { name: "Charred Basil Margherita", quantity: 1, total: 15 },
      { name: "Smoky Paneer Kathi Roll", quantity: 2, total: 20.5 },
    ],
    subtotal: 35.5,
    tax: 2.84,
    total: 38.34,
    placedDate: "Dec 2, 2026",
    placedTime: "7:45 PM",
    paymentStatus: "paid",
    payment: "Paid Online",
    status: "Completed",
    prepMinutes: 20,
    prepExtension: 0,
    notification: "Order completed",
  },
];

/**
 * DEMO DATA — the sample order drawn in the "Order Details" design (accepted,
 * prep not started). It opens at /orders/HOM-4101 but is not part of the
 * order history list, which follows the "My Orders" design.
 */
export const customerSampleOrders: Order[] = [
  {
    id: "HOM-4101",
    customerName: customerProfile.name,
    customerPhone: customerProfile.phone,
    address: "Flat 4B, Sample Residency, Sector 12",
    landmark: customerProfile.landmark,
    items: [
      { name: "Double Smash Melt", quantity: 2, total: 30, note: "+ Extra Aged Cheddar" },
      { name: "Crispy Peri Fries", quantity: 1, total: 5.5, note: "Regular" },
    ],
    subtotal: 35.5,
    tax: 2.84,
    total: 38.34,
    placedDate: "Dec 9, 2026",
    placedTime: "9:18 PM",
    paymentStatus: "paid",
    payment: "Paid Online",
    status: "Accepted",
    prepMinutes: 20,
    prepExtension: 0,
    notification: "Order accepted",
  },
];
