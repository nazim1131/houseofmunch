// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export const notificationsData = {
  notifications: [
    {
      id: "1",
      title: "New Order #HOM-4098 Received",
      text: "Maya Lin • ₹32.50 Paid Online • Just now",
      category: "Orders",
      read: false,
    },
    {
      id: "2",
      title: "Prep Time Extended (+5m) — #HOM-4097",
      text: "Customer Devon Brooks notified via SMS • 12 mins ago",
      category: "Order Update",
      read: false,
    },
    {
      id: "3",
      title: "Payment Failed Alert — #HOM-4098-A",
      text: "Gateway declined card authorization • 18 mins ago",
      category: "System",
      read: false,
    },
  ],
  filters: ["All", "Unread", "Orders", "Order Update", "System"],
  enabled: true,
};
