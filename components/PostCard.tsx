import type { Post } from "@/types/post";

type PostCardProps = {
  post: Post;
};

export default function PostCard({ post }: PostCardProps) {
  return (
    <article className="rounded-xl border border-line bg-surface p-5 sm:p-6">
      <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
        <span className="font-medium text-accent">User {post.userId}</span>
        <span className="text-muted tabular-nums">Post {post.id}</span>
      </div>

      {/* The API text is lowercase, so we capitalize the first letter with CSS */}
      <h2 className="mb-2 text-lg font-semibold leading-snug text-ink text-pretty first-letter:uppercase">
        {post.title}
      </h2>

      <p className="whitespace-pre-line text-[15px] leading-relaxed text-muted first-letter:uppercase">
        {post.body}
      </p>
    </article>
  );
}
