import type { NextRequest } from "next/server";
import type { Post } from "@/types/post";

const BASE_URL = "https://jsonplaceholder.typicode.com/posts";

export async function GET(request: NextRequest) {
  const userIdParam = request.nextUrl.searchParams.get("userId");

  let url = BASE_URL;

  // An empty or missing userId means "no filter": return all posts.
  if (userIdParam !== null && userIdParam.trim() !== "") {
    const userId = Number(userIdParam);

    // Only positive integers are valid user ids.
    if (!Number.isInteger(userId) || userId <= 0) {
      return Response.json(
        { error: "userId must be a positive integer" },
        { status: 400 }
      );
    }

    url = `${BASE_URL}?userId=${userId}`;
  }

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