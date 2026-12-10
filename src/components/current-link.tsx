"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ComponentProps } from "react";

/** A link that tells assistive technology when it is the current page. */
export function CurrentLink(
  props: ComponentProps<typeof Link> & { href: string },
) {
  const isCurrent = usePathname() === props.href;
  return <Link {...props} aria-current={isCurrent ? "page" : undefined} />;
}
