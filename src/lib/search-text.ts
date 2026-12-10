/**
 * Puts a name into the form used for searching: lowercase, without accents,
 * with hyphens and apostrophes as spaces. "Saint-Étienne" and
 * "saint etienne" both become "saint etienne".
 */
export function toSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[-'’]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}
