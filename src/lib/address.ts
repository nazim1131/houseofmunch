/** Street part of an address for compact labels: "418 Oakwood Ave, Apt 4B, Market District" -> "418 Oakwood Ave, Apt 4B". */
export function shortAddress(address: string): string {
  return address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(", ");
}
