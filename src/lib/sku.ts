/** SKUs are stored as digits only: 6 digits, or 10. Pasting with dashes works. */
export function parseSku(input: string): string | null {
  const digits = input.replace(/[\s-]/g, "");
  return /^(\d{6}|\d{10})?$/.test(digits) ? digits : null;
}

export function formatSku(digits: string): string {
  if (digits.length === 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length === 10) return `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}`;
  return digits;
}
