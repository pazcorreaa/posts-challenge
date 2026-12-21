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
    // pb-28: room below the footer so the Back to top button never hides it.
    <div className="mx-auto w-full max-w-[1100px] px-3 pb-28 pt-3 sm:px-6 sm:pt-6">
      {/* Desktop: two columns, search on the left (sticky), results on the right.
          Below lg: the search panel sits on top and the results follow. */}
      <div className="lg:grid lg:grid-cols-[340px_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* Sky panel: every text is navy (7.2:1). Teal text would be 3.1:1 here. */}
        <header className="rounded-3xl bg-sky p-6 sm:p-8 lg:sticky lg:top-6">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy">
            A traveler-friendly reader
          </p>
          <h1 className="font-display text-5xl font-semibold leading-none tracking-tight text-navy sm:text-6xl">
            Posts
          </h1>
          <p className="mt-3 text-base text-navy">
            Browse posts by user, even on a slow connection.
          </p>

          <div role="search" className="mt-8">
            <label
              htmlFor="user-id"
              className="mb-2 block text-xs font-semibold uppercase tracking-[0.14em] text-navy"
            >
              Filter by user
            </label>
            {/* Controls stay white; their teal border is 3.1:1 against sky (3:1 needed). */}
            <div className="flex gap-2 sm:max-w-sm lg:max-w-none">
              <div className="relative min-w-0 flex-1">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 20 20"
                  fill="none"
                  className="pointer-events-none absolute left-3 top-1/2 size-4.5 -translate-y-1/2 text-navy"
                >
                  <circle cx="8.5" cy="8.5" r="5.25" stroke="currentColor" strokeWidth="1.8" />
                  <path d="m12.5 12.5 4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <input
                  ref={inputRef}
                  id="user-id"
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="e.g. 3"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  aria-invalid={!isValid}
                  aria-describedby={isValid ? "user-id-help" : "user-id-help user-id-error"}
                  className="h-11 w-full rounded-lg border border-teal bg-white pl-10 pr-3.5 text-base text-navy tabular-nums outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-navy/80 hover:border-navy focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy aria-invalid:border-red-800 aria-invalid:focus-visible:ring-red-800"
                />
              </div>
              <button
                type="button"
                onClick={clearSearch}
                disabled={search === ""}
                className="h-11 shrink-0 rounded-lg border border-teal bg-white px-4 text-sm font-medium text-navy transition duration-150 ease-out hover:border-navy hover:bg-beige motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:text-navy/60 disabled:hover:border-teal disabled:hover:bg-white disabled:active:scale-100"
              >
                Clear
              </button>
            </div>
            <p id="user-id-help" className="mt-2 text-sm text-navy">
              User IDs go from 1 to 10.
            </p>
            {/* red-800, not red-700: red-700 on sky is 4.4:1, red-800 is 5.8:1 */}
            {!isValid && (
              <p id="user-id-error" role="alert" className="mt-1 text-sm font-medium text-red-800">
                The user ID must be a positive whole number.
              </p>
            )}
          </div>
        </header>

        {/* Results panel: text directly on paper is navy only (teal is 4.2:1 here). */}
        <main className="mt-3 rounded-3xl bg-paper p-3 sm:mt-6 sm:p-6 lg:mt-0 lg:p-8">
          <h2 className="px-2 pt-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy sm:px-0 sm:pt-0">
            Posts
          </h2>

          {isValid && (
            <>
              {/* Always rendered (empty when hidden) so screen readers announce it when it appears. */}
              <div role="status" aria-live="polite">
                {showSlowNotice && (
                  <p className="mb-1 mt-3 rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-white px-4 py-3 text-sm leading-relaxed text-amber-900">
                    This is taking longer than usual. Your connection seems slow — we&apos;re still loading.
                  </p>
                )}
              </div>

              <div className="mb-3 mt-1 flex min-h-6 items-center px-2 text-sm text-navy sm:px-0" aria-live="polite">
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
        </main>
      </div>

      <footer className="mt-6 text-center text-sm text-navy">
        Data from{" "}
        <a
          href="https://jsonplaceholder.typicode.com"
          className="rounded-sm underline underline-offset-2 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
        >
          JSONPlaceholder
        </a>
      </footer>

      <BackToTop focusId="user-id" />
    </div>
  );
}
