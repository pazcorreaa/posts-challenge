import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { GET } from "@/app/api/posts/route";

const DEFAULT_URL = "https://jsonplaceholder.typicode.com/posts";
const POSTS = [{ userId: 3, id: 21, title: "title", body: "body" }];

// Calls the route handler like Next.js would, with no real network.
function callGet(query = "") {
  return GET(new NextRequest(`http://localhost/api/posts${query}`));
}

let fetchSpy: MockInstance<typeof fetch>;
let errorSpy: MockInstance<typeof console.error>;

beforeEach(() => {
  fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(Response.json(POSTS));
  // Spy on the logs and silence them, so the test output stays clean.
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

// URL passed to the external API in the last fetch call.
function fetchedUrl() {
  return fetchSpy.mock.calls.at(-1)?.[0];
}

describe("GET /api/posts", () => {
  describe("valid requests", () => {
    it.each([
      ["no userId", ""],
      ["an empty userId", "?userId="],
    ])("%s → 200 and fetches the base URL", async (_label, query) => {
      const res = await callGet(query);

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(POSTS);
      expect(fetchedUrl()).toBe(DEFAULT_URL);
    });

    it.each(["3", "03"])("userId=%s → 200 and fetches ?userId=3", async (userId) => {
      const res = await callGet(`?userId=${userId}`);

      expect(res.status).toBe(200);
      expect(fetchedUrl()).toBe(`${DEFAULT_URL}?userId=3`);
    });

    it("passes a timeout signal to fetch", async () => {
      await callGet();

      expect(fetchSpy.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    });

    it("uses POSTS_API_URL instead of the default when it is set", async () => {
      vi.stubEnv("POSTS_API_URL", "https://example.test/posts");

      await callGet("?userId=3");

      expect(fetchedUrl()).toBe("https://example.test/posts?userId=3");
    });
  });

  describe("invalid userId", () => {
    it.each(["abc", "0"])("userId=%s → 400 and fetch is not called", async (userId) => {
      const res = await callGet(`?userId=${userId}`);

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "userId must be a positive integer" });
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(errorSpy).not.toHaveBeenCalled();
    });
  });

  describe("upstream failures", () => {
    it("upstream answers 500 → 502 and logs the status", async () => {
      fetchSpy.mockResolvedValue(new Response("{}", { status: 500 }));

      const res = await callGet("?userId=3");

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({
        error: "Failed to fetch posts from the external service",
      });
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(errorSpy.mock.calls[0][0]).toContain("status 500");
      expect(errorSpy.mock.calls[0][0]).toContain(`${DEFAULT_URL}?userId=3`);
    });

    it("invalid JSON from upstream → 502 and logs invalid JSON", async () => {
      fetchSpy.mockResolvedValue(new Response("<html>Bad gateway</html>", { status: 200 }));

      const res = await callGet();

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({
        error: "Failed to fetch posts from the external service",
      });
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(errorSpy.mock.calls[0][0]).toContain("invalid JSON");
      expect(errorSpy.mock.calls[0][0]).not.toContain("network error");
    });

    it("JSON that is not an array → 502 and logs an unexpected shape", async () => {
      fetchSpy.mockResolvedValue(Response.json({ not: "an array" }));

      const res = await callGet("?userId=3");

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({
        error: "Failed to fetch posts from the external service",
      });
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(errorSpy.mock.calls[0][0]).toContain("unexpected response shape");
      expect(errorSpy.mock.calls[0][0]).toContain(`${DEFAULT_URL}?userId=3`);
    });

    it("network error → 502 and logs it", async () => {
      fetchSpy.mockRejectedValue(new TypeError("fetch failed"));

      const res = await callGet();

      expect(res.status).toBe(502);
      expect(await res.json()).toEqual({ error: "The external service is unreachable" });
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(errorSpy.mock.calls[0][0]).toContain("network error");
      expect(errorSpy.mock.calls[0][0]).toContain(DEFAULT_URL);
    });

    it("timeout (DOMException TimeoutError) → 504 and logs it", async () => {
      fetchSpy.mockRejectedValue(
        new DOMException("The operation was aborted due to timeout", "TimeoutError")
      );

      const res = await callGet("?userId=3");

      expect(res.status).toBe(504);
      expect(await res.json()).toEqual({
        error: "The external service took too long to respond",
      });
      expect(errorSpy).toHaveBeenCalledOnce();
      expect(errorSpy.mock.calls[0][0]).toContain("timeout");
      expect(errorSpy.mock.calls[0][0]).toContain(`${DEFAULT_URL}?userId=3`);
    });
  });
});

describe("Cache-Control", () => {
  const CDN_CACHE = "public, s-maxage=300, stale-while-revalidate=86400";

  it.each([
    ["no userId", ""],
    ["userId=3", "?userId=3"],
    ["a user with no posts (userId=11)", "?userId=11"],
  ])("200 for %s → cached by the CDN only (s-maxage)", async (_label, query) => {
    if (query === "?userId=11") fetchSpy.mockResolvedValue(Response.json([]));

    const res = await callGet(query);

    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe(CDN_CACHE);
  });

  // Each case makes the route answer with a different error.
  it.each<[string, number, string, () => void]>([
    ["invalid userId", 400, "?userId=abc", () => {}],
    ["upstream 500", 502, "", () => fetchSpy.mockResolvedValue(new Response("{}", { status: 500 }))],
    ["invalid JSON", 502, "", () => fetchSpy.mockResolvedValue(new Response("<html></html>"))],
    ["non-array JSON", 502, "", () => fetchSpy.mockResolvedValue(Response.json({}))],
    ["network error", 502, "", () => fetchSpy.mockRejectedValue(new TypeError("fetch failed"))],
    [
      "timeout",
      504,
      "",
      () => fetchSpy.mockRejectedValue(new DOMException("timeout", "TimeoutError")),
    ],
  ])("%s → %i with no-store (never cached)", async (_label, status, query, setup) => {
    setup();

    const res = await callGet(query);

    expect(res.status).toBe(status);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });
});
