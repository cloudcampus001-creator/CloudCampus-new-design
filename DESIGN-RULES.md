# CloudCampus: Design Rules and Work Plan

Read this whole file before touching any code. It is the single source of truth for the design pass.
Source: 5 design-advice videos (transcribed), a scan of this codebase, and research on the design skills the videos recommend.

## 0. How to work (cost and safety rules)

- Budget is small. **Never read whole files you don't need.** Use `grep` to find targets, then open only those files.
- One task per prompt. After each task: run `npm run build`. If it passes, `git commit`. If not, fix it before moving on.
- Do not change behavior, routes, Supabase calls, or translations keys unless a task says so. This is a visual and UX pass.
- Do not touch: `supabase/`, `public/sw.js`, `plugins/`, `vite.config.js`, auth contexts.
- After each task, report in 3 lines max: files changed, what changed, anything skipped.

## 1. The project's existing design direction (this WINS over any generic advice)

From `src/index.css` and `tailwind.config.js`:

- Direction: official, institutional, flat. Navy ink on warm paper, hairline borders, serif headings (Fraunces), restrained gold.
- Corners are square (`--radius: 0`). Shadows are disabled globally (every shadow key maps to `none`).
- All colors come from HSL CSS variables (tokens). Old Android WebViews (Median APK) must keep working, so avoid `oklch`.

Rule: use tokens (`bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-gold-ink`, `*-soft`, ...). Do not introduce raw Tailwind colors (`gray-500`, `indigo-600`, `purple-*`) or new fonts.

### Conflicts between the videos and this direction (decided)

| Video tip | Decision |
|---|---|
| Stack several small shadows; tint shadows on colored backgrounds | **Skip.** The project is deliberately flat. Do NOT add shadows. Hierarchy comes from hairlines, tone and the 2px navy rule. |
| Gradients | **Remove decorative gradients.** The flat direction has none. See section 3, rule G. |
| Elastic/rubber-band, mask reveals | Landing page only, and only if time remains. |

## 2. Audit of the codebase (counts of matches found in the repo scan)

| Pattern | Matches | What to do |
|---|---|---|
| `bg-gradient-to-*` | 153 | Replace with flat token backgrounds |
| purple/violet/indigo/pink/fuchsia gradient colors | 67 | Remove (these are the classic "AI-generated" look) |
| `transition-all` | 290 | Replace with specific properties |
| `animate-pulse` / `animate-bounce` / `animate-spin` | 124 | Keep `animate-spin` for real loaders; remove decorative pulse/bounce |
| `h-screen` + `min-h-screen` | 33 + 17 | Add dvh (see rule M1) |
| `outline-none` | 29 | Each must have a visible `focus-visible:ring` replacement |
| `text-gray-*`, `text-slate-*`, `bg-gray-*`, `bg-slate-*` | 109 | Replace with tokens |
| `text-center` | 154 | Left-align paragraphs, keep center only for short headings |
| `uppercase` | 125 | Use sentence case for buttons and labels |
| `prefers-reduced-motion` | 1 | Add global reduced-motion rule |
| `tabular-nums` | 5 | Add to all numeric columns (marks, grades, counts) |
| red (`text-red-*`, `bg-red-*`) | 104 | Pair with text or icon (rule C2) |
| `whitespace-nowrap` | 9 | Add to Button base (rule T1) |

## 3. Rules extracted from the videos

Transcription note: audio was transcribed by a small model, so a few words were garbled. Rules marked (approx.) are my best reading; see section 6.

### Video A: "Make my site not look vibe-coded" (English prompt list)
- **A1 Alignment:** align everything to a consistent grid and shared left edges. No elements a few px off.
- **A2 Meta tags + preview image:** `index.html` and each page (react-helmet) need title, description, `og:title`, `og:description`, `og:image` (1200x630 file in `/public`), `twitter:card`, `theme-color`. Only 6 og/twitter matches exist today. Check the image file actually exists.
- **A3 Smooth animation:** animate only `transform` and `opacity`. Never animate width/height/top/left/margin. (The exact fps number in the video was unclear; the goal is no dropped frames.)
- **A4 Consistent transitions:** define 2 or 3 duration/easing presets and use only those. Suggested: hover/press 150ms ease-out, panels/menus 200-250ms ease-out. Put them in `tailwind.config.js` (`transitionDuration`, `transitionTimingFunction`).
- **A5 Button text never wraps:** add `whitespace-nowrap` to the base of `src/components/ui/button.jsx`.
- **G Gradients (approx.):** the video said to use gradients that are not plain two-stop linear ones. In this flat project the rule is: remove decorative gradients. If one is truly needed (hero only), use a multi-stop gradient with tinted navy tones, never purple/blue.
- **A6 Code blocks:** use slashed or dotted zero in monospace code (CSS `font-feature-settings: "zero"` on `code, pre`). Applies to chat/AI pages using highlight.js.
- **A7 Fade overlapping elements as one group:** when a popup/overlay and its children fade, animate the container's opacity, not each child (modals, `GlassPopup`, dropdowns).
- **A8 Never remove the focus ring.** Fix every `outline-none` that has no `focus-visible:ring-2 focus-visible:ring-ring` next to it.
- **A9 Nothing scrolls sideways:** at 320px, 360px, 390px width there must be no horizontal page scroll. Wide tables go inside `overflow-x-auto` wrappers.
- **A10 Urgency in words, not only red:** wherever red signals overdue/urgent/error, add a text label or icon ("Overdue", "Action needed").
- **M1 Use `dvh` on mobile:** replace `h-screen` with `h-screen h-dvh` and `min-h-screen` with `min-h-screen min-h-dvh` (Tailwind 3.4 supports `h-dvh`). Keep both classes: old WebViews ignore dvh and fall back to screen.
- **A11 Use the project's design tokens everywhere** (matches the video's "use my design tokens", approx.).

