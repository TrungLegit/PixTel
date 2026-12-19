#!/usr/bin/env node
/**
 * Copies already-tracked HD MP4 showcase videos & poster PNGs into dist/showcase/
 * during GitHub Pages / Cloudflare Pages builds so videos stream directly in-browser
 * with HTTP Range (206) support without duplicating binary blobs in Git.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const DIST = path.join(ROOT, "dist");
const VIDEOS_OUT = path.join(DIST, "showcase", "videos");
const POSTERS_OUT = path.join(DIST, "showcase", "posters");

const VIDEOS = [
  ["docs/media/gameplay-demo.mp4", "gameplay-demo.mp4"],
  ["docs/media/intro-cinematic.mp4", "intro-cinematic.mp4"],
  ["marketing/videos/pixtel-trailer-youtube-16x9.mp4", "pixtel-trailer-youtube-16x9.mp4"],
  ["marketing/videos/pixtel-short-coop-puzzles-9x16.mp4", "pixtel-short-coop-puzzles-9x16.mp4"],
  ["marketing/videos/pixtel-short-community-vibe-9x16.mp4", "pixtel-short-community-vibe-9x16.mp4"],
];

const POSTERS = [
  ["marketing/assets/youtube-thumbnail-1280x720.png", "gameplay-demo.png"],
  ["docs/media/intro-boss-clash.png", "intro-cinematic.png"],
  ["docs/media/coop-boss-raid.png", "trailer-16x9.png"],
  ["docs/media/coop-puzzles.png", "short-puzzles.png"],
  ["docs/media/community-town.png", "short-community.png"],
];

fs.mkdirSync(VIDEOS_OUT, { recursive: true });
fs.mkdirSync(POSTERS_OUT, { recursive: true });

let totalBytes = 0;

for (const [srcRel, dstName] of VIDEOS) {
  const src = path.join(ROOT, srcRel);
  const dst = path.join(VIDEOS_OUT, dstName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing showcase video source: ${srcRel}`);
  }
  fs.copyFileSync(src, dst);
  const size = fs.statSync(dst).size;
  totalBytes += size;
  console.log(`[showcase] video  ${dstName} (${(size / 1048576).toFixed(2)} MB)`);
}

for (const [srcRel, dstName] of POSTERS) {
  const src = path.join(ROOT, srcRel);
  const dst = path.join(POSTERS_OUT, dstName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing showcase poster source: ${srcRel}`);
  }
  fs.copyFileSync(src, dst);
  const size = fs.statSync(dst).size;
  totalBytes += size;
  console.log(`[showcase] poster ${dstName} (${(size / 1024).toFixed(0)} KB)`);
}

console.log(
  `[showcase] Ready -> dist/showcase/ (${VIDEOS.length} videos, ${POSTERS.length} posters, ${(totalBytes / 1048576).toFixed(2)} MB total)`
);
