// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export const paymentsData = {
  payments: [
    {
      id: "#HOM-4099",
      customer: "Maya Lin",
      method: "UPI / Card (Sample)",
      amount: "₹45.63",
      date: "Dec 9, 9:14 PM",
      status: "Successful",
    },
    {
      id: "#HOM-4098",
      customer: "Elena Rostova",
      method: "Card (Sample)",
      amount: "₹29.10",
      date: "Dec 9, 9:09 PM",
      status: "Failed",
    },
  ],
  filters: ["All payments", "Successful", "Failed", "Refunded"],
};
