import type { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

async function proxy(request: NextRequest, context: RouteContext): Promise<Response> {
  const { path } = await context.params;
  const configuredUpstream = (
    process.env.OWGEO_API_UPSTREAM_URL ?? "http://127.0.0.1:8000/api"
  ).replace(/\/+$/, "");
  const upstreamBase = configuredUpstream.endsWith("/api")
    ? configuredUpstream
    : `${configuredUpstream}/api`;
  const upstream = new URL(`${upstreamBase}/${path.map(encodeURIComponent).join("/")}`);
  upstream.search = request.nextUrl.search;

  const headers = new Headers(request.headers);
  for (const name of ["connection", "content-length", "host"]) headers.delete(name);
  if (process.env.OWGEO_PROXY_TOKEN) {
    headers.set("x-owgeo-proxy-token", process.env.OWGEO_PROXY_TOKEN);
  }

  try {
    const response = await fetch(upstream, {
      method: request.method,
      headers,
      body:
        request.method === "GET" || request.method === "HEAD"
          ? undefined
          : await request.arrayBuffer(),
      redirect: "manual",
      cache: "no-store",
    });
    const responseHeaders = new Headers(response.headers);
    for (const name of [
      "connection",
      "content-encoding",
      "content-length",
      "transfer-encoding",
    ]) {
      responseHeaders.delete(name);
    }
    return new Response(response.body, {
      status: response.status,
      headers: responseHeaders,
    });
  } catch {
    return Response.json(
      {
        detail:
          "The GeoSpatial Capabilities API is not running. Start the API and retry this action.",
      },
      { status: 503 },
    );
  }
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const HEAD = proxy;
