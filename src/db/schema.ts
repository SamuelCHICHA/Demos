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
