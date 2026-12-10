import {
  customType,
  index,
  integer,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

export * from "./auth-schema";

/** A PostgreSQL `ltree` path, such as `world.europe.fr.r11.d75.c75056`. */
const ltree = customType<{ data: string }>({
  dataType: () => "ltree",
});

/**
 * The community rules that every moderation decision must cite.
 * The text is shown to users, so it is in French.
 */
export const rulebookRules = pgTable("rulebook_rules", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  /** Position in the rulebook, starting at 1. */
  number: smallint().notNull().unique(),
  title: text().notNull(),
  description: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
});

/** The six levels of the areas tree, from the largest to the smallest. */
export const areaLevel = pgEnum("area_level", [
  "world",
  "continent",
  "country",
  "region",
  "department",
  "commune",
]);

/**
 * Every place a proposal can belong to, as one tree.
 * `path` lists the area and all its ancestors, so finding everything inside
 * an area (or everything above it) is a single indexed query.
 */
export const areas = pgTable(
  "areas",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    level: areaLevel().notNull(),
    /** Official code: ISO 3166 for countries, INSEE for French areas. */
    code: text().notNull(),
    /** Display name, in French. */
    name: text().notNull(),
    /** The name without accents or hyphens, for searching (see toSearchText). */
    searchName: text().notNull().default(""),
    path: ltree().notNull().unique(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    unique().on(table.level, table.code),
    index("areas_path_gist").using("gist", table.path),
  ],
);

/**
 * Each person's home commune. The levels above it (département, région,
 * country, and so on) come from the commune's path in `areas`.
 */
export const homeAreas = pgTable("home_areas", {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  areaId: integer()
    .notNull()
    .references(() => areas.id),
  /** When the commune was last chosen, to limit how often it changes. */
  chosenAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
