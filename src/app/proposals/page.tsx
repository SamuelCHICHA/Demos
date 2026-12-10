import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getAreaChain, getHomeArea } from "@/db/home-areas";
import {
  areaKey,
  countProposals,
  listProposals,
  PROPOSAL_STAGES,
  type ProposalStage,
} from "@/db/proposals";
import {
  PROPOSAL_CATEGORIES,
  type ProposalCategory,
} from "@/lib/proposal-categories";
import { getSession } from "@/lib/session";

/** Visitors see the levels of Paris, the pilot city. */
const PILOT_COMMUNE = "75056";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("FeedPage");
  return { title: t("title") };
}

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

function pick<T extends string>(value: string, allowed: readonly T[]) {
  return (allowed as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}

const fieldClass =
  "min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3";

async function Feed({ searchParams }: { searchParams: SearchParams }) {
  const session = await getSession();
  const home = session ? await getHomeArea(session.user.id) : null;
  const [chain, params, t, tForm, tProposal, format] = await Promise.all([
    home ? home.levels : getAreaChain(PILOT_COMMUNE),
    searchParams,
    getTranslations("FeedPage"),
    getTranslations("DraftForm"),
    getTranslations("ProposalPage"),
    getFormatter(),
  ]);

  // Smallest first, as on the draft form.
  const areas = chain
    .map((area) => ({
      key: areaKey(area),
      label:
        area.level === "world"
          ? area.name
          : tForm("area.option", {
              name: area.name,
              level: tForm(`levels.${area.level}`),
            }),
    }))
    .reverse();
  const areaKeys = areas.map((area) => area.key);
  const area = pick(first(params.area), areaKeys) ?? areaKeys[0]!;
  const category = pick<ProposalCategory>(
    first(params.category),
    PROPOSAL_CATEGORIES,
  );
  const stage = pick<ProposalStage>(first(params.stage), PROPOSAL_STAGES);
  const sort =
    pick(first(params.sort), ["cosigners", "newest"] as const) ?? "endsAt";
  const search = first(params.q).slice(0, 100);

  const [proposals, counts] = await Promise.all([
    listProposals({ area, category, stage, search, sort }),
    countProposals(areaKeys, { category, stage, search }),
  ]);
  /** The feed of another level, keeping the search and filters. */
  const levelHref = (key: string) => {
    const query = new URLSearchParams({ area: key });
    if (search) query.set("q", search);
    if (category) query.set("category", category);
    if (stage) query.set("stage", stage);
    if (sort !== "endsAt") query.set("sort", sort);
    return `/proposals?${query}`;
  };
  const areaLabel = areas.find((option) => option.key === area)!.label;

  return (
    <>
      {!home && <p className="text-muted">{t("visitorAreas")}</p>}

      <nav aria-labelledby="titre-niveaux" className="flex flex-col gap-2">
        <h2 id="titre-niveaux" className="text-xl font-semibold">
          {t("levelsTitle")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {areas.map((option) => (
            <li key={option.key}>
              <Link
                href={levelHref(option.key)}
                aria-current={option.key === area ? "page" : undefined}
                className="aria-[current=page]:bg-foreground aria-[current=page]:text-background inline-flex min-h-11 items-center rounded-md border border-current/30 px-3 aria-[current=page]:font-medium"
              >
                {t("levelLink", {
                  label: option.label,
                  count: counts.get(option.key) ?? 0,
                })}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <search aria-labelledby="titre-filtres">
        <Form
          action="/proposals"
          className="flex flex-col gap-4 rounded-md border border-current/30 p-4"
        >
          <h2 id="titre-filtres" className="text-xl font-semibold">
            {t("filtersTitle")}
          </h2>
          {/* Searching stays on the level chosen above. */}
          <input type="hidden" name="area" value={area} />
          <div className="flex flex-col gap-2">
            <label htmlFor="recherche" className="font-medium">
              {t("search")}
            </label>
            <p id="recherche-aide" className="text-muted text-sm">
              {t("searchHint")}
            </p>
            <input
              id="recherche"
              name="q"
              type="search"
              defaultValue={search}
              maxLength={100}
              enterKeyHint="search"
              autoComplete="off"
              aria-describedby="recherche-aide"
              className={fieldClass}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <label htmlFor="theme" className="font-medium">
                {t("category")}
              </label>
              <select
                id="theme"
                name="category"
                defaultValue={category ?? ""}
                className={fieldClass}
              >
                <option value="">{t("anyCategory")}</option>
                {PROPOSAL_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {tForm(`categories.${value}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="etape" className="font-medium">
                {t("stage")}
              </label>
              <select
                id="etape"
                name="stage"
                defaultValue={stage ?? ""}
                className={fieldClass}
              >
                <option value="">{t("anyStage")}</option>
                {PROPOSAL_STAGES.map((value) => (
                  <option key={value} value={value}>
                    {tProposal(`stages.${value}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor="ordre" className="font-medium">
                {t("sort")}
              </label>
              <select
                id="ordre"
                name="sort"
                defaultValue={sort}
                className={fieldClass}
              >
                <option value="endsAt">{t("sortEndsAt")}</option>
                <option value="cosigners">{t("sortCosigners")}</option>
                <option value="newest">{t("sortNewest")}</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="bg-foreground text-background min-h-11 self-start rounded-md px-4 font-medium focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-(--focus)"
          >
            {t("submit")}
          </button>
        </Form>
      </search>

      <section
        aria-labelledby="titre-resultats"
        className="flex flex-col gap-4"
      >
        <h2 id="titre-resultats" className="text-xl font-semibold">
          {t("results", { count: proposals.length, area: areaLabel })}
        </h2>
        {proposals.length === 0 ? (
          <p>{t("empty")}</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {proposals.map((proposal) => (
              <li
                key={proposal.id}
                className="flex flex-col gap-2 rounded-md border border-current/30 p-4"
              >
                <h3 className="text-lg font-medium">
                  <Link
                    href={`/proposals/${proposal.id}`}
                    className="underline underline-offset-4"
                  >
                    {proposal.title}
                  </Link>
                </h3>
                <p className="line-clamp-3 text-pretty">{proposal.purpose}</p>
                <p className="text-muted text-sm">
                  {tForm(`categories.${proposal.category}`)}
                  {" · "}
                  {tProposal(`stages.${proposal.status}`)}
                  {" · "}
                  {t("cosigners", { count: proposal.cosigners })}
                  {proposal.endsAt && (
                    <>
                      {" · "}
                      {t("endsAt", {
                        date: format.dateTime(proposal.endsAt, {
                          dateStyle: "long",
                        }),
                      })}
                    </>
                  )}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default async function FeedPage({
  searchParams,
}: PageProps<"/proposals">) {
  const t = await getTranslations("FeedPage");

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight">{t("title")}</h1>
      <p className="text-pretty">{t("intro")}</p>
      <Link
        href="/proposals/new"
        className="self-start font-medium underline underline-offset-4"
      >
        {t("write")}
      </Link>
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
