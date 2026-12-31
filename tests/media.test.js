import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { planFrames } from "../extension/encoding.js";

const { parse, filename } = runInNewContext(readFileSync("extension/media.js", "utf8") + "\nXGifMedia", { URL });

test("thumbnail forms point to the right MP4", () => {
  for (const suffix of [".jpg", ".png:large", "?format=jpg&name=900x900", ".jpg?name=small"]) {
    const thumb = "https://pbs.twimg.com/tweet_video_thumb/hEyA-_3" + suffix;
    assert.equal(parse(thumb).url, "https://video.twimg.com/tweet_video/hEyA-_3.mp4");
    assert.equal(parse(thumb).preview, thumb);
  }
});

test("direct media retains its query and native GIFs are recognized", () => {
  const mp4 = "https://video.twimg.com/tweet_video/A_b-C.mp4?tag=17";
  assert.equal(parse(mp4).url, mp4);
  assert.equal(parse(mp4).id, "A_b-C");
  assert.equal(parse("https://pbs.twimg.com/media/q1?format=gif&name=orig").kind, "gif");
  assert.equal(parse("https://pbs.twimg.com/media/image.gif").kind, "gif");
});

test("ordinary videos, still images, unknown origins and malformed URLs are ignored", () => {
  for (const value of [
    "", null, "file:///tweet_video/1.mp4", "blob:https://x.com/hi",
    "https://video.twimg.com/ext_tw_video/123.mp4",
    "https://pbs.twimg.com/amplify_video_thumb/123.jpg",
    "https://pbs.twimg.com/media/test.png?format=gif",
    "https://pbs.twimg.com/profile_images/hi.gif",
    "https://video.twimg.com.fake.example/tweet_video/test.mp4",
    "https://elsewhere.test@video.twimg.com/tweet_video/test.mp4",
    "https://video.twimg.com:8080/tweet_video/test.mp4",
    "https://video.twimg.com/tweet_video/foo%2Fbar.mp4",
    "http://pbs.twimg.com/tweet_video_thumb/unsafe.jpg",
    "https://x.com/?next=https://video.twimg.com/tweet_video/test.mp4"
  ]) assert.equal(parse(value), null, value);
});

test("filenames contain only valid post identifiers", () => {
  assert.equal(filename("a-B1", "example", "123456"), "X_example_123456_a-B1.gif");
  assert.equal(filename("a-B1", "../../name", "bad/id"), "X_a-B1.gif");
  assert.equal(filename("a-B1"), "X_a-B1.gif");
});

test("scaling respects aspect, size caps and the total pixel budget", () => {
  for (const compact of [false, true]) {
    const { width, height, frames } = planFrames(1080, 1920, 27, compact);
    assert.equal(height, compact ? 420 : 720);
    assert.equal(width, Math.round(height * 9 / 16));
    assert.ok(width * height * frames.length <= (compact ? 24e6 : 64e6));
    assert.equal(frames.reduce((n, f) => n + f.delay, 0), 27000);
  }
  assert.equal(planFrames(280, 120, 1, false).width, 280);
});

test("timing is preserved at GIF precision and never seeks past the end", () => {
  for (const duration of [0.3, 1, 2.464, 5.23, 100]) {
    const { frames } = planFrames(320, 240, duration, true);
    assert.equal(frames.reduce((n, f) => n + f.delay, 0), Math.round(duration * 100) * 10);
    assert.ok(frames.every(f => f.time < duration && f.time >= 0 && f.delay >= 20 && f.delay % 10 === 0));
  }
  assert.throws(() => planFrames(0, 100, 1, true));
  assert.throws(() => planFrames(1024, 1024, Infinity, false));
  assert.throws(() => planFrames(1024, 1024, 121, false));
});
