# CloudCampus

## Commands

- Node is pinned in `.nvmrc` to `20.19.1`; install with `npm ci` (lockfile is `package-lock.json`).
- `npm run dev` starts Vite on port 3000. `npm run preview` serves the production build on port 3000.
- `npm run build` runs `tools/generate-llms.js` (rewriting `public/llms.txt`) and then `vite build`.
- `npm run eslint` runs `eslint src`, but the repo has no ESLint config; it currently exits with "couldn't find a configuration file".
- There are no test, typecheck, formatter, CI, or pre-commit scripts/configs. Do not claim those checks ran.

## Architecture

- Single Vite + React 18 app, not a monorepo. Entrypoint is `src/main.jsx`; `src/App.jsx` owns public/login routes and role-based dashboard routing.
- `@` aliases `src/` (see `vite.config.js`). Route pages live in `src/pages/`; role dashboard shells nest their own subroutes. Shared UI primitives are in `src/components/ui/`.
- Auth is Supabase JWT based. Login pages call the `cloud-campus-auth` Edge Function, then `supabase.auth.setSession()`, then `saveSession()` from `src/lib/sessionPersistence.js`.
- `ProtectedRoute` reads `session.user.user_metadata.role`; localStorage is only a UI mirror for dashboard data, not an auth source. Preserve the JWT/`setSession()`/`saveSession()` flow when touching login or logout.
- Supabase browser client is hardcoded in `src/lib/customSupabaseClient.js`. Deno Edge Functions live in `supabase/functions/`; SQL is in `supabase/migrations/`.

## Repo-specific gotchas

- `CloudAIPage.jsx` reads `VITE_GROQ_API_KEY`; the unused `src/lib/gemini.js` reads `VITE_GEMINI_API_KEY`. Vite env vars must be prefixed `VITE_` and set before dev/build.
- `tools/generate-llms.js` only scans top-level `src/pages/*.jsx`, not role subdirectories; pages need `<Helmet>` title/description to appear in generated `public/llms.txt`.
- Development-only Vite plugins in `plugins/` inject inline editing/selection tooling and iframe error/navigation handlers. They are not enabled in production builds.
- `vercel.json` rewrites all paths to `/index.html` for client-side routing.
- Deploying auth changes requires `supabase functions deploy cloud-campus-auth`; it needs `AUTH_SECRET` plus Supabase service/anon env. `send-push` separately needs OneSignal secrets.