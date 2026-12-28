/** What the loading screen says while a page is on its way, by where the link goes. */
const LABELS: [RegExp, string][] = [
  [/^\/$/, "Loading the dashboard"],
  [/^\/open/, "Loading open items"],
  [/^\/done/, "Loading completed items"],
  [/^\/map/, "Loading the department map"],
  [/^\/aisles\//, "Loading the aisle map"],
  [/^\/bays\//, "Loading the bay"],
  [/^\/fixtures\/strip/, "Loading the clip strip"],
  [/^\/fixtures\/stack/, "Loading the wing stack"],
  [/^\/walk$/, "Loading aisles"],
  [/^\/walks?\//, "Loading the walk"],
  [/^\/audit/, "Loading the bear tag audit"],
  [/^\/sales/, "Loading the sales review"],
  [/^\/stats/, "Loading weekly stats"],
  [/^\/report/, "Loading the report"],
  [/^\/results/, "Loading results"],
  [/^\/setup\/associates/, "Loading associates"],
  [/^\/setup\/aisles/, "Loading aisle setup"],
];

export function loadingLabel(href: string) {
  const path = href.split(/[?#]/)[0];
  return LABELS.find(([pattern]) => pattern.test(path))?.[1] ?? "Loading";
}
