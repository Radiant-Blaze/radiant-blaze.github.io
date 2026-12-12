import { feedTags, escapeXml, cdata, rssDate } from "./feed-utils.ts";
import type { FeedItem } from "./feeds.ts";
import { SITE_NAME, SITE_URL } from "./site-constants.ts";

export type SerializedFeedMetadata = {
  title: string;
  description: string;
  author: string;
  homePageUrl: string;
  rssUrl: string;
  jsonUrl: string;
};

export function serializeRssFeed(items: FeedItem[], metadata: SerializedFeedMetadata) {
  const entries = items
    .map((item) => {
      const categories = feedTags(item.category, item.tags)
        .map((value) => `      <category>${escapeXml(value)}</category>`)
        .join("\n");
      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.url)}</link>
      <guid isPermaLink="true">${escapeXml(item.id)}</guid>
      <pubDate>${rssDate(item.date)}</pubDate>
      <description>${escapeXml(item.description)}</description>
      <content:encoded>${cdata(item.contentHtml)}</content:encoded>
      <dc:creator>${escapeXml(item.author)}</dc:creator>
${categories}
    </item>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>${escapeXml(metadata.title)}</title>
    <link>${escapeXml(metadata.homePageUrl)}</link>
    <description>${escapeXml(metadata.description)}</description>
    <language>en</language>
    <generator>${escapeXml(SITE_NAME)}</generator>
    <atom:link href="${escapeXml(metadata.rssUrl)}" rel="self" type="application/rss+xml" />
${entries}
  </channel>
</rss>
`;
}

export function serializeJsonFeed(items: FeedItem[], metadata: SerializedFeedMetadata) {
  return JSON.stringify(
    {
      version: "https://jsonfeed.org/version/1.1",
      title: metadata.title,
      home_page_url: metadata.homePageUrl,
      feed_url: metadata.jsonUrl,
      description: metadata.description,
      language: "en",
      authors: [{ name: metadata.author, url: `${SITE_URL}/portfolio/` }],
      items: items.map((item) => ({
        id: item.id,
        url: item.url,
        title: item.title,
        summary: item.description,
        content_html: item.contentHtml,
        content_text: item.contentText,
        date_published: item.date.toISOString(),
        tags: feedTags(item.category, item.tags),
        authors: [{ name: item.author }],
        ...(item.image ? { image: item.image } : {}),
      })),
    },
    null,
    2,
  );
}
