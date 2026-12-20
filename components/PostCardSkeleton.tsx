// Placeholder with the same shape as PostCard, shown while the first posts load.
// Hidden from screen readers: the page announces "Loading posts" once instead.
export default function PostCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl border border-line bg-surface p-5 sm:p-6"
    >
      <div className="animate-pulse motion-reduce:animate-none">
        <div className="mb-3 flex justify-between gap-4">
          <div className="h-4 w-14 rounded bg-line" />
          <div className="h-4 w-12 rounded bg-line" />
        </div>
        <div className="mb-2 h-5 w-4/5 rounded bg-line" />
        <div className="mb-4 h-5 w-1/2 rounded bg-line" />
        <div className="space-y-2.5">
          <div className="h-3.5 rounded bg-line" />
          <div className="h-3.5 rounded bg-line" />
          <div className="h-3.5 w-2/3 rounded bg-line" />
        </div>
      </div>
    </div>
  );
}
