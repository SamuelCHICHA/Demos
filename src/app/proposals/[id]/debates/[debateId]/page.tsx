import type { Metadata } from "next";
import { io } from "next/cache";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";

import { getDebate, listMessages, messageBlock } from "@/db/debates";
import { debateState } from "@/lib/debates";
import { getSession } from "@/lib/session";

import { BlockedText } from "../../../debates/blocked-link";
import { CancelDebate } from "../../../debates/cancel-debate";
import {
  DebateRoom,
  MessageForm,
  RefreshAt,
} from "../../../debates/debate-room";

type Params = Promise<{ id: string; debateId: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

async function findDebate(params: Params) {
  const { id, debateId } = await params;
  if (!/^\d{1,9}$/.test(id) || !/^\d{1,9}$/.test(debateId)) return null;
  return getDebate(Number(debateId), Number(id));
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const debate = await findDebate(params);
  const t = await getTranslations("Debates");
  return { title: debate?.topic ?? t("title") };
}

async function Debate({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const debate = await findDebate(params);
  if (!debate || debate.proposalStatus === "draft") notFound();
  const session = await getSession();
  const viewerId = session?.user.id ?? null;
  // What the page shows depends on the time of the request.
  await io();
  const now = new Date();
  const state = debateState(debate, now);
  const [t, messages, blocked, { programme }] = await Promise.all([
    getTranslations("Debates"),
    state === "live" || state === "ended"
      ? listMessages(debate.id)
      : Promise.resolve([]),
    state === "live" ? messageBlock(viewerId, debate.id, now) : undefined,
    searchParams,
  ]);

  const when = t("when", { start: debate.startsAt, end: debate.endsAt });
  const blockedLink =
    blocked === "signedOut"
      ? { href: "/sign-in", label: t("blocked.signedOutLink") }
      : blocked === "phone"
        ? { href: "/account/phone", label: t("blocked.phoneLink") }
        : null;

  return (
    <article aria-labelledby="titre-debat" className="flex flex-col gap-6">
      <p role="status" className="font-medium empty:hidden">
        {programme === "1" && state === "upcoming" ? t("scheduled") : null}
      </p>
      <div className="flex flex-col gap-2">
        <p className="text-muted text-sm font-medium tracking-wide uppercase">
          {t("title")} · {t(`states.${state}`)}
        </p>
        <h1
          id="titre-debat"
          className="text-3xl font-semibold tracking-tight text-balance"
        >
          {debate.topic}
        </h1>
        <p>
          <time dateTime={debate.startsAt.toISOString()}>{when}</time>
        </p>
        <p className="text-pretty">
          {t("about")}{" "}
          <Link
            href={`/proposals/${debate.proposalId}`}
            className="font-medium underline underline-offset-4"
          >
            {debate.proposalTitle}
          </Link>
        </p>
      </div>

      {state === "upcoming" && (
        <>
          <p className="text-pretty">
            {t("upcoming", { start: debate.startsAt })}
          </p>
          <RefreshAt at={debate.startsAt.toISOString()} />
          {viewerId === debate.organizerId && (
            <CancelDebate debateId={debate.id} />
          )}
        </>
      )}
      {state === "cancelled" && <p>{t("cancelledNotice")}</p>}
      {state === "ended" && <p>{t("endedNotice")}</p>}
      {(state === "live" || state === "ended") && (
        <DebateRoom
          debateId={debate.id}
          initial={messages}
          live={state === "live"}
          form={
            state !== "live" ? undefined : blocked ? (
              <BlockedText text={t(`blocked.${blocked}`)} link={blockedLink} />
            ) : (
              <MessageForm debateId={debate.id} />
            )
          }
        />
      )}
      {state === "live" && <RefreshAt at={debate.endsAt.toISOString()} />}
    </article>
  );
}

export default async function DebatePage({
  params,
  searchParams,
}: PageProps<"/proposals/[id]/debates/[debateId]">) {
  const t = await getTranslations("ProposalPage");
  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Suspense fallback={<p>{t("loading")}</p>}>
        <Debate params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
