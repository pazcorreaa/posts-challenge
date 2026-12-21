"use client";

import { useRef, useState } from "react";
import BackToTop from "@/components/BackToTop";
import SearchPanel, { SEARCH_INPUT_ID } from "@/components/posts/SearchPanel";
import ResultsPanel from "@/components/posts/ResultsPanel";
import { usePosts } from "@/hooks/usePosts";

export default function PostsPage() {
  // The raw text of the input; usePosts debounces and validates it.
  const [search, setSearch] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const {
    isValid,
    userId,
    currentPosts,
    visiblePosts,
    isLoading,
    isUpdating,
    error,
    showSlowNotice,
    shownKey,
    retry,
  } = usePosts(search);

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
        <SearchPanel
          search={search}
          onSearchChange={setSearch}
          onClear={clearSearch}
          isValid={isValid}
          inputRef={inputRef}
        />

        <ResultsPanel
          isValid={isValid}
          userId={userId}
          currentPosts={currentPosts}
          visiblePosts={visiblePosts}
          isLoading={isLoading}
          isUpdating={isUpdating}
          error={error}
          showSlowNotice={showSlowNotice}
          shownKey={shownKey}
          onRetry={retry}
        />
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

      <BackToTop focusId={SEARCH_INPUT_ID} />
    </div>
  );
}