### Video B: "20 details that separate pro from amateur UI" (French)
- **B1** Don't center long paragraphs; left-align them. Center only short headings.
- **B2** Button text is roughly half the button height (approx.: 14-16px text in 32-40px buttons).
- **B3** Keep body text at regular weight. If everything is bold, nothing stands out. Bold only for headings, labels and key values.
- **B4** Pure gray looks dead; neutrals should lean slightly blue. The project's tokens already do this, so just stop using raw Tailwind grays.
- **B5** Make destructive and save actions clearly different: destructive is outline or soft-red, primary is solid navy, with space between them. Never two same-looking buttons side by side.
- **B6** Headings need tighter line-height than body text: headings `leading-tight` (about 1.15), body about 1.5.
- **B7** One big shadow looks fake. N/A here (flat system).
- **B8** Sentence case for buttons and labels ("Save changes", not "Save Changes"). Central place to fix: `src/lib/translations.js`.
- **B9** On colored backgrounds, tint the text instead of pure black/white: use the `*-foreground` tokens, never `text-white` or `text-black`.
- **B10** Align different-size text on the baseline, not the center (big number + small unit): `items-baseline`.
- **B11** Placeholders vanish when typing: every input needs a visible label above it. Check login pages and admin/teacher forms.
- **B12** Use shades of one hue; no random extra colors.
- **B13** Buttons: horizontal padding about double the vertical padding (`px-5 py-2.5`).
- **B14** Specific button labels: not "Submit", "Validate" or "OK". Say what it does: "Publish marks", "Send notification", "Close academic year".
- **B15** More space above a title than below it (`mt-10 mb-3` rhythm).
- **B16** Dark mode: soften (desaturate/lighten slightly) the brand navy/gold. Check the `.dark` block in `src/index.css`.
- **B17** Tables: right-align numbers and use `tabular-nums` so digits line up.
- **B18** When stacking text blocks, keep spacing consistent with the smaller text's line height (approx.).
- **B19** Landing page: add a call-to-action to every section, and make the main CTA bigger than feels normal (`LandingPage.jsx`, `CallToAction.jsx`).

### Video C: micro-interactions and UX laws (French)
- **C1** Confirm success with a small pulse/checkmark animation on the control instead of a "Saved" toast. Keep toasts for errors.
- **C2** When text changes (counters, status), animate the change instead of swapping instantly, so the eye keeps tracking it (approx.).
- **C3** Icon swaps (theme toggle, password eye, menu/close): crossfade with a slight blur/scale, not an instant replace.
- **C4** One focal point at a time. If everything animates, nothing stands out.
- **C5** The more frequent an action, the less it should animate. Anything used 100 times a day (tab switching, marks entry, table rows, typing) gets no animation or a near-instant one.
- **C6 Fitts's law:** important targets big and close. Minimum 44x44px touch targets on mobile. Primary action reachable by thumb.
- **C7 Hick's law:** fewer choices means faster decisions. Dashboards: show the 3-5 main actions first, the rest behind "More".
- **C8 Doherty threshold:** respond within 400ms or it feels slow. Use skeletons (`Skeletons.jsx`), instant press states, optimistic updates where safe.
- **C9 (optional, landing only):** mask/stagger reveals and elastic overscroll (approx., low confidence from audio).

### Always add
- Global `@media (prefers-reduced-motion: reduce)` rule disabling non-essential animation.

## 4. Skills the videos recommend (what each one really does)

Skills are folders with a `SKILL.md` (instructions) that an AI agent loads when it works. They add knowledge, not new abilities.

