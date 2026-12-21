type LoadErrorProps = {
  // 4xx: the request was rejected, so retrying will not help.
  isClientError: boolean;
  onRetry: () => void;
};

// Red error box with a manual "Try again", shown when the current search has no data.
export default function LoadError({ isClientError, onRetry }: LoadErrorProps) {
  return (
    <div className="rounded-lg border border-red-300 border-l-4 border-l-red-700 bg-white px-4 py-4 text-sm text-red-800">
      <p className="font-semibold">We couldn&apos;t load the posts.</p>
      <p className="mt-1 leading-relaxed text-navy">
        {isClientError
          ? "The request was rejected. Check the user ID and try again."
          : "Check your connection. We'll keep retrying automatically."}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-3 h-10 rounded-lg bg-teal px-4 font-medium text-white transition duration-150 ease-out hover:bg-navy motion-safe:active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal"
      >
        Try again
      </button>
    </div>
  );
}
