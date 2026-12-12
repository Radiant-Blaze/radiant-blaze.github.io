import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { projectPost, projectWriteup } from "../src/lib/article-projection.ts";
import { createDigestWindow, generateDigest } from "../src/lib/digest.ts";
import { writeDigestOutput } from "./generate-digest.mjs";

const weekly = createDigestWindow("weekly", "2026-07-20");
assert.equal(weekly.start.toISOString().slice(0, 10), "2026-07-13");
assert.equal(weekly.end.toISOString().slice(0, 10), "2026-07-19");
assert.equal(weekly.endExclusive.toISOString().slice(0, 10), "2026-07-20");

const yearTransition = createDigestWindow("weekly", "2026-01-05");
assert.equal(yearTransition.start.toISOString().slice(0, 10), "2025-12-29");
assert.equal(yearTransition.end.toISOString().slice(0, 10), "2026-01-04");

const monthly = createDigestWindow("monthly", "2026-01-10");
assert.equal(monthly.start.toISOString().slice(0, 10), "2025-12-01");
assert.equal(monthly.end.toISOString().slice(0, 10), "2025-12-31");

const currentMonth = createDigestWindow("monthly", "2025-03-01");
assert.equal(currentMonth.start.toISOString().slice(0, 10), "2025-02-01");
assert.equal(currentMonth.end.toISOString().slice(0, 10), "2025-02-28");
const yearOne = createDigestWindow("monthly", "0001-01-15");
assert.equal(yearOne.start.getUTCFullYear(), 0);
assert.equal(yearOne.start.getUTCMonth(), 11);
assert.equal(yearOne.end.getUTCFullYear(), 0);
assert.equal(yearOne.end.getUTCDate(), 31);
const yearNinetyNine = createDigestWindow("monthly", "0099-01-15");
assert.equal(yearNinetyNine.start.getUTCFullYear(), 98);
assert.equal(yearNinetyNine.start.getUTCMonth(), 11);
const yearZero = createDigestWindow("monthly", "0000-03-15");
assert.equal(yearZero.start.toISOString().slice(0, 10), "0000-02-01");
assert.throws(() => createDigestWindow("weekly", "2026-02-30"), /valid calendar date/);

const blog = projectPost({
  id: "sample/blog",
  data: {
    title: "Weekly Post",
    description: "A useful summary.",
    date: "2026-07-13",
    category: "Linux",
  },
  authorFallback: "Radiant Blaze",
});
const recentBlog = projectPost({
  id: "sample/recent-blog",
  data: { title: "Weekly Newer Post", date: "2026-07-18" },
  authorFallback: "Radiant Blaze",
});
const writeup = projectWriteup({
  ctfId: "event",
  challengeFile: "challenge.md",
  data: { title: "Weekly Challenge", description: "A challenge summary." },
  event: { title: "Event", date: "2026-07-19" },
  authorFallback: "Radiant Blaze",
});
const outside = projectPost({
  id: "sample/outside",
  data: { title: "Outside", date: "2026-07-20" },
  authorFallback: "Radiant Blaze",
});
const beforePeriod = projectPost({
  id: "sample/before-period",
  data: { title: "Before Period", date: "2026-07-12" },
  authorFallback: "Radiant Blaze",
});
assert.equal(writeup.date.toISOString().slice(0, 10), "2026-07-19");

