import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { it } from "node:test";
import { featuredReels } from "../src/lib/reels";

it("featuredReels entries point to existing local video and poster assets", () => {
  assert.ok(featuredReels.length >= 4);
  for (const reel of featuredReels) {
    assert.ok(reel.title.length > 0);
    assert.ok(reel.tag.length > 0);
    assert.match(reel.instagramUrl, /^https:\/\/www\.instagram\.com\/reel\//);
    const videoFile = join(process.cwd(), "public", reel.videoSrc.replace(/^\//, ""));
    const posterFile = join(process.cwd(), "public", reel.posterSrc.replace(/^\//, ""));
    assert.equal(existsSync(videoFile), true, `Missing video file: ${videoFile}`);
    assert.equal(existsSync(posterFile), true, `Missing poster file: ${posterFile}`);
  }
});
