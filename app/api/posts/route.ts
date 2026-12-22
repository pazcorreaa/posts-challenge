import type { NextRequest } from "next/server";
import type { Post } from "@/types/post";
import { parseUserId } from "@/lib/userId";

// Used when POSTS_API_URL is not set (see .env.example).
const DEFAULT_POSTS_API_URL = "https://jsonplaceholder.typicode.com/posts";

// Abort the call to the external API after 8 s. This server-to-server call
// normally answers in well under a second, so 8 s without an answer means the
// service is most likely down. Failing fast with a 504 lets the page's retries
// start sooner, and 8 s is longer than the 3 s slow notice in the page, so the
// user is warned first. An estimate, not measured on real users.
const UPSTREAM_TIMEOUT_MS = 8000;

// CDN cache for successful responses. s-maxage (not max-age) applies only to
// shared caches such as Vercel's CDN: the browser does not cache the response,
// so SWR keeps control of the client cache and can always refetch (e.g. on reconnect).
// 300 s: the CDN answers repeated requests for the same URL for 5 minutes
// without running this function. The posts do not change, so that is safe.
const CDN_MAX_AGE_SECONDS = 300;
// 86400 s (1 day): after those 5 minutes, the CDN may still serve the old copy
// right away while it fetches a fresh one in the background.
const CDN_STALE_WHILE_REVALIDATE_SECONDS = 86400;
const SUCCESS_HEADERS = {
  "Cache-Control": `public, s-maxage=${CDN_MAX_AGE_SECONDS}, stale-while-revalidate=${CDN_STALE_WHILE_REVALIDATE_SECONDS}`,
};

// Errors are never cached: a temporary upstream problem must not be stored
// by the CDN and served to everyone.
const ERROR_HEADERS = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  // Server-only config (no NEXT_PUBLIC_ prefix), read on every request.
  const baseUrl = process.env.POSTS_API_URL || DEFAULT_POSTS_API_URL;

  // Same rule as the page (lib/userId.ts): an empty or missing userId means
  // "no filter"; otherwise only positive whole numbers are accepted.
  const parsed = parseUserId(request.nextUrl.searchParams.get("userId"));

  if (!parsed.valid) {
    return Response.json(
      { error: "userId must be a positive integer" },
      { status: 400, headers: ERROR_HEADERS }
    );
  }

  const url =
    parsed.userId === null ? baseUrl : `${baseUrl}?userId=${parsed.userId}`;

  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    // 502: the upstream service answered with an error.
    if (!res.ok) {
      console.error(`[api/posts] Upstream error: status ${res.status} for ${url}`);
      return Response.json(
        { error: "Failed to fetch posts from the external service" },
        { status: 502, headers: ERROR_HEADERS }
      );
    }

    const posts: unknown = await res.json();

    // 502: the upstream service answered, but not with a list of posts.
    if (!Array.isArray(posts)) {
      console.error(`[api/posts] Upstream returned an unexpected response shape for ${url}`);
      return Response.json(
        { error: "Failed to fetch posts from the external service" },
        { status: 502, headers: ERROR_HEADERS }
      );
    }

    return Response.json(posts as Post[], { headers: SUCCESS_HEADERS });
  } catch (error) {
    // 502: the upstream service answered, but the body is not valid JSON.
    if (error instanceof SyntaxError) {
      console.error(`[api/posts] Upstream returned invalid JSON for ${url}`);
      return Response.json(
        { error: "Failed to fetch posts from the external service" },
        { status: 502, headers: ERROR_HEADERS }
      );
    }

    // 504: the upstream service did not answer in time (AbortSignal.timeout).
    if (error instanceof DOMException && error.name === "TimeoutError") {
      console.error(
        `[api/posts] Upstream timeout after ${UPSTREAM_TIMEOUT_MS} ms for ${url}`
      );
      return Response.json(
        { error: "The external service took too long to respond" },
        { status: 504, headers: ERROR_HEADERS }
      );
    }

    // 502: the upstream service could not be reached (network error).
    console.error(`[api/posts] Upstream network error for ${url}`);
    return Response.json(
      { error: "The external service is unreachable" },
      { status: 502, headers: ERROR_HEADERS }
    );
  }
}
