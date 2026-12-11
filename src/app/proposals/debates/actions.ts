"use server";

import { randomUUID } from "node:crypto";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";

import {
  cancelDebate,
  type MessageBlock,
  postMessage,
  type ScheduleBlock,
  scheduleBlock,
  scheduleDebate,
} from "@/db/debates";
import {
  DEBATE_LIMITS,
  type DebateErrors,
  type DebateValues,
  type MessageErrors,
  validateDebate,
  validateMessage,
} from "@/lib/debates";
import { processImage } from "@/lib/images";
import { allowAttempt } from "@/lib/rate-limit";
import { getSession } from "@/lib/session";
import { getStorage } from "@/lib/storage";
import { scanUpload } from "@/lib/virus-scan";

function readId(formData: FormData, name: string) {
  const value = String(formData.get(name) ?? "");
  return /^\d{1,9}$/.test(value) ? Number(value) : undefined;
}

export type ScheduleState = {
  errors?: DebateErrors;
  error?: ScheduleBlock | "tooManyToday" | "unexpected";
  values?: DebateValues;
};

/** At most this many debates scheduled a day by one person. */
const DEBATES_PER_DAY = 10;

export async function scheduleDebateAction(
  _previous: ScheduleState,
  formData: FormData,
): Promise<ScheduleState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const proposalId = readId(formData, "proposal");
  if (proposalId === undefined) return { error: "notFound" };
  const values: DebateValues = {
    topic: String(formData.get("topic") ?? ""),
    startsAt: String(formData.get("startsAt") ?? ""),
    duration: String(formData.get("duration") ?? ""),
  };

  let debateId: number;
  try {
    const now = new Date();
    const allowed = await scheduleBlock(session.user.id, proposalId, now);
    if (!allowed.ok) return { error: allowed.error, values };
    const checked = validateDebate(values, {
      now,
      latestEnd: allowed.proposal.endsAt,
    });
    if (!checked.ok) return { errors: checked.errors, values };
    if (
      !(await allowAttempt(
        `debate:${session.user.id}`,
        DEBATES_PER_DAY,
        86_400,
      ))
    ) {
      return { error: "tooManyToday", values };
    }
    const result = await scheduleDebate(
      session.user.id,
      proposalId,
      checked.debate,
      now,
    );
    if (!result.ok) return { error: result.error, values };
    debateId = result.id;
  } catch (error) {
    console.error("Could not schedule a debate", error);
    return { error: "unexpected", values };
  }
  redirect(`/proposals/${proposalId}/debates/${debateId}?programme=1`);
}

export type CancelState = { error?: "notFound" | "unexpected" };

export async function cancelDebateAction(
  _previous: CancelState,
  formData: FormData,
): Promise<CancelState> {
  const session = await getSession();
  if (!session) return { error: "notFound" };
  const debateId = readId(formData, "debate");
  if (debateId === undefined) return { error: "notFound" };
  try {
    if (!(await cancelDebate(session.user.id, debateId))) {
      return { error: "notFound" };
    }
  } catch (error) {
    console.error("Could not cancel a debate", error);
    return { error: "unexpected" };
  }
  refresh();
  return {};
}

export type MessageState = {
  errors?: MessageErrors;
  error?:
    | MessageBlock
    | "tooMany"
    | "tooManyImages"
    | "infected"
    | "scanUnavailable"
    | "unexpected";
  /** Changes with each message sent, so the form can start afresh. */
  sent?: number;
  /** What was sent, so the form shows it again after an error. */
  values?: { body: string; imageAlt: string };
};

/** At most this many messages, and images, from one person. */
const MESSAGES_PER_10_MINUTES = 40;
const IMAGES_PER_HOUR = 10;

export async function postMessageAction(
  _previous: MessageState,
  formData: FormData,
): Promise<MessageState> {
  const session = await getSession();
  if (!session) return { error: "signedOut" };
  const debateId = readId(formData, "debate");
  if (debateId === undefined) return { error: "notFound" };

  const values = {
    body: String(formData.get("body") ?? ""),
    imageAlt: String(formData.get("imageAlt") ?? ""),
  };
  const file = formData.get("image");
  const upload = file instanceof File && file.size > 0 ? file : null;
  const checked = validateMessage({ ...values, hasImage: upload !== null });
  if (!checked.ok) return { errors: checked.errors, values };

  try {
    const userId = session.user.id;
    if (
      !(await allowAttempt(
        `debate-message:${userId}`,
        MESSAGES_PER_10_MINUTES,
        600,
      ))
    ) {
      return { error: "tooMany", values };
    }

    let image = null;
    if (upload && checked.imageAlt) {
      if (
        !(await allowAttempt(`debate-image:${userId}`, IMAGES_PER_HOUR, 3600))
      ) {
        return { error: "tooManyImages", values };
      }
      const bytes = new Uint8Array(await upload.arrayBuffer());
      if (bytes.length > DEBATE_LIMITS.imageBytes) {
        return { errors: { image: "tooBig" }, values };
      }
      // Scan what was sent before anything else reads it.
      const scan = await scanUpload(bytes);
      if (!scan.ok) {
        return {
          error: scan.reason === "infected" ? "infected" : "scanUnavailable",
          values,
        };
      }
      // Decoding and re-encoding drops anything hidden, and the metadata.
      const processed = await processImage(bytes);
      if (!processed.ok) {
        return { errors: { image: processed.error }, values };
      }
      const key = `${randomUUID()}.webp`;
      await getStorage().put(key, processed.image.bytes, "image/webp");
      image = {
        key,
        width: processed.image.width,
        height: processed.image.height,
        alt: checked.imageAlt,
      };
    }

    const result = await postMessage(userId, debateId, {
      body: checked.body,
      image,
    });
    if (!result.ok) return { error: result.error, values };
    return { sent: result.id };
  } catch (error) {
    console.error("Could not post a debate message", error);
    return { error: "unexpected", values };
  }
}
