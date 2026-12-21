import type { Post } from "@/types/post";

// Error that keeps the HTTP status, so we can decide whether to retry.
export class FetchError extends Error {
  status: number;

  constructor(status: number) {
    super(`Request failed with status ${status}`);
    this.name = "FetchError";
    this.status = status;
  }
}

// 4xx means the request itself is wrong: sending it again would fail the same way.
export function isClientError(error: unknown): boolean {
  return (
    error instanceof FetchError && error.status >= 400 && error.status < 500
  );
}

export const fetcher = async (url: string): Promise<Post[]> => {
  const res = await fetch(url);

  // Throwing makes SWR treat the response as an error and retry it.
  if (!res.ok) {
    throw new FetchError(res.status);
  }

  return res.json();
};
