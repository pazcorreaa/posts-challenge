import { useState } from "react";
import useSWR, { SWRConfig, useSWRConfig } from "swr";
import type { Post } from "@/types/post";
import { fetcher, isClientError } from "@/lib/fetcher";
import { parseUserId } from "@/lib/userId";
import { useDebounce } from "@/hooks/useDebounce";

const SEARCH_DEBOUNCE_MS = 500;

// After 3 s without a response we tell the user the connection seems slow.
// On a normal connection this API answers well under 1 s, so 3 s means
// something is wrong; any shorter would flash the notice on ordinary hiccups,
// any longer would leave the user wondering whether the app is broken.
const SLOW_LOADING_MS = 3000;

// Stop the automatic retries after 5 failed attempts; "Try again" still works.
const ERROR_RETRY_COUNT = 5;

// Base wait between retries; SWR makes it longer on each attempt (exponential backoff).
const ERROR_RETRY_INTERVAL_MS = 3000;

/**
 * All the data logic of the posts page: debounce, validation, the SWR request
 * with its retry and slow-connection options, and the derived UI state.
 * Receives the raw text of the search input.
 */
export function usePosts(search: string) {
  // An empty input (e.g. after "Clear") skips the wait: the user has already
  // decided to see all posts. Any other value waits until typing stops.
  const debounceDelay = search.trim() === "" ? 0 : SEARCH_DEBOUNCE_MS;
  const debouncedSearch = useDebounce(search, debounceDelay);
  // Validates and normalizes ("03" → 3, so both share one cache entry).
  const parsed = parseUserId(debouncedSearch);
  const isValid = parsed.valid;
  const userId = parsed.valid ? parsed.userId : null;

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

  const { data, error, isLoading, mutate } = useSWR<Post[], Error>(key, fetcher, {
    revalidateOnReconnect: true, // refetch when the connection comes back
    shouldRetryOnError: true, // retry automatically after an error
    errorRetryCount: ERROR_RETRY_COUNT, // see ERROR_RETRY_COUNT
    errorRetryInterval: ERROR_RETRY_INTERVAL_MS, // see ERROR_RETRY_INTERVAL_MS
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
  const visiblePosts = hasCurrentData || isUpdating ? data : undefined;
  // Only for the current request, and never next to the error box.
  const showSlowNotice = key !== null && slowKey === key && !error;

  // Key of the search whose results are on screen. It changes only when a new
  // search's own results arrive (not while "Updating…" shows the old ones), and
  // is used as a React key so the fade-in replays once per search, not per render.
  const [shownKey, setShownKey] = useState<string | null>(null);
  if (hasCurrentData && key !== shownKey) {
    setShownKey(key);
  }

  return {
    isValid,
    userId,
    // Posts of the current search only (undefined while it has none yet).
    currentPosts: hasCurrentData ? data : undefined,
    // Posts to list: the current search's, or the previous ones while updating.
    visiblePosts,
    isLoading,
    isUpdating,
    error,
    showSlowNotice,
    shownKey,
    retry: () => mutate(),
  };
}
