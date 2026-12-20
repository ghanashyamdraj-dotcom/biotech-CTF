# Breach at Lab 7 - Biotech CTF

A live, timed Capture-the-Flag for one classroom event: ~17-18 teams of 4, one laptop per team, a 10-minute briefing and a
30-minute challenge. Next.js (App Router) + TypeScript + Tailwind, Supabase Postgres for shared state, deployed on Vercel.

* **Teams** log in with a printed code (no sign-up, no passwords), solve 10 biotech puzzles, and unlock up to 3 hints per puzzle
  at a point cost (100 % -> 85 % -> 50 % -> 10 %).
* **Every team gets its own version** of every puzzle (5 versions each, rotating from team to team), so neighbours cannot share answers. See `CONTENT_GUIDE.md` and `npm run variants`.
* **The server owns the clock**, the answers and the hints. A browser never receives an answer or a hint text until it is earned.
* **The organizer** has one page (`/admin`) to start / pause / end the event, add teams, print the codes, watch submissions and
  tab-switch signals, correct points, and export the final results with the lab marks.
* **The projector** shows `/rules` for the briefing and `/leaderboard` during the event (frozen in the last 5 minutes).

> **Keep the GitHub repository private.** `content/challenges.ts` contains every answer and hint.

---

## 1. Try it right now (no accounts needed)

```powershell
npm install
npm run dev:local
```

This starts an embedded Postgres (PGlite) that speaks the same API as Supabase, creates 6 demo teams, and runs the app:

| What | Where |
|---|---|
| Teams | http://localhost:3000 (codes are printed in the terminal) |
| Organizer | http://localhost:3000/admin, password `admin` |
| Projector | http://localhost:3000/leaderboard and `/rules` |

Data is kept in `.data/pglite` between runs. `npm run dev:local -- --fresh` wipes it. This mode is for trying things and development;
the real event runs on Supabase + Vercel (below).

## 2. Project layout

```
content/challenges.ts        THE file you edit: all text, answers, points, hints (server-only)
config/rules.ts              hint percentages, marks-by-rank table, cooldown / attempt limits
app/                         pages (/, /rules, /play, /play/[id], /leaderboard, /admin) and the API routes
components/                  the screens (team, leaderboard, admin)
lib/                         pure rules: answer checking, timer, scoring, ranking, biology helpers, CSV   (unit-tested)
lib/variants.ts              which version of each challenge a team gets (pure, unit-tested)
lib/server/                  database access, sessions, the submit/hint rules, JSON builders             (server-only)
supabase/migrations/         the database schema + the atomic game-rule functions
scripts/                     seed, check-leaks, check-content, variant-key, generate-fasta, local mock database
public/files/                downloadable puzzle files (none used by the current 10 challenges)
tests/                       Vitest suite (see section 6)
```

## 3. Set up the real thing

You need a free **Supabase** project and a free **Vercel** account. Nothing is created automatically; do these steps yourself.

### 3.1 Supabase

1. Create a project at supabase.com. **Pick the region closest to your college** (for India: *South Asia - Mumbai*).
   Save the database password somewhere; the app does not use it.
2. Open **SQL Editor -> New query**, paste the whole of `supabase/migrations/0001_init.sql`, and press **Run**.
   It creates the tables, switches Row Level Security on (with no policies, so public keys can read nothing) and adds the
   functions that enforce the cooldown / attempt limit / solve-once / hint rules. It is safe to run twice.
3. Open **Project Settings -> API** and copy the **Project URL** and the **service_role** key (newer projects call it the
   **secret key**, `sb_secret_...`; either works). This key bypasses Row Level Security: it lives only on the server.
   Never put it in a `NEXT_PUBLIC_` variable, never paste it into chat, never commit it.

### 3.2 Local run against Supabase

```powershell
Copy-Item .env.example .env.local
# fill in SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SESSION_SECRET, ADMIN_PASSWORD
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # a good SESSION_SECRET
npm run seed -- --demo        # checks the connection, creates 6 demo teams (only if there are no teams yet)
npm run dev
```

### 3.3 Deploy on Vercel

1. Push this repository to GitHub (**private**) and import it in Vercel (**Add New -> Project**). Framework: Next.js (auto-detected).
   The build command is the default `npm run build`, which ends with `check:leaks` - **a build that would expose an answer fails**.
2. Add the four environment variables (**Settings -> Environment Variables**, tick Production and Preview):
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `ADMIN_PASSWORD`.
   Optional tuning: `WRONG_COOLDOWN_SEC`, `MAX_WRONG_ATTEMPTS`, `LOGIN_MAX_FAILS`, `LOGIN_WINDOW_SEC` (see `.env.example`).
3. **Match the regions.** Every request makes a few database calls, so keep the app next to the database:
   **Settings -> Functions -> Function Region** (or `{ "regions": ["bom1"] }` in a `vercel.json`).

   | Supabase region | Vercel region |
   |---|---|
   | South Asia (Mumbai) | `bom1` |
   | Southeast Asia (Singapore) | `sin1` |
   | EU (Ireland) | `dub1` |
   | EU (Frankfurt) | `fra1` |
   | US East (N. Virginia) | `iad1` |

   If your plan does not offer the choice, the default still works - it is just a little slower.
