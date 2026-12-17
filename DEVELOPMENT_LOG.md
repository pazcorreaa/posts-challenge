# Development Log

This file records how the project was built, why each decision was made, and what each part of the code does. It is meant for:

- **Reviewers** who want to understand the reasoning behind the code.
- **Future contributors** (including me) picking the project up later.
- **AI assistants**, as context to paste at the start of a prompt (see [Context for AI assistants](#context-for-ai-assistants)).

Keep it up to date: add an entry to the [History](#history) and, when relevant, to the [Decision log](#decision-log) every time a step is finished.

---

## Project overview

A web app that lists posts from a public API and lets users filter them by `userId`. The app's users travel a lot and often have bad or unstable internet connections, so the app must handle slow connections, connection loss and errors gracefully.

- **Repository:** https://github.com/pazcorreaa/posts-challenge
- **Production:** https://posts-challenge.vercel.app
- **Data source:** [JSONPlaceholder](https://jsonplaceholder.typicode.com/posts), a free fake REST API. It returns 100 posts, with `userId` values from 1 to 10 (10 posts each). The text is placeholder Latin.

### Challenge requirements

| Step | Requirement | Status |
| --- | --- | --- |
| 1. Setup | Next.js app in a public GitHub repo, with an `assumptions.md` at the root | Done |
| 2. Deployment | Automatic Vercel deploys on every push to `main` (optional: preview deploys for pull requests) | Done, including previews |
| 3. Listing | `/posts` page listing all posts as cards, using SWR with automatic retry on reconnect and after errors | Done |
| 4. Search | Input to filter posts by `userId` through the API, with debouncing | Pending |
| 5. Slow connection notification (optional) | Use SWR's slow-loading mechanism to show a message while requests take too long | Pending |

---

## Tech stack

| Tool | Version | Why |
| --- | --- | --- |
| Next.js (App Router) | 16.5.3 | Required by the challenge. Frontend and backend in TypeScript in one project |
| React | 19.3.1 | Comes with Next.js |
| TypeScript | 5 | Required by the challenge |
| Tailwind CSS | 4.3.3 | Suggested by the challenge for the card UI; fast to style without extra CSS files |
| SWR | 2.5.1 | Required by the challenge. Data fetching with cache, revalidation and retries |
| ESLint | 10 | Default Next.js linting |
| Vercel | - | Required by the challenge. Hosting with automatic deploys |

`create-next-app` options chosen: TypeScript, ESLint, Tailwind, App Router, no `src/` directory, **Cache Components disabled**, default import alias `@/*`.

---

## Architecture

The app uses its own API layer between the browser and JSONPlaceholder (internally called "option B").

```mermaid
flowchart TD
    U[User] --> P["/posts page<br/>(browser, client component)"]
    P <--> S["SWR + debounce<br/>(cache, retries)"]
    S <--> A["/api/posts<br/>(Next.js Route Handler on Vercel)"]
    A <--> J["JSONPlaceholder<br/>(external API)"]
    G[GitHub main branch] -. push / pull request .-> V[Vercel deploy]
```

### Request flow

1. The user opens `/posts` (and, from step 4, types a `userId`).
2. SWR, running in the browser, requests `/api/posts` (or `/api/posts?userId=X`).
3. The Route Handler validates the input, calls JSONPlaceholder and returns the result.
4. SWR caches the result and the page renders the cards. If the request fails or the connection drops, SWR retries automatically.

### Why an own API layer (option B) instead of calling JSONPlaceholder directly (option A)

- **Pros:** separation of concerns (the frontend only renders, the API only fetches data); the data source can change without touching the frontend; a single entry point to validate input and normalize errors.
- **Cons, accepted knowingly:** one extra network hop per request (slightly more latency, relevant for users with bad connections); one more point of failure; more code. The resilience features (retries, reconnect, debounce) still live in the browser with SWR, so the extra layer does not affect them.
- Option A is what the challenge literally describes and is simpler. Option B was chosen to show a layered design, while keeping the API layer as thin as possible.

---

## Project structure

```
posts-challenge/
├── app/
│   ├── api/
│   │   └── posts/
│   │       └── route.ts      # Own API: validates userId, proxies JSONPlaceholder
│   ├── posts/
│   │   └── page.tsx          # /posts page: SWR fetching + UI states
│   ├── layout.tsx            # Root layout: fonts and page metadata (title, description)
│   ├── page.tsx              # Home page: redirects to /posts
│   └── globals.css
├── components/
│   └── PostCard.tsx          # Presentational card for one post
├── types/
│   └── post.ts               # Post type shared by the API and the UI
├── assumptions.md            # Assumptions required by the challenge
├── DEVELOPMENT_LOG.md        # This file
└── package.json
```

`api/` and `posts/` live inside `app/` because Next.js builds the URLs from that folder structure. `components/` and `types/` live at the root because they are not routes. A `route.ts` and a `page.tsx` cannot share the same folder, which is why the API lives under `app/api/`.

---

## Code walkthrough

### `types/post.ts`

The shape of a post, as returned by JSONPlaceholder: `userId`, `id`, `title`, `body`. Shared by the API and the UI so both agree on the data.

### `app/api/posts/route.ts` (Route Handler, `GET /api/posts`)

| Input | Behavior | Response |
| --- | --- | --- |
| No `userId`, or empty (`?userId=`) | No filter | 200 with all 100 posts |
| Valid `userId` (positive integer) | Calls `.../posts?userId=X` | 200 with that user's posts |
| `userId` that exists in no post (e.g. `11`) | Calls the API normally | 200 with `[]` (not an error; the UI shows an empty state) |
| Invalid `userId` (`abc`, `0`, `-1`, `1.5`) | Rejected before calling JSONPlaceholder | 400 `{ "error": "userId must be a positive integer" }` |
| JSONPlaceholder responds with an error | - | 502 `{ "error": "Failed to fetch posts from the external service" }` |
| JSONPlaceholder unreachable (network error, timeout) | Caught by `try/catch` | 502 `{ "error": "The external service is unreachable" }` |

- Validation uses `Number(...)` plus `Number.isInteger(...)` and `> 0`.
- **Why 502:** it means "the upstream service failed", which is accurate and distinguishes it from bugs in our own code (500). Returning an error status matters: it makes SWR detect the failure and retry.
- Route Handlers are **not cached by default** in this Next.js version, so every request reaches JSONPlaceholder. Caching is handled on the client by SWR.

### `components/PostCard.tsx`

Purely presentational: receives a `post` and renders it. It does no fetching and holds no state.

- Uses `<article>` (semantic HTML for a self-contained item).
- Shows a "User N" badge (the field users filter by), the post number, the title and the body.
- `first-letter:uppercase` capitalizes the lowercase API text without changing the data; `whitespace-pre-line` keeps the line breaks in `body`.

### `app/posts/page.tsx`

Client component (`"use client"`), because SWR runs in the browser.

- **Fetcher:** calls the API and **throws if `!res.ok`**. Without the throw, SWR would treat a 400/502 as valid data and would not retry.
- **SWR options:**

| Option | Value | Purpose |
| --- | --- | --- |
| `revalidateOnReconnect` | `true` | Refetch automatically when the connection comes back |
| `shouldRetryOnError` | `true` | Retry automatically after an error |
| `errorRetryCount` | `5` | Stop after 5 retries to avoid retrying forever |
| `errorRetryInterval` | `3000` ms | Base wait between retries; SWR increases it on each attempt (exponential backoff), which avoids flooding a weak connection |

- **UI states:**
  - Loading: "Loading posts...".
  - Error **with no data**: red message plus a "Try again" button (`mutate()`), and a note that it keeps retrying automatically.
  - Empty list: "No posts found."
  - Success: grid of `PostCard`s, keyed by `post.id`.
- The error box only shows when there is **no cached data** (`error && !data`). If a refresh fails after posts were already loaded, the user keeps seeing the previous posts instead of an error. This fits users with unstable connections.

---

## Decision log

| # | Decision | Reasoning | Trade-off |
| --- | --- | --- | --- |
| 1 | Own API layer (option B) | Layered design; frontend decoupled from the data source; single place to validate and normalize errors | Extra hop and more code; challenge literally describes direct calls |
| 2 | Cache Components disabled | Keeps the default, predictable caching model; Route Handlers stay uncached | None relevant for this app |
| 3 | Tailwind CSS | Suggested by the challenge; quick card styling | Long class lists in JSX |
| 4 | Empty `userId` returns all posts | Natural behavior for an empty search box | - |
| 5 | Invalid `userId` returns 400 | Clear feedback; avoids useless calls to the external API | Validation lives in the API, so the UI must handle 400 |
| 6 | Unknown `userId` returns `[]`, not an error | It is a valid query with no results | UI must show an empty state |
| 7 | Upstream failures return 502 | Accurate meaning; lets SWR detect the error and retry | - |
| 8 | 5 retries, 3 s base interval with backoff | Recovers from short outages without retrying forever or flooding the network | A very long outage needs a manual "Try again" |
| 9 | Show cached data when a refresh fails | Better experience on unstable connections | Data may be slightly outdated |
| 10 | Feature branches + pull requests | Each step gets its own Vercel preview and a reviewable history | Slightly more steps than pushing to `main` |
| 11 | Code, comments and commits in English | The challenge and the evaluators work in English | - |

---

## How to run and test

```bash
npm install
npm run dev          # http://localhost:3000/posts
npm run lint
npx tsc --noEmit     # type check
```

API checks (browser or `curl`):

- `/api/posts` → 100 posts
- `/api/posts?userId=3` → 10 posts
- `/api/posts?userId=11` → `[]`
- `/api/posts?userId=abc` → 400

Connection checks in Chrome DevTools (F12 → **Network** tab):

1. **Reconnect:** with posts loaded, switch "No throttling" to **Offline**, then back. A new request to `posts` appears automatically.
2. **Error + retry:** right-click the `posts` request → **Block request URL**, reload. The error box appears and retries show up in the list. Unblock it (Network request blocking panel) and the posts load on the next retry, or with "Try again".
3. **Slow connection (step 5):** use the **Slow 3G** preset.

---

## Workflow conventions

- One branch per step (`feat/...`, `docs/...`, `fix/...`), merged into `main` through a pull request.
- Every push to `main` deploys to production on Vercel; every pull request gets a preview URL.
- Commit messages use prefixes: `feat:`, `fix:`, `docs:`, `chore:`.
- Keep it simple: no features beyond the challenge (no auth, no database). Avoid over-engineering.
- Decisions go to `assumptions.md` (for evaluators) and to the decision log above (with reasoning and trade-offs).

---

## History

| Date | Step | Change | Reference |
| --- | --- | --- | --- |
| 2026-12-17 | 1 | Project created with `create-next-app`; `assumptions.md` added | Initial commits |
| 2026-12-17 | 2 | Repo connected to Vercel; production at `posts-challenge.vercel.app`; preview deploys tested | PR #1 |
| 2026-12-17 | 3 | `Post` type, `/api/posts` Route Handler, `PostCard` component and `/posts` page with SWR retries | PR #2 |
| 2026-12-17 | - | Home page redirects to /posts; page title and description updated | - |

---

## Pending

- [ ] **Step 4 – Search:** input for `userId`, debounced, that changes the SWR key to `/api/posts?userId=X`. Handle the 400 for invalid input in the UI. Decide and document the debounce delay. Consider `keepPreviousData` so results don't flash empty while typing.
- [ ] **Step 5 – Slow connection notification:** SWR `loadingTimeout` + `onLoadingSlow` to show a notice; hide it when the request finishes. Decide and document the threshold.
- [x] Replace the default home page (`app/page.tsx`): redirect `/` to `/posts`.
- [x] Update `title` and `description` in `app/layout.tsx`.
- [ ] Rewrite `assumptions.md` in English with the actual decisions.
- [ ] Replace the default `README.md` (what it is, live link, how to run, decisions summary).

---

## Context for AI assistants

Paste this block at the start of a prompt about this project:

> Project: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 + SWR 2.5, deployed on Vercel. Technical challenge for an entry-level role.
> Goal: list posts from JSONPlaceholder (`/posts`, 100 posts, userId 1–10) and filter them by `userId`; target users have bad or unstable connections.
> Architecture: browser page `app/posts/page.tsx` (client component, SWR with `revalidateOnReconnect`, `shouldRetryOnError`, `errorRetryCount: 5`, `errorRetryInterval: 3000`) → own Route Handler `app/api/posts/route.ts` (validates `userId`: empty = all posts, invalid = 400, upstream failure = 502) → JSONPlaceholder. Shared type in `types/post.ts`; presentational `components/PostCard.tsx`.
> Constraints: keep it simple, no over-engineering, no extra features; code and comments in English; Cache Components disabled; one branch + pull request per step.
> Current status: steps 1–3 done. Next: step 4 (debounced search through the API) and optional step 5 (SWR `onLoadingSlow` notice).

---

## Use of AI

An AI assistant (Claude) was used to plan the work, explain concepts (Route Handlers, SWR options, debouncing, Vercel setup), draft parts of the code and review it. All code was reviewed, run and tested locally before committing, and every decision above was understood and chosen by me.
