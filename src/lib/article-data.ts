import path from "node:path";
import { getCollection } from "astro:content";
import { readArticleIndex } from "./article-index";
import { postOutputPath, writeupOutputPath } from "./article-routes";

export { postOutputPath, postRoute, writeupOutputPath, writeupRoute } from "./article-routes";

export type OrderedWriteup = {
  ctfId: string;
  challengeFile: string;
  entry: Awaited<ReturnType<typeof getCollection<"writeups">>>[number];
  event: Awaited<ReturnType<typeof getCollection<"events">>>[number];
  challengeFiles: string[];
};

export async function getOrderedArticles() {
  const root = process.cwd();
  const order = await readArticleIndex(root);

  const [postEntries, writeupEntries, eventEntries] = await Promise.all([
    getCollection("posts"),
    getCollection("writeups"),
    getCollection("events"),
  ]);

  const postsById = new Map(postEntries.map((entry) => [`${entry.id}.md`, entry]));
  const postArticles = order.posts.map((file) => {
    const entry = postsById.get(file);
    if (!entry) throw new Error(`Post index entry is missing from the collection: ${file}`);
    return { file, entry };
  });

  const writeupArticles: OrderedWriteup[] = [];
  const orderedEvents = [];
  for (const ctfId of order.ctfs) {
    const event = eventEntries.find(
      (item) => item.filePath && path.basename(path.dirname(item.filePath)) === ctfId,
    );
    if (!event) throw new Error(`CTF event is missing from the collection: ${ctfId}`);

    const challengeFiles = event.data.challenges;
    orderedEvents.push({ ctfId, event, challengeFiles });
    for (const challengeFile of challengeFiles) {
      const entry = writeupEntries.find(
        (item) =>
          item.filePath &&
          path.basename(path.dirname(item.filePath)) === ctfId &&
          path.basename(item.filePath) === challengeFile,
      );
      if (!entry) {
        throw new Error(`Challenge is missing from the collection: ${ctfId}/${challengeFile}`);
      }
      writeupArticles.push({
        ctfId,
        challengeFile,
        entry,
        event,
        challengeFiles,
      });
    }
  }

  return { posts: postArticles, writeups: writeupArticles, events: orderedEvents };
}

export async function getAstroArticleOrder() {
  const { posts, writeups } = await getOrderedArticles();
  return [
    ...posts.map(({ entry }) => postOutputPath(entry.id)),
    ...writeups.map(({ ctfId, challengeFile }) => writeupOutputPath(ctfId, challengeFile)),
  ];
}