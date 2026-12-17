import type { Post } from "@/types/post";

type PostCardProps = {
  post: Post;
};

export default function PostCard({ post }: PostCardProps) {
  return (
    <article className="rounded-xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="rounded-full bg-blue-50 px-2.5 py-1 font-medium text-blue-700">
          User {post.userId}
        </span>
        <span className="text-gray-400">#{post.id}</span>
      </div>

      {/* The API text is lowercase, so we capitalize the first letter with CSS */}
      <h2 className="mb-2 text-lg font-semibold text-gray-900 first-letter:uppercase">
        {post.title}
      </h2>

      <p className="whitespace-pre-line text-sm leading-relaxed text-gray-600 first-letter:uppercase">
        {post.body}
      </p>
    </article>
  );
}