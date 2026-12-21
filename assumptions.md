# Assumptions and decisions

This document lists the assumptions I made and the decisions I took where the challenge left room for interpretation. The full reasoning, with trade-offs, is in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

## Architecture

- **Own API layer.** The page does not call JSONPlaceholder directly: it calls a Next.js Route Handler (`/api/posts`), which validates the input and calls JSONPlaceholder. This keeps the frontend independent of the data source and gives one place to validate input and normalize errors.
- **Trade-off accepted.** The extra layer adds one network hop and a bit more code. The resilience features (retries, reconnect, debounce) still run in the browser with SWR, so the layer does not weaken them.
- **Error codes.** Invalid input returns `400`; a failure or network error from JSONPlaceholder returns `502`, and no answer within 8 s returns `504`, so the client can tell "bad request" from "upstream problem".

## Data source

- **JSONPlaceholder** (`/posts`) is the only data source. It returns 100 posts with user IDs from 1 to 10 (10 posts each).
- I assumed the data is read-only and does not change, so no create, edit or delete actions are needed.
- The helper text under the search ("User IDs go from 1 to 10.") comes from this known data. The app does not ask the API for the list of users, so the text would need updating if the data changed.

## Search by userId

- **Empty input** shows all posts, the natural meaning of an empty search box.
- **Invalid input** (letters, `0`, negative numbers, decimals) shows an inline error under the input and sends no request. The API validates again, because it can be called directly.
- **Unknown user** (e.g. `11`) is a valid search with no results, so it shows "No posts found for user 11." instead of an error.
- **Leading zeros** are normalized (`03` is treated as `3`), so equal searches share one cache entry.
- **500 ms debounce.** Long enough to avoid a request on every keystroke (also on slow phone keyboards), short enough to feel responsive; fewer requests matter on bad connections. Clearing the input skips the wait, because the user has already decided to see all posts.

## Connection handling

- **Retries.** After a network or server error, SWR retries up to 5 times, starting at about 3 s and increasing the wait each time (exponential backoff), so a weak connection is not flooded. A "Try again" button allows a manual retry.
- **Reconnect.** When the browser comes back online, the current search is fetched again automatically.
- **No retries on 4xx.** A rejected request fails the same way every time, so retrying would only waste data and battery.
- **Previous results stay visible.** While a new search loads, the previous results stay on screen with an "Updating…" note instead of an empty list. If a refresh fails for a search that already has data, that data stays visible instead of an error.
- **In-memory cache only.** Searches already made in the current tab show instantly, also while offline. The cache is lost on reload, so reloading the page while offline shows nothing (see Out of scope).

## Server-side settings

- **8 s timeout.** The API route stops waiting for JSONPlaceholder after 8 seconds and returns `504` ("The external service took too long to respond"). 8 s is longer than the 3 s slow-connection notice, so users see that notice first, and shorter than the time limit of a serverless function, so the app answers with its own clear error instead of being cut off. It is an estimate, not measured on real users. A `504` is a server error, so the page keeps retrying it like a `502`.
- **Environment variable.** The URL of the posts API comes from `POSTS_API_URL`, read only on the server, and falls back to JSONPlaceholder when it is not set. It is documented in `.env.example`.
- **Logging.** When the call to the external API fails, the server logs one line with the URL and the HTTP status or the type of failure (timeout or network). No user data or secrets are logged; the URL holds only the API address and the user ID.
- **CDN cache.** Successful API responses are cached by Vercel's CDN for 5 minutes (`s-maxage=300`), which is fine because the posts do not change; the browser does not cache them, so SWR can always refetch. Error responses are sent with `no-store` and are never cached.

## Slow connection notice

- If a request with nothing on screen yet takes longer than **3 s**, an amber notice says the connection seems slow; it disappears when the request finishes or the search changes.
- **Why 3 s.** The API normally answers in well under a second, so 3 s signals a real problem. A shorter threshold would flash on ordinary delays; a longer one would leave users wondering whether the app is broken. It is an estimate, not measured on real users.
- **Amber, not red,** because nothing has failed yet. If the request ends in an error, the notice is replaced by the red error box.

## UI and styling

- **Tailwind CSS**, as suggested by the challenge: quick to style the cards without extra CSS files.
- **Accessibility.** The search input has a visible label and helper text, invalid input is marked with `aria-invalid` and announced, and the status messages ("Updating…", the results summary and the slow-connection notice) are in live regions so screen readers announce them. "Clear" returns focus to the input.
- The design is simple and responsive, focused on readability: on wide screens the search sits in a sky-blue sidebar next to the results; on phones and tablets it sits on top of them.

## Tests

- **Automated (Vitest, `npm test`):** the `userId` rule (`parseUserId`), the fetcher and its retry rule (`isClientError`), and the API route with a mocked `fetch`: status codes 200/400/502/504 (including invalid upstream responses), the URL it calls, `POSTS_API_URL` and the error logs.
- **Not automated:** the React components and the page (SWR states, debounce, slow notice, accessibility); they need a browser or a DOM library. They were checked manually and with Playwright, including slow, offline and blocked-request scenarios in Chrome DevTools.

## Out of scope

I intentionally left out:

- **Persisting the cache** (e.g. `localStorage` or a service worker) so posts are available after reloading while offline.
- **Pagination or virtualization**, since there are only 100 posts.
- **A CI workflow** (e.g. GitHub Actions) to run lint, type check and tests on every pull request.
- **Showing author names** (would need JSONPlaceholder's `/users` endpoint), authentication, and internationalization.
