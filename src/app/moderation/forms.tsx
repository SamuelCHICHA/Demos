"use client";

import { useTranslations } from "next-intl";
import { type ReactNode, useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { APPLICATION_LIMITS, TEXT_LIMITS } from "@/lib/moderation";

import {
  applyAction,
  callRemovalAction,
  contestAction,
  decideApplicationAction,
  type FormState,
  judgeAction,
  removalBallotAction,
  statementAction,
} from "./actions";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

/**
 * A form posting to a server action, with its error and confirmation.
 * `errors` is the messages key holding its error texts.
 */
function ActionForm({
  action,
  errors,
  done,
  submit,
  hidden,
  children,
  hideWhenDone = false,
}: {
  action: Action;
  errors: string;
  done?: string;
  submit: ReactNode;
  hidden: Record<string, string | number>;
  children?: ReactNode;
  hideWhenDone?: boolean;
}) {
  const t = useTranslations("Moderation");
  const [state, formAction, isPending] = useActionState<FormState, FormData>(
    action,
    {},
  );
  if (state.done && hideWhenDone) {
    return (
      <p role="status" className="font-medium">
        {done ?? t("saved")}
      </p>
    );
  }
  return (
    <form action={formAction} className="flex flex-col gap-4">
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <p role="alert" className="text-danger font-medium empty:hidden">
        {state.error
          ? t(`${errors}.${state.error}` as Parameters<typeof t>[0])
          : null}
      </p>
      <fieldset disabled={isPending} className="flex flex-wrap gap-3">
        {submit}
      </fieldset>
      <p role="status" className="font-medium empty:hidden">
        {state.done ? (done ?? t("saved")) : null}
      </p>
    </form>
  );
}

function TextArea({
  name,
  label,
  hint,
  min = TEXT_LIMITS.min,
  max = TEXT_LIMITS.max,
}: {
  name: string;
  label: string;
  hint: string;
  min?: number;
  max?: number;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      <p id={`${id}-aide`} className="text-muted text-sm">
        {hint}
      </p>
      <textarea
        id={id}
        name={name}
        rows={4}
        required
        minLength={min}
        maxLength={max}
        aria-describedby={`${id}-aide`}
        className="w-full rounded-md border border-current/40 bg-transparent px-3 py-2"
      />
    </div>
  );
}

function Radios({
  name,
  legend,
  options,
}: {
  name: string;
  legend: string;
  options: { value: string; label: string }[];
}) {
  const id = useId();
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 font-medium">{legend}</legend>
      {options.map((option) => (
        <div key={option.value} className="flex items-center gap-3">
          <input
            id={`${id}-${option.value}`}
            name={name}
            type="radio"
            value={option.value}
            required
            className="size-5 shrink-0 accent-current"
          />
          <label htmlFor={`${id}-${option.value}`} className="py-2.5">
            {option.label}
          </label>
        </div>
      ))}
    </fieldset>
  );
}

export function ApplyForm({
  areas,
}: {
  areas: { id: number; label: string }[];
}) {
  const t = useTranslations("Moderation");
  const id = useId();
  return (
    <ActionForm
      action={applyAction}
      errors="applyErrors"
      done={t("applySent")}
      hideWhenDone
      hidden={{}}
      submit={<Button type="submit">{t("applySubmit")}</Button>}
    >
      <div className="flex flex-col gap-2">
        <label htmlFor={`${id}-area`} className="font-medium">
          {t("applyArea")}
        </label>
        <select
          id={`${id}-area`}
          name="areaId"
          required
          className="min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3"
        >
          {areas.map((area) => (
            <option key={area.id} value={area.id}>
              {area.label}
            </option>
          ))}
        </select>
      </div>
      <TextArea
        name="motivation"
        label={t("applyMotivation")}
        hint={t("applyMotivationHint")}
        min={APPLICATION_LIMITS.motivationMin}
        max={APPLICATION_LIMITS.motivationMax}
      />
      <div className="flex items-start gap-3">
        <input
          id={`${id}-rulebook`}
          name="rulebook"
          type="checkbox"
          required
          className="mt-1 size-5 shrink-0 accent-current"
        />
        <label htmlFor={`${id}-rulebook`} className="text-pretty">
          {t("applyRulebook")}
        </label>
      </div>
    </ActionForm>
  );
}

