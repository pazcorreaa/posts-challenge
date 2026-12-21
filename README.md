# Posts Challenge

A Next.js app that lists posts and filters them by user, built to work well on slow or unstable connections.

**Live demo:** https://posts-challenge.vercel.app

## Features

- Lists all 100 posts from [JSONPlaceholder](https://jsonplaceholder.typicode.com/posts) as cards.
- Search by user ID, debounced (500 ms) and validated before any request is sent.
- Automatic retries with backoff after errors, and an automatic refetch when the connection comes back.
- No retries for rejected (4xx) requests.
- Previous results stay visible while a new search loads.
- A notice when a request takes longer than 3 seconds.
- Clear loading, empty and error states, with a "Try again" button.
- Loading skeletons shaped like the post cards, and a mobile-friendly layout (works from 375 px wide, with visible keyboard focus).
- A calm five-color palette where all text meets WCAG AA contrast (4.5:1).
- On wide screens the search stays in a sticky sidebar next to the results; on phones and tablets it sits on top.
- Subtle motion that respects reduced-motion settings: hover and press feedback, a short fade-in for new results, and a "Back to top" button that returns focus to the search.

## Tech stack

- [Next.js 16](https://nextjs.org) (App Router) with a Route Handler as a thin API layer
- React 19 and TypeScript
- [SWR 2](https://swr.vercel.app) for data fetching, caching and retries
- [Tailwind CSS 4](https://tailwindcss.com) for styling
- Deployed on [Vercel](https://vercel.com)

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

Runs the [Vitest](https://vitest.dev) unit tests once: the user ID validation, the fetcher, and the `/api/posts` route with a mocked `fetch` (no real network). The UI is not covered by automated tests (see [assumptions.md](assumptions.md#tests)). Tests run locally with `npm test`; there is no CI workflow.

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
.env.example           # documents the POSTS_API_URL environment variable
vitest.config.mts      # test config (only the "@/" alias)
*.test.ts              # unit tests next to the code they test
```

## How to test slow and offline connections

Open Chrome DevTools (F12) and go to the **Network** tab:

- **Slow connection:** in the throttling menu, add a custom profile with **4000 ms latency** and select it. Reload `/posts` or search for a new user ID: after 3 seconds the "taking longer than usual" notice appears, and it disappears when the posts load.
- **Offline:** with posts loaded, select **Offline**. Searches already made still show; a new search shows an error and keeps retrying. Switch back to **No throttling** and the posts load on their own.
- **Server errors:** right-click the `posts` request and choose **Block request URL**, then reload. The error box appears and SWR retries in the background. Unblock it in the **Network request blocking** panel and the posts load on the next retry, or with "Try again".

## Documentation

- [assumptions.md](assumptions.md): assumptions and decisions, for evaluators.
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md): full development log with architecture, code walkthrough, decision log and history.

## Use of AI

I used Claude (an AI assistant) to plan the work, explain concepts, and write and review a large part of the code. I guided each step, made the decisions, and reviewed, ran and tested everything myself before committing. I can explain every part of the code and every decision in this project.
