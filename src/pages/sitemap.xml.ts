import type { APIRoute } from "astro";
import { getCollection } from "astro:content";
import { getOrderedArticles, postRoute, writeupRoute } from "../lib/article-data";
import { portfolioProjectRoute, publishedProjects } from "../lib/portfolio-data";
import { getRuntimeReadModel } from "../lib/runtime-read-model";
import { collectTopics, isThinTopic, TOPICS_INDEX_ROUTE, topicRoute } from "../lib/topics";

const ORIGIN = "https://radiant-blaze.github.io";
const NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

type SitemapEntry = { loc: string };

export const GET: APIRoute = async () => {
  const { posts, writeups, events } = await getOrderedArticles();
  const projects = publishedProjects(await getCollection("portfolio"));

  const topics = collectTopics(await getRuntimeReadModel());
  // Thin hubs are noindexed, so the sitemap lists only hubs with enough entries
  // to stand on their own. The index page still links every hub for readers.
  const indexableTopics = topics.filter((topic) => !isThinTopic(topic));

  const entries: SitemapEntry[] = [
    { loc: `${ORIGIN}/` },
    { loc: `${ORIGIN}/pages/blog.html` },
    { loc: `${ORIGIN}/pages/search.html` },
    { loc: `${ORIGIN}/pages/ctf.html` },
    { loc: `${ORIGIN}${TOPICS_INDEX_ROUTE}` },
    ...indexableTopics.map((topic) => ({
      loc: `${ORIGIN}${topicRoute(topic.slug)}`,
    })),
    { loc: `${ORIGIN}/portfolio/` },
    ...projects.map((project) => ({ loc: `${ORIGIN}${portfolioProjectRoute(project)}` })),
    ...posts.map(({ entry }) => ({ loc: `${ORIGIN}${postRoute(entry.id)}` })),
  ];

  // Only canonical pages are listed. Filtered event views such as
  // /pages/ctf.html?ctf=<id> are parameterised variants of the listing page, so
  // listing them separately would just dilute the canonical URL.
  for (const { ctfId } of events) {
    for (const writeup of writeups) {
      if (writeup.ctfId !== ctfId) continue;
      entries.push({ loc: `${ORIGIN}${writeupRoute(ctfId, writeup.challengeFile)}` });
    }
  }

  const xml = `<?xml version='1.0' encoding='utf-8'?>\n<urlset xmlns="${NAMESPACE}">\n${entries
    .map(({ loc }) => `  <url>\n    <loc>${escapeXml(loc)}</loc>\n  </url>`)
    .join("\n")}\n</urlset>\n`;

  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8" },
  });
};