export function ApplicationDecisionForm({
  applicationId,
}: {
  applicationId: number;
}) {
  const t = useTranslations("Moderation");
  const id = useId();
  return (
    <ActionForm
      action={decideApplicationAction}
      errors="adminErrors"
      hideWhenDone
      hidden={{ applicationId }}
      submit={
        <>
          <Button type="submit" name="decision" value="approve">
            {t("adminApprove")}
          </Button>
          <Button
            type="submit"
            name="decision"
            value="reject"
            variant="secondary"
          >
            {t("adminReject")}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <input
          id={`${id}-checked`}
          name="checked"
          type="checkbox"
          className="mt-1 size-5 shrink-0 accent-current"
        />
        <label htmlFor={`${id}-checked`}>{t("adminChecked")}</label>
      </div>
    </ActionForm>
  );
}

export function ContestForm({ actionId }: { actionId: number }) {
  const t = useTranslations("Moderation");
  return (
    <ActionForm
      action={contestAction}
      errors="contestErrors"
      done={t("contestSent")}
      hideWhenDone
      hidden={{ actionId }}
      submit={<Button type="submit">{t("contestSubmit")}</Button>}
    >
      <TextArea
        name="reason"
        label={t("contestReason")}
        hint={t("contestReasonHint")}
      />
    </ActionForm>
  );
}

export function JudgeForm({ appealId }: { appealId: number }) {
  const t = useTranslations("Moderation");
  return (
    <ActionForm
      action={judgeAction}
      errors="removalErrors"
      hideWhenDone
      hidden={{ appealId }}
      submit={<Button type="submit">{t("judgeSubmit")}</Button>}
    >
      <Radios
        name="vote"
        legend={t("judgeVote")}
        options={(["upheld", "reversed"] as const).map((value) => ({
          value,
          label: t(`judgeVotes.${value}`),
        }))}
      />
    </ActionForm>
  );
}

export function CallRemovalForm({ appealId }: { appealId: number }) {
  const t = useTranslations("Moderation");
  return (
    <ActionForm
      action={callRemovalAction}
      errors="removalErrors"
      hideWhenDone
      hidden={{ appealId }}
      submit={<Button type="submit">{t("callSubmit")}</Button>}
    >
      <TextArea
        name="reason"
        label={t("callReason")}
        hint={t("callReasonHint")}
      />
    </ActionForm>
  );
}

export function RemovalBallotForm({
  voteId,
  moderatorNumber,
}: {
  voteId: number;
  moderatorNumber: number;
}) {
  const t = useTranslations("Moderation");
  return (
    <ActionForm
      action={removalBallotAction}
      errors="removalErrors"
      hidden={{ voteId }}
      submit={<Button type="submit">{t("ballotSubmit")}</Button>}
    >
      <Radios
        name="choice"
        legend={t("ballotLegend", { number: moderatorNumber })}
        options={[
          { value: "yes", label: t("ballotYes") },
          { value: "no", label: t("ballotNo") },
        ]}
      />
    </ActionForm>
  );
}

export function StatementForm({ voteId }: { voteId: number }) {
  const t = useTranslations("Moderation");
  return (
    <ActionForm
      action={statementAction}
      errors="removalErrors"
      hidden={{ voteId }}
      submit={<Button type="submit">{t("statementSubmit")}</Button>}
    >
      <TextArea
        name="statement"
        label={t("statementLabel")}
        hint={t("statementHint")}
      />
    </ActionForm>
  );
}
