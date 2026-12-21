"use client";

import { useRef, useState } from "react";
import useSWR, { SWRConfig, useSWRConfig } from "swr";
import type { Post } from "@/types/post";
import PostCard from "@/components/PostCard";
import PostCardSkeleton from "@/components/PostCardSkeleton";
import BackToTop from "@/components/BackToTop";
import { useDebounce } from "@/hooks/useDebounce";

const SEARCH_DEBOUNCE_MS = 500;

// After 3 s without a response we tell the user the connection seems slow.
// On a normal connection this API answers well under 1 s, so 3 s means
// something is wrong; any shorter would flash the notice on ordinary hiccups,
// any longer would leave the user wondering whether the app is broken.
const SLOW_LOADING_MS = 3000;

// Error that keeps the HTTP status, so we can decide whether to retry.
class FetchError extends Error {
  status: number;

  constructor(status: number) {
    super(`Request failed with status ${status}`);
    this.name = "FetchError";
    this.status = status;
  }
}

// 4xx means the request itself is wrong: sending it again would fail the same way.
function isClientError(error: unknown): boolean {
  return (
    error instanceof FetchError && error.status >= 400 && error.status < 500
  );
}

const fetcher = async (url: string): Promise<Post[]> => {
  const res = await fetch(url);

  // Throwing makes SWR treat the response as an error and retry it.
  if (!res.ok) {
    throw new FetchError(res.status);
  }

  return res.json();
};

// Empty or a positive integer (same rule as the API, which validates again).
function isValidUserId(value: string): boolean {
  return value === "" || (/^\d+$/.test(value) && Number(value) > 0);
}

