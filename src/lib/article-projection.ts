import { getPostPresentation, getWriteupPresentation } from "./article-metadata.ts";
import { effectivePublicationDate, explicitFeedImage, feedAuthor } from "./feed-utils.ts";
import { postRoute, writeupRoute } from "./article-routes.ts";
import { SITE_URL } from "./site-constants.ts";

type ArticleData = {
  title?: string | null;
  description?: string | null;
  date?: Date | string;
  category?: string | null;
  tags?: string[] | null;
  author?: string | null;
  thumbnail?: string | null;
};

type EventData = {
  title: string;
  date: Date | string;
};

export type ArticleKind = "blog" | "ctf";
export type ArticleFilter = "all" | ArticleKind;

export type ArticleProjection = {
  id: string;
  kind: ArticleKind;
  title: string;
  description: string;
  url: string;
  path: string;
  date: Date;
  category: string;
  tags: string[];
  author: string;
  image?: string;
  body: string;
};

function publicationDate(value: Date | string | undefined, label: string) {
  const date = value instanceof Date ? value : new Date(value ?? "");
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid publication date for ${label}`);
  }
  return date;
}

export function projectPost({
  id,
  data,
  body = "",
  authorFallback,
}: {
  id: string;
  data: ArticleData;
  body?: string;
  authorFallback: string;
}): ArticleProjection {
  const presentation = getPostPresentation(data, authorFallback);
  const path = postRoute(id);
  const url = `${SITE_URL}${path}`;
  return {
    id: url,
    kind: "blog",
    title: presentation.title,
    description: presentation.description,
    url,
    path,
    date: publicationDate(data.date, path),
    category: presentation.category,
    tags: presentation.tags,
    author: feedAuthor(presentation.author, authorFallback),
    image: explicitFeedImage(data.thumbnail, SITE_URL),
    body,
  };
}

export function projectWriteup({
  ctfId,
  challengeFile,
  data,
  event,
  body = "",
  authorFallback,
}: {
  ctfId: string;
  challengeFile: string;
  data: ArticleData;
  event: EventData;
  body?: string;
  authorFallback: string;
}): ArticleProjection {
  const presentation = getWriteupPresentation(data, challengeFile, event.title, authorFallback);
  const path = writeupRoute(ctfId, challengeFile);
  const url = `${SITE_URL}${path}`;
  return {
    id: url,
    kind: "ctf",
    title: `${presentation.title} · ${event.title}`,
    description: presentation.description,
    url,
    path,
    date: publicationDate(
      effectivePublicationDate(
        data.date ? publicationDate(data.date, path) : undefined,
        publicationDate(event.date, `event ${ctfId}`),
      ),
      path,
    ),
    category: presentation.category,
    tags: presentation.tags,
    author: feedAuthor(presentation.author, authorFallback),
    image: explicitFeedImage(data.thumbnail, SITE_URL),
    body,
  };
}

export function sortArticles<T extends Pick<ArticleProjection, "date">>(articles: T[]) {
  return [...articles].sort((left, right) => right.date.getTime() - left.date.getTime());
}

export function filterArticles<T extends Pick<ArticleProjection, "kind">>(
  articles: T[],
  filter: ArticleFilter,
) {
  return filter === "all" ? [...articles] : articles.filter((article) => article.kind === filter);
}
