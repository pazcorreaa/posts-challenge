# Manual tests

Manual checks of the production deployment, covering what the automated tests don't: the UI states, SWR behavior on bad connections, the CDN cache, mobile and keyboard use.

- **URL:** https://posts-challenge.vercel.app
- **Date:** 2026-12-22
- **Tester:** María Paz Correa
- **Browser:** Chrome 159.0.8154.113 (64-bit, Windows) · Phone: iPhone 17 (Safari)
- **Commit tested:** 8f2823a

## Setup

- Use an **incognito window**, so no extensions or old cache interfere.
- Open DevTools with **F12** and keep the **Network** tab open.
- Create a custom throttling profile once: Network → throttling menu ("No throttling") → **Add…** → name "Very slow", **Latency 4000 ms**, Download 100 kbit/s, Upload 50 kbit/s.
- **Reload the page before cases 8, 10 and 11:** SWR keeps its cache in memory, so a search you already made would be shown from the cache instead of hitting the network.
- Screenshots go in `docs/screenshots/`, named after the case (e.g. `04-unknown-user.png`).

## Results

| # | Case | Result | Screenshot |
| --- | --- | --- | --- |
| 1 | Home redirect and page load | ✅ | [01](screenshots/01-home.png) |
| 2 | Search a valid user | ✅ | [02](screenshots/02-user-3.png) |
| 3 | Debounce | ✅ | [03](screenshots/03-user-10.png) |
| 4 | Unknown user | ✅ | [04](screenshots/04-unknown-user.png) |
| 5 | Invalid input | ✅ | [05](screenshots/05-invalid.png) |
| 6 | Clear | ✅ |  |
| 7 | Offline, search already made | ✅ |  |
| 8 | Offline, new search | ✅ | [08](screenshots/08-offline-error.png) |
| 9 | Reconnect | ✅ |  |
| 10 | Slow connection notice | ✅ | [10](screenshots/10-slow-notice.png) |
| 11 | API error and retries | ✅ |  |
| 12 | CDN cache | ✅ | [12](screenshots/12-cdn-headers.png), [12 MISS](screenshots/12-cdn-miss.png) |
| 13 | Mobile | ✅ | [13](screenshots/13-mobile.png) |
| 14 | Keyboard | ✅ |  |

Use ✅ (pass), ❌ (fail) or ⚠️ (works with a remark) in the Result column, and add a note under the case when it isn't a clean pass.

## Cases

### 1. Home redirect and page load
**Steps:** Open https://posts-challenge.vercel.app (the root, without `/posts`).
**Expected:**
- The address changes to `/posts`.
- Tab title "Posts" with the custom "P" icon.
- Loading skeletons for a moment, then "Showing 100 posts" and the cards.

**Notes:**

### 2. Search a valid user
**Steps:** Type `3` in the search input.
**Expected:**
- About half a second after typing, "Showing 10 posts for user 3".
- Every card has the "User 3" badge; the list fades in.

**Notes:**

### 3. Debounce
**Steps:** Clear the input. In Network, clear the request list (🚫 icon). Type `10` quickly.
**Expected:** Only one new request to `posts?userId=10`, not one for `1` and another for `10`.

**Notes:** One request in Network. The screenshot shows the result for user 10.

### 4. Unknown user
**Steps:** Type `11`.
**Expected:** "No posts found for user 11." and "Try a user ID from 1 to 10." in a dashed box. No error.

**Notes:**

### 5. Invalid input
**Steps:** In Network, clear the request list. Type `abc`. Then try `0` and `-2`.
**Expected:**
- Red message under the input: "The user ID must be a positive whole number."
- No new request in Network.

**Notes:**

### 6. Clear
**Steps:** Type `3`, wait for the results, press **Clear**.
**Expected:**
- "Showing 100 posts" right away, without the half-second wait.
- The cursor is back in the input.
- With an empty input, Clear looks disabled.

**Notes:**

### 7. Offline, search already made
**Steps:** Search `3` and wait for the results. In Network, set **Offline**. Clear the input, then type `3` again.
**Expected:** The posts of user 3 show instantly from the cache, with no error.

**Notes:**

### 8. Offline, new search
**Steps:** Reload the page (with No throttling), then set **Offline**. Type `7` (a user not searched yet).
**Expected:**
- Red-bordered box: "We couldn't load the posts." and "Check your connection. We'll keep retrying automatically.", with a "Try again" button.
- Failed requests in Network, more spaced out each time.

**Notes:**

### 9. Reconnect
**Steps:** Right after case 8, set Network back to **No throttling**. Don't touch anything.
**Expected:** The posts of user 7 load by themselves (or on the next retry). "Try again" also works.

**Notes:**

### 10. Slow connection notice
**Steps:** Reload the page with No throttling, then select the **Very slow** profile and type `5`.
**Expected:**
- After 3 seconds, an amber notice: "This is taking longer than usual. Your connection seems slow — we're still loading."
- The notice disappears when the posts arrive.
- With **No throttling**, the notice never appears.

**Notes:** When previous results are on screen, "Updating…" shows together with the amber notice and the old cards stay visible until the new ones arrive (expected with `keepPreviousData`).

### 11. API error and retries
**Steps:** Reload the page. In Network, right-click the `posts` request → **Block request URL** (or add `*/api/posts*` in the request blocking panel). Reload again. If blocking isn't available, use **Offline** and write that in the notes.
**Expected:**
- Short skeletons, then the red error box with "Try again".
- Blocked or failed requests in Network, more spaced out each time.
- After unblocking, the posts load on the next retry or with "Try again".
- The amber slow notice does not appear (the request fails at once).

**Notes:**

### 12. CDN cache
**Steps:** Open https://posts-challenge.vercel.app/api/posts?userId=3 with Network open. Click the request and look at **Response Headers**. Reload and look again. Then open `?userId=abc`.
**Expected:**
- X-Vercel-Cache is MISS on the first request and HIT after reloading.
- `?userId=abc`: status 400 with `cache-control: no-store`.

**Notes:** MISS on the first request, HIT on the second (much faster even with "Very slow" throttling).

### 13. Mobile
**Steps:** Open the site on a phone (or DevTools device mode, iPhone SE, 375 px). Scroll down, then tap the round **Back to top** button.
**Expected:**
- The search panel is on top, the results below, no horizontal scroll.
- Readable text and cards.
- Back to top scrolls up and puts the cursor in the input.

**Notes:** Tested on an iPhone 17 (Safari).

### 14. Keyboard
**Steps:** Reload and use only **Tab**, **Shift+Tab** and **Enter**.
**Expected:**
- A visible focus outline on the input, Clear, Try again (when shown) and Back to top.
- Typing a user ID and pressing Clear work without the mouse.

**Notes:**

## Summary

All 14 cases passed on the production deployment (https://posts-challenge.vercel.app).
