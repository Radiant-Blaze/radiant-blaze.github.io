import assert from "node:assert/strict";
import {
  effectivePublicationDate,
  absolutizeFeedHtml,
  escapeXml,
  FeedHtmlLimitError,
  feedAuthor,
  htmlToText,
  rssDate,
  sanitizeXmlText,
} from "../src/lib/feed-utils.ts";

const eventDate = new Date("2026-11-14T00:00:00Z");
const writeupDate = new Date("2026-11-20T00:00:00Z");
assert.equal(effectivePublicationDate(writeupDate, eventDate), writeupDate);
assert.equal(effectivePublicationDate(undefined, eventDate), eventDate);

assert.equal(feedAuthor("  Talha Ahmed  "), "Talha Ahmed");
assert.equal(feedAuthor("Explicit Guest Author"), "Explicit Guest Author");
assert.equal(feedAuthor(""), "Radiant Blaze");
assert.equal(feedAuthor("   "), "Radiant Blaze");
assert.equal(feedAuthor(null), "Radiant Blaze");
assert.equal(feedAuthor(undefined), "Radiant Blaze");

assert.equal(rssDate(writeupDate), "Fri, 20 Nov 2026 00:00:00 GMT");

assert.equal(
  escapeXml('A & B < C "D" \'E\''),
  "A &amp; B &lt; C &quot;D&quot; &apos;E&apos;",
);
assert.equal(sanitizeXmlText("ok\u0000bad\u0001").includes("\u0000"), false);
assert.equal(sanitizeXmlText("ok\u0000bad\u0001").includes("\u0001"), false);

const text = htmlToText(`
  <h2>Section Title</h2>
  <p>First paragraph with <strong>bold</strong> text.</p>
  <ul><li>One item</li><li>Second item</li></ul>
  <ol><li>Numbered item</li></ol>
  <pre><code>const value = &quot;hello&quot;;\nconsole.log(value);</code></pre>
`);
assert.match(text, /Section Title/);
assert.match(text, /First paragraph with bold text/);
assert.match(text, /- One item/);
assert.match(text, /1\. Numbered item/);
assert.match(text, /const value = "hello";/);
assert.doesNotMatch(text, /<[^>]+>/);

const structuredText = htmlToText(`
  <p>Entity: &copy; &#x1F525;.</p>
  <ol start="4"><li><p>Outer</p><ul><li>Nested one</li><li>Nested two</li></ul></li><li>Next</li></ol>
  <table><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody><tr><td>Name</td><td>Radiant Blaze</td></tr></tbody></table>
  <p title="quoted > character">After malformed-looking attributes.</p>
  <script>hidden script text</script><style>.hidden { display: none; }</style>
`);
assert.match(structuredText, /Entity: © 🔥\./);
assert.match(structuredText, /4\. Outer/);
assert.match(structuredText, /  - Nested one/);
assert.match(structuredText, /5\. Next/);
assert.match(structuredText, /Field \| Value/);
assert.match(structuredText, /Name \| Radiant Blaze/);
assert.match(structuredText, /After malformed-looking attributes/);
assert.doesNotMatch(structuredText, /hidden script text|display: none/);

const articleUrl = "https://radiant-blaze.github.io/generated/posts/category/article.html";
const fullDocument = `<!doctype html>
  <html>
    <head>
      <title>Head title must not leak</title>
      <meta name="description" content="Head metadata must not leak">
      <link rel="canonical" href="https://example.com/">
      <script>head script must not leak</script>
      <style>head styles must not leak</style>
    </head>
    <body>
      <h1>Readable article heading</h1>
      <p>Body paragraph with <strong>nested emphasis</strong>.</p>
      <ul><li>First item</li><li>Second item</li></ul>
      <table><tr><th>Column</th><td>Value</td></tr></table>
      <pre><code>const body = "readable";</code></pre>
      <script>body script must not leak</script>
      <style>body styles must not leak</style>
    </body>
  </html>`;
