import type { APIRoute } from "astro";
import { feedMetadata, feedRouteCategory, feedRouteDefinitions, getFeedItems } from "../../lib/feeds";
import { serializeJsonFeed } from "../../lib/feed-output";

export function getStaticPaths() {
  return feedRouteDefinitions().map(({ category }) => ({ params: { category } }));
}

export const GET: APIRoute = async ({ params }) => {
  const category = feedRouteCategory(params.category);
  if (!category) return new Response("Feed not found", { status: 404 });
  const items = await getFeedItems(category);
  const metadata = feedMetadata(category);
  return new Response(serializeJsonFeed(items, metadata), {
    headers: { "Content-Type": "application/feed+json; charset=utf-8" },
  });
};
