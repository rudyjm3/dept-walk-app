/** Soft colors for the issue tags, one per family of problem. */
export const TAG_COLORS = {
  safety: { fill: "#F6E0DE", ink: "#8A2F28", edge: "#E5BDB9" },
  overhead: { fill: "#E1E9F4", ink: "#2C4C70", edge: "#C2D1E5" },
  stock: { fill: "#F5E9D3", ink: "#73500F", edge: "#E4D0A8" },
  signs: { fill: "#EAE4F2", ink: "#553F77", edge: "#D3C7E4" },
  location: { fill: "#DFEDE9", ink: "#235A4E", edge: "#BFD9D2" },
  carried: { fill: "#7A2E0E", ink: "#FFFFFF", edge: "#7A2E0E" },
  other: { fill: "#EAEAE5", ink: "#474B4C", edge: "#D2D2CA" },
} as const;

const FAMILIES: Record<Exclude<keyof typeof TAG_COLORS, "other" | "carried">, string[]> = {
  safety: ["Safety issue"],
  overhead: ["Overhead: tags missing", "Overhead: different product behind", "Overhead condition"],
  stock: ["In stock / needs filling", "Out of stock", "Needs filling"],
  signs: ["Shelf maintenance", "Signage", "Missing inventory tag", "Pull forward to show SKU", "Not striped", "Price sign missing", "Sign missing"],
  location: ["Home and secondary locations", "No location", "Wrong location", "Old secondary location", "Not where mapped", "Not found on floor", "Not located", "Bear tag not located", "Wrong item"],
};

export function tagColor(label: string) {
  if (label.startsWith("Open since ")) return TAG_COLORS.carried;
  const family = (Object.keys(FAMILIES) as (keyof typeof FAMILIES)[]).find((k) => FAMILIES[k].includes(label));
  return TAG_COLORS[family ?? "other"];
}

/** Items saved before signage got its own tag keep their old name in the database. */
export const issueName = (label: string) => (label === "Shelf maintenance and signage" ? "Shelf maintenance" : label);