const digest = generateDigest(
  [outside, writeup, blog, recentBlog, beforePeriod],
  "weekly",
  "2026-07-20",
);
assert.match(digest, /2026-07-13 to 2026-07-19 \(UTC\)/);
assert.ok(digest.indexOf("Weekly Newer Post") < digest.indexOf("Weekly Post"));
assert.ok(digest.indexOf("Weekly Post") < digest.indexOf("Weekly Challenge"));
assert.match(digest, /## Blog posts/);
assert.match(digest, /## CTF writeups/);
assert.doesNotMatch(digest, /Outside/);
assert.doesNotMatch(digest, /Before Period/);
assert.equal(
  digest,
  generateDigest([blog, beforePeriod, outside, recentBlog, writeup], "weekly", "2026-07-20"),
);
const monthlyDigest = generateDigest([blog, writeup], "monthly", "2026-08-01");
assert.match(monthlyDigest, /2026-07-01 to 2026-07-31 \(UTC\)/);
assert.match(monthlyDigest, /Weekly Post|Weekly Challenge/);
assert.equal(monthlyDigest, generateDigest([writeup, blog], "monthly", "2026-08-01"));

const empty = generateDigest([], "monthly", "2026-01-01");
assert.match(empty, /No Blog posts in this period/);
assert.match(empty, /No CTF writeups in this period/);
assert.match(empty, /No new content was published in this period/);

const temporaryDirectory = await mkdtemp(path.join(os.tmpdir(), "radiant-blaze-digest-"));
try {
  const digestDirectory = path.join(temporaryDirectory, "digests");
  await mkdir(digestDirectory);
  const existing = path.join(digestDirectory, "existing.md");
  const created = path.join(digestDirectory, "new.md");
  await writeDigestOutput(created, "new digest", false, temporaryDirectory);
  assert.equal(await readFile(created, "utf8"), "new digest");
  await writeFile(existing, "keep this", "utf8");
  await assert.rejects(
    writeDigestOutput(existing, "replace", false, temporaryDirectory),
    /already exists/,
  );
  assert.equal(await readFile(existing, "utf8"), "keep this");
  await writeDigestOutput(existing, "replace", true, temporaryDirectory);
  assert.equal(await readFile(existing, "utf8"), "replace");
  assert.equal((await readdir(digestDirectory)).some((name) => name.endsWith(".tmp")), false);
  await assert.rejects(
    writeDigestOutput("content/posts/should-not-overwrite.md", "bad", true, temporaryDirectory),
    /directly under digests/,
  );
  await assert.rejects(
    writeDigestOutput("../escaped.md", "bad", true, temporaryDirectory),
    /directly under digests/,
  );
  await assert.rejects(
    writeDigestOutput(path.join(temporaryDirectory, "outside.md"), "bad", true, temporaryDirectory),
    /directly under digests/,
  );
  await writeFile(path.join(temporaryDirectory, "package.json"), "keep this", "utf8");
  await assert.rejects(
    writeDigestOutput("package.json", "bad", true, temporaryDirectory),
    /directly under digests/,
  );
  assert.equal(await readFile(path.join(temporaryDirectory, "package.json"), "utf8"), "keep this");
  await assert.rejects(
    writeDigestOutput("digests/nested/output.md", "bad", true, temporaryDirectory),
    /directly under digests/,
  );
  await assert.rejects(
    writeDigestOutput("digests/output.json", "bad", true, temporaryDirectory),
    /\.md file/,
  );
  const directoryDestination = path.join(digestDirectory, "directory.md");
  await mkdir(directoryDestination);
  await assert.rejects(
    writeDigestOutput("digests/directory.md", "bad", true, temporaryDirectory),
    /regular file/,
  );

  await assert.rejects(
    writeDigestOutput("digests/failure.md", null, true, temporaryDirectory),
  );
  assert.equal(
    (await readdir(digestDirectory)).some((name) => name.startsWith(".failure.md.") && name.endsWith(".tmp")),
    false,
  );

  const protectedDirectory = path.join(temporaryDirectory, "content");
  await mkdir(protectedDirectory);
  const safeDirectory = path.join(temporaryDirectory, "safe-directory");
  await mkdir(safeDirectory);
  const safeTarget = path.join(safeDirectory, "target.md");
  await writeFile(safeTarget, "outside digest directory", "utf8");
  const protectedAliasRoot = path.join(temporaryDirectory, "protected-alias-root");
  await mkdir(protectedAliasRoot);
  let protectedLinkCreated = false;
  let destinationLinkCreated = false;
  try {
    await symlink(protectedDirectory, path.join(protectedAliasRoot, "digests"), "junction");
    protectedLinkCreated = true;
  } catch (error) {
    if (!["EPERM", "EACCES", "ENOTSUP", "EINVAL"].includes(error?.code)) throw error;
    console.log(
      `Protected-directory symlink test skipped: creation is not permitted (${error.code}: ${error.message}).`,
    );
  }
  try {
    await symlink(safeTarget, path.join(digestDirectory, "linked.md"), "file");
    destinationLinkCreated = true;
  } catch (error) {
    if (!["EPERM", "EACCES", "ENOTSUP", "EINVAL"].includes(error?.code)) throw error;
    console.log(
      `Output-file symlink test skipped: creation is not permitted (${error.code}: ${error.message}).`,
    );
  }
  if (protectedLinkCreated) {
    await assert.rejects(
      writeDigestOutput("digests/blocked.md", "bad", true, protectedAliasRoot),
      /real directory/,
    );
    console.log("Protected-directory junction rejection passed.");
  }
  if (destinationLinkCreated) {
    await assert.rejects(
      writeDigestOutput("digests/linked.md", "bad", true, temporaryDirectory),
      /symbolic link/,
    );
    console.log("Symlinked output-file rejection passed.");
  }
} finally {
  await rm(temporaryDirectory, { recursive: true, force: true });
}

console.log("Digest boundaries, filtering, fallback dates, determinism, empty periods, and output safety passed.");
