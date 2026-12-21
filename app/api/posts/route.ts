import type { NextRequest } from "next/server";
import type { Post } from "@/types/post";
import { parseUserId } from "@/lib/userId";

const BASE_URL = "https://jsonplaceholder.typicode.com/posts";

export async function GET(request: NextRequest) {
  // Same rule as the page (lib/userId.ts): an empty or missing userId means
  // "no filter"; otherwise only positive whole numbers are accepted.
  const parsed = parseUserId(request.nextUrl.searchParams.get("userId"));

  if (!parsed.valid) {
    return Response.json(
      { error: "userId must be a positive integer" },
      { status: 400 }
    );
  }

  const url =
    parsed.userId === null ? BASE_URL : `${BASE_URL}?userId=${parsed.userId}`;

  try {
    const res = await fetch(url);

    // 502: the upstream service (JSONPlaceholder) answered with an error.
    if (!res.ok) {
      return Response.json(
        { error: "Failed to fetch posts from the external service" },
        { status: 502 }
      );
    }

    const posts: Post[] = await res.json();
    return Response.json(posts);
  } catch {
    // 502: the upstream service could not be reached (network error, timeout).
    return Response.json(
      { error: "The external service is unreachable" },
      { status: 502 }
    );
  }
}