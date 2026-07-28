import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/[...path]/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("API proxy", () => {
  it("drops stale compression length headers from decompressed responses", async () => {
    vi.stubEnv("OWGEO_API_UPSTREAM_URL", "https://api.example.com");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response('{"status":"ok","detail":"complete response"}', {
          headers: {
            "content-encoding": "gzip",
            "content-length": "18",
            "content-type": "application/json",
          },
        }),
      ),
    );

    const response = await GET(
      new NextRequest("http://localhost/api/health"),
      { params: Promise.resolve({ path: ["health"] }) },
    );

    expect(response.headers.has("content-encoding")).toBe(false);
    expect(response.headers.has("content-length")).toBe(false);
    await expect(response.json()).resolves.toEqual({
      status: "ok",
      detail: "complete response",
    });
  });
});
