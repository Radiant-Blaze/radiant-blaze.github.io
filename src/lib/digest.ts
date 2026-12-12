import {
  filterArticles,
  sortArticles,
  type ArticleProjection,
  type ArticleKind,
} from "./article-projection.ts";

export type DigestPeriod = "weekly" | "monthly";

export type DigestWindow = {
  period: DigestPeriod;
  start: Date;
  endExclusive: Date;
  end: Date;
};

const utcDate = (year: number, month: number, day: number) => {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month, day);
  return date;
};

function parseReferenceDate(value: Date | string) {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error("Reference date must be a valid date");
    return utcDate(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("Reference date must use YYYY-MM-DD");
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new Error("Reference date must be a valid calendar date");
  }
  return parsed;
}

export function createDigestWindow(
  period: DigestPeriod,
  referenceDate: Date | string = new Date(),
): DigestWindow {
  const reference = parseReferenceDate(referenceDate);
  let start: Date;
  let endExclusive: Date;

  if (period === "weekly") {
    const daysSinceMonday = (reference.getUTCDay() + 6) % 7;
    const currentMonday = utcDate(
      reference.getUTCFullYear(),
      reference.getUTCMonth(),
      reference.getUTCDate() - daysSinceMonday,
    ).getTime();
    endExclusive = new Date(currentMonday);
    start = new Date(currentMonday - 7 * 24 * 60 * 60 * 1000);
  } else if (period === "monthly") {
    endExclusive = utcDate(reference.getUTCFullYear(), reference.getUTCMonth(), 1);
    start = utcDate(reference.getUTCFullYear(), reference.getUTCMonth() - 1, 1);
  } else {
    throw new Error(`Unsupported digest period: ${String(period)}`);
  }

  return {
    period,
    start,
    endExclusive,
    end: new Date(endExclusive.getTime() - 24 * 60 * 60 * 1000),
  };
}

const dateOnly = (value: Date) => {
  const year = value.getUTCFullYear();
  const yearText = year >= 0 && year <= 9999
    ? String(year).padStart(4, "0")
    : `${year < 0 ? "-" : "+"}${String(Math.abs(year)).padStart(6, "0")}`;
  const month = String(value.getUTCMonth() + 1).padStart(2, "0");
  const day = String(value.getUTCDate()).padStart(2, "0");
  return `${yearText}-${month}-${day}`;
};
const escapeMarkdown = (value: string) =>
  value.replace(/([\\`*_{}\[\]()#+.!|>])/g, "\\$1");

function renderSection(
  articles: ArticleProjection[],
  kind: ArticleKind,
  label: string,
) {
  const matching = articles.filter((article) => article.kind === kind);
  if (!matching.length) return `## ${label}\n\n_No ${label} in this period._`;
  const rows = matching.map(
    (article) =>
      `- [${escapeMarkdown(article.title)}](<${article.url}>) — ${dateOnly(article.date)} — ${escapeMarkdown(article.description)}`,
  );
  return `## ${label}\n\n${rows.join("\n")}`;
}

export function generateDigest(
  articles: ArticleProjection[],
  period: DigestPeriod,
  referenceDate: Date | string = new Date(),
) {
  const window = createDigestWindow(period, referenceDate);
  const inPeriod = sortArticles(
    filterArticles(
      articles.filter(
        (article) =>
          article.date >= window.start && article.date < window.endExclusive,
      ),
      "all",
    ),
  );
  const title = period === "weekly" ? "Weekly" : "Monthly";
  const sections = [
    renderSection(inPeriod, "blog", "Blog posts"),
    renderSection(inPeriod, "ctf", "CTF writeups"),
  ];
  if (!inPeriod.length) sections.push("_No new content was published in this period._");
  return `# Radiant Blaze ${title} Digest\n\n**Period:** ${dateOnly(window.start)} to ${dateOnly(window.end)} (UTC)\n\n${sections.join("\n\n")}\n`;
}
