"use client";

import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { I18nProvider, RouterProvider } from "react-aria-components";

declare module "react-aria-components" {
  interface RouterConfig {
    routerOptions: NonNullable<
      Parameters<ReturnType<typeof useRouter>["push"]>[1]
    >;
  }
}

/**
 * Sets up React Aria Components for the whole app: French for the labels,
 * dates and numbers it shows, and Next.js for its links.
 */
export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();

  return (
    <I18nProvider locale="fr-FR">
      <RouterProvider navigate={router.push}>{children}</RouterProvider>
    </I18nProvider>
  );
}
