// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface SavedAddress {
  id: string;
  label: string;
  address: string;
  landmark: string;
  latitude?: number;
  longitude?: number;
  formattedAddress?: string;
  isDefault: boolean;
}
export const savedAddresses: SavedAddress[] = [
  {
    id: "home",
    label: "Home",
    address: "Flat 4B, Sample Residency, Sector 12",
    landmark: "Opposite Park Gate (Demo Address)",
    isDefault: true,
  },
  {
    id: "studio",
    label: "Work",
    address: "Floor 3, Sample Trade Tower, Main Road",
    landmark: "Near Metro Exit (Demo Address)",
    isDefault: false,
  },
];
export const contactDetails: {
  kitchen: string;
  address: string;
  phone: string;
  hours: string;
  email: string;
  mapLabel: string;
} = {
  kitchen: "House of Munch Cloud Kitchen",
  address: "Demo Kitchen Address, Sector 12, Noida, Uttar Pradesh, 201301, India",
  phone: "+91 98000 00000",
  hours: "11:00 AM – 11:30 PM IST",
  email: "support@houseofmunch.in",
  mapLabel: "House of Munch Kitchen • Location Configured in Store Settings",
};

export interface OtpDemoConfig {
  email: string;
  initialDigits: string[];
  resendSeconds: number;
}
export const otpDemoConfig: OtpDemoConfig = {
  email: "",
  initialDigits: ["", "", "", "", "", ""],
  resendSeconds: 30,
};
