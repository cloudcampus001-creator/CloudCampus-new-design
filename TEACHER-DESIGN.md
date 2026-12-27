# Teacher account redesign: rules for every task

## Source of truth for the look
The PARENT account is the reference: `src/pages/ParentDashboard.jsx`, `src/pages/parent/OverviewPage.jsx`,
`src/pages/parent/ParentNotificationsPage.jsx`, `src/components/AppShell.jsx`, `src/components/ui/kit.jsx`,
and the tokens in `src/index.css`.
`DESIGN-RULES.md` is OUTDATED on style (it asks for square corners and no shadows). Ignore its style rules.

## Style
- Reuse `kit.jsx` (PageHeader, ListCard, ListRow, StatTile, Chip, Segmented, EmptyState, ListSkeleton).
- Theme tokens only. No `emerald-*`, `teal-*`, `amber-*`, `orange-*`, `white/*` classes.
- No gradients, no gradient text, no `glass` class, no `font-black`, no decorative pulse or ping.
- Cards: `rounded-2xl border border-border bg-card shadow-sm`.
- Touch targets at least 44px. Every control keeps a visible focus ring.
- Must work at 360px wide with no sideways scroll, in light and dark mode.

## Do not break
- Do not change Supabase queries, inserts, routes, or auth unless the task says so.
- Do not touch `supabase/`, `plugins/`, `public/sw.js`, `src/contexts/`, or any parent page.
- Do not edit `AppShell.jsx` or `kit.jsx` unless the task says so.
- Every new visible string needs a key in BOTH `en` and `fr` in `src/lib/translations.js`.
  Search that file with grep; do not read all of it.

## How to work
- Do ONE task, then stop.
- Read only the files the task names, plus what you must.
- Before editing, list your plan in 5 lines or fewer.
- Finish with `npm run build`. If it fails, fix it.
- Report: files changed, what changed, anything you could not do. Never claim you tested something you did not.
