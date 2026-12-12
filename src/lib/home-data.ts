import { getOrderedArticles } from "./article-data";
import { projectOrderedArticleGroups } from "./feeds";
import { sortArticles } from "./article-projection";
import { selectLatestActivity } from "./home-selection";

export async function getHomepageActivity() {
  const ordered = await getOrderedArticles();
  const projected = projectOrderedArticleGroups(ordered);
  const articles = sortArticles([...projected.posts, ...projected.writeups]);
  return selectLatestActivity(articles, 4).map((article) => ({
    type: article.kind === "blog" ? "BLOG POST" : "CTF WRITEUP",
    title: article.title,
    description: article.description,
    href: article.path,
    date: article.date,
    category: article.category,
  }));
}