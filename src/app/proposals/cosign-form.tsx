"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";

import type { CosignTarget } from "@/db/cosigning";

import { type CosignState, cosignAction } from "./actions";
import type { CosignMessages } from "./cosigning";

/** Co-signs a proposal or subtext, or withdraws the co-signature. */
export function CosignForm({
  target,
  messages,
  cosigned,
}: {
  target: CosignTarget;
  messages: CosignMessages;
  cosigned: boolean;
}) {
  const t = useTranslations(messages);
  const [state, formAction, isPending] = useActionState<CosignState, FormData>(
    cosignAction,
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-3">
      <input type="hidden" name="kind" value={target.kind} />
      <input type="hidden" name="id" value={target.id} />
      <input type="hidden" name="withdraw" value={String(cosigned)} />
      {cosigned && <p className="font-medium">{t("cosigned")}</p>}
      <Button
        type="submit"
        variant={cosigned ? "secondary" : "primary"}
        isPending={isPending}
        className="self-start"
      >
        {cosigned ? t("withdraw") : t("cosign")}
      </Button>
      <p role="status">{state.done && t(state.done)}</p>
      {state.error && (
        <p role="alert" className="text-danger font-medium">
          {t(
            (["notFound", "tooMany", "unexpected"].includes(state.error)
              ? `errors.${state.error}`
              : `blocked.${state.error}`) as Parameters<typeof t>[0],
          )}
        </p>
      )}
    </form>
  );
}
