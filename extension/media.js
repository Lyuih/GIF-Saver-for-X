// Shared by the isolated content script and extension service worker.
// The service worker validates the URL again before any privileged fetch.
const XGifMedia = (() => {
  function parse(value) {
    if (!value) return null;
    let url;
    try {
      url = new URL(value);
    } catch {
      return null;
    }
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    url.hash = "";

    if (url.hostname === "video.twimg.com") {
      const match = url.pathname.match(/^\/tweet_video\/([\w-]{1,128})\.mp4$/i);
      return match && { id: match[1], url: url.href, kind: "video" };
    }
    if (url.hostname !== "pbs.twimg.com") return null;

    // X often exposes a blob: player or a lazy thumbnail before it exposes the MP4.
    const poster = url.pathname.match(/^\/tweet_video_thumb\/([\w-]{1,128})(?:\.(?:jpe?g|png|webp|avif))?(?::[\w-]+)?$/i);
    if (poster) {
      const id = poster[1];
      return { id, url: "https://video.twimg.com/tweet_video/" + id + ".mp4", kind: "poster", preview: url.href };
    }
    const image = url.pathname.match(/^\/media\/([\w-]{1,128})(\.gif)?$/i);
    if (image && (image[2] || url.searchParams.get("format")?.toLowerCase() === "gif")) {
      return { id: image[1], url: url.href, kind: "gif", preview: url.href };
    }
    return null;
  }

  function filename(id, author, status) {
    const parts = ["X"];
    if (/^[a-z0-9_]{1,15}$/i.test(author || "")) parts.push(author);
    if (/^\d{1,22}$/.test(status || "")) parts.push(status);
    parts.push(id);
    return parts.join("_") + ".gif";
  }

  return { parse, filename };
})();
