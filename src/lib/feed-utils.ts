import { defaultTreeAdapter, parse, serialize } from "parse5";
import type { DefaultTreeAdapterTypes } from "parse5";
import { SITE_NAME } from "./site-constants.ts";

export function effectivePublicationDate(writeupDate: Date | undefined, eventDate: Date) {
  return writeupDate ?? eventDate;
}

export function feedAuthor(explicitAuthor: string | undefined | null, fallback = SITE_NAME) {
  const trimmed = typeof explicitAuthor === "string" ? explicitAuthor.trim() : "";
  return trimmed || fallback.trim() || SITE_NAME;
}

export function explicitFeedImage(
  image: string | undefined | null,
  siteUrl = "https://radiant-blaze.github.io",
) {
  if (typeof image !== "string") return undefined;
  const trimmed = image.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return undefined;
  const pathname = trimmed.split("#", 1)[0].split("?", 1)[0];
  return `${siteUrl}${pathname}`;
}

export function feedTags(category: string, tags: string[]) {
  const seen = new Set<string>();
  return [category, ...tags].filter((value) => {
    const normalized = value.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

export function rssDate(date: Date) {
  return date.toUTCString();
}

export function sanitizeXmlText(value: unknown) {
  return String(value ?? "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
}

export function escapeXml(value: string) {
  return sanitizeXmlText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function cdata(value: string) {
  return `<![CDATA[${sanitizeXmlText(value).replace(/]]>/g, "]]]]><![CDATA[>")}]]>`;
}

type HtmlElement = DefaultTreeAdapterTypes.Element;
type HtmlNode = DefaultTreeAdapterTypes.Node;
type HtmlFragment = DefaultTreeAdapterTypes.DocumentFragment;
type HtmlContainer = HtmlElement | HtmlFragment;
type ListFrame = { ordered: boolean; next: number; step: 1 | -1 };

// The generous bounds preserve ordinary articles while limiting memory and call-stack work.
const MAX_HTML_CHARACTERS = 5_000_000;
const MAX_HTML_NODES = 100_000;
const MAX_HTML_DEPTH = 512;

export class FeedHtmlLimitError extends Error {
  constructor(limit: string, maximum: number) {
    super(`Feed HTML exceeds the ${limit} limit of ${maximum}.`);
    this.name = "FeedHtmlLimitError";
  }
}

function isElement(node: HtmlNode): node is HtmlElement {
  return "tagName" in node;
}

function isTextNode(node: HtmlNode): node is DefaultTreeAdapterTypes.TextNode {
  return "value" in node;
}

function assertHtmlTreeWithinLimits(root: HtmlNode) {
  const pending: Array<{ node: HtmlNode; depth: number }> = [{ node: root, depth: 0 }];
  let nodeCount = 0;

  while (pending.length) {
    const current = pending.pop()!;
    nodeCount += 1;
    if (nodeCount > MAX_HTML_NODES) {
      throw new FeedHtmlLimitError("node count", MAX_HTML_NODES);
    }
    if (isElement(current.node) && current.depth > MAX_HTML_DEPTH) {
      throw new FeedHtmlLimitError("nesting depth", MAX_HTML_DEPTH);
    }

    if (!("childNodes" in current.node)) continue;
    const children = current.node.childNodes;
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      pending.push({
        node: child,
        depth: current.depth + (isElement(child) ? 1 : 0),
      });
    }
  }
}

function parseContentFragment(html: string): HtmlFragment {
  if (html.length > MAX_HTML_CHARACTERS) {
    throw new FeedHtmlLimitError("character count", MAX_HTML_CHARACTERS);
  }

  const document = parse(html);
  const htmlElement = document.childNodes.find(
    (node): node is HtmlElement => isElement(node) && node.tagName === "html",
  );
  const body = htmlElement?.childNodes.find(
    (node): node is HtmlElement => isElement(node) && node.tagName === "body",
  );
  const fragment = defaultTreeAdapter.createDocumentFragment();
  for (const child of body?.childNodes ?? []) {
    defaultTreeAdapter.appendChild(fragment, child);
  }
  assertHtmlTreeWithinLimits(fragment);
  return fragment;
}

function textContent(node: HtmlNode): string {
  const output: string[] = [];
  const pending = [node];
  while (pending.length) {
    const current = pending.pop()!;
    if (isTextNode(current)) {
      output.push(current.value);
      continue;
    }
    if (!isElement(current) || ignoredContentTags.has(current.tagName)) continue;
    for (let index = current.childNodes.length - 1; index >= 0; index -= 1) {
      pending.push(current.childNodes[index]);
    }
  }
  return output.join("");
}

const blockTags = new Set([
  "address", "article", "aside", "blockquote", "dd", "details", "div", "dl", "dt",
  "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4",
  "h5", "h6", "header", "hr", "main", "nav", "p", "section", "summary",
]);
const ignoredContentTags = new Set([
  "base", "embed", "head", "iframe", "link", "meta", "noscript", "object",
  "script", "style", "template", "title",
]);

/** Converts parsed article HTML to readable text without treating markup as text. */
export function htmlToText(html: string) {
  const fragment = parseContentFragment(html);
  const lists: ListFrame[] = [];
  let output = "";

  const ensureLineBreaks = (count: number) => {
    output = output.replace(/[ \t]+$/g, "");
    const current = output.match(/\n*$/)?.[0].length ?? 0;
    if (current < count) output += "\n".repeat(count - current);
  };

  const appendText = (value: string, preformatted = false) => {
    output += preformatted ? value : value.replace(/\s+/g, " ");
  };

  const renderChildren = (element: HtmlElement, inListItem = false) => {
    for (const child of element.childNodes) render(child, inListItem);
  };

  const renderTable = (table: HtmlElement) => {
    const rows: HtmlElement[] = [];
    const pending = [...table.childNodes].reverse();
    while (pending.length) {
      const child = pending.pop()!;
      if (!isElement(child)) continue;
      if (child.tagName === "tr") {
        rows.push(child);
      } else if (child.tagName !== "table") {
        for (let index = child.childNodes.length - 1; index >= 0; index -= 1) {
          pending.push(child.childNodes[index]);
        }
      }
    }
    if (!rows.length) return;

    ensureLineBreaks(2);
    for (const row of rows) {
      const cells = row.childNodes.filter(
        (child): child is HtmlElement =>
          isElement(child) && (child.tagName === "td" || child.tagName === "th"),
      );
      const values = cells.map((cell) => {
        const previousOutput = output;
        output = "";
        renderChildren(cell);
        const value = output.replace(/\s*\n+\s*/g, " ").trim();
        output = previousOutput;
        return value;
      });
      output += values.join(" | ");
      ensureLineBreaks(1);
    }
    ensureLineBreaks(2);
  };

  const renderList = (element: HtmlElement) => {
    const items = element.childNodes.filter(
      (child): child is HtmlElement => isElement(child) && child.tagName === "li",
    );
    if (!items.length) return;

    const ordered = element.tagName === "ol";
    const startAttribute = element.attrs.find((attribute) => attribute.name === "start")?.value;
    const reversed = element.attrs.some((attribute) => attribute.name === "reversed");
    const parsedStart = Number.parseInt(startAttribute ?? "", 10);
    const frame: ListFrame = {
      ordered,
      next: Number.isFinite(parsedStart) ? parsedStart : reversed ? items.length : 1,
      step: reversed ? -1 : 1,
    };
    lists.push(frame);

    for (const item of items) {
      const valueAttribute = item.attrs.find((attribute) => attribute.name === "value")?.value;
      const parsedValue = Number.parseInt(valueAttribute ?? "", 10);
      if (Number.isFinite(parsedValue)) frame.next = parsedValue;

      ensureLineBreaks(1);
      const marker = frame.ordered ? `${frame.next}. ` : "- ";
      output += `${"  ".repeat(lists.length - 1)}${marker}`;
      renderChildren(item, true);
      ensureLineBreaks(1);
      frame.next += frame.step;
    }

    lists.pop();
    ensureLineBreaks(1);
  };

  const render = (node: HtmlNode, inListItem = false, preformatted = false): void => {
    if (isTextNode(node)) {
      appendText(node.value, preformatted);
      return;
    }
    if (!isElement(node)) return;

    const tag = node.tagName;
    if (ignoredContentTags.has(tag)) return;
    if (tag === "br") {
      ensureLineBreaks(1);
      return;
    }
    if (tag === "hr") {
      ensureLineBreaks(2);
      output += "---";
      ensureLineBreaks(2);
      return;
    }
    if (tag === "pre") {
      ensureLineBreaks(2);
      output += textContent(node);
      ensureLineBreaks(2);
      return;
    }
    if (tag === "ol" || tag === "ul") {
      renderList(node);
      return;
    }
    if (tag === "table") {
      renderTable(node);
      return;
    }

    if (blockTags.has(tag)) {
      const currentLine = output.slice(output.lastIndexOf("\n") + 1);
      const pendingListMarker =
        inListItem && /^[ ]*(?:-\s|\d+\.\s)$/.test(currentLine);
      if (!pendingListMarker) ensureLineBreaks(inListItem ? 1 : 2);
      renderChildren(node, inListItem);
      if (!pendingListMarker) ensureLineBreaks(inListItem ? 1 : 2);
      return;
    }
    renderChildren(node, inListItem);
  };

  for (const child of fragment.childNodes) render(child);
  return output
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+\n/g, "\n\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const urlAttributes = new Set([
  "action", "background", "cite", "data", "formaction", "href", "longdesc",
  "poster", "src", "usemap", "xlink:href",
]);

function resolveFeedUrl(value: string, baseUrl: URL, attribute: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return "";

  const compact = trimmed.replace(/[\u0000-\u0020\u007f]/g, "");
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact)?.[1]?.toLowerCase();
  if (scheme) {
    if (scheme === "mailto" || scheme === "tel") {
      if (attribute !== "href") return null;
      try {
        new URL(trimmed);
        return trimmed;
      } catch {
        return null;
      }
    }
    if (scheme !== "http" && scheme !== "https") return null;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === "http:" || parsed.protocol === "https:" ? trimmed : null;
    } catch {
      return null;
    }
  }

  try {
    const resolved = new URL(trimmed, baseUrl);
    return resolved.protocol === "http:" || resolved.protocol === "https:"
      ? resolved.href
      : null;
  } catch {
    return null;
  }
}

function rewriteSrcset(value: string, baseUrl: URL) {
  const candidates: string[] = [];
  let cursor = 0;

  while (cursor < value.length) {
    while (cursor < value.length && /[\s,]/.test(value[cursor])) cursor += 1;
    if (cursor >= value.length) break;

    const urlStart = cursor;
    while (cursor < value.length && !/\s/.test(value[cursor])) cursor += 1;
    let url = value.slice(urlStart, cursor);
    let trailingCommas = 0;
    while (url.endsWith(",")) {
      url = url.slice(0, -1);
      trailingCommas += 1;
    }

    let descriptor = "";
    if (!trailingCommas) {
      while (cursor < value.length && /\s/.test(value[cursor])) cursor += 1;
      const descriptorStart = cursor;
      let parentheses = 0;
      while (cursor < value.length) {
        const character = value[cursor];
        if (character === "(") parentheses += 1;
        else if (character === ")") parentheses = Math.max(0, parentheses - 1);
        else if (character === "," && parentheses === 0) break;
        cursor += 1;
      }
      descriptor = value.slice(descriptorStart, cursor).trim();
      if (value[cursor] === ",") cursor += 1;
    }

    const resolved = resolveFeedUrl(url, baseUrl, "src");
    if (resolved) candidates.push(`${resolved}${descriptor ? ` ${descriptor}` : ""}`);
  }

  return candidates.join(", ");
}

function sanitizeFeedAttributes(element: HtmlElement, baseUrl: URL) {
  element.attrs = element.attrs.filter((attribute) => {
    const name = `${attribute.prefix ? `${attribute.prefix}:` : ""}${attribute.name}`.toLowerCase();
    if (name.startsWith("on") || name === "style" || name === "srcdoc") return false;
    if (name === "srcset") {
      attribute.value = rewriteSrcset(attribute.value, baseUrl);
      return Boolean(attribute.value);
    }
    if (!urlAttributes.has(name)) return true;
    const resolved = resolveFeedUrl(attribute.value, baseUrl, name);
    if (resolved === null) return false;
    attribute.value = resolved;
    return true;
  });
}

function sanitizeFeedFragment(fragment: HtmlFragment, baseUrl: URL) {
  const pending: HtmlContainer[] = [fragment];
  while (pending.length) {
    const parent = pending.pop()!;
    parent.childNodes = parent.childNodes.filter((child) => {
      if (isTextNode(child)) return true;
      if (!isElement(child)) return false;
      if (ignoredContentTags.has(child.tagName) || child.tagName === "form") return false;
      sanitizeFeedAttributes(child, baseUrl);
      pending.push(child);
      return true;
    });
  }
}

/**
 * Resolves feed links against the article URL and strips executable markup.
 * CSS URL rewriting is intentionally unsupported: current article content has no
 * inline styles or style blocks, so those styles are omitted rather than parsed
 * with a fragile CSS regular expression.
 */
export function absolutizeFeedHtml(html: string, articleUrl: string) {
  const baseUrl = new URL(articleUrl);
  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new Error("Feed article URL must use HTTP or HTTPS");
  }
  const fragment = parseContentFragment(html);
  sanitizeFeedFragment(fragment, baseUrl);
  return serialize(fragment);
}
