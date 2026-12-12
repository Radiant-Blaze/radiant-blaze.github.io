import type { APIRoute } from "astro";
import { getFeedItems, feedMetadata } from "../lib/feeds";
import { serializeRssFeed } from "../lib/feed-output";

export const GET: APIRoute = async () => {
  const items = await getFeedItems("all");
  const metadata = feedMetadata("all");
  return new Response(serializeRssFeed(items, metadata), {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
};
