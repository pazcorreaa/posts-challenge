# Posts Challenge

A Next.js app that lists posts and filters them by user, built to work well on slow or unstable connections.

**Live demo:** https://posts-challenge.vercel.app

## Features

- Lists all 100 posts from [JSONPlaceholder](https://jsonplaceholder.typicode.com/posts) as cards, with a search by user ID that is debounced (500 ms) and validated before any request is sent.
- Built for bad connections: up to 5 automatic retries with backoff (none for rejected 4xx requests), a refetch when the connection comes back, previous results kept on screen while a new search loads, and a notice when a request takes longer than 3 seconds.
- Clear loading, empty and error states, with card-shaped skeletons and a "Try again" button.
- Responsive from 375 px wide (a sticky search sidebar on wide screens), visible keyboard focus, and WCAG AA contrast (4.5:1) for all text.
- Subtle motion that respects reduced-motion settings, and a "Back to top" button that returns focus to the search.
- An own API layer with an 8 s timeout on the external call, and successful responses cached by Vercel's CDN for 5 minutes.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router) with a Route Handler as a thin API layer
- React 19 and TypeScript
- [SWR 2](https://swr.vercel.app) for data fetching, caching and retries
- [Tailwind CSS 4](https://tailwindcss.com) for styling
- Deployed on [Vercel](https://vercel.com)

## Architecture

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

The client search flow and the API flow are drawn step by step in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md#architecture).

## Run locally

Requires Node.js 22 (`engines` in `package.json` is `22.x`, so Vercel uses the same major version).

```bash
npm install
npm run dev
```

Then open http://localhost:3000/posts (`/` redirects there).

Other checks:

```bash
npm run lint
npx tsc --noEmit
```

## Tests

```bash
npm test
```

Runs the 45 [Vitest](https://vitest.dev) unit tests once: the user ID validation, the fetcher, and the `/api/posts` route with a mocked `fetch` (no real network). The UI is not covered by automated tests; it is checked by hand following [docs/manual-tests.md](docs/manual-tests.md). Tests run locally with `npm test`; there is no CI workflow.

## Configuration

The app works without any configuration. One optional environment variable is read by the server only (no `NEXT_PUBLIC_` prefix, so it never reaches the browser):

| Variable | Default | Purpose |
| --- | --- | --- |
| `POSTS_API_URL` | `https://jsonplaceholder.typicode.com/posts` | Base URL of the posts API called by `/api/posts` |

To change it locally, copy `.env.example` to `.env.local` and edit the value; on Vercel, set it in the project's environment variables. `.env.example` is committed as documentation; real `.env` files are ignored by git.

### CDN cache

Successful `/api/posts` responses are cached by Vercel's CDN for 5 minutes; errors are never cached. To check it on the deployed site, open DevTools → Network, request `/api/posts?userId=3` twice and look at the `x-vercel-cache` response header: `MISS` on the first request, `HIT` after. (Locally, with `npm run dev`, there is no CDN, so that header does not appear.)

## Project structure

```
app/
  api/posts/route.ts   # GET /api/posts?userId=N: validates input, calls JSONPlaceholder
  posts/page.tsx       # /posts page: search state and layout
  page.tsx             # redirects / to /posts
  icon.svg             # tab icon
components/
  posts/               # pieces of the /posts page
    SearchPanel.tsx    # sidebar with the title and the user ID search
    ResultsPanel.tsx   # heading, summary, skeletons and list of posts
    SlowNotice.tsx     # "taking longer than usual" notice
    LoadError.tsx      # error box with "Try again"
    EmptyState.tsx     # "No posts found" message
    PostCard.tsx       # card for one post
    PostCardSkeleton.tsx # loading placeholder with the card's shape
  BackToTop.tsx        # floating "Back to top" button
hooks/
  useDebounce.ts       # generic debounce hook
  usePosts.ts          # data logic of /posts: debounce, validation, SWR, UI state
lib/
  fetcher.ts           # fetcher and FetchError for SWR
  userId.ts            # user ID validation shared by the page and the API
types/post.ts          # Post type shared by the API and the UI
docs/manual-tests.md   # manual test plan and results
.env.example           # documents the POSTS_API_URL environment variable
vitest.config.mts      # test config ("@/" alias and Node environment)
*.test.ts              # unit tests next to the code they test
```

## How to test slow and offline connections

Open Chrome DevTools (F12) and go to the **Network** tab:

- **Slow connection:** in the throttling menu, add a custom profile with **4000 ms latency** and select it. Reload `/posts` or search for a new user ID: after 3 seconds the "taking longer than usual" notice appears, and it disappears when the posts load.
- **Offline:** with posts loaded, select **Offline**. Searches already made still show; a new search shows an error and keeps retrying. Switch back to **No throttling** and the posts load on their own.
- **Server errors:** right-click the `posts` request and choose **Block request URL**, then reload. The error box appears and SWR retries in the background. Unblock it in the **Network request blocking** panel and the posts load on the next retry, or with "Try again".

The complete list of manual checks is in [docs/manual-tests.md](docs/manual-tests.md).

## Trade-offs and next steps

- **Own API layer.** The challenge does not require it: calling JSONPlaceholder directly from the browser would also have been valid, and simpler. I chose it to keep validation and error handling in one place, and reduced its extra network hop with the CDN cache.
- **With more time, or for a real client:**
  - UI tests and a CI workflow that runs lint, type check and tests on every pull request.
  - An installable, offline-first app (PWA), so posts stay available after a reload without connection.
  - The search in the URL (`?userId=3`), so a search can be shared or bookmarked.
  - Author names from JSONPlaceholder's `/users` endpoint.
  - Measuring real users to tune the 3 s slow notice and the 8 s timeout.

## Documentation

- [assumptions.md](assumptions.md): assumptions and decisions, for evaluators.
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md): full development log with architecture, code walkthrough, decision log and history.
- [docs/manual-tests.md](docs/manual-tests.md): manual test plan and results on the production deployment.

## Use of AI

I used Claude (an AI assistant) to plan the work, explain concepts, and write and review a large part of the code. I guided each step, made the decisions, and reviewed, ran and tested everything myself before committing. I can explain every part of the code and every decision in this project.
