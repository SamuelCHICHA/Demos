import Link from "next/link";

/** A reason someone can't take part, with a link to fix it if any. */
export function BlockedText({
  text,
  link,
}: {
  text: string;
  link?: { href: string; label: string } | null;
}) {
  return (
    <p className="text-pretty">
      {text}
      {link && (
        <>
          {" "}
          <Link
            href={link.href}
            className="font-medium underline underline-offset-4"
          >
            {link.label}
          </Link>
        </>
      )}
    </p>
  );
}
