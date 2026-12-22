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
| 4. Search | Input to filter posts by `userId` through the API, with debouncing | Done |
| 5. Slow connection notification (optional) | Use SWR's slow-loading mechanism to show a message while requests take too long | Done |

---

## Tech stack

| Tool | Version | Why |
| --- | --- | --- |
| Node.js | 22.x | Pinned in `package.json` `engines`, so local development and Vercel use the same major version (decision 22) |
| Next.js (App Router) | 16.5.3 | Required by the challenge. Frontend and backend in TypeScript in one project |
| React | 19.3.1 | Comes with Next.js |
| TypeScript | 5 | Required by the challenge |
| Tailwind CSS | 4.3.3 | Suggested by the challenge for the card UI; fast to style without extra CSS files |
| SWR | 2.5.1 | Required by the challenge. Data fetching with cache, revalidation and retries |
| ESLint | 10 | Default Next.js linting |
| Vitest | 5.1.2 | Unit tests for the validation, the fetcher and the API route (decision 23). Needed `@types/node` 22, which also matches `engines.node` |
| Vercel | - | Required by the challenge. Hosting with automatic deploys |

`create-next-app` options chosen: TypeScript, ESLint, Tailwind, App Router, no `src/` directory, **Cache Components disabled**, default import alias `@/*`.

---

## Architecture

The app uses its own API layer between the browser and JSONPlaceholder (internally called "option B").

```mermaid
flowchart TD
    subgraph B["Browser"]
        P["/posts page<br/>app/posts/page.tsx"] --> H["usePosts<br/>debounce + validation"]
        H --> S["SWR<br/>in-memory cache, retries"]
    end
    subgraph V["Vercel"]
        C["CDN<br/>caches 200 responses for 5 min"] --> R["/api/posts Route Handler<br/>validates, calls upstream with an 8 s timeout, logs errors"]
    end
    S -->|"GET /api/posts?userId=N"| C
    R -->|"URL from POSTS_API_URL"| J["JSONPlaceholder"]
    U["lib/userId.ts<br/>parseUserId"] -.->|shared rule| H
    U -.->|shared rule| R
    G["GitHub<br/>main and pull requests"] -.->|deploys| V
```

### Client search flow

What happens in the browser (`hooks/usePosts.ts`) after each keystroke:

```mermaid
flowchart TD
    A["User types in the input"] --> B["Debounce<br/>500 ms, 0 if the input is empty"]
    B --> C{"Valid userId?<br/>parseUserId"}
    C -->|No| D["Inline error under the input<br/>no request"]
    C -->|Yes| E{"Already in the SWR cache?"}
    E -->|Yes| F["Shown instantly<br/>revalidated in the background"]
    E -->|No| G["Request to /api/posts<br/>previous results stay visible"]
    G -.->|"no answer after 3 s"| N["Amber slow notice"]
    G --> I{"Response"}
    I -->|200| J["List of posts, or empty state"]
    I -->|4xx| K["Error message<br/>no retries"]
    I -->|"5xx or network error"| L["Error box<br/>up to 5 retries with backoff, or Try again"]
    L -.->|"a retry succeeds"| J
```

### API flow

What happens on Vercel for each request to `/api/posts`:

```mermaid
flowchart TD
    A["GET /api/posts?userId=N"] --> B{"Cached on the CDN?"}
    B -->|Yes| C["CDN answers<br/>the function does not run"]
    B -->|No| D{"Valid userId?<br/>parseUserId"}
    D -->|No| E["400, no-store"]
    D -->|Yes| F["fetch POSTS_API_URL<br/>8 s timeout"]
    F -->|"JSON array"| G["200 with the list<br/>cached by the CDN for 5 min"]
    F -->|"no answer in 8 s"| H["504, no-store<br/>logged"]
    F -->|"HTTP error, invalid JSON,<br/>not an array, network error"| I["502, no-store<br/>logged"]
```

Upstream failures (502, 504) are logged with `console.error`; no error is ever cached. A 400 is not logged, because it is the caller's mistake, not a server problem.

### Why an own API layer (option B) instead of calling JSONPlaceholder directly (option A)

- **Pros:** separation of concerns (the frontend only renders, the API only fetches data); the data source can change without touching the frontend; a single entry point to validate input and normalize errors.
- **Cons, accepted knowingly:** one extra network hop per request (slightly more latency, relevant for users with bad connections), reduced by the CDN cache (decision 24); one more point of failure; more code. The resilience features (retries, reconnect, debounce) still live in the browser with SWR, so the extra layer does not affect them.
- Option A is what the challenge literally describes and is simpler. Option B was chosen to show a layered design, while keeping the API layer as thin as possible.

---

## Project structure

```
posts-challenge/
├── app/
│   ├── api/
│   │   └── posts/
│   │       ├── route.ts      # Own API: validates userId, proxies JSONPlaceholder
│   │       └── route.test.ts # Tests for the route (mocked fetch)
│   ├── posts/
│   │   └── page.tsx          # /posts page: search state and layout; composes the panels
│   ├── layout.tsx            # Root layout: fonts and page metadata (title, description)
│   ├── page.tsx              # Home page: redirects to /posts
│   ├── icon.svg              # Tab icon: navy serif "P" on a sky rounded square
│   └── globals.css
├── components/
│   ├── posts/                # Pieces used only by the /posts page
│   │   ├── SearchPanel.tsx   # Sidebar: title, userId input, Clear, helper text, inline error
│   │   ├── ResultsPanel.tsx  # "Posts" heading, summary, skeletons, list; picks the state to show
│   │   ├── SlowNotice.tsx    # Amber "taking longer than usual" notice (live region)
│   │   ├── LoadError.tsx     # Red error box with "Try again"
│   │   ├── EmptyState.tsx    # "No posts found for user N."
│   │   ├── PostCard.tsx      # Presentational card for one post
│   │   └── PostCardSkeleton.tsx # Loading placeholder with the same shape as PostCard
│   └── BackToTop.tsx         # Floating "Back to top" button (scrolls up, focuses the search)
├── hooks/
│   ├── useDebounce.ts        # Generic debounce hook used by the search input
│   └── usePosts.ts           # Data logic of /posts: debounce, validation, SWR, derived UI state
├── lib/
│   ├── fetcher.ts            # SWR fetcher, FetchError and isClientError
│   ├── fetcher.test.ts       # Tests for isClientError and fetcher
│   ├── userId.ts             # parseUserId: the userId rule shared by the page and the API
│   └── userId.test.ts        # Tests for parseUserId
├── types/
│   └── post.ts               # Post type shared by the API and the UI
├── docs/
│   └── manual-tests.md       # Manual test plan and results for the production deployment
├── .env.example              # Documents POSTS_API_URL (committed; real .env files are ignored)
├── README.md                 # Project overview, how to run, trade-offs
├── assumptions.md            # Assumptions required by the challenge
├── DEVELOPMENT_LOG.md        # This file
├── vitest.config.mts         # Vitest config: "@/" alias and Node environment
└── package.json
```

`api/` and `posts/` live inside `app/` because Next.js builds the URLs from that folder structure. `components/`, `hooks/`, `lib/` and `types/` live at the root because they are not routes. Components of the `/posts` page, including `PostCard` and `PostCardSkeleton`, are grouped in `components/posts/`; `BackToTop`, which knows nothing about posts, stays in `components/`. A `route.ts` and a `page.tsx` cannot share the same folder, which is why the API lives under `app/api/`.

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
| Invalid `userId` (`abc`, `0`, `-1`, `1.5`, `3.0`, `1e1`, `+3`) | Rejected before calling JSONPlaceholder | 400 `{ "error": "userId must be a positive integer" }` |
| JSONPlaceholder responds with an error | Logs the URL and status | 502 `{ "error": "Failed to fetch posts from the external service" }` |
| JSONPlaceholder answers 200 with a body that is not valid JSON (e.g. an HTML error page) | `res.json()` throws a `SyntaxError`; logs the URL and "invalid JSON" | 502 `{ "error": "Failed to fetch posts from the external service" }` |
| JSONPlaceholder answers valid JSON that is not an array | `Array.isArray` check; logs the URL and "unexpected response shape" | 502 `{ "error": "Failed to fetch posts from the external service" }` |
| JSONPlaceholder does not answer within 8 s | `AbortSignal.timeout` aborts the call; logs the URL and "timeout" | 504 `{ "error": "The external service took too long to respond" }` |
| JSONPlaceholder unreachable (network error) | Caught by `try/catch`; logs the URL and "network error" | 502 `{ "error": "The external service is unreachable" }` |

- **Config:** the base URL is `process.env.POSTS_API_URL`, falling back to `https://jsonplaceholder.typicode.com/posts` when it is not set (`||`, so an empty value also falls back). It has no `NEXT_PUBLIC_` prefix, so it stays on the server. The handler reads `searchParams`, so it runs on every request and reads the variable at runtime, not at build time. Documented in `.env.example`.
- **Timeout:** `fetch(url, { signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS) })` with `UPSTREAM_TIMEOUT_MS = 8000`. When it fires, `fetch` rejects with a `DOMException` named `TimeoutError`, which the `catch` turns into a `504`; any other error is a network failure (`502`). Why 8 s: the timeout only applies to the server-to-server call, which normally answers in well under a second, so 8 s without an answer means the service is most likely down; failing fast lets the client's retries start sooner; and 8 s is longer than the 3 s slow notice, so the user is warned first. (The serverless function limit, 300 s, is not the reason: it is far longer.) An estimate, not measured on real users.
- **Logs:** each failure writes one `console.error` line prefixed with `[api/posts]`, with the URL and the status or the failure type (invalid JSON, unexpected response shape, timeout or network error), e.g. `[api/posts] Upstream timeout after 8000 ms for https://…/posts?userId=3`. Before the tests, an invalid JSON body fell into the generic `catch` and was logged as a "network error" with the "unreachable" message, and a non-array body was passed on with a 200 (the page then showed nothing); both now return 502 with "Failed to fetch posts from the external service", so the client still retries. On Vercel these show up in the function logs. No request data beyond the URL is logged, so `POSTS_API_URL` must not contain credentials.
- **Client side:** `isClientError` only matches 4xx, so `504` and `502` are retried by SWR with backoff, and the error box says "We'll keep retrying automatically". Checked in the browser: a `504` was retried, a `400` was sent only once.
- Validation uses `parseUserId` from `lib/userId.ts`, the same function as the page (see decision 21). The value is trimmed and must be digits only and above 0; `Number(...)` normalizes it (`03` → `3`).
- **Why 502 and 504:** 502 means "the upstream service failed" and 504 "the upstream service did not answer in time"; both are accurate and distinguish these cases from bugs in our own code (500). Returning an error status matters: it makes SWR detect the failure and retry.
- **CDN cache (decision 24):** 200 responses send `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` (constants `CDN_MAX_AGE_SECONDS` and `CDN_STALE_WHILE_REVALIDATE_SECONDS`). `s-maxage` applies only to shared caches, so Vercel's CDN keeps each URL (the query string is part of the key, so `?userId=3` and `?userId=4` are cached separately) for 5 minutes and can serve an old copy for up to a day while it refreshes it in the background; the browser does not cache it, so SWR's own cache, retries and refetch on reconnect work as before. Every error (400, 502, 504) sends `Cache-Control: no-store`, so a temporary upstream problem is never stored and served to everyone. Route Handlers are **not cached by default** in this Next.js version, so without these headers every request ran the function and reached JSONPlaceholder. On Vercel, the `x-vercel-cache` response header shows `MISS` or `HIT`.

