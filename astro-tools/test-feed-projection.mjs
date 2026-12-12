import assert from "node:assert/strict";
import {
  filterArticles,
  projectPost,
  projectWriteup,
  sortArticles,
} from "../src/lib/article-projection.ts";
import { serializeJsonFeed, serializeRssFeed } from "../src/lib/feed-output.ts";
import { feedTags } from "../src/lib/feed-utils.ts";
import { getPostPresentation, getWriteupPresentation } from "../src/lib/article-metadata.ts";

const blog = projectPost({
  id: "linux/sample-post",
  data: {
    title: "Linux Field Notes",
    description: "A short Linux summary.",
    date: "2026-07-14",
    category: "Linux",
    tags: ["linux", "terminal"],
    author: "Writer",
    thumbnail: "/assets/notes.png",
  },
  body: "# Full blog body",
  authorFallback: "Radiant Blaze",
});
const writeupFallback = projectWriteup({
  ctfId: "sample-event",
  challengeFile: "challenge.md",
  data: {
    title: "Challenge",
    description: "A CTF summary.",
    category: "Crypto",
    tags: ["crypto", "rsa"],
  },
  event: { title: "Sample CTF", date: "2026-07-13" },
  body: "# Full writeup body",
  authorFallback: "Radiant Blaze",
});
const writeupExplicit = projectWriteup({
  ctfId: "sample-event",
  challengeFile: "newer.md",
  data: { title: "Newer", date: "2026-07-15", author: "  " },
  event: { title: "Sample CTF", date: "2026-07-13" },
  authorFallback: "Radiant Blaze",
});

const all = sortArticles([writeupFallback, blog, writeupExplicit]);
assert.deepEqual(all.map((item) => item.title), [
  "Newer · Sample CTF",
  "Linux Field Notes",
  "Challenge · Sample CTF",
]);
assert.deepEqual(filterArticles(all, "blog").map((item) => item.kind), ["blog"]);
assert.deepEqual(filterArticles(all, "ctf").map((item) => item.kind), ["ctf", "ctf"]);
assert.equal(filterArticles(all, "all").length, 3);
assert.equal(new Set(all.map((item) => item.id)).size, all.length);
assert.equal(writeupFallback.date.toISOString(), "2026-07-13T00:00:00.000Z");
assert.equal(writeupExplicit.date.toISOString(), "2026-07-15T00:00:00.000Z");
assert.equal(writeupExplicit.author, "Radiant Blaze");
assert.equal(writeupFallback.author, "Radiant Blaze");
assert.equal(getPostPresentation({}).author, "Radiant Blaze");
assert.equal(getPostPresentation({ author: null }).author, "Radiant Blaze");
assert.equal(getPostPresentation({ author: "   " }).author, "Radiant Blaze");
assert.equal(getPostPresentation({ author: "Guest Writer" }).author, "Guest Writer");
assert.equal(
  getWriteupPresentation({}, "missing-author.md", "Sample CTF").author,
  "Radiant Blaze",
);
assert.equal(blog.url, "https://radiant-blaze.github.io/generated/posts/linux/sample-post.html");
assert.equal(blog.image, "https://radiant-blaze.github.io/assets/notes.png");
assert.equal(writeupFallback.path, "/generated/writeups/sample-event/challenge.html");
assert.deepEqual(feedTags("Crypto", ["crypto", "rsa"]), ["Crypto", "rsa"]);

const metadata = {
  title: "Radiant Blaze",
  description: "All content.",
  author: "Radiant Blaze",
  homePageUrl: "https://radiant-blaze.github.io/",
  rssUrl: "https://radiant-blaze.github.io/rss.xml",
  jsonUrl: "https://radiant-blaze.github.io/feed.json",
};
const feedItems = all.map((item) => ({
  ...item,
  contentHtml: `<article>${item.body}</article>`,
  contentText: item.body.replace(/^# /, ""),
}));
const jsonFeed = JSON.parse(serializeJsonFeed(feedItems, metadata));
const rss = serializeRssFeed(feedItems, metadata);
assert.equal(jsonFeed.version, "https://jsonfeed.org/version/1.1");
assert.equal(jsonFeed.title, metadata.title);
assert.deepEqual(jsonFeed.authors, [{
  name: "Radiant Blaze",
  url: "https://radiant-blaze.github.io/portfolio/",
}]);
assert.equal(jsonFeed.feed_url, metadata.jsonUrl);
assert.deepEqual(jsonFeed.items.map((item) => item.url), all.map((item) => item.url));
assert.deepEqual(jsonFeed.items.map((item) => item.id), all.map((item) => item.id));
assert.equal(jsonFeed.items[0].content_html, `<article>${writeupExplicit.body}</article>`);
assert.equal(jsonFeed.items[1].authors[0].name, "Writer");
assert.match(rss, /<dc:creator>Writer<\/dc:creator>/);
assert.match(rss, /<channel>\s*<title>Radiant Blaze<\/title>/);
assert.equal(jsonFeed.items[2].date_published, writeupFallback.date.toISOString());
assert.match(rss, /<atom:link href="https:\/\/radiant-blaze\.github\.io\/rss\.xml" rel="self" type="application\/rss\+xml"/);
assert.doesNotMatch(rss, /lastBuildDate/);
assert.match(rss, /<content:encoded><!\[CDATA\[<article># Full writeup body<\/article>\]\]><\/content:encoded>/);

const fallbackArticle = projectPost({
  id: "linux/no-author",
  data: { title: "No author metadata", date: "2026-07-12" },
  authorFallback: "Radiant Blaze",
});
const fallbackFeedItem = {
  ...fallbackArticle,
  contentHtml: "<p>Body</p>",
  contentText: "Body",
};
const fallbackJsonFeed = JSON.parse(serializeJsonFeed([fallbackFeedItem], metadata));
const fallbackRss = serializeRssFeed([fallbackFeedItem], metadata);
assert.equal(fallbackJsonFeed.items[0].authors[0].name, "Radiant Blaze");
assert.match(fallbackRss, /<dc:creator>Radiant Blaze<\/dc:creator>/);

console.log("Shared article projection and RSS/JSON serializers passed.");
