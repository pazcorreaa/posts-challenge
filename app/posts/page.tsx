"use client";

import { useRef, useState } from "react";
import useSWR, { SWRConfig, useSWRConfig } from "swr";
import type { Post } from "@/types/post";
import PostCard from "@/components/PostCard";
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

  function clearSearch() {
    setSearch("");
    inputRef.current?.focus();
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold text-gray-900">Posts</h1>

      <div className="mb-6">
        <label
          htmlFor="user-id"
          className="mb-1 block text-sm font-medium text-gray-700"
        >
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
            className="w-full max-w-xs rounded-md border border-gray-300 px-3 py-2 text-gray-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200 aria-invalid:border-red-500"
          />
          <button
            type="button"
            onClick={clearSearch}
            disabled={search === ""}
            className="rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Clear
          </button>
        </div>
        <p id="user-id-help" className="mt-1 text-sm text-gray-500">
          Enter a user ID, e.g. 1 to 10. Leave empty to see all posts.
        </p>
        {!isValid && (
          <p id="user-id-error" role="alert" className="mt-1 text-sm text-red-600">
            The user ID must be a positive whole number.
          </p>
        )}
      </div>

      {isValid && (
        <>
          {/* Always rendered (empty when hidden) so screen readers announce it when it appears. */}
          <div role="status" aria-live="polite">
            {showSlowNotice && (
              <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                This is taking longer than usual. Your connection seems slow — we&apos;re still loading.
              </p>
            )}
          </div>

          <div className="mb-4 min-h-5 text-sm text-gray-600" aria-live="polite">
            {isUpdating && <span>Updating…</span>}
            {hasCurrentData && data && data.length > 0 && (
              <span>
                Showing {data.length} {data.length === 1 ? "post" : "posts"}
                {userId !== null && ` for user ${userId}`}
              </span>
            )}
          </div>

          {isLoading && !posts && !error && <p className="text-gray-500">Loading posts...</p>}

          {error && !hasCurrentData && (
            <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
              <p className="font-medium">We couldn&apos;t load the posts.</p>
              <p className="text-sm">
                {isClientError(error)
                  ? "The request was rejected. Check the user ID and try again."
                  : "Check your connection. We'll keep retrying automatically."}
              </p>
              <button
                type="button"
                onClick={() => mutate()}
                className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
              >
                Try again
              </button>
            </div>
          )}

          {hasCurrentData && data && data.length === 0 && (
            <p className="text-gray-500">
              {userId !== null
                ? `No posts found for user ${userId}.`
                : "No posts found."}
            </p>
          )}

          {posts && posts.length > 0 && (
            <div className="grid gap-4">
              {posts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
