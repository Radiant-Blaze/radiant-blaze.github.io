import { normalizeDifficulty } from "./difficulty.ts";
import { SITE_NAME } from "./site-constants.ts";

const articleAuthor = (
  author: string | null | undefined,
  fallback: string,
) => author?.trim() || fallback.trim() || SITE_NAME;

type PostMetadata = {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  tags?: string[] | null;
  author?: string | null;
  estimatedPlayTime?: string | null;
};

type WriteupMetadata = {
  title?: string | null;
  description?: string | null;
  category?: string | null;
  points?: string | number | null;
  difficulty?: string | number | null;
  solves?: string | number | null;
  flag?: string | null;
  tags?: string[] | null;
  author?: string | null;
};

export function getPostPresentation(data: PostMetadata, authorFallback = SITE_NAME) {
  return {
    title: data.title ?? "Untitled Post",
    description: data.description ?? "Read this post on Radiant Blaze.",
    category: data.category ?? "POST",
    tags: data.tags ?? [],
    author: articleAuthor(data.author, authorFallback),
    estimatedPlayTime: data.estimatedPlayTime ?? "",
  };
}

export function getWriteupPresentation(
  data: WriteupMetadata,
  challengeFile: string,
  eventTitle: string,
  authorFallback = SITE_NAME,
) {
  const title = data.title ?? challengeFile.replace(/\.md$/i, "");
  const difficulty = normalizeDifficulty(data.difficulty);

  return {
    title,
    description: data.description ?? `CTF writeup for ${title} from ${eventTitle}.`,
    category: (data.category ?? "MISC").toUpperCase(),
    points: data.points ?? "—",
    difficulty,
    solves: data.solves,
    flag: data.flag,
    tags: data.tags ?? [],
    author: articleAuthor(data.author, authorFallback),
  };
}
