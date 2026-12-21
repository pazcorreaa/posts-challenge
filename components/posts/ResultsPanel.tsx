import type { Post } from "@/types/post";
import PostCard from "@/components/posts/PostCard";
import PostCardSkeleton from "@/components/posts/PostCardSkeleton";
import { isClientError } from "@/lib/fetcher";
import SlowNotice from "@/components/posts/SlowNotice";
import LoadError from "@/components/posts/LoadError";
import EmptyState from "@/components/posts/EmptyState";

type ResultsPanelProps = {
  // Invalid input: only the heading is shown (the error is in the search panel).
  isValid: boolean;
  userId: number | null;
  // Posts of the current search only (undefined while it has none yet).
  currentPosts: Post[] | undefined;
  // Posts to list: the current search's, or the previous ones while updating.
  visiblePosts: Post[] | undefined;
  isLoading: boolean;
  isUpdating: boolean;
  error: Error | undefined;
  showSlowNotice: boolean;
  // Key of the search on screen; remounting on change replays the fade-in.
  shownKey: string | null;
  onRetry: () => void;
};

// Results side of the page: heading, summary and one state at a time
// (skeletons, error, empty or the list of cards).
export default function ResultsPanel({
  isValid,
  userId,
  currentPosts,
  visiblePosts,
  isLoading,
  isUpdating,
  error,
  showSlowNotice,
  shownKey,
  onRetry,
}: ResultsPanelProps) {
  return (
    // Results panel: text directly on paper is navy only (teal is 4.2:1 here).
    <main className="mt-3 rounded-3xl bg-paper p-3 sm:mt-6 sm:p-6 lg:mt-0 lg:p-8">
      <h2 className="px-2 pt-2 text-xs font-semibold uppercase tracking-[0.14em] text-navy sm:px-0 sm:pt-0">
        Posts
      </h2>

      {isValid && (
        <>
          <SlowNotice show={showSlowNotice} />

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
            {currentPosts && currentPosts.length > 0 && (
              <span>
                Showing <span className="font-semibold tabular-nums">{currentPosts.length}</span>{" "}
                {currentPosts.length === 1 ? "post" : "posts"}
                {userId !== null && (
                  <>
                    {" for user "}
                    <span className="font-semibold tabular-nums">{userId}</span>
                  </>
                )}
              </span>
            )}
          </div>

          {isLoading && !visiblePosts && !error && (
            <div className="grid gap-3 sm:gap-4">
              <p className="sr-only">Loading posts</p>
              <PostCardSkeleton />
              <PostCardSkeleton />
              <PostCardSkeleton />
            </div>
          )}

          {error && !currentPosts && (
            <LoadError isRejected={isClientError(error)} onRetry={onRetry} />
          )}

          {currentPosts && currentPosts.length === 0 && (
            <EmptyState key={shownKey} userId={userId} />
          )}

          {visiblePosts && visiblePosts.length > 0 && (
            // No dimming while updating: lowering the opacity would drop the text below 4.5:1.
            // The "Updating…" line and aria-busy signal that the results are outdated.
            // key={shownKey}: a new search's results remount the list, replaying the fade-in.
            <div
              key={shownKey}
              aria-busy={isUpdating}
              className="grid gap-3 motion-safe:animate-fade-in sm:gap-4"
            >
              {visiblePosts.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          )}
        </>
      )}
    </main>
  );
}
