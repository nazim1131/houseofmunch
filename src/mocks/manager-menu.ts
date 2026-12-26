// DEMO DATA — sample records for the frontend demo only; not real customers, orders or payments.
export interface ManagerMenuAuthorization {
  productId: string;
  available: boolean;
}
/** Only these dishes are delegated to this manager in the supplied design. */
export const managerMenuAuthorizations: readonly ManagerMenuAuthorization[] = [
  { productId: "double-smash-melt", available: true },
  { productId: "belgian-choco-shake", available: false },
];
