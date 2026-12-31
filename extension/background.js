importScripts("media.js");

const offscreenUrl = chrome.runtime.getURL("offscreen.html");
let queue = Promise.resolve();
let queued = 0;

function notify(tabId, id, step) {
  // The user may have closed the post while the file was being converted.
  chrome.tabs.sendMessage(tabId, { type: "progress", id, step }).catch(() => {});
}

function waitForDownload(id) {
  return new Promise((resolve, reject) => {
    function changed(delta) {
      if (delta.id !== id || !delta.state) return;
      const state = delta.state.current;
      if (state !== "complete" && state !== "interrupted") return;
      chrome.downloads.onChanged.removeListener(changed);
      if (state === "complete") resolve();
      else reject(new Error("interrupted"));
    }
    chrome.downloads.onChanged.addListener(changed);
    // A small local blob can finish before onChanged is registered.
    chrome.downloads.search({ id }).then(([item]) => {
      changed({ id, state: { current: item?.state || "interrupted" } });
    }).catch(() => changed({ id, state: { current: "interrupted" } }));
  });
}

async function save(tabId, media, filename, compact) {
  notify(tabId, media.id, "loading");
  const contexts = await chrome.runtime.getContexts({ contextTypes: ["OFFSCREEN_DOCUMENT"] });
  if (!contexts.length) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["BLOBS"],
      justification: "Decode media from X locally and create a GIF for download."
    });
  }

  try {
    const result = await chrome.runtime.sendMessage({ type: "encode", tabId, media, compact });
    if (result?.error) throw new Error(result.error);
    if (!result?.url?.startsWith("blob:" + chrome.runtime.getURL(""))) {
      throw new Error("conversionFailed");
    }

    notify(tabId, media.id, "downloading");
    const downloadId = await chrome.downloads.download({
      url: result.url, filename, conflictAction: "uniquify"
    }).catch(() => { throw new Error("blocked"); });
    await waitForDownload(downloadId);
  } finally {
    // Closing the document also releases its blob URL and all encoder memory.
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return;
  if (message.type === "encodedProgress" && sender.url === offscreenUrl) {
    notify(message.tabId, message.id, message.percent);
    return;
  }
  if (message.type !== "save" || !sender.tab || sender.frameId !== 0) return;

  const media = XGifMedia.parse(message.url);
  if (!media || media.kind === "poster" || media.id !== message.id) {
    respond({ error: "invalidUrl" });
    return;
  }
  if (queued >= 8) {
    respond({ error: "queueFull" });
    return;
  }

  const filename = XGifMedia.filename(media.id, message.author, message.status);
  const tabId = sender.tab.id;
  const settings = chrome.storage.local.get("compact");
  // One encoder at a time keeps memory bounded even if several tabs submit GIFs.
  queued++;
  queue = queue.then(async () => {
    try {
      await save(tabId, media, filename, (await settings).compact === true);
      respond({ ok: true });
    } catch (error) {
      respond({ error: error.message });
    } finally {
      queued--;
    }
  });
  return true;
});
