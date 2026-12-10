"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/** A navigation link that tells assistive technology when it is the current page. */
export function NavLink(props: ComponentProps<typeof Link> & { href: string }) {
  const isCurrent = usePathname() === props.href;

  return (
    <Link
      {...props}
      aria-current={isCurrent ? "page" : undefined}
      className="inline-flex min-h-11 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline"
    />
  );
}
