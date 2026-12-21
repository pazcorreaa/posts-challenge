import { afterEach, describe, expect, it, vi } from "vitest";
import { FetchError, fetcher, isClientError } from "@/lib/fetcher";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("isClientError", () => {
  it.each([400, 404])("is true for a FetchError %i (no retries)", (status) => {
    expect(isClientError(new FetchError(status))).toBe(true);
  });

  it.each([500, 502, 504])("is false for a FetchError %i (retried)", (status) => {
    expect(isClientError(new FetchError(status))).toBe(false);
  });

  it("is false for a plain Error (e.g. a network failure)", () => {
    expect(isClientError(new Error("Failed to fetch"))).toBe(false);
  });
});

describe("fetcher", () => {
  it("returns the JSON body when the response is ok", async () => {
    const posts = [{ userId: 1, id: 1, title: "title", body: "body" }];
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json(posts));

    await expect(fetcher("/api/posts")).resolves.toEqual(posts);
    expect(fetchSpy).toHaveBeenCalledWith("/api/posts");
  });

  it.each([400, 502, 504])(
    "throws a FetchError with status %i when the response is not ok",
    async (status) => {
      vi.spyOn(globalThis, "fetch").mockResolvedValue(
        Response.json({ error: "error" }, { status })
      );

      const error = await fetcher("/api/posts").catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FetchError);
      expect(error).toMatchObject({ status });
    }
  );
});
