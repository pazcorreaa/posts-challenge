import type { Post } from "@/types/post";

type PostCardProps = {
  post: Post;
};

export default function PostCard({ post }: PostCardProps) {
  return (
    // Hover: a slightly stronger border and a soft navy-tinted shadow; the lift only with motion-safe.
    <article className="rounded-xl border border-sky bg-white p-5 transition duration-200 ease-out hover:border-teal/50 hover:shadow-[0_8px_24px_-12px_rgb(47_65_86/0.3)] motion-safe:hover:-translate-y-0.5 sm:p-6">
      <div className="mb-3 flex items-center justify-between gap-4 text-sm">
        {/* Navy, not teal, on the sky badge: teal on sky is below 4.5:1 */}
        <span className="rounded-full bg-sky px-2.5 py-0.5 font-medium text-navy">
          User {post.userId}
        </span>
        <span className="text-teal tabular-nums">Post {post.id}</span>
      </div>

      {/* The API text is lowercase, so we capitalize the first letter with CSS */}
      <h2 className="mb-2 text-lg font-semibold leading-snug text-navy text-pretty first-letter:uppercase">
        {post.title}
      </h2>

      <p className="whitespace-pre-line text-[15px] leading-relaxed text-navy first-letter:uppercase">
        {post.body}
      </p>
    </article>
  );
}
