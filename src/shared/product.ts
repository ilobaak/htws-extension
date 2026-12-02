export const PRODUCT_NAME = "Tab Offloader - RAM Saving Tab Manager";
export const PRODUCT_SHORT_NAME = "Tab Offloader";

export function isSupportedProductName(value: unknown): boolean {
  return (
    value === PRODUCT_NAME || value === "Hibernate Tabs, Windows, and Sessions"
  );
}