### `components/posts/PostCard.tsx`

Purely presentational: receives a `post` and renders it. It does no fetching and holds no state.

- Uses `<article>` (semantic HTML for a self-contained item).
- Shows a "User N" badge (the field users filter by; navy text on a sky-blue background), the post number in a small white square with a thin navy border (with an sr-only "Post " so screen readers hear "Post 21"), the title (`<h3>`, under the "Posts" `<h2>` of the results panel) and the body in navy.
- `first-letter:uppercase` capitalizes the lowercase API text without changing the data. The API breaks `body` into short lines; `post.body.replace(/\n/g, " ")` shows it as one flowing paragraph.
- Hover: the border gets stronger (`teal/50`), a soft navy-tinted shadow appears and, with `motion-safe`, the card lifts 2 px. 200 ms transition. The cards are still not clickable, so there is no pointer cursor.

### `components/BackToTop.tsx`

Client component with a floating round button (bottom right, 44 px, teal with a white arrow icon, `aria-label="Back to top"`).

- A passive `scroll` listener shows it once the page is scrolled more than one screen (`window.scrollY > window.innerHeight`) and hides it near the top.
- While hidden it uses `invisible` (`visibility: hidden`), which also removes it from the tab order and the accessibility tree, plus `opacity-0`; it fades in and out in 200 ms.
- On click: `window.scrollTo({ top: 0 })` with `behavior: "smooth"`, or `"auto"` (instant) when `prefers-reduced-motion: reduce` matches. Then it focuses the search input (`focusId={SEARCH_INPUT_ID}`, the input id exported by `SearchPanel`) with `preventScroll: true`, so focusing does not interrupt the smooth scroll and the user can type right away.
- Hover goes to navy; `motion-safe:active:scale-95` gives a small press effect; visible `focus-visible` outline in teal.
- Respects the iPhone safe area (`bottom: max(1rem, env(safe-area-inset-bottom))`). The page has extra bottom padding (`pb-28`) so the button never hides the last card.

### `components/posts/PostCardSkeleton.tsx`

Placeholder shown three times during the first load, with the same border, padding and line layout as `PostCard`, so the page does not jump when the posts arrive.

- `aria-hidden="true"`: the page announces a single sr-only "Loading posts" text instead of three empty boxes.
- `animate-pulse` with `motion-reduce:animate-none`, so the pulse stops for users who ask for reduced motion.

### `app/globals.css` (design tokens)

- Tailwind 4 `@theme` colors used across the page (see decision 18 for the roles and contrast limits):

| Token | Hex | Use |
| --- | --- | --- |
| `navy` | `#2F4156` | Headings, main text, hover of primary buttons |
| `teal` | `#567C8D` | Accent: primary buttons (white text), focus rings, search input border, secondary text on white |
| `sky` | `#C8D9E6` | Sidebar background (navy text only, 7.2:1), "User N" badge background, skeletons, decorative borders. Never text |
| `beige` | `#F5EFEB` | Page background |
| `paper` | `#FAF7F5` | Results panel, between beige and white so the white cards still stand out. Navy text only (9.8:1); teal is 4.2:1 here |
| `white` (Tailwind) | `#FFFFFF` | Cards, input, banners, empty state |

- Amber (slow-connection notice) and red (errors) stay as Tailwind status colors, on white banners with a colored left border.
- Each token has its contrast ratios noted in a comment, so the limits are visible where the colors are defined.
- `body` uses the Geist font configured in `app/layout.tsx` (the template forced Arial, so Geist was loaded but not used).
- `--font-display` maps to Newsreader, loaded in `app/layout.tsx` with `next/font/google` (with its `opsz` optical-size axis). It is used only by the page title (`font-display`).
- `--animate-fade-in` (200 ms, `ease-out`, opacity 0 → 1 and a 4 px upward move) with its `@keyframes`. Always used as `motion-safe:animate-fade-in`, so it does not run with reduced motion.
- Light theme only (see decision 17).

### `hooks/useDebounce.ts`

`useDebounce<T>(value: T, delay: number): T` returns `value` only after it has stopped changing for `delay` ms.

- A `useEffect` schedules `setTimeout(() => setDebouncedValue(value), delay)` every time `value` changes.
- Its **cleanup** (`clearTimeout`) runs before the next effect and on unmount. That cancels the pending update on each new keystroke, so only the last value of a burst survives (that is the debounce), and no state is set after the component unmounts.
- Generic (`<T>`), so it works for any type; it is not tied to the search.

### `lib/userId.ts`

`parseUserId(value: string | null)` returns `{ valid: true, userId: null }` for an empty or missing value (no filter), `{ valid: true, userId: N }` for digits above 0, and `{ valid: false }` for anything else. It trims the value, and `Number(...)` normalizes it (`03` → `3`). Used by the page (inside `usePosts`) and by the API route, so the rule lives in one place.

### `lib/fetcher.ts`

- **`fetcher`:** calls the API and **throws a `FetchError` if `!res.ok`**. The error carries the HTTP `status`. Without the throw, SWR would treat a 400/502 as valid data and would not retry.
- **`isClientError`:** true for a `FetchError` with a 4xx status. Used by `usePosts` (no retries on 4xx) and by `ResultsPanel` (which message the error box shows).

