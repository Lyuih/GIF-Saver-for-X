import { GIFEncoder, quantize, applyPalette } from "./vendor/gifenc.js";

export function planFrames(width, height, seconds, compact) {
  if (![width, height, seconds].every(n => Number.isFinite(n) && n > 0)) {
    throw new Error("invalidVideo");
  }
  if (seconds > 120) throw new Error("tooLong");
  const scale = Math.min(1, (compact ? 420 : 720) / Math.max(width, height));
  width = Math.max(1, Math.round(width * scale));
  height = Math.max(1, Math.round(height * scale));

  // Limit work for long clips without truncating the end of the animation.
  const pixels = compact ? 24_000_000 : 64_000_000;
  const count = Math.max(2, Math.min(600, Math.floor(pixels / (width * height)),
    Math.round(seconds * (compact ? 12 : 20))));
  // GIF stores delays in centiseconds. Round absolute times to avoid accumulating drift.
  const ticks = Math.max(count * 2, Math.round(seconds * 100));
  const frames = Array.from({ length: count }, (_, i) => ({
    time: (i + 0.5) * seconds / count,
    delay: 10 * (Math.round((i + 1) * ticks / count) - Math.round(i * ticks / count))
  }));
  return { width, height, frames };
}

function waitFor(video, event, start) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(new Error("decodeTimeout")), 15000);
    const ready = () => finish();
    const failed = () => finish(new Error("decodeFailed"));
    function finish(error) {
      clearTimeout(timer);
      video.removeEventListener(event, ready);
      video.removeEventListener("error", failed);
      if (error) reject(error);
      else resolve();
    }
    video.addEventListener(event, ready);
    video.addEventListener("error", failed);
    start();
  });
}

function samePixels(a, b) {
  if (!a) return false;
  const previous = new Uint32Array(a.buffer);
  const current = new Uint32Array(b.buffer);
  for (let i = 0; i < current.length; i++) {
    if (previous[i] !== current[i]) return false;
  }
  return true;
}

export async function encodeGif(source, compact, progress) {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  const url = URL.createObjectURL(source);
  try {
    await waitFor(video, "loadeddata", () => { video.src = url; });
    const { width, height, frames } = planFrames(video.videoWidth, video.videoHeight, video.duration, compact);
    const canvas = new OffscreenCanvas(width, height);
    const ctx = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    const gif = GIFEncoder();
    let pending;
    let duration = 0;
    function flush() {
      const palette = quantize(pending, 256, { format: "rgb444" });
      const indices = applyPalette(pending, palette, "rgb444");
      gif.writeFrame(indices, width, height, { palette, delay: duration, repeat: 0 });
    }

    for (const [index, frame] of frames.entries()) {
      await waitFor(video, "seeked", () => { video.currentTime = frame.time; });
      ctx.drawImage(video, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height).data;
      // X often encodes a low frame rate. Merge identical samples and preserve their delay.
      if (!samePixels(pending, pixels)) {
        if (pending) flush();
        pending = pixels;
        duration = 0;
      }
      duration += frame.delay;
      progress(Math.round((index + 1) / frames.length * 99));
    }
    flush();
    gif.finish();
    return new Blob([gif.bytesView()], { type: "image/gif" });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