4. Deploy, open `https://<your-domain>/admin`, log in with `ADMIN_PASSWORD`, create the teams. Use the **production** URL for the
   event (preview URLs can sit behind Vercel's login).

## 4. Event-day runbook

### The day before - dry run on the real college Wi-Fi

1. Deploy, then in `/admin -> Setup` create 3-4 demo teams (or `npm run seed -- --demo=4`).
2. On the **actual classroom network**, log in from several laptops at once. All of them share one public IP, so this is the
   real test of the login limiter. (If logins ever lock, **Setup -> Clear login lock-outs**.)
3. In `/admin -> Control` set **Duration 5, Freeze 1** and press **Start**. Solve a few challenges, unlock a hint, watch
   `/leaderboard` on the projector freeze in the last minute, let the time run out, press **End event & reveal**,
   and download the **results CSV**. Try **Pause / Resume** once.
4. Open `/admin/codes` and print one page to check the slips.
5. Put the duration back to **30** and the freeze to **5**, delete the demo teams, then **Setup -> Reset event** (type `RESET`).
6. Supabase free projects pause after about a week without activity - the dry run keeps it awake. Check it is *not* paused.

### On the day

| When | Do this |
|---|---|
| Before | Create the real teams (**Setup**: one team per line, optional `| member, member`). **Print the code slips** (Setup -> Print code slips; "Save as PDF" if you want a file). Do a final **Reset event** (this keeps the teams). Run `npm run variants -- --live --sheets` once the teams exist: it prints who got which version and each team's answers (keep it private). |
| Briefing (10 min) | Project `https://<your-domain>/rules`. Hand out the slips. Teams can log in at the landing page and wait on "Waiting for organizer". |
| Start | `/admin -> Control -> Start event`. Project `/leaderboard`. Keep `/admin` open on your laptop. |
| During | **Feeds** shows live submissions and tab-switch signals; **Teams** shows who used which hints. Tab switches are *signals for invigilators only* - nothing is ever penalised automatically. |
| Last 5 minutes | The public leaderboard freezes by itself ("Leaderboard frozen"). Teams still see their own score; you always see the true standings. |
| Time up | The clock reaches 00:00, submissions stop, the board stays frozen. |
| End | Press **End event & reveal** - the final standings appear on the projector. (Pressed by mistake? **Re-open (undo End)**.) |
| After | **Control -> Download results CSV**: rank, team, members, score, solves, hints used, last-solve time, **marks /20**. |

### If something goes wrong

| Problem | Fix |
|---|---|
| A team cannot log in | Check the code on the slip (letters/digits only, dash optional). If many cannot: **Setup -> Clear login lock-outs**. |
| Wi-Fi drops for a team / a team was unfairly hurt | **Teams -> Adjust**: add or remove points with a reason (it is kept in the audit log). |
| Need more time | **Control -> +5 min** (works while running). Or **Pause** while you sort something out - the clock stops, the challenges are hidden. |
| Ended too early | **Re-open (undo End)**. |
| A listed answer was wrong / a team typed a fine alternative | Add the spelling to `answers` in `content/challenges.ts` and redeploy (~1 minute, nothing is lost); give affected teams their points via **Adjust**. |
| Team locked out of a challenge (10 wrong answers) | Give them the points through **Adjust** with a reason. |
| Page says it cannot reach the server | It retries by itself. Check the Wi-Fi; nothing is lost. |
| Forgot the organizer password | Change `ADMIN_PASSWORD` in Vercel and redeploy. |

## 5. How scoring works

* Each challenge has base points (total **2300**). Points are decided **at the moment of the solve** by the highest hint the
  team had unlocked on it: 0 -> 100 %, hint 1 -> 85 %, hint 2 -> 50 %, hint 3 (reveals the answer) -> 10 %, rounded half up
  (150 pts with hint 1 = 128). Unlocking is irreversible and asks for confirmation ("Unlocking Hint 2 caps this challenge at 50%").
* **Ranking:** total points, then the time of the team's **last** scoring solve (earlier wins), then fewer hints used.
* **Lab marks** (`config/rules.ts`, `MARK_BANDS`): ranks 1-6 -> 20, 7-8 -> 19, 9-10 -> 18, 11-12 -> 17, 13-14 -> 16, 15-16 -> 15,
  17+ -> 14. Teams tied on score **and** last-solve time share the better mark.
* **Attempts:** a wrong answer starts a 5 s cooldown on that challenge; 10 wrong answers lock it (both configurable).
* **Answer matching** (per challenge): `text` (case-insensitive, trimmed, spaces collapsed), `sequence` (letters only),
  `number` (plain, commas, `1.56e9`, `1.56x10^9`, `1.56×10^9`, with a tolerance), `exact` (case-sensitive). A `BIO{...}`
  wrapper is accepted everywhere.

## 6. Tests and checks

```powershell
npm test               # 220+ tests: answers, scoring, timer, SQL rules, full API flows, content
npm run typecheck
npm run check:content  # plain-English check of content/challenges.ts
npm run build          # production build + check:leaks
npm run verify         # typecheck + tests + build, in one go
```

* `tests/content-answers.test.ts` **re-computes every answer from the puzzle data** (mRNA from the template, EcoRI site count, codon
  translation, gene-switch states, outbreak relative risks, contig assembly, lac-operon logic, pedigree + disease + probability,
  primer screen + Tm, restriction-gel mapping), and for the hard ones also proves there is exactly one solution. If you edit a puzzle it
  tells you whether your `answers` still match.
* `tests/db-functions.test.ts` runs the real SQL migration on an embedded Postgres and tests the cooldown, attempt limit, solve-once,
  hint order, and Row Level Security (including parallel requests).
* `tests/api-flow.test.ts` runs the real API routes end to end (login, start, hints, freeze, pause, expiry, end, export, reset, CSRF).
* `npm run check:leaks` greps the build output (`.next/static`, pre-rendered pages, `public/`) for every hint, story line and answer,
  and fails loudly if any appears. It is wired into `npm run build`.

## 7. Security notes

* Answers and hints exist only in `content/challenges.ts`, which starts with `import 'server-only'` (the build refuses to
  bundle it into a browser file). Browsers receive hand-built payloads (`lib/public-challenge.ts`), never the raw objects.
  A hint's text is sent only **after** its unlock is recorded.
* All checks are server-side: the event must be running and inside its time, the team must be logged in, a challenge is solved
  once per team (database constraint), hint levels rise one at a time. The cooldown, attempt limit and solve-once rules run in
  Postgres functions under a per-team-per-challenge lock, so parallel requests cannot bypass them.
* Supabase is used **only** from the server with the service-role key. Row Level Security is on for every table with no policies.
* Team session = signed (`jose`, HS256) httpOnly cookie holding only the team id. Admin = a separate cookie issued after
  `ADMIN_PASSWORD`. All state-changing requests require JSON + a same-origin check (CSRF).
* Failed logins are rate-limited per IP in the database (30 / 5 min for teams - generous on purpose, a class often shares one IP -
  and 10 / 5 min for the organizer).
* No external fonts, scripts or CDNs: a filtered college network cannot break the pages.

## 8. Choices made for simplicity (change them if you disagree)

* **"PDF of team codes"** = a print-styled page (`/admin/codes`); use the browser's *Save as PDF*. Plus a CSV download.
* **Puzzle files are public static files** (`public/files/...`), as specified. They contain puzzle data, never answers. Someone who guesses
  the URL could download the FASTA before the start; they would still have to solve it.
* **Challenge text is hidden while paused** (the clock is stopped, so nobody gets thinking time), and before the start.
* **The public leaderboard stays frozen after time is up** until you press *End event & reveal*. Marks are never shown on the public board - only in `/admin` and the CSV.
* **Hint counts under the freeze:** the freeze hides solves and point adjustments made after the cut-off; the hint count (used only as the third tie-break) is always the current one.
* **Polling every 5 s**, no websockets. A team's own score is always live; their rank shows the frozen rank during the freeze.
* **Tab-switch events** are logged only while the clock runs, deduplicated per second, and only displayed.
* Answers shorter than 5 characters cannot be grepped reliably in minified code, so `check:leaks` covers them through the stories and hints that live in the same module.

## 9. Worth a look before the event

* **Versions follow the order the teams were created.** Create all teams before the event: teams added later get the next number and never move anyone else, but deleting a team before the start renumbers the ones after it (content is hidden until the start, so nobody has seen anything yet). With 5 versions per challenge, up to 20 teams all get different sets; a 21st team repeats the 1st team's set.
* **Small answer spaces can be brute-forced**, so every challenge in `content/challenges.ts` sets `maxWrongAttempts: 3`. The `/rules` page
  still prints the global limit (`MAX_WRONG_ATTEMPTS`, default 10): set that environment variable to `3` so the briefing page says the same thing.
* Answers are written `FLAG{...}`. The bare value and the older `BIO{...}` wrapper are accepted too, but the hint line under the answer box and the
  rules page still mention `BIO{...}` - that wording lives in `lib/answers.ts` and `app/rules/page.tsx`, not in the content file.

## 10. Troubleshooting

| Symptom | Likely cause |
|---|---|
| `Missing environment variable ...` | `.env.local` missing or incomplete (see `.env.example`); on Vercel, variables not set for the right environment. |
| `Could not reach the database tables` (seed) | The SQL migration was not run in the Supabase SQL editor yet. |
| Everything returns 500 after deploy | Wrong `SUPABASE_URL` / key, or the project is paused (open it in the Supabase dashboard). |
| `npm run build` fails in `check:leaks` | Read the message: it names the file and the secret. Usually answer/hint text was copied into page copy, or a client component imports server code. |
| Teams see stale data | Browsers cache nothing from the API (`no-store`); check the Wi-Fi. The page retries every 5 s. |
