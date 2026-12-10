import { readFileSync } from "node:fs";
import path from "node:path";

import type { areas } from "./schema";

/** Folder holding the INSEE Code officiel géographique files. */
export const COG_DIR = path.join(process.cwd(), "data", "cog-2026");

export type AreaInput = Pick<
  typeof areas.$inferInsert,
  "level" | "code" | "name" | "path"
>;

/**
 * Reads an INSEE CSV file. Every field is wrapped in double quotes and
 * separated by commas, with a header row first.
 */
export function readCsv(fileName: string): Record<string, string>[] {
  const text = readFileSync(path.join(COG_DIR, fileName), "utf8");
  const [header, ...lines] = text.trim().split(/\r?\n/);
  const parse = (line: string) => line.slice(1, -1).split('","');
  const columns = parse(header);

  return lines.map((line) => {
    const values = parse(line);
    if (values.length !== columns.length) {
      throw new Error(`Unexpected line in ${fileName}: ${line}`);
    }
    return Object.fromEntries(columns.map((column, i) => [column, values[i]]));
  });
}

/** Turns an official code into a valid ltree label, such as `2A004` → `2a004`. */
const label = (code: string) => code.toLowerCase();

const WORLD = "world";
const EUROPE = `${WORLD}.europe`;
const FRANCE = `${EUROPE}.fr`;

/**
 * Builds the areas tree for France from the INSEE files, with the world,
 * Europe and France above it. Overseas régions sit under France, since the
 * tree follows who governs an area, not where it is on the map.
 */
export function buildFranceAreas(): AreaInput[] {
  const result: AreaInput[] = [
    { level: "world", code: "WORLD", name: "Monde", path: WORLD },
    { level: "continent", code: "EU", name: "Europe", path: EUROPE },
    { level: "country", code: "FR", name: "France", path: FRANCE },
  ];

  const regionPaths = new Map<string, string>();
  for (const row of readCsv("v_region_2026.csv")) {
    const regionPath = `${FRANCE}.r${label(row.REG)}`;
    regionPaths.set(row.REG, regionPath);
    result.push({
      level: "region",
      code: row.REG,
      name: row.LIBELLE,
      path: regionPath,
    });
  }

  const departmentPaths = new Map<string, string>();
  for (const row of readCsv("v_departement_2026.csv")) {
    const regionPath = regionPaths.get(row.REG);
    if (!regionPath) throw new Error(`Unknown région ${row.REG}`);
    const departmentPath = `${regionPath}.d${label(row.DEP)}`;
    departmentPaths.set(row.DEP, departmentPath);
    result.push({
      level: "department",
      code: row.DEP,
      name: row.LIBELLE,
      path: departmentPath,
    });
  }

  for (const row of readCsv("v_commune_2026.csv")) {
    // Keep current communes only: skip Paris, Lyon and Marseille
    // arrondissements and former communes merged into another one.
    if (row.TYPECOM !== "COM") continue;
    const departmentPath = departmentPaths.get(row.DEP);
    if (!departmentPath) throw new Error(`Unknown département ${row.DEP}`);
    result.push({
      level: "commune",
      code: row.COM,
      name: row.LIBELLE,
      path: `${departmentPath}.c${label(row.COM)}`,
    });
  }

  return result;
}
