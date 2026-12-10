import Link from "next/link";
import { type ComponentProps, Suspense } from "react";

import { CurrentLink } from "./current-link";

const className =
  "inline-flex min-h-11 items-center underline-offset-4 hover:underline aria-[current=page]:font-semibold aria-[current=page]:underline";

/**
 * A navigation link, marked as the current page once the address is known.
 * The address isn't known when pages with an id in it are prerendered, so
 * the plain link stands in until then.
 */
export function NavLink(props: ComponentProps<typeof Link> & { href: string }) {
  return (
    <Suspense fallback={<Link {...props} className={className} />}>
      <CurrentLink {...props} className={className} />
    </Suspense>
  );
}
