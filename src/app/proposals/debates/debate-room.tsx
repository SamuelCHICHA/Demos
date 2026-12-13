"use client";

import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import {
  type KeyboardEvent,
  type ReactNode,
  useActionState,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

import { ReportLink } from "@/app/report/report-link";
import { Button } from "@/components/ui/button";
import {
  DEBATE_LIMITS,
  type DebateMessage,
  type MessageField,
} from "@/lib/debates";

import { type MessageState, postMessageAction } from "./actions";

/** Refreshes the page at `at`, when a debate starts or ends. */
export function RefreshAt({ at }: { at: string }) {
  const router = useRouter();
  useEffect(() => {
    const ms = new Date(at).getTime() - Date.now();
    if (ms > 2 ** 31 - 1) return;
    const timer = setTimeout(() => router.refresh(), Math.max(0, ms) + 500);
    return () => clearTimeout(timer);
  }, [at, router]);
  return null;
}

function Message({ message }: { message: DebateMessage }) {
  const t = useTranslations("Debates");
  const format = useFormatter();
  const author = message.authorName || t("anonymous");
  return (
    <li
      id={`message-${message.id}`}
      className="flex flex-col gap-1 border-b border-current/15 py-3 last:border-b-0"
    >
      <p className="text-sm">
        <span className="font-semibold">{author}</span>{" "}
        <time dateTime={message.createdAt} className="text-muted">
          {format.dateTime(new Date(message.createdAt), {
            hour: "2-digit",
            minute: "2-digit",
          })}
        </time>
      </p>
      {message.body && (
        <p className="text-pretty whitespace-pre-line">{message.body}</p>
      )}
      {message.image && (
        // Images are already resized; next/image would add nothing here.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={message.image.url}
          width={message.image.width}
          height={message.image.height}
          alt={message.image.alt}
          loading="lazy"
          decoding="async"
          className="h-auto max-h-96 w-auto max-w-full self-start rounded-md"
        />
      )}
      <div>
        <ReportLink kind="debateMessage" id={message.id} />
      </div>
    </li>
  );
}

/**
 * The messages of a debate. While it is live, new messages arrive by
 * Server-Sent Events and the browser reconnects by itself if the
 * connection drops.
 */
export function DebateRoom({
  debateId,
  initial,
  live,
  form,
}: {
  debateId: number;
  initial: DebateMessage[];
  live: boolean;
  /** The message form, or why this person can't write. */
  form?: ReactNode;
}) {
  const t = useTranslations("Debates");
  const router = useRouter();
  const [messages, setMessages] = useState(initial);
  const [reconnecting, setReconnecting] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const nearBottom = useRef(true);

  useEffect(() => {
    if (!live) return;
    const after = initial.at(-1)?.id ?? 0;
    const source = new EventSource(
      `/api/debates/${debateId}/events?after=${after}`,
    );
    source.addEventListener("message", (event) => {
      const message = JSON.parse(event.data) as DebateMessage;
      setMessages((current) =>
        current.some((m) => m.id === message.id)
          ? current
          : [...current, message],
      );
    });
    source.addEventListener("ended", () => {
      source.close();
      router.refresh();
    });
    source.addEventListener("open", () => setReconnecting(false));
    source.addEventListener("error", () => setReconnecting(true));
    return () => source.close();
    // The initial messages only matter when connecting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debateId, live, router]);

  // Follow new messages, unless the person scrolled up to read.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (element && nearBottom.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return (
    <div className="flex flex-col gap-4">
      <h2 id="titre-messages" className="text-xl font-semibold">
        {t("messages")}
      </h2>
      <div
        ref={scroller}
        role="log"
        aria-labelledby="titre-messages"
        tabIndex={0}
        onScroll={(event) => {
          const element = event.currentTarget;
          nearBottom.current =
            element.scrollHeight - element.scrollTop - element.clientHeight <
            80;
        }}
        className="max-h-[60vh] overflow-y-auto overscroll-contain rounded-md border border-current/30 px-4"
      >
        {messages.length === 0 ? (
          <p className="text-muted py-3">{t("noMessages")}</p>
        ) : (
          <ol>
            {messages.map((message) => (
              <Message key={message.id} message={message} />
            ))}
          </ol>
        )}
      </div>
      <p role="status" className="text-muted text-sm empty:hidden">
        {live && reconnecting ? t("reconnecting") : null}
      </p>
      {form}
    </div>
  );
}

const inputClass =
  "w-full rounded-md border border-current/40 bg-transparent px-3 user-invalid:border-danger aria-invalid:border-danger";

const fieldOrder: MessageField[] = ["body", "image", "imageAlt"];

/** Writes a message, with an image if wanted, in a live debate. */
export function MessageForm({ debateId }: { debateId: number }) {
  const t = useTranslations("Debates");
  const [state, formAction, isPending] = useActionState<MessageState, FormData>(
    postMessageAction,
    {},
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [hasImage, setHasImage] = useState(false);
  const [tooBig, setTooBig] = useState(false);

  // The form is emptied after each attempt, the chosen image included.
  const [seenState, setSeenState] = useState(state);
  if (seenState !== state) {
    setSeenState(state);
    setHasImage(false);
  }
  useEffect(() => {
    const first = fieldOrder.find((field) => state.errors?.[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    }
  }, [state]);

  const errors: Partial<Record<MessageField, string>> = {};
  for (const field of fieldOrder) {
    const code = state.errors?.[field];
    if (code) {
      errors[field] = t(`errors.${field}.${code}` as Parameters<typeof t>[0]);
    }
  }
  if (tooBig) errors.image = t("errors.image.tooBig");
  const otherError = !state.error
    ? null
    : [
          "tooMany",
          "tooManyImages",
          "infected",
          "scanUnavailable",
          "unexpected",
        ].includes(state.error)
      ? t(`errors.${state.error}` as Parameters<typeof t>[0])
      : t(`blocked.${state.error}` as Parameters<typeof t>[0]);
  const altValue = state.values?.imageAlt ?? "";
  const showAlt = hasImage || altValue !== "";

  const describedBy = (field: MessageField) =>
    errors[field] ? `${field}-aide ${field}-erreur` : `${field}-aide`;
  const fieldError = (field: MessageField) =>
    errors[field] && (
      <p id={`${field}-erreur`} className="text-danger font-medium">
        {errors[field]}
      </p>
    );

  // Enter sends, Shift + Enter starts a new line; not while an input
  // method is still composing a character.
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    event.preventDefault();
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (!isPending) formRef.current?.requestSubmit();
  };

  return (
    <form
      ref={formRef}
      action={formAction}
      aria-labelledby="titre-ecrire"
      className="flex flex-col gap-4 rounded-md border border-current/30 p-4"
    >
      <h2 id="titre-ecrire" className="text-lg font-semibold">
        {t("form.title")}
      </h2>
      <input type="hidden" name="debate" value={debateId} />
      <p role="alert" className="text-danger font-medium empty:hidden">
        {otherError}
        {state.values && state.errors?.image === undefined && altValue
          ? ` ${t("errors.chooseAgain")}`
          : null}
      </p>

      <div className="flex flex-col gap-2">
        <label htmlFor="body" className="font-medium">
          {t("form.body.label")}
        </label>
        <p id="body-aide" className="text-muted text-sm text-pretty">
          {t("form.body.hint")}
        </p>
        <textarea
          id="body"
          name="body"
          rows={2}
          maxLength={DEBATE_LIMITS.message.max}
          defaultValue={state.values?.body}
          onKeyDown={onKeyDown}
          aria-invalid={errors.body ? true : undefined}
          aria-describedby={describedBy("body")}
          className={`${inputClass} field-sizing-content max-h-[10lh] min-h-[2lh] py-2`}
        />
        {fieldError("body")}
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="image" className="font-medium">
          {t("form.image.label")}
        </label>
        <p id="image-aide" className="text-muted text-sm text-pretty">
          {t("form.image.hint")}
        </p>
        <input
          id="image"
          name="image"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            const big = Boolean(file && file.size > DEBATE_LIMITS.imageBytes);
            setTooBig(big);
            if (big) event.currentTarget.value = "";
            setHasImage(Boolean(file) && !big);
          }}
          aria-invalid={errors.image ? true : undefined}
          aria-describedby={describedBy("image")}
          className="min-h-11 text-sm file:me-3 file:min-h-11 file:rounded-md file:border file:border-current/40 file:bg-transparent file:px-3 file:font-medium"
        />
        {fieldError("image")}
      </div>

      {showAlt && (
        <div className="flex flex-col gap-2">
          <label htmlFor="imageAlt" className="font-medium">
            {t("form.imageAlt.label")}
          </label>
          <p id="imageAlt-aide" className="text-muted text-sm text-pretty">
            {t("form.imageAlt.hint")}
          </p>
          <textarea
            id="imageAlt"
            name="imageAlt"
            rows={2}
            required={hasImage}
            minLength={DEBATE_LIMITS.imageAlt.min}
            maxLength={DEBATE_LIMITS.imageAlt.max}
            defaultValue={altValue}
            aria-invalid={errors.imageAlt ? true : undefined}
            aria-describedby={describedBy("imageAlt")}
            className={`${inputClass} field-sizing-content max-h-[6lh] min-h-[2lh] py-2`}
          />
          {fieldError("imageAlt")}
        </div>
      )}

      <Button type="submit" isDisabled={isPending} className="self-start">
        {t("form.submit")}
      </Button>
    </form>
  );
}
