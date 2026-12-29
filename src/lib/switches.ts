/** On/off choices remembered on the device, and the cookie each is kept in. */
export const SWITCHES = {
  "map-bays": "bays-map",
  "report-colors": "report-colors",
} as const;
export type SwitchName = keyof typeof SWITCHES;
