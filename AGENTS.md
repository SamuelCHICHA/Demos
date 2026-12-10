<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Demos project rules

- **Language:** the interface is in French for the Paris pilot. Code, comments
  and documentation are in English. Never write interface text in components:
  add it to `messages/fr.json` and use next-intl's `useTranslations`.
- **Modern Web Guidance:** before writing or changing any page, component,
  form, style or browser-side JavaScript, look up the relevant guides from
  [Modern Web Guidance](https://github.com/GoogleChrome/modern-web-guidance)
  and follow them. The project's Claude Code settings enable it as a plugin.
- **Browser support:** use features that are "Baseline widely available"
  freely. Features that are only "Baseline newly available" or have limited
  support must be progressive enhancements or come with the fallback the guide
  recommends. Prefer a small custom fallback over a heavy polyfill or library.
- **Accessibility:** follow RGAA, the French accessibility standard. Use
  semantic HTML and landmarks, label every control, keep visible focus, and
  size text in `rem`/`em` without setting a font size on `html` or `:root`.
- **Components:** use native HTML when it is enough (links, `<dialog>`,
  popovers, simple form fields). For richer widgets (menus, combo boxes,
  tabs, date pickers), use React Aria Components, wrapped and styled in
  `src/components/ui/`.
- **Colours:** define colours as tokens in `src/app/globals.css` using
  `light-dark()`, so both themes stay in sync.
- **Privacy:** never log or store anything that could link a ballot to a
  person.
- **Accessibility tests:** every new page gets an entry in
  `e2e/accessibility.spec.ts`, which runs axe in light and dark mode.
- **Checks:** run `pnpm check` before committing, and `pnpm build && pnpm
test:e2e` for changes to pages.
