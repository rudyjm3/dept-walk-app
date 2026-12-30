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
  overhead: ["Pull overstock forward", "Overhead maintenance", "Different product behind", "Missing inventory tag"],
  stock: ["Needs pack down", "Out of stock"],
  signs: ["Shelf maintenance", "Sign or price label issue"],
  location: ["Home location needed", "Secondary location needed", "Wrong location", "Not located", "Bear tag not located", "Wrong item"],
};

export function tagColor(label: string) {
  if (label.startsWith("Open since ")) return TAG_COLORS.carried;
  const family = (Object.keys(FAMILIES) as (keyof typeof FAMILIES)[]).find((k) => FAMILIES[k].includes(label));
  return TAG_COLORS[family ?? "other"];
}

/** Names used before, which older items still have in the database. */
const RENAMED: Record<string, string> = {
  "Shelf maintenance and signage": "Shelf maintenance",
  "Not striped": "Shelf maintenance",
  "Needs fixing": "Shelf maintenance",
  "Signage": "Sign or price label issue",
  "Price sign missing": "Sign or price label issue",
  "Sign missing": "Sign or price label issue",
  "Needs filling": "Needs pack down",
  "In stock / needs filling": "Needs pack down",
  "Overhead: different product behind": "Different product behind",
  "Overhead: tags missing": "Missing inventory tag",
  "Overhead condition": "Overhead maintenance",
  "Pull forward to show SKU": "Pull overstock forward",
  "Home and secondary locations": "Wrong location",
  "Wrong or no location": "Wrong location",
  "Old secondary location": "Wrong location",
  "Not where mapped": "Wrong location",
  "No location": "Home location needed",
  "Not found on floor": "Not located",
  "Needs to be removed": "Remove",
  "Clip strips": "Clip strip",
  "Wing stacks": "Wing stack",
  "Clean and clear": "Clean-up needed",
};
export const issueName = (label: string) => RENAMED[label] ?? label;
