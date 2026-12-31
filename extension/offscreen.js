import { encodeGif } from "./encoding.js";

async function readMedia(media) {
  const limit = 32 * 1024 * 1024;
  let response;
  let blob;
  try {
    response = await fetch(media.url, {
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.timeout(25000)
    });
    if (response.ok && Number(response.headers.get("Content-Length")) <= limit) {
      blob = await response.blob();
    }
  } catch (error) {
    if (error.name === "TimeoutError") throw new Error("timedOut");
    throw new Error("offline");
  }
  if (!response.ok) throw new Error("http_" + response.status);
  if (!blob || blob.size > limit) throw new Error("tooLarge");
  if (!blob.size) throw new Error("emptyFile");
  return blob;
}

async function convert({ tabId, media, compact }) {
  const source = await readMedia(media);
  let output;
  if (media.kind === "gif") {
    const header = await source.slice(0, 6).text();
    if (!["GIF87a", "GIF89a"].includes(header)) throw new Error("invalidGif");
    output = source.slice(0, source.size, "image/gif");
  } else {
    let last = -Infinity;
    output = await encodeGif(source, compact, percent => {
      if (performance.now() - last < 200 && percent < 99) return;
      last = performance.now();
      chrome.runtime.sendMessage({
        type: "encodedProgress", tabId, id: media.id, percent
      }).catch(() => {});
    });
  }
  return URL.createObjectURL(output);
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message.type !== "encode" || sender.id !== chrome.runtime.id || sender.tab) return;
  convert(message).then(url => respond({ url }), error => respond({ error: error.message }));
  return true;
});
