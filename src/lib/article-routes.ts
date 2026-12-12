import { encodePath } from "./url.ts";

export const postOutputPath = (entryId: string) => `generated/posts/${entryId}.html`;

export const writeupOutputPath = (ctfId: string, challengeFile: string) =>
  `generated/writeups/${ctfId}/${challengeFile.replace(/\.md$/i, ".html")}`;

export const postRoute = (entryId: string) => `/${encodePath(postOutputPath(entryId))}`;

export const writeupRoute = (ctfId: string, challengeFile: string) =>
  `/${encodePath(writeupOutputPath(ctfId, challengeFile))}`;