const fullDocumentHtml = absolutizeFeedHtml(fullDocument, articleUrl);
const fullDocumentText = htmlToText(fullDocumentHtml);
const directFullDocumentText = htmlToText(fullDocument);
assert.match(fullDocumentText, /Readable article heading/);
assert.match(directFullDocumentText, /Readable article heading/);
assert.match(fullDocumentText, /Body paragraph with nested emphasis/);
assert.match(directFullDocumentText, /Body paragraph with nested emphasis/);
assert.match(fullDocumentText, /- First item/);
assert.match(fullDocumentText, /Column \| Value/);
assert.match(fullDocumentText, /const body = "readable";/);
assert.doesNotMatch(fullDocumentHtml, /Head title|Head metadata|head script|head styles/);
for (const text of [fullDocumentText, directFullDocumentText]) {
  assert.doesNotMatch(text, /Head title|Head metadata|head script|head styles|body script|body styles/);
}
assert.equal(htmlToText(""), "");
assert.equal(htmlToText("<!doctype html><html><head><title>Only head</title></head><body></body></html>"), "");
assert.match(htmlToText("<p>Title: <strong>Metadata</strong></p>"), /Title: Metadata/);
assert.match(
  htmlToText("<html><head><title>Hidden</title><body><p>Malformed <b>but readable</p> tail"),
  /Malformed but readable[\s\S]*tail/,
);

const nestedHtml = (depth, close = true) =>
  `${"<div>".repeat(depth)}<p>Nested article text</p>${close ? "</div>".repeat(depth) : ""}`;
assert.match(htmlToText(nestedHtml(100)), /Nested article text/);
assert.match(absolutizeFeedHtml(nestedHtml(100), articleUrl), /Nested article text/);
assert.match(htmlToText(nestedHtml(500)), /Nested article text/);
assert.match(absolutizeFeedHtml(nestedHtml(500), articleUrl), /Nested article text/);
for (const depth of [1_000, 8_000]) {
  const deepHtml = nestedHtml(depth);
  assert.throws(() => htmlToText(deepHtml), FeedHtmlLimitError);
  assert.throws(() => absolutizeFeedHtml(deepHtml, articleUrl), FeedHtmlLimitError);
}
assert.throws(() => htmlToText(nestedHtml(1_000, false)), FeedHtmlLimitError);
assert.throws(() => htmlToText("<span></span>".repeat(100_001)), FeedHtmlLimitError);
assert.throws(() => htmlToText("x".repeat(5_000_001)), FeedHtmlLimitError);

const feedHtml = absolutizeFeedHtml(`
  <a href="relative.html?view=full#section">relative</a>
  <a href="/generated/posts/home.html">root relative</a>
  <a href="https://example.com/external">external</a>
  <a href="mailto:hello@example.com">email</a>
  <a href="javascript:alert(1)" onclick="alert(1)">unsafe</a>
  <img src="../images/cover.png" srcset="/images/small.png 1x, ../images/large.png 2x"
       style="background:url(javascript:alert(1))">
  <script>alert(1)</script><style>.hidden{}</style><iframe src="https://example.com"></iframe>
`, articleUrl);
assert.match(feedHtml, /href="https:\/\/radiant-blaze\.github\.io\/generated\/posts\/category\/relative\.html\?view=full#section"/);
assert.match(feedHtml, /href="https:\/\/radiant-blaze\.github\.io\/generated\/posts\/home\.html"/);
assert.match(feedHtml, /href="https:\/\/example\.com\/external"/);
assert.match(feedHtml, /href="mailto:hello@example\.com"/);
assert.match(feedHtml, /src="https:\/\/radiant-blaze\.github\.io\/generated\/posts\/images\/cover\.png"/);
assert.match(feedHtml, /srcset="https:\/\/radiant-blaze\.github\.io\/images\/small\.png 1x, https:\/\/radiant-blaze\.github\.io\/generated\/posts\/images\/large\.png 2x"/);
assert.doesNotMatch(feedHtml, /javascript:|onclick|style=|<script|<style|<iframe/);

console.log(JSON.stringify({
  effectiveDates: true,
  authorFallback: true,
  rssDate: true,
  xmlSanitization: true,
  htmlToText: true,
  structuredHtmlParsing: true,
  articleRelativeFeedHtml: true,
  failures: 0,
}, null, 2));
