type EmptyStateProps = {
  // null when there is no filter.
  userId: number | null;
};

// Shown when the current search returns no posts (e.g. user 11).
export default function EmptyState({ userId }: EmptyStateProps) {
  return (
    <div className="rounded-xl border border-dashed border-sky bg-white px-5 py-10 text-center motion-safe:animate-fade-in">
      <p className="font-medium text-navy">
        {userId !== null
          ? `No posts found for user ${userId}.`
          : "No posts found."}
      </p>
      {userId !== null && (
        <p className="mt-1 text-sm text-teal">Try a user ID from 1 to 10.</p>
      )}
    </div>
  );
}
