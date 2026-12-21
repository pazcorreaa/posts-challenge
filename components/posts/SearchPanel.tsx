import type { RefObject } from "react";

// id of the search input; also used by "Back to top" to focus it.
export const SEARCH_INPUT_ID = "user-id";
const HELP_ID = `${SEARCH_INPUT_ID}-help`;
const ERROR_ID = `${SEARCH_INPUT_ID}-error`;

type SearchPanelProps = {
  search: string;
  onSearchChange: (value: string) => void;
  onClear: () => void;
  // Whether the debounced search is a valid userId (shows the inline error if not).
  isValid: boolean;
  // Lets the page focus the input after "Clear" and "Back to top".
  inputRef: RefObject<HTMLInputElement | null>;
};

// Sidebar on desktop, top panel on mobile: page title and the userId search.
export default function SearchPanel({
  search,
  onSearchChange,
  onClear,
  isValid,
  inputRef,
}: SearchPanelProps) {
  return (
    // Sky panel: every text is navy (7.2:1). Teal text would be 3.1:1 here.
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
          htmlFor={SEARCH_INPUT_ID}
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
              id={SEARCH_INPUT_ID}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 3"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              aria-invalid={!isValid}
              aria-describedby={isValid ? HELP_ID : `${HELP_ID} ${ERROR_ID}`}
              className="h-11 w-full rounded-lg border border-teal bg-white pl-10 pr-3.5 text-base text-navy tabular-nums outline-none transition-[border-color,box-shadow] duration-150 ease-out placeholder:text-navy/80 hover:border-navy focus-visible:border-navy focus-visible:ring-2 focus-visible:ring-navy aria-invalid:border-red-800 aria-invalid:focus-visible:ring-red-800"
            />
          </div>
          <button
            type="button"
            onClick={onClear}
            disabled={search === ""}
            className="h-11 shrink-0 rounded-lg border border-teal bg-white px-4 text-sm font-medium text-navy transition duration-150 ease-out hover:border-navy hover:bg-beige motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy disabled:cursor-not-allowed disabled:text-navy/60 disabled:hover:border-teal disabled:hover:bg-white disabled:active:scale-100"
          >
            Clear
          </button>
        </div>
        <p id={HELP_ID} className="mt-2 text-sm text-navy">
          User IDs go from 1 to 10.
        </p>
        {/* red-800, not red-700: red-700 on sky is 4.4:1, red-800 is 5.8:1 */}
        {!isValid && (
          <p id={ERROR_ID} role="alert" className="mt-1 text-sm font-medium text-red-800">
            The user ID must be a positive whole number.
          </p>
        )}
      </div>
    </header>
  );
}