| Skill | What it does | Install |
|---|---|---|
| **Impeccable** (Paul Bakaus) | One design skill with about 23 commands under `/impeccable`: `teach` (sets project design context), `shape` (plans the UX before code), `critique` (full design review), `audit` (technical quality checks), `polish`, `distill` (remove complexity), `harden`, `animate`, `colorize`, `typeset`. Has 7 reference guides (typography, color, spacing, motion, interaction, responsive, UX writing) and a detector for about 24 AI-look issues. Explicitly supports OpenCode. | `npx skills add pbakaus/impeccable`, or download the OpenCode bundle from impeccable.style |
| **Emil Kowalski skills** | `emil-design-eng`: animation decisions (easing, durations, springs) and UI polish details. `review-animations`: strict review of motion code. `improve-animations`: audits all animations and writes prioritized plans without touching code. `apple-design`: Apple interface principles for the web. | `npx skills add emilkowalski/skill` |
| **Taste Skill** (Leonxlnx) | "Anti-slop" frontend skill for landing pages and redesigns. Reads the brief, picks a design direction, and has 3 dials (variance, motion, density). The main file is about 1,200 lines, so it costs a lot of tokens. | `npx skills add https://github.com/Leonxlnx/taste-skill --skill "design-taste-frontend"` |
| **Hallmark** (Nutlope / Together AI) | Bans typical AI tells (Inter everywhere, purple gradients, 3 identical cards, nested cards, emoji icons). 4 verbs including `audit` and `redesign`, plus a 57-65 gate "slop test". Very large (about 106 files). | `npx skills add nutlope/hallmark` |
| **Agent Browser** (Vercel Labs) | Gives the agent a real browser to open the site, click through it and take screenshots, so it can test what it built. | See github.com/vercel-labs/agent-browser |
| **SEO skills** | Audit meta tags, Open Graph, JSON-LD, sitemap, robots.txt. Many different community versions exist; the video's exact one is unclear. | Optional; section 3 rule A2 covers the basics |

**Recommendation for this project (small budget, Ergo model):**
1. Don't install everything. Each skill is loaded into the model's context, and big ones (Taste about 1,200 lines, Hallmark about 659 KB) eat your tokens. This file already contains the distilled rules.
2. If you install one, install **Impeccable** and use `/impeccable audit` and `/impeccable polish` on one page at a time.
3. Skip Taste and Hallmark: their core goal (breaking the generic AI look) is mostly covered here, and they would push the design away from the project's flat institutional direction.
4. Agent Browser is useful at the end for testing, if you can install it quickly.

## 5. Work order (do these in order, one prompt each, build and commit after each)

1. **Foundation** (`tailwind.config.js`, `src/index.css`, `button.jsx`, `input.jsx`):
   transition presets (A4), `whitespace-nowrap` on buttons (A5), horizontal padding (B13), global reduced-motion rule, `code { font-feature-settings: "zero" }`, `tabular-nums` helper, heading `leading-tight`.
2. **Meta + preview image** (`index.html`, react-helmet on each page): A2.
3. **Mobile height + overflow**: M1 (all `h-screen` / `min-h-screen`), A9 (overflow check on tables and report cards).
4. **Focus rings**: fix all 29 `outline-none` (A8).
5. **Remove gradients and raw colors**: all gradient classes, then `text-gray-*` / `bg-slate-*` to tokens (G, B4, B9, B12).
6. **`transition-all` replacement** (290): use specific properties; remove decorative `animate-pulse`/`bounce` (A3, A4, C5).
7. **Copy and labels** in `src/lib/translations.js`: sentence case (B8), specific button labels (B14), remove `uppercase` from buttons and labels (keep only for tiny eyebrow labels if needed).
8. **Landing page** (`LandingPage.jsx`, `CallToAction.jsx`): B1, B15, B19, C9 (optional).
9. **One role at a time** (admin, teacher, parent, vice principal, discipline): B3, B5, B6, B10, B11, B15, B17 (marks tables: right-aligned numbers + `tabular-nums`), A10, C1, C6, C7, C8.
10. **Dark mode check** (B16) and icon swaps (C3: `ThemeToggle`, `LanguageSwitcher`).
11. **Final**: run `npm run build`, test at 360px width, check every page has a title/description, review `git diff --stat`.

### Starter prompt for step 1
> Read DESIGN-RULES.md sections 0, 1 and 3 (rules A3, A4, A5, B13, B6). Then, in `tailwind.config.js`, `src/index.css` and `src/components/ui/button.jsx` only: add 2 transition duration/easing presets, add `whitespace-nowrap` to the Button base, set button padding so horizontal is about double vertical, make headings `leading-tight`, add a global `prefers-reduced-motion` rule and slashed-zero for `code, pre`. Do not change any other file. Run `npm run build` and report.

## 6. Unclear or low-confidence items from the audio

Ask the owner to listen again if these matter:
- Video A: "use these gradients, not linear ones", "keep all transitions in the same queue", "let highlights ..." and "paint more marks/margin outside the text" were garbled. The first was interpreted as rule G, the second as A4.
- Video A: the exact frame-rate number was unclear.
- Video B: button text size ratio (B2), text stacking spacing (B18).
- Video C: the sentences about text growth (C2), mask/stagger reveals and elastic overscroll (C9).
- Video 4 of the skills videos mentioned a "Claude SEO" skill; the exact repository could not be confirmed.
