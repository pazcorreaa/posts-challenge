# Assumptions and decisions

The assumptions I made and the decisions I took where the challenge left room for interpretation. The reasoning and trade-offs behind each one are in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

## Architecture

- **Own API layer.** The page calls a Next.js Route Handler (`/api/posts`) that validates the input and calls JSONPlaceholder, so validation and error handling live in one place.
- **Trade-off accepted.** One extra network hop and more code; the CDN cache reduces the hop, and retries and reconnect still run in the browser with SWR.
- **Error codes.** `400` for invalid input, `502` when JSONPlaceholder fails, `504` when it does not answer within 8 s.

## Data source

- **JSONPlaceholder** (`/posts`) is the only data source: 100 posts, user IDs 1 to 10, read-only and unchanging.
- The helper text "User IDs go from 1 to 10." comes from this known data, not from the API.

## Search by userId

- **Empty input** shows all posts.
- **Invalid input** (letters, `0`, negatives, decimals) shows an inline error and sends no request; the API validates again with the same rule.
- **Unknown user** (e.g. `11`) is a valid search with no results: an empty state, not an error.
- **Leading zeros** are normalized (`03` → `3`), so equal searches share one cache entry.
- **500 ms debounce**, skipped when the input is emptied (the user has already decided to see all posts).

## Connection handling

- **Retries.** After a network or server error, up to 5 automatic retries with growing waits (from about 3 s), plus a "Try again" button.
- **Reconnect.** The current search is fetched again when the browser comes back online.
- **No retries on 4xx**: a rejected request fails the same way every time.
- **Previous results stay visible** while a new search loads, and when a refresh of data already on screen fails.
- **In-memory cache only**: past searches show instantly, also offline, but are lost on reload.

## Server-side settings

- **8 s timeout** on the call to JSONPlaceholder, answered with `504`. That call normally takes well under a second, so failing fast lets the client retry sooner; 8 s is longer than the 3 s slow notice, so the user is warned first.
- **`POSTS_API_URL`**, server-only, sets the posts API URL; it falls back to JSONPlaceholder and is documented in `.env.example`.
- **Logging.** Each upstream failure logs one line with the URL and the status or failure type; nothing sensitive.
- **CDN cache.** Successful responses are cached by Vercel's CDN for 5 minutes (`s-maxage=300`); errors are sent with `no-store`.

## Slow connection notice

- An amber notice appears when a request with nothing on screen yet takes over **3 s**. The API normally answers in under a second, so 3 s signals a real problem.
- **Amber, not red**, because nothing has failed yet; an error replaces it with the red error box.

## UI and styling

- **Tailwind CSS**, as suggested by the challenge.
- **Accessibility.** Labeled input with helper text, `aria-invalid` and announced errors, live regions for status messages, focus back to the input after "Clear", and all text at WCAG AA contrast.
- **Responsive**: a sticky search sidebar on wide screens, a top panel on phones and tablets.

## Tests

- **Automated:** 45 Vitest unit tests (`npm test`) for the `userId` rule, the fetcher and the API route with a mocked `fetch`.
- **Manual:** the UI, SWR behavior, the CDN cache, mobile and keyboard, checked in the browser (see [docs/manual-tests.md](docs/manual-tests.md)).

## Out of scope

- **Persisting the cache** (`localStorage` or a service worker) for offline use after a reload.
- **Pagination or virtualization**, since there are only 100 posts.
- **A CI workflow** (e.g. GitHub Actions) to run lint, type check and tests on every pull request.
- **Author names** (JSONPlaceholder's `/users`), authentication and internationalization.
