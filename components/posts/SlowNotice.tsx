type SlowNoticeProps = {
  show: boolean;
};

// Amber, non-blocking notice for a request that takes longer than usual.
export default function SlowNotice({ show }: SlowNoticeProps) {
  return (
    // Always rendered (empty when hidden) so screen readers announce it when it appears.
    <div role="status" aria-live="polite">
      {show && (
        <p className="mb-1 mt-3 rounded-lg border border-amber-300 border-l-4 border-l-amber-500 bg-white px-4 py-3 text-sm leading-relaxed text-amber-900">
          This is taking longer than usual. Your connection seems slow — we&apos;re still loading.
        </p>
      )}
    </div>
  );
}
