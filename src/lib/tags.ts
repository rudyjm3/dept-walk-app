/** Soft colors for the issue tags, one per family of problem. */
export const TAG_COLORS = {
  safety: { fill: "#F6E0DE", ink: "#8A2F28", edge: "#E5BDB9" },
  overhead: { fill: "#E1E9F4", ink: "#2C4C70", edge: "#C2D1E5" },
  stock: { fill: "#F5E9D3", ink: "#73500F", edge: "#E4D0A8" },
  signs: { fill: "#EAE4F2", ink: "#553F77", edge: "#D3C7E4" },
  location: { fill: "#dff0f2", ink: "#1f5560", edge: "#b9d8dd" },
  carried: { fill: "#7A2E0E", ink: "#FFFFFF", edge: "#7A2E0E" },
  other: { fill: "#EAEAE5", ink: "#474B4C", edge: "#D2D2CA" },
} as const;

const FAMILIES: Record<Exclude<keyof typeof TAG_COLORS, "other" | "carried">, string[]> = {
  safety: ["Safety issue"],
  overhead: ["Overhead: tags missing", "Different product behind", "Overhead condition", "Missing inventory tag", "Pull forward to show SKU"],
  stock: ["In stock / needs filling", "Out of stock", "Needs filling"],
  signs: ["Shelf maintenance", "Signage", "Not striped", "Price sign missing", "Sign missing"],
  location: ["Wrong or no location", "No location", "Wrong location", "Old secondary location", "Not where mapped", "Not found on floor", "Not located", "Bear tag not located", "Wrong item"],
};

export function tagColor(label: string) {
  if (label.startsWith("Open since ")) return TAG_COLORS.carried;
  const family = (Object.keys(FAMILIES) as (keyof typeof FAMILIES)[]).find((k) => FAMILIES[k].includes(label));
  return TAG_COLORS[family ?? "other"];
}

/** Names used before, which older items still have in the database. */
const RENAMED: Record<string, string> = {
  "Shelf maintenance and signage": "Shelf maintenance",
  "Overhead: different product behind": "Different product behind",
  "Home and secondary locations": "Wrong or no location",
  "Clip strips": "Clip strip",
  "Wing stacks": "Wing stack",
  "Clean and clear": "Clean-up needed",
};
export const issueName = (label: string) => RENAMED[label] ?? label;