### `app/posts/page.tsx`, `hooks/usePosts.ts` and `components/posts/`

The page is split in three layers (see decision 21):

- **`app/posts/page.tsx`** (client component, `"use client"`, because SWR runs in the browser) holds only the input text (`search`), the input ref and `clearSearch`, calls `usePosts(search)`, and lays out `SearchPanel`, `ResultsPanel`, the footer and `BackToTop`. The components it imports run in the browser too, so they do not need their own `"use client"`.
- **`hooks/usePosts.ts`** holds all the data logic described below: debounce, validation, the SWR key and options, `slowKey`, `hasCurrentData`, `isUpdating`, `shownKey`. It returns only what the UI needs: `isValid`, `userId`, `currentPosts` (the current search's posts, `undefined` while it has none yet, which replaces `hasCurrentData` in the UI), `visiblePosts` (current or previous while updating), `isLoading`, `isUpdating`, `error`, `showSlowNotice`, `shownKey` and `retry`.
- **`components/posts/`**: `SearchPanel` (props: `search`, `onSearchChange`, `onClear`, `isValid`, `inputRef`), `ResultsPanel` (the values from `usePosts` plus `onRetry`; it decides which state to show), and the three states it renders: `SlowNotice` (`show`), `LoadError` (`isRejected`, `onRetry`) and `EmptyState` (`userId`). Every component gets typed props; there is no context or state library.

The rest of this section describes the behavior, which did not change with the split.
- **Search flow:**
  1. The input value (`search`) updates on every keystroke.
  2. `useDebounce(search, 500)` gives the value once the user stops typing for 500 ms; it is trimmed. When the input is empty (e.g. after "Clear") the delay is `0`, so all posts show right away.
  3. `parseUserId` checks it is empty or a positive integer (the same function the API uses). If it is invalid, an inline error is shown under the input and the SWR key is `null`, so **no request is sent**.
  4. The SWR key is `/api/posts` for an empty search and `/api/posts?userId=N` otherwise. `Number(...)` normalizes the value (`03` → `3`) so equal searches share one cache entry. Changing the key is what triggers the new request.
- **Layout:** from `lg` (1024 px) a two-column grid (`340px` + the rest, max 1100 px wide). Left: a sky `<header>` with `rounded-3xl` and `lg:sticky lg:top-6`, holding the eyebrow, title, subtitle and the search (`role="search"`). Right: the results in a `<main>` panel (`bg-paper`, `rounded-3xl`) that starts with a small uppercase `<h2>` "Posts" and the results summary. Below `lg` the sky panel sits on top (not sticky) and the results follow; on phones the results panel has less padding (12 px) so the cards keep their width. A small footer "Data from JSONPlaceholder" links to the API.
- **Input:** `type="text"` with `inputMode="numeric"` (numeric keyboard on mobile without the quirks of `type="number"`), a `<label>` "Filter by user" (shown in small capitals like the other section labels), a decorative search icon (`aria-hidden`), placeholder "e.g. 3", helper text "User IDs go from 1 to 10." linked with `aria-describedby`, `aria-invalid` when invalid, and a "Clear" button that empties the input and returns focus to it.
- **Sky panel contrast:** every text is navy (7.2:1). The input and "Clear" stay white with a teal border (3.1:1 against sky, 3:1 needed for controls), and their focus indicator is navy. The inline error uses `red-800`, because `red-700` is 4.4:1 on sky.
- **SWR options:**

| Option | Value | Purpose |
| --- | --- | --- |
| `revalidateOnReconnect` | `true` | Refetch automatically when the connection comes back |
| `shouldRetryOnError` | `true` | Retry automatically after an error |
| `errorRetryCount` | `5` (`ERROR_RETRY_COUNT`) | Stop after 5 retries to avoid retrying forever |
| `errorRetryInterval` | `3000` ms (`ERROR_RETRY_INTERVAL_MS`) | Base wait between retries; SWR increases it on each attempt (exponential backoff), which avoids flooding a weak connection |
| `keepPreviousData` | `true` | Keep the previous results on screen while a new search loads, instead of flashing an empty list |
| `onErrorRetry` | custom | No retries for 4xx (the request itself is wrong); every other error uses SWR's default retry handler (`SWRConfig.defaultValue.onErrorRetry`) |
| `loadingTimeout` | `3000` ms | If a request with no data to show takes longer than this, SWR calls `onLoadingSlow` |
| `onLoadingSlow` / `onSuccess` / `onError` | callbacks | Show the slow-connection notice for that request's key; hide it when that request finishes |

- **Previous vs current results:** with `keepPreviousData`, `data` can still hold the previous search's posts. `usePosts` checks the SWR cache (`cache.get(key)?.data`) to know whether the current search already has its own results (`hasCurrentData`). This keeps the summary and the empty state from describing the wrong search, and hides old results when the new search fails.
- **Slow connection notice (step 5):**
  - `onLoadingSlow(key)` stores the key of the slow request in `slowKey`. `onSuccess` and `onError` clear it, but only if it is the key of the request that finished.
  - The notice shows only when `slowKey === key` (the current search) and there is no `error`. When the key changes (new search, Clear, invalid input → `null` key), `slowKey` is reset during render, so a notice from an earlier request never carries over.
  - SWR only calls `onLoadingSlow` when the key has **no cached data**, so it covers the first load and new searches (also while "Updating…" shows the previous results), not background refreshes of data already on screen.
  - While SWR retries after an error, the error persists, so the red error box shows and the notice stays hidden.
  - Amber, non-blocking banner above the results, inside a `role="status"` / `aria-live="polite"` region that is always rendered, so screen readers announce it when it appears.
- **Header:** a small uppercase eyebrow in Geist ("A traveler-friendly reader", written in sentence case and shown in capitals with CSS `uppercase` so screen readers do not spell it out; `tracking-[0.14em]`) above the title "Posts" in Newsreader (`font-display`, `text-5xl`, `sm:text-6xl`). Both navy on sky (7.2:1).
- **Interaction states:** "Clear" and "Try again" use 150 ms transitions for colors and a `motion-safe:active:scale-[0.97]` press effect. "Try again" has a teal `focus-visible` outline; "Clear" (on sky) a navy one. The input darkens its border to navy on hover and shows a solid navy ring on focus.
- **Results fade-in:** `shownKey` is the key of the search whose results are on screen. It is updated during render only when the current search has its own data (`hasCurrentData`), so it does not change while "Updating…" shows the previous results. The results list and the empty state use `key={shownKey}`: a new search remounts them and the `motion-safe:animate-fade-in` animation plays once; other re-renders keep the same element and do not replay it.
- **UI states:**
  - First load: three `PostCardSkeleton`s plus an sr-only "Loading posts" text.
  - Any request with no data on screen yet that takes over 3 s: amber "This is taking longer than usual…" banner.
  - New search loading with previous results visible: "Updating…" above the list (in an `aria-live` region), and the list is marked `aria-busy`. The results are not dimmed (see decision 18).
  - Success: summary ("Showing 10 posts for user 3" / "Showing 100 posts") and a grid of `PostCard`s, keyed by `post.id`.
  - Empty result: "No posts found for user 11." plus the hint "Try a user ID from 1 to 10."
  - Error **with no data for the current search**: red message plus a "Try again" button (`mutate()`). For network/5xx errors it says it keeps retrying; for 4xx it asks to check the user ID.
  - Invalid input: only the inline error; no request and no results.
- If a refresh fails for a search that already has data, the user keeps seeing those posts instead of an error. This fits users with unstable connections.

---

## Decision log

| # | Decision | Reasoning | Trade-off |
| --- | --- | --- | --- |
| 1 | Own API layer (option B) | Layered design; frontend decoupled from the data source; single place to validate and normalize errors | Extra hop and more code; challenge literally describes direct calls |
| 2 | Cache Components disabled | Keeps the default, predictable caching model; Next.js does not cache Route Handlers (the CDN cache of decision 24 is set with response headers) | None relevant for this app |
| 3 | Tailwind CSS | Suggested by the challenge; quick card styling | Long class lists in JSX |
| 4 | Empty `userId` returns all posts | Natural behavior for an empty search box | - |
| 5 | Invalid `userId` returns 400 | Clear feedback; avoids useless calls to the external API | Validation lives in the API, so the UI must handle 400 |
| 6 | Unknown `userId` returns `[]`, not an error | It is a valid query with no results | UI must show an empty state |
| 7 | Upstream failures return 502 | Accurate meaning; lets SWR detect the error and retry | - |
| 8 | 5 retries, 3 s base interval with backoff | Recovers from short outages without retrying forever or flooding the network | A very long outage needs a manual "Try again" |
| 9 | Show cached data when a refresh fails | Better experience on unstable connections | Data may be slightly outdated |
| 10 | Feature branches + pull requests | Each step gets its own Vercel preview and a reviewable history | Slightly more steps than pushing to `main` |
| 11 | Code, comments and commits in English | The challenge and the evaluators work in English | - |
| 12 | 500 ms search debounce | Long enough to skip requests while typing (also on slow phone keyboards), short enough to feel responsive; fewer requests matter on bad connections | Results appear half a second after typing stops. Clearing the input skips the wait (delay 0), because an empty box means "show all posts" and the user has already decided |
| 13 | Validate `userId` in the client and in the API | Client validation gives instant feedback and avoids useless requests; the API keeps validating because it can be called directly | The rule had to be kept in sync in two places; since decision 21 both use the same `parseUserId` |
| 14 | No retries on 4xx responses | A bad request fails the same way every time; retrying only wastes the user's data and battery | Relies on the API returning correct status codes |
| 15 | `keepPreviousData` for searches | The list does not flash empty while a new search loads; an "Updating…" note shows that it is refreshing | The page must check that the visible data belongs to the current search |
| 16 | Slow-connection notice after 3 s, as an amber banner | The API normally answers in well under 1 s, so 3 s signals a real problem; shorter would flash on ordinary hiccups, longer would leave users wondering if the app is broken. Amber, not red, because nothing failed: the request is still running | On very slow networks the notice appears often; the threshold is a guess, not measured on real users |
| 17 | Remove the template's dark mode; light theme only | The `create-next-app` dark mode only darkened the page background while the page kept dark text, so it was broken (dark text on a near-black background). A proper dark theme is extra work beyond the challenge | Users with a system dark theme see a light page |
| 18 | Five-color palette with WCAG AA contrast for all text | Roles: navy for headings and text, teal as the single accent (primary buttons, focus, input border, secondary text on white), sky blue decorative only, beige page background, white surfaces; amber and red kept as status colors. Teal is exactly 4.5:1 on white, so three exceptions keep every text at AA: (1) navy text on the sky "User N" badge (teal on sky is 3.1:1); (2) navy, not teal, for secondary text on beige (teal is 3.95:1 there); (3) no dimming of the previous results while updating, because lower opacity drops the text below 4.5:1. The teal input border meets the 3:1 rule for controls (3.95:1 on beige). Checked with a Playwright script that measures every visible text in 9 states | Teal has no margin at 4.5:1, so any lighter shade or opacity on teal text would fail; secondary text on beige has less visual hierarchy |
| 19 | Subtle motion and an editorial serif title | Motion only answers the user or shows what changed: hover and press feedback (150–200 ms), a 200 ms fade-in when a search's results arrive (replayed once per search via `key={shownKey}`, not on every render), and a smooth scroll for "Back to top". Every movement is behind `motion-safe`, and the scroll is instant with reduced motion; nothing delays the content. The title uses Newsreader, an editorial serif designed for screens with an optical-size axis, chosen over Cormorant Garamond (thin hairlines that fade on cheap screens) and Fraunces (very common, more playful). The body stays in Geist. The eyebrow ("A traveler-friendly reader") names who the app is for, without hardcoding data counts that could go out of date. "Back to top" focuses the search so the user can type right away | One more font file to download (only for the title); a floating button can briefly cover the corner of a card while scrolling on mobile |
| 20 | Sticky search sidebar and shorter helper text | On wide screens the search moves to a sky-blue sidebar that stays visible while scrolling, so the user can start a new search from anywhere in the list, and the results get their own light panel; this separates "what I'm looking for" from "what I found". The look takes ideas from a design reference (soft sidebar, large rounded corners, small uppercase section labels, a number in a white square) without copying it. On phones and tablets the sidebar becomes a top panel, because a sticky panel would take too much of a small screen. All text on sky is navy (teal would be 3.1:1). The helper text became "User IDs go from 1 to 10." with the placeholder "e.g. 3": it tells the user the valid range directly, and "leave empty to see all posts" was dropped because an empty box already shows all posts. The range comes from the known JSONPlaceholder data (see `assumptions.md`) | The range is fixed in the text and would need updating if the data changed; on desktop the sidebar uses width that the cards could otherwise use |
| 21 | Split the `/posts` page into a data hook and small components; one shared `userId` rule | `page.tsx` had grown to 318 lines mixing data logic and markup. The data logic (debounce, validation, SWR options, `slowKey`, `hasCurrentData`, `shownKey`) moved to a custom hook, `hooks/usePosts.ts`, instead of staying in the page: it is one connected piece (the slow notice, the "Updating…" state and the fade-in all depend on the same SWR key), and in a hook it can be read on its own while the page only shows the layout. The markup moved to `components/posts/` (`SearchPanel`, `ResultsPanel`, `SlowNotice`, `LoadError`, `EmptyState`), each with typed props and no context, because the data flows only one level down. The fetcher and `FetchError` moved to `lib/fetcher.ts`. The `userId` rule was written twice in two different ways (a regex in the page, `Number.isInteger` in the API), so the API accepted `3.0`, `1e1` and `+3` while the page rejected them; `parseUserId` in `lib/userId.ts` is now used by both, with the stricter rule (digits only, above 0). Checked by comparing the page HTML in 11 states before and after: identical | More files to open to follow one feature; `ResultsPanel` takes ten props. The API now answers 400 (same body) to `3.0`, `1e1` and `+3`, which it used to accept |
| 22 | Twelve-Factor App improvements where they apply | The app is small, so only the factors that fix a real gap were applied. **III Config:** the posts API URL moved from a constant to the server-only variable `POSTS_API_URL` (with JSONPlaceholder as default, so the app still runs with no setup), documented in a committed `.env.example` while real `.env` files stay ignored. **IV Backing services:** the external API is now an attached resource that can be swapped (e.g. a mock) by changing that variable, without code changes. **IX Disposability:** an 8 s `AbortSignal.timeout` on the upstream call, answered with `504`: the upstream normally answers in well under a second, so failing fast lets the client's retries start sooner, and 8 s is still longer than the 3 s slow notice. **X Dev/prod parity:** `engines.node` is `22.x`, so local and Vercel use the same Node major. **XI Logs:** upstream failures are written with `console.error` to stdout/stderr (URL plus status or failure type) and the platform collects them. Already met: **I Codebase** (one repo, many deploys), **II Dependencies** (`package.json` + lockfile), **V Build, release, run** and **VI Processes** (Vercel builds and runs stateless functions; state lives in the browser), **VII Port binding** (`next dev`/`next start`). Not applicable: **VIII Concurrency** (scaling is handled by Vercel) and **XII Admin processes** (no database or one-off tasks) | More configuration to know about (but optional); logs include the request URL, so the variable must not contain credentials; the timeout value is a guess |
| 23 | Unit tests with Vitest for the logic that has no UI | Tests cover what can break silently and is cheap to test in Node: `parseUserId` (13 inputs, including `03`, spaces and `1e2`), `isClientError` and `fetcher` (with `vi.spyOn(globalThis, "fetch")`), and the API route called with a real `NextRequest` and a mocked `fetch` (status codes 200/400/502/504, the URL it calls, `POSTS_API_URL` via `vi.stubEnv`, the `console.error` logs). Only Vitest was added: no React Testing Library, jsdom or coverage tools, so the components and the page (SWR states, debounce, slow notice, accessibility) stay covered by the manual and Playwright checks. Vitest 5 needs `@types/node` 22+, so it was bumped from the template's `^20`; this also matches `engines.node` 22.x. The config is `vitest.config.mts` (not `.ts`) because `package.json` has no `"type": "module"` and Vite warned about ESM syntax in a CommonJS file. Tests live next to the code (`*.test.ts`). There is no CI yet, so the tests run locally | UI regressions are not caught automatically; a GitHub Actions workflow would be needed to run the tests on every pull request |
| 24 | CDN cache for successful API responses, never for errors | The own API layer (decision 1) adds an extra hop: every request ran a serverless function that called JSONPlaceholder. With `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400` on 200 responses, Vercel's CDN answers repeated requests for the same URL from the edge, which is faster for users on slow connections and avoids most calls to the function and to JSONPlaceholder. `s-maxage` instead of `max-age` so only the CDN caches: the browser keeps no HTTP copy, and SWR stays in charge of the client cache and can always refetch (e.g. on reconnect). 5 minutes is safe because the data does not change; `stale-while-revalidate` lets the CDN answer instantly with the old copy while it refreshes. Errors (400, 502, 504) send `no-store`, so a short upstream outage is never cached and served to everyone. Covered by tests for every response type | Users may see data up to a few minutes old (up to a day if the CDN is serving a stale copy while it refreshes); harmless here because the posts do not change, but it would matter for data that does |

---

## How to run and test

```bash
npm install
npm run dev          # http://localhost:3000/posts
npm run lint
npx tsc --noEmit     # type check
npm test             # Vitest unit tests (vitest run), no real network
```

API checks (browser or `curl`):

- `/api/posts` → 100 posts
- `/api/posts?userId=3` → 10 posts
- `/api/posts?userId=11` → `[]`
- `/api/posts?userId=abc` → 400

Connection checks in Chrome DevTools (F12 → **Network** tab):

1. **Reconnect:** with posts loaded, switch "No throttling" to **Offline**, then back. A new request to `posts` appears automatically.
2. **Error + retry:** right-click the `posts` request → **Block request URL**, reload. The error box appears and retries show up in the list. Unblock it (Network request blocking panel) and the posts load on the next retry, or with "Try again".
3. **Slow connection (step 5):** add a custom throttling profile with **4000 ms latency** (the **Slow 3G** preset may stay under the 3 s threshold).

The full manual test plan, with the results on production, is in [docs/manual-tests.md](docs/manual-tests.md).

---

## Workflow conventions

- One branch per step (`feat/...`, `docs/...`, `fix/...`), merged into `main` through a pull request.
- Every push to `main` deploys to production on Vercel; every pull request gets a preview URL.
- Commit messages use prefixes: `feat:`, `fix:`, `refactor:`, `test:`, `docs:`, `chore:`.
- Keep it simple: no features beyond the challenge (no auth, no database). Avoid over-engineering.
- Decisions go to `assumptions.md` (for evaluators) and to the decision log above (with reasoning and trade-offs).

---

## History

| Date | Step | Change | Reference |
| --- | --- | --- | --- |
| 2026-12-17 | 1 | Project created with `create-next-app`; `assumptions.md` added | Initial commits |
| 2026-12-17 | 2 | Repo connected to Vercel; production at `posts-challenge.vercel.app`; preview deploys tested | PR #1 |
| 2026-12-17 | 3 | `Post` type, `/api/posts` Route Handler, `PostCard` component and `/posts` page with SWR retries | PR #2 |
| 2026-12-17 | - | Home page redirects to /posts; page title and description updated | PR #3 |
| 2026-12-17 | 4 | Debounced `userId` search (`useDebounce` hook, 500 ms), client validation, no retries on 4xx, `keepPreviousData`, results summary and "Updating…" indicator | PR #4 |
| 2026-12-17 | - | Fix: hide "Loading posts..." while the error box is shown | PR #5 |
| 2026-12-17 | 5 | Slow-connection notice: `loadingTimeout: 3000` + `onLoadingSlow`, hidden on success/error and when the search changes | PR #6 |
| 2026-12-17 | - | `assumptions.md` rewritten in English for the evaluators; project `README.md` replaces the default one | PR #7 |
| 2026-12-20 | - | UI polish: header, design tokens in `globals.css`, Geist font applied, `PostCardSkeleton` loading state, refined cards, input, banners and summary, dimmed results while updating, template dark mode removed | PR #8 |
| 2026-12-21 | - | New color palette (navy, teal, sky blue, beige, white) as theme tokens; teal input border; white banners; dimming while updating removed; all text checked at WCAG AA | PR #9 |
| 2026-12-21 | - | Interactions: "Back to top" button, hover/press/focus states on cards, buttons and input, results fade-in per search, Newsreader title with an eyebrow; all behind `motion-safe` and checked with Playwright | PR #10 |
| 2026-12-21 | - | Layout: sticky sky-blue search sidebar on desktop (top panel on mobile), results in a light panel with a "Posts" heading, new helper text and placeholder, post number in a white square, post body as one paragraph, "Data from JSONPlaceholder" footer; checked with the Playwright MCP | PR #11 |
| 2026-12-21 | - | Refactor: `/posts` page split into `SearchPanel`, `ResultsPanel`, `SlowNotice`, `LoadError` and `EmptyState`; data logic moved to `hooks/usePosts.ts`; fetcher to `lib/fetcher.ts`; `userId` rule shared by the page and the API in `lib/userId.ts`. Same HTML in 11 states (compared before and after with Playwright) | PR #12 |
| 2026-12-21 | - | Twelve-Factor: `POSTS_API_URL` server-only variable with `.env.example`, 8 s upstream timeout returning 504, `console.error` logs for upstream failures, `engines.node` 22.x. Tested with an unreachable URL (502), an upstream answering 500 (502) and one that never answers (504 after 8 s) | PR #13 |
| 2026-12-21 | - | Tests: Vitest with 36 unit tests for `parseUserId`, `isClientError`/`fetcher` and the `/api/posts` route (mocked `fetch`); `npm test` script; `@types/node` bumped to 22. Fixes found by the tests: invalid JSON from upstream and a non-array JSON body now return 502 "Failed to fetch posts from the external service" and are logged as such (before: "network error" / passed on with 200) | PR #14 |
| 2026-12-21 | - | CDN cache: 200 responses from `/api/posts` send `Cache-Control: public, s-maxage=300, stale-while-revalidate=86400`; every error sends `no-store`; 9 new tests (45 in total) | PR #15 |
| 2026-12-21 | - | Clean-code pass (no behavior change): unused Geist Mono font, `--font-mono` token, template images in `public/` and template comment in `next.config.ts` removed; SWR retry values as named constants; `posts` → `visiblePosts` and `LoadError`'s `isClientError` prop → `isRejected`; shared `SEARCH_INPUT_ID`; `PostCard` and `PostCardSkeleton` moved to `components/posts/`; SWR error typed as `Error` instead of an `unknown` cast (also in `ResultsPanel`); `ParsedUserId` no longer exported; help and error ids derived from `SEARCH_INPUT_ID`; default `favicon.ico` replaced by `app/icon.svg` (navy serif "P" on sky); `.env*` comment in `.gitignore` rewritten. Same HTML in 11 states (Playwright) | PR #16 |
| 2026-12-22 | - | Documentation pass: `assumptions.md` shortened, 8 s timeout rationale corrected (also in the `route.ts` comment), "Trade-offs and next steps" in `README.md`, three Mermaid diagrams (architecture, client search flow, API flow), manual test plan and results on production (`docs/manual-tests.md`), numbers and links checked across the docs | PR #17 |

---

## Pending

- [x] **Step 4 – Search:** input for `userId`, debounced (500 ms), that changes the SWR key to `/api/posts?userId=X`; invalid input is caught in the client; `keepPreviousData` keeps results visible while typing.
- [x] **Step 5 – Slow connection notification:** SWR `loadingTimeout` (3 s) + `onLoadingSlow` show an amber notice; it hides when the request finishes or the search changes.
- [x] Replace the default home page (`app/page.tsx`): redirect `/` to `/posts`.
- [x] Update `title` and `description` in `app/layout.tsx`.
- [x] Rewrite `assumptions.md` in English with the actual decisions.
- [x] Replace the default `README.md` (what it is, live link, how to run, decisions summary).

---

## Context for AI assistants

Paste this block at the start of a prompt about this project:

> Project: Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4 + SWR 2.5, deployed on Vercel. Technical challenge for an entry-level role.
> Goal: list posts from JSONPlaceholder (`/posts`, 100 posts, userId 1–10) and filter them by `userId`; target users have bad or unstable connections.
> Architecture: browser page `app/posts/page.tsx` (client component that composes `components/posts/SearchPanel` and `ResultsPanel`; data logic in `hooks/usePosts.ts`, fetcher in `lib/fetcher.ts`, shared `userId` rule in `lib/userId.ts`; SWR with `revalidateOnReconnect`, `shouldRetryOnError`, `errorRetryCount: 5`, `errorRetryInterval: 3000`, `keepPreviousData`, and a custom `onErrorRetry` that skips 4xx and otherwise calls SWR's default) → Vercel CDN (caches 200 responses: `s-maxage=300, stale-while-revalidate=86400`; errors send `no-store`) → own Route Handler `app/api/posts/route.ts` (validates `userId` with `parseUserId`: empty = all posts, invalid = 400; upstream URL from the server-only `POSTS_API_URL`, defaulting to JSONPlaceholder; 8 s `AbortSignal.timeout` = 504; upstream HTTP error, invalid JSON, non-array body or network error = 502; upstream failures logged with `console.error` and the `[api/posts]` prefix) → JSONPlaceholder. Search: `userId` input debounced 500 ms with `hooks/useDebounce.ts`, validated in the client (invalid = `null` SWR key, no request), SWR key `/api/posts` or `/api/posts?userId=N`; the fetcher throws a `FetchError` with the HTTP status. Slow connection: `loadingTimeout: 3000` + `onLoadingSlow` store the slow request's key; `onSuccess`/`onError` clear it; the amber notice shows only when that key equals the current key and there is no error. Shared type in `types/post.ts`; presentational `components/posts/PostCard.tsx`.
> Constraints: keep it simple, no over-engineering, no extra features; code and comments in English; Cache Components disabled; one branch + pull request per step.
> UI: Tailwind 4 color tokens in `app/globals.css` (`navy` text, `teal` accent and only on white as text, `sky` decorative only, `beige` background, white surfaces; amber/red for status), all text WCAG AA, Geist font for the body and Newsreader (`font-display`) for the title only, light theme only; `components/posts/PostCardSkeleton.tsx` for the first load; `components/BackToTop.tsx`; subtle motion only behind `motion-safe` (hover lift, press, 200 ms fade-in replayed per search via `key={shownKey}`).
> Tests: 45 Vitest unit tests (`npm test`, Node environment, `vitest.config.mts`) for `lib/userId.ts`, `lib/fetcher.ts` and the route with a mocked `fetch`; no UI tests and no CI. Manual test plan in `docs/manual-tests.md`. Node 22.x (`engines`).
> Current status: all 5 steps done, plus refactor, Twelve-Factor settings, tests, CDN cache, clean-code and documentation passes. Ready for delivery; possible next steps are listed in `README.md` ("Trade-offs and next steps").

---

## Use of AI

An AI assistant (Claude) was used to plan the work, explain concepts (Route Handlers, SWR options, debouncing, Vercel setup), draft parts of the code and review it. All code was reviewed, run and tested locally before committing, and every decision above was understood and chosen by me.
