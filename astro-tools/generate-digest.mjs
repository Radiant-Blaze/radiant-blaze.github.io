import { lstat, mkdir, open, readFile, realpath, rename, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { extractFrontmatter } from "../src/lib/markdown-converter/frontmatter.ts";
import { projectPost, projectWriteup, sortArticles } from "../src/lib/article-projection.ts";
import { readArticleIndex } from "../src/lib/article-index.ts";
import { generateDigest } from "../src/lib/digest.ts";
import { SITE_NAME } from "../src/lib/site-constants.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const USAGE = "Usage: npm run digest -- --period weekly|monthly [--reference-date YYYY-MM-DD] [--output path.md] [--force]";

function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--force") {
      options.force = true;
      continue;
    }
    if (argument !== "--period" && argument !== "--reference-date" && argument !== "--output") {
      throw new Error(`Unknown option: ${argument}\n${USAGE}`);
    }
    const value = args[index + 1];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for ${argument}\n${USAGE}`);
    if (argument === "--period") options.period = value;
    if (argument === "--reference-date") options.referenceDate = value;
    if (argument === "--output") options.output = value;
    index += 1;
  }
  if (options.period !== "weekly" && options.period !== "monthly") {
    throw new Error(`Select --period weekly or monthly.\n${USAGE}`);
  }
  return options;
}

async function parseMarkdown(file) {
  const source = await readFile(file, "utf8");
  return extractFrontmatter(source);
}

export async function loadIndexedArticles(root = ROOT) {
  const index = await readArticleIndex(root);
  const authorFallback = SITE_NAME;
  const articles = [];

  for (const file of index.posts) {
    const sourcePath = path.join(root, "content/posts", file);
    const parsed = await parseMarkdown(sourcePath);
    articles.push(projectPost({
      id: file.replace(/\.md$/i, ""),
      data: parsed.data,
      body: parsed.body,
      authorFallback,
    }));
  }

  for (const ctfId of index.ctfs) {
    const event = JSON.parse(
      await readFile(path.join(root, "content/ctfs", ctfId, "ctf.json"), "utf8"),
    );
    for (const challengeFile of event.challenges) {
      const sourcePath = path.join(root, "content/ctfs", ctfId, challengeFile);
      const parsed = await parseMarkdown(sourcePath);
      articles.push(projectWriteup({
        ctfId,
        challengeFile,
        data: parsed.data,
        event,
        body: parsed.body,
        authorFallback,
      }));
    }
  }

  return sortArticles(articles);
}

async function assertDigestDirectory(directory) {
  const info = await lstat(directory);
  if (info.isSymbolicLink() || !info.isDirectory()) {
    throw new Error(`Digest output directory must be a real directory: ${directory}`);
  }
  if (await realpath(directory) !== directory) {
    throw new Error(`Digest output directory cannot resolve through a symbolic link: ${directory}`);
  }
}

export async function writeDigestOutput(outputPath, content, force = false, root = ROOT) {
  const lexicalRoot = path.resolve(root);
  const requestedPath = path.resolve(lexicalRoot, outputPath);
  if (
    path.dirname(requestedPath) !== path.join(lexicalRoot, "digests") ||
    path.extname(requestedPath).toLowerCase() !== ".md"
  ) {
    throw new Error("Digest output must be a .md file directly under digests/.");
  }

  const realRoot = await realpath(root);
  const outputDirectory = path.join(realRoot, "digests");
  await mkdir(outputDirectory, { recursive: true });
  await assertDigestDirectory(outputDirectory);
  const absolutePath = path.join(outputDirectory, path.basename(requestedPath));

  try {
    await assertDigestDirectory(outputDirectory);
    const existing = await lstat(absolutePath);
    if (existing.isSymbolicLink()) {
      throw new Error(`Digest output cannot replace a symbolic link: ${absolutePath}`);
    }
    if (!existing.isFile()) {
      throw new Error(`Digest output must be a regular file: ${absolutePath}`);
    }
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }

  if (force) {
    const temporaryPath = path.join(
      path.dirname(absolutePath),
      `.${path.basename(absolutePath)}.${process.pid}.${randomUUID()}.tmp`,
    );
    let handle;
    let temporaryCreated = false;
    try {
      await assertDigestDirectory(outputDirectory);
      handle = await open(temporaryPath, "wx");
      temporaryCreated = true;
      await handle.writeFile(content, "utf8");
      await handle.close();
      handle = undefined;
      await assertDigestDirectory(outputDirectory);
      await rename(temporaryPath, absolutePath);
    } catch (error) {
      if (handle) await handle.close();
      if (temporaryCreated) {
        try {
          await unlink(temporaryPath);
        } catch (cleanupError) {
          if (cleanupError?.code !== "ENOENT") throw cleanupError;
        }
      }
      throw error;
    }
    return absolutePath;
  }
  let handle;
  try {
    await assertDigestDirectory(outputDirectory);
    handle = await open(absolutePath, "wx");
  } catch (error) {
    if (error?.code === "EEXIST") {
      throw new Error(`Output file already exists: ${absolutePath}. Use --force to replace it.`);
    }
    throw error;
  }
  try {
    await handle.writeFile(content, "utf8");
  } finally {
    await handle.close();
  }
  return absolutePath;
}

async function main(args) {
  const options = parseArgs(args);
  const articles = await loadIndexedArticles();
  const digest = generateDigest(articles, options.period, options.referenceDate);
  if (!options.output) {
    process.stdout.write(digest);
    return;
  }
  const output = await writeDigestOutput(options.output, digest, options.force);
  console.log(`Digest written to ${output}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
