"use client";

import useSWR from "swr";
import type { Post } from "@/types/post";
import PostCard from "@/components/PostCard";

const fetcher = async (url: string): Promise<Post[]> => {
  const res = await fetch(url);

  // Throwing makes SWR treat the response as an error and retry it.
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }

  return res.json();
};

export default function PostsPage() {
  const { data, error, isLoading, mutate } = useSWR<Post[]>(
    "/api/posts",
    fetcher,
    {
      revalidateOnReconnect: true, // refetch when the connection comes back
      shouldRetryOnError: true, // retry automatically after an error
      errorRetryCount: 5, // give up after 5 retries
      errorRetryInterval: 3000, // base wait between retries (ms)
    }
  );

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-3xl font-bold text-gray-900">Posts</h1>

      {isLoading && <p className="text-gray-500">Loading posts...</p>}

      {error && !data && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          <p className="font-medium">We couldn&apos;t load the posts.</p>
          <p className="text-sm">
            Check your connection. We&apos;ll keep retrying automatically.
          </p>
          <button
            type="button"
            onClick={() => mutate()}
            className="mt-3 rounded-md bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700"
          >
            Try again
          </button>
        </div>
      )}

      {data && data.length === 0 && (
        <p className="text-gray-500">No posts found.</p>
      )}

      {data && data.length > 0 && (
        <div className="grid gap-4">
          {data.map((post) => (
            <PostCard key={post.id} post={post} />
          ))}
        </div>
      )}
    </main>
  );
}