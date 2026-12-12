import { readFile } from "node:fs/promises";
import path from "node:path";

type ArticleIndex = {
  posts: string[];
  ctfs: string[];
};

export async function readArticleIndex(root = process.cwd()): Promise<ArticleIndex> {
  const [posts, ctfs] = await Promise.all([
    readFile(path.join(root, "content/posts/index.json"), "utf8"),
    readFile(path.join(root, "content/ctfs/index.json"), "utf8"),
  ]);
  return {
    posts: (JSON.parse(posts) as { posts: string[] }).posts,
    ctfs: (JSON.parse(ctfs) as { ctfs: string[] }).ctfs,
  };
}
