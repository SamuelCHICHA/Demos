"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

import { type PhoneState, verifyPhoneAction } from "./actions";

const inputClass =
  "min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3 text-lg";

export function PhoneForm() {
  const t = useTranslations("PhonePage");
  const [state, formAction, isPending] = useActionState<PhoneState, FormData>(
    verifyPhoneAction,
    { step: "phone" },
  );
  const codeInput = useRef<HTMLInputElement>(null);
  const errorId = "telephone-erreur";

  // Move focus to the code field once the code has been sent.
  useEffect(() => {
    if (state.step === "code") codeInput.current?.focus();
  }, [state.step]);

  const error = state.error ? t(`errors.${state.error}`) : null;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.step === "phone" ? (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="phone" className="font-medium">
              {t("phoneLabel")}
            </label>
            <p id="telephone-aide" className="text-muted text-sm">
              {t("phoneHint")}
            </p>
            <input
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              enterKeyHint="send"
              required
              defaultValue={state.phone}
              aria-invalid={error ? true : undefined}
              aria-describedby={
                error ? `telephone-aide ${errorId}` : "telephone-aide"
              }
              className={inputClass}
            />
          </div>
          {error && (
            <p id={errorId} role="alert" className="text-danger font-medium">
              {error}
            </p>
          )}
          <Button
            type="submit"
            name="intent"
            value="send-code"
            isDisabled={isPending}
          >
            {t("sendCode")}
          </Button>
        </>
      ) : (
        <>
          <input type="hidden" name="phone" value={state.phone} />
          <input type="hidden" name="step" value="code" />
          <p role="status">{t("codeSent", { phone: state.phone })}</p>
          <div className="flex flex-col gap-2">
            <label htmlFor="code" className="font-medium">
              {t("codeLabel")}
            </label>
            <p id="code-aide" className="text-muted text-sm">
              {t("codeHint")}
            </p>
            <input
              ref={codeInput}
              id="code"
              name="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              enterKeyHint="done"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `code-aide ${errorId}` : "code-aide"}
              className={`${inputClass} max-w-48 tracking-[0.3em]`}
            />
          </div>
          {error && (
            <p id={errorId} role="alert" className="text-danger font-medium">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              name="intent"
              value="verify"
              isDisabled={isPending}
            >
              {t("verify")}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="send-code"
              variant="secondary"
              isDisabled={isPending}
            >
              {t("resendCode")}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="change-number"
              variant="secondary"
              isDisabled={isPending}
            >
              {t("changeNumber")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
