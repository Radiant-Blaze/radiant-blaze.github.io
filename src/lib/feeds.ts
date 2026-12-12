import { getOrderedArticles } from "./article-data";
import {
  filterArticles,
  projectPost,
  projectWriteup,
  sortArticles,
  type ArticleFilter,
  type ArticleProjection,
} from "./article-projection";
import { renderContentView } from "./content-view";
import {
  BLOG_JSON_FEED_URL,
  BLOG_RSS_FEED_URL,
  CTF_JSON_FEED_URL,
  CTF_RSS_FEED_URL,
  JSON_FEED_URL,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_URL,
  RSS_FEED_URL,
} from "./seo";
import {
  cdata,
  effectivePublicationDate,
  escapeXml,
  explicitFeedImage,
  absolutizeFeedHtml,
  feedAuthor,
  feedTags,
  htmlToText,
  rssDate,
  sanitizeXmlText,
} from "./feed-utils";

export {
  BLOG_JSON_FEED_URL,
  BLOG_RSS_FEED_URL,
  CTF_JSON_FEED_URL,
  CTF_RSS_FEED_URL,
  JSON_FEED_URL,
  RSS_FEED_URL,
};
export {
  cdata,
  effectivePublicationDate,
  escapeXml,
  explicitFeedImage,
  feedAuthor,
  feedTags,
  htmlToText,
  rssDate,
  sanitizeXmlText,
};

export type FeedCategory = ArticleFilter;

export type FeedItem = Omit<ArticleProjection, "body"> & {
  contentHtml: string;
  contentText: string;
};

type FeedDefinition = {
  title: string;
  description: string;
  rssUrl: string;
  jsonUrl: string;
};

const FEED_DEFINITIONS: Record<FeedCategory, FeedDefinition> = {
  all: {
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    rssUrl: RSS_FEED_URL,
    jsonUrl: JSON_FEED_URL,
  },
  blog: {
    title: `${SITE_NAME} Blog`,
    description: "Recent blog posts from Radiant Blaze.",
    rssUrl: BLOG_RSS_FEED_URL,
    jsonUrl: BLOG_JSON_FEED_URL,
  },
  ctf: {
    title: `${SITE_NAME} CTF Writeups`,
    description: "Recent CTF writeups from Radiant Blaze.",
    rssUrl: CTF_RSS_FEED_URL,
    jsonUrl: CTF_JSON_FEED_URL,
  },
};

export const FEED_TITLE = FEED_DEFINITIONS.all.title;

export function getFeedDefinition(category: FeedCategory): FeedDefinition {
  return FEED_DEFINITIONS[category];
}

export function feedRouteCategory(category: string | undefined): "blog" | "ctf" | null {
  return category === "blog" || category === "ctf" ? category : null;
}

export function feedRouteDefinitions() {
  return (["blog", "ctf"] as const).map((category) => ({
    category,
    ...getFeedDefinition(category),
  }));
}

export async function getPublishedArticles(
  category: FeedCategory = "all",
): Promise<ArticleProjection[]> {
  return projectOrderedArticles(await getOrderedArticles(), category);
}

export function projectOrderedArticles(
  ordered: Awaited<ReturnType<typeof getOrderedArticles>>,
  category: FeedCategory = "all",
): ArticleProjection[] {
  const { posts, writeups } = projectOrderedArticleGroups(ordered);
  return sortArticles(filterArticles([...posts, ...writeups], category));
}

export function projectOrderedArticleGroups(
  { posts, writeups }: Awaited<ReturnType<typeof getOrderedArticles>>,
) {
  const projectedPosts = posts.map(({ entry }) =>
      projectPost({
        id: entry.id,
        data: entry.data,
        body: entry.body,
        authorFallback: SITE_NAME,
      }),
    );
  const projectedWriteups = writeups.map(({ ctfId, challengeFile, entry, event }) =>
      projectWriteup({
        ctfId,
        challengeFile,
        data: entry.data,
        event: event.data,
        body: entry.body,
        authorFallback: SITE_NAME,
      }),
    );
  return { posts: projectedPosts, writeups: projectedWriteups };
}

export async function getFeedItems(category: FeedCategory = "all"): Promise<FeedItem[]> {
  const articles = await getPublishedArticles(category);
  const items: FeedItem[] = [];

  for (const { body, ...article } of articles) {
    const { html } = await renderContentView(body);
    const contentHtml = absolutizeHtml(html, article.url);
    items.push({
      ...article,
      contentHtml,
      contentText: htmlToText(contentHtml),
    });
  }

  return items;
}

export function absolutizeHtml(html: string, articleUrl = `${SITE_URL}/`) {
  return absolutizeFeedHtml(html, articleUrl);
}

export function feedMetadata(category: FeedCategory = "all") {
  const definition = getFeedDefinition(category);
  return {
    title: definition.title,
    description: definition.description,
    author: SITE_NAME,
    homePageUrl: `${SITE_URL}/`,
    rssUrl: definition.rssUrl,
    jsonUrl: definition.jsonUrl,
  };
}
