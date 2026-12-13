import Link from "next/link";
import { getFormatter, getTranslations } from "next-intl/server";

import { type CommentView, commentBlock, listComments } from "@/db/comments";
import type { CommentTarget } from "@/lib/comments";
import { ReportLink } from "@/app/report/report-link";
import { getSession } from "@/lib/session";

import { CommentForm, DeleteComment, UpvoteButton } from "./comment-forms";

/**
 * The discussion of a proposal or subtext: comments with their replies, and
 * forms to take part. Never cached: put it inside Suspense.
 */
export async function CommentSection({
  target,
  title,
}: {
  target: CommentTarget;
  title: "title" | "subtextTitle";
}) {
  const session = await getSession();
  const viewerId = session?.user.id ?? null;
  const [threads, blocked, t, tPage, format] = await Promise.all([
    listComments(target, viewerId),
    commentBlock(viewerId, target),
    getTranslations("Comments"),
    getTranslations("ProposalPage"),
    getFormatter(),
  ]);
  if (blocked === "notFound") return null;
  const canTakePart = !blocked;

  const blockedLink =
    blocked === "signedOut"
      ? { href: "/sign-in", label: t("blocked.signedOutLink") }
      : blocked === "phone"
        ? { href: "/account/phone", label: t("blocked.phoneLink") }
        : null;

  function Comment({ comment }: { comment: CommentView }) {
    const author = comment.authorName || tPage("anonymousAuthor");
    if (comment.body === null) {
      return (
        <p className="text-muted italic">
          {comment.removed ? t("removed") : t("deleted")}
        </p>
      );
    }
    return (
      <>
        <p className="text-muted text-sm">
          {t("meta", {
            author,
            date: format.dateTime(comment.createdAt, {
              dateStyle: "long",
              timeStyle: "short",
            }),
          })}
        </p>
        <p className="text-pretty whitespace-pre-line">{comment.body}</p>
        <div className="flex flex-wrap items-center gap-x-4">
          {canTakePart && !comment.mine ? (
            <UpvoteButton
              commentId={comment.id}
              count={comment.upvotes}
              upvoted={comment.upvoted}
            />
          ) : (
            comment.upvotes > 0 && (
              <p className="text-muted text-sm">
                {t("ownHelpful", { count: comment.upvotes })}
              </p>
            )
          )}
          {comment.mine ? (
            <DeleteComment commentId={comment.id} />
          ) : (
            <ReportLink kind="comment" id={comment.id} />
          )}
        </div>
      </>
    );
  }

  return (
    <section aria-labelledby="titre-discussion" className="flex flex-col gap-4">
      <h2 id="titre-discussion" className="text-xl font-semibold">
        {t(title)}
      </h2>
      <p className="text-muted text-pretty">{t("intro")}</p>

      {canTakePart ? (
        <CommentForm target={target} />
      ) : (
        <p>
          {t(`blocked.${blocked}`)}
          {blockedLink && (
            <>
              {" "}
              <Link
                href={blockedLink.href}
                className="font-medium underline underline-offset-4"
              >
                {blockedLink.label}
              </Link>
            </>
          )}
        </p>
      )}

      {threads.length === 0 ? (
        <p>{t("none")}</p>
      ) : (
        <ol
          className="flex flex-col gap-4"
          aria-label={t("count", { count: threads.length })}
        >
          {threads.map((thread) => (
            <li
              key={thread.id}
              id={`commentaire-${thread.id}`}
              className="flex flex-col gap-2 rounded-md border border-current/30 p-4"
            >
              <Comment comment={thread} />
              {thread.replies.length > 0 && (
                <ol className="flex flex-col gap-3 border-l-2 border-current/30 pl-4">
                  {thread.replies.map((reply) => (
                    <li
                      key={reply.id}
                      id={`commentaire-${reply.id}`}
                      className="flex flex-col gap-2"
                    >
                      <Comment comment={reply} />
                    </li>
                  ))}
                </ol>
              )}
              {canTakePart && thread.body !== null && (
                <details>
                  <summary className="flex min-h-11 cursor-pointer items-center font-medium underline underline-offset-4">
                    {t("replyTo", {
                      author: thread.authorName || tPage("anonymousAuthor"),
                    })}
                  </summary>
                  <div className="pt-2">
                    <CommentForm target={target} parentId={thread.id} />
                  </div>
                </details>
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