export default function PostsPage() {
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // An empty input (e.g. after "Clear") skips the wait: the user has already
  // decided to see all posts. Any other value waits until typing stops.
  const debounceDelay = search.trim() === "" ? 0 : SEARCH_DEBOUNCE_MS;
  const debouncedSearch = useDebounce(search, debounceDelay).trim();
  const isValid = isValidUserId(debouncedSearch);
  // Number() normalizes input like "03" to "3", so both share one cache entry.
  const userId = isValid && debouncedSearch !== "" ? Number(debouncedSearch) : null;

  // A null key tells SWR not to send any request.
  const key = !isValid
    ? null
    : userId === null
      ? "/api/posts"
      : `/api/posts?userId=${userId}`;

  // Key of the request that is loading slowly, or null when there is none.
  const [slowKey, setSlowKey] = useState<string | null>(null);

  // When the key changes (new search, Clear, invalid input), drop the notice
  // of the previous request. Adjusting state while rendering, as React
  // recommends instead of an effect.
  const [prevKey, setPrevKey] = useState(key);
  if (key !== prevKey) {
    setPrevKey(key);
    setSlowKey(null);
  }

  // Hide the notice only if it belongs to the request that just finished.
  function hideSlowNotice(finishedKey: string) {
    setSlowKey((current) => (current === finishedKey ? null : current));
  }

  const { data, error, isLoading, mutate } = useSWR<Post[]>(key, fetcher, {
    revalidateOnReconnect: true, // refetch when the connection comes back
    shouldRetryOnError: true, // retry automatically after an error
    errorRetryCount: 5, // give up after 5 retries
    errorRetryInterval: 3000, // base wait between retries (ms)
    keepPreviousData: true, // keep the previous results visible while a new search loads
    loadingTimeout: SLOW_LOADING_MS, // when to call onLoadingSlow (see SLOW_LOADING_MS)
    onLoadingSlow: (slowRequestKey) => setSlowKey(slowRequestKey),
    onSuccess: (_data, finishedKey) => hideSlowNotice(finishedKey),
    onError: (_err, finishedKey) => hideSlowNotice(finishedKey),
    onErrorRetry: (err, retryKey, config, revalidate, opts) => {
      if (isClientError(err)) return;
      // Any other error: keep SWR's default retries (exponential backoff).
      // The cast is only for TypeScript: the default handler is typed for any data.
      const defaultRetry = SWRConfig.defaultValue.onErrorRetry;
      defaultRetry(err, retryKey, config as Parameters<typeof defaultRetry>[2], revalidate, opts);
    },
  });

  // With keepPreviousData, `data` may still belong to the previous search.
  // The cache tells us whether the current search has its own results yet.
  const { cache } = useSWRConfig();
  const hasCurrentData = key !== null && cache.get(key)?.data !== undefined;
  const isUpdating = !hasCurrentData && isLoading && data !== undefined && !error;
  const posts = hasCurrentData || isUpdating ? data : undefined;
  // Only for the current request, and never next to the error box.
  const showSlowNotice = key !== null && slowKey === key && !error;

  // Key of the search whose results are on screen. It changes only when a new
  // search's own results arrive (not while "Updating…" shows the old ones), and
  // is used as a React key so the fade-in replays once per search, not per render.
  const [shownKey, setShownKey] = useState<string | null>(null);
  if (hasCurrentData && key !== shownKey) {
    setShownKey(key);
  }

  function clearSearch() {
    setSearch("");
    inputRef.current?.focus();
  }

  return (
    // pb-28: room below the last card so the Back to top button never hides it.
    <main className="mx-auto w-full max-w-2xl px-4 pb-28 pt-10 sm:px-6 sm:pt-14">
      <header className="mb-8">
        {/* Text on the beige background is navy: teal is below 4.5:1 there */}
        <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy">
          A traveler-friendly reader
        </p>
        <h1 className="font-display text-5xl font-semibold leading-none tracking-tight text-navy sm:text-6xl">
          Posts
        </h1>
        <p className="mt-3 text-base text-navy">
          Browse posts by user, even on a slow connection.
        </p>
      </header>

      <div className="mb-8">
        <label htmlFor="user-id" className="mb-2 block text-sm font-medium text-navy">
          Filter by user ID
        </label>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            id="user-id"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-invalid={!isValid}
            aria-describedby={isValid ? "user-id-help" : "user-id-help user-id-error"}
            className="h-11 min-w-0 flex-1 rounded-lg border border-teal bg-white px-3.5 text-base text-navy tabular-nums outline-none transition-[border-color,box-shadow] duration-150 ease-out hover:border-navy focus-visible:border-teal focus-visible:ring-2 focus-visible:ring-teal aria-invalid:border-red-700 aria-invalid:focus-visible:ring-red-700 sm:max-w-64"
          />
          <button
            type="button"
            onClick={clearSearch}
            disabled={search === ""}
            className="h-11 shrink-0 rounded-lg border border-sky bg-white px-4 text-sm font-medium text-navy transition duration-150 ease-out hover:border-teal hover:bg-sky motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal disabled:cursor-not-allowed disabled:text-navy/60 disabled:hover:border-sky disabled:hover:bg-white disabled:active:scale-100"
          >
            Clear
          </button>
        </div>
        <p id="user-id-help" className="mt-2 text-sm text-navy">
          Enter a user ID, e.g. 1 to 10. Leave empty to see all posts.
        </p>
        {!isValid && (
          <p id="user-id-error" role="alert" className="mt-1 text-sm font-medium text-red-700">
            The user ID must be a positive whole number.
          </p>
        )}
      </div>

      {isValid && (
        <>
          {/* Always rendered (empty when hidden) so screen readers announce it when it appears. */}
          <div role="status" aria-live="polite">
            {showSlowNotice && (
              <p className="mb-4 rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-white px-4 py-3 text-sm leading-relaxed text-amber-900">
                This is taking longer than usual. Your connection seems slow — we&apos;re still loading.
              </p>
            )}
          </div>

          <div className="mb-3 flex min-h-6 items-center text-sm text-navy" aria-live="polite">
            {isUpdating && (
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className="size-2 rounded-full bg-teal animate-pulse motion-reduce:animate-none"
                />
                Updating…
              </span>
            )}
            {hasCurrentData && data && data.length > 0 && (
              <span>
                Showing <span className="font-semibold tabular-nums">{data.length}</span>{" "}
                {data.length === 1 ? "post" : "posts"}
                {userId !== null && (
                  <>
                    {" for user "}
                    <span className="font-semibold tabular-nums">{userId}</span>
                  </>
                )}
              </span>
            )}
          </div>

          {isLoading && !posts && !error && (
            <div className="grid gap-3 sm:gap-4">
              <p className="sr-only">Loading posts</p>
              <PostCardSkeleton />
              <PostCardSkeleton />
              <PostCardSkeleton />
            </div>
          )}

          {error && !hasCurrentData && (
            <div className="rounded-lg border border-red-300 border-l-4 border-l-red-700 bg-white px-4 py-4 text-sm text-red-800">
              <p className="font-semibold">We couldn&apos;t load the posts.</p>
              <p className="mt-1 leading-relaxed text-navy">
                {isClientError(error)
                  ? "The request was rejected. Check the user ID and try again."
                  : "Check your connection. We'll keep retrying automatically."}
              </p>
              <button
                type="button"
                onClick={() => mutate()}
                className="mt-3 h-10 rounded-lg bg-teal px-4 font-medium text-white transition duration-150 ease-out hover:bg-navy motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
              >
                Try again
              </button>
            </div>
          )}

          {hasCurrentData && data && data.length === 0 && (
            <div
              key={shownKey}
              className="rounded-xl border border-dashed border-sky bg-white px-5 py-10 text-center motion-safe:animate-fade-in"
            >
              <p className="font-medium text-navy">
                {userId !== null
                  ? `No posts found for user ${userId}.`
                  : "No posts found."}
              </p>
              {userId !== null && (
                <p className="mt-1 text-sm text-teal">Try a user ID from 1 to 10.</p>
              )}
            </div>
          )}

          {posts && posts.length > 0 && (
            // No dimming while updating: lowering the opacity would drop the text below 4.5:1.
            // The "Updating…" line and aria-busy signal that the results are outdated.
            // key={shownKey}: a new search's results remount the list, replaying the fade-in.
            <div
              key={shownKey}
              aria-busy={isUpdating}
              className="grid gap-3 motion-safe:animate-fade-in sm:gap-4"
            >
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}
        </>
      )}

      <BackToTop focusId="user-id" />
    </main>
  );
}
