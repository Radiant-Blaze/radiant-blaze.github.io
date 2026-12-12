import type { APIRoute } from "astro";
import { getFeedItems, feedMetadata } from "../lib/feeds";
import { serializeJsonFeed } from "../lib/feed-output";

export const GET: APIRoute = async () => {
  const items = await getFeedItems("all");
  const metadata = feedMetadata("all");
  return new Response(serializeJsonFeed(items, metadata), {
    headers: { "Content-Type": "application/feed+json; charset=utf-8" },
  });
};
