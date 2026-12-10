"use client";

import { useTranslations } from "next-intl";
import { useActionState, useEffect, useRef } from "react";

import { Button } from "@/components/ui/button";

import { type SignInState, signInAction } from "./actions";

const inputClass =
  "min-h-11 w-full rounded-md border border-current/40 bg-transparent px-3 text-lg";

export function SignInForm() {
  const t = useTranslations("SignInPage");
  const [state, formAction, isPending] = useActionState<SignInState, FormData>(
    signInAction,
    { step: "email" },
  );
  const codeInput = useRef<HTMLInputElement>(null);
  const errorId = "connexion-erreur";

  // Move focus to the code field once the code has been sent.
  useEffect(() => {
    if (state.step === "code") codeInput.current?.focus();
  }, [state.step]);

  const error = state.error ? t(`errors.${state.error}`) : null;

  return (
    <form action={formAction} className="flex flex-col gap-6" noValidate>
      {state.step === "email" ? (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor="email" className="font-medium">
              {t("emailLabel")}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              enterKeyHint="send"
              required
              defaultValue={state.email}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : "email-aide"}
              className={inputClass}
            />
            <p id="email-aide" className="text-muted text-sm">
              {t("emailHint")}
            </p>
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
            // Not isPending: this button disappears when the code is sent,
            // and React Aria's pending announcement would then point to
            // nothing. The "code sent" status message is announced instead.
            isDisabled={isPending}
          >
            {t("sendCode")}
          </Button>
        </>
      ) : (
        <>
          <input type="hidden" name="email" value={state.email} />
          <input type="hidden" name="step" value="code" />
          <p role="status">{t("codeSent", { email: state.email })}</p>
          <div className="flex flex-col gap-2">
            <label htmlFor="code" className="font-medium">
              {t("codeLabel")}
            </label>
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
              aria-describedby={error ? errorId : "code-aide"}
              className={`${inputClass} max-w-48 tracking-[0.3em]`}
            />
            <p id="code-aide" className="text-muted text-sm">
              {t("codeHint")}
            </p>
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
              value="sign-in"
              isPending={isPending}
            >
              {t("signIn")}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="send-code"
              variant="secondary"
              isPending={isPending}
            >
              {t("resendCode")}
            </Button>
            <Button
              type="submit"
              name="intent"
              value="change-email"
              variant="secondary"
              isPending={isPending}
            >
              {t("changeEmail")}
            </Button>
          </div>
        </>
      )}
    </form>
  );
}
