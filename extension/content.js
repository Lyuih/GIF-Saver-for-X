(() => {
  const candidates = [
    "video", 'img[src*="/tweet_video_thumb/"]',
    'img[srcset*="/tweet_video_thumb/"]', '[style*="/tweet_video_thumb/"]',
    'img[src*="/media/"][src*="gif" i]'
  ].join(",");
  const buttons = new Map();
  const states = new Map();
  const panels = new Set();
  const backgroundPosters = new WeakSet();
  let scheduled = false;
  let copy = XGifI18n.get();

  function setLanguage(language) {
    const next = XGifI18n.get(language);
    if (next === copy) return;
    copy = next;
    for (const entry of buttons.values()) paint(entry);
  }

  function identify(element) {
    if (element.tagName === "VIDEO") {
      const poster = XGifMedia.parse(element.poster);
      const sources = [element.src, ...Array.from(element.querySelectorAll("source"), source => source.src)];
      const direct = sources.map(XGifMedia.parse).find(Boolean);
      // When a post is recycled, currentSrc may still refer to the old video.
      if (!direct) return poster || (!sources.some(Boolean) ? XGifMedia.parse(element.currentSrc) : null);
      if (poster?.id === direct.id) direct.preview = poster.preview;
      return direct;
    }
    if (element.tagName === "IMG") {
      return XGifMedia.parse(element.src) || XGifMedia.parse(element.currentSrc);
    }
    const background = element.style.backgroundImage.match(/url\(["']?([^"')]+)/)?.[1];
    if (background) backgroundPosters.add(element);
    return XGifMedia.parse(background);
  }

  function getPost(container) {
    const post = container.closest('article, [data-testid="tweet"], [role="article"]');
    const link = post?.querySelector("time")?.closest("a[href]") ||
      post?.querySelector('a[href*="/status/"]') || container.closest('a[href*="/status/"]');
    const path = link?.pathname || (post ? "" : location.pathname);
    const match = path.match(/^\/([\w]{1,15})\/status\/(\d+)/);
    return { author: match?.[1], status: match?.[2] };
  }

  function collect() {
    const found = new Map();
    for (const element of document.querySelectorAll(candidates)) {
      const media = identify(element);
      if (!media) continue;
      const parent = element.matches("video,img") ? element.parentElement : element;
      const container = parent.closest('[data-testid="videoComponent"]') ||
        parent.closest('[data-testid="videoPlayer"], [data-testid="tweetPhoto"], [data-testid="videoPlayerContainer"]') ||
        parent;
      if (!container || container === document.body) continue;
      const previous = found.get(container);
      if (previous?.kind === "video") {
        if (previous.id === media.id) previous.preview ||= media.preview;
        continue;
      }
      if (previous?.id === media.id) media.preview ||= previous.preview;
      found.set(container, { ...media, ...getPost(container) });
    }
    return found;
  }

  function publish() {
    if (!panels.size) return;
    const items = new Map();
    for (const { media, button } of buttons.values()) {
      if (!button.getClientRects().length) continue;
      const { id, preview, author, kind } = media;
      items.set(id, { id, preview, author, direct: kind === "gif", ...states.get(id) });
    }
    for (const panel of panels) panel.postMessage([...items.values()]);
  }

  function paint({ button, media }) {
    const state = states.get(media.id);
    const phase = state?.phase || "idle";
    const text = XGifI18n.status(copy, state);
    if (button.lang === copy.lang && button.dataset.state === phase && button.lastChild.textContent === text) return;
    button.lang = copy.lang;
    button.dataset.state = phase;
    button.disabled = phase === "working" || phase === "success";
    button.title = phase === "error" ? text + " · " + copy.retryHint : copy.saveHint;
    button.lastChild.textContent = text;
  }

  function change(id, state) {
    if (state) states.set(id, state);
    else states.delete(id);
    for (const entry of buttons.values()) {
      if (entry.media.id === id) paint(entry);
    }
    publish();
  }

  async function start(media) {
    const { id, url, author, status } = media;
    if (states.get(id)?.phase === "working") return;
    change(id, { phase: "working", step: "queued" });
    let done;
    try {
      const result = await chrome.runtime.sendMessage({ type: "save", id, url, author, status });
      done = result?.ok ? { phase: "success" } : { phase: "error", error: result?.error || "failed" };
    } catch {
      done = { phase: "error", error: "refresh" };
    }
    change(id, done);
    setTimeout(() => {
      if (states.get(id) === done) change(id, null);
    }, done.error ? 6500 : 2800);
  }

  function mount(container, media) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "xgs-save";
    button.dir = "ltr";
    button.setAttribute("aria-live", "polite");
    const svgNS = "http://www.w3.org/2000/svg";
    const icon = document.createElementNS(svgNS, "svg");
    icon.setAttribute("viewBox", "0 0 24 24");
    icon.setAttribute("aria-hidden", "true");
    for (const path of [
      "M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3",
      "M20 6 9 17l-5-5",
      "M21 12a9 9 0 1 1-9-9",
      "M12 5v9m0 4v.2"
    ]) {
      const node = document.createElementNS(svgNS, "path");
      node.setAttribute("d", path);
      icon.append(node);
    }
    button.append(icon, document.createElement("span"));
    const entry = { button, media };
    for (const type of ["pointerdown", "mousedown", "keydown", "keyup", "dblclick"]) {
      button.addEventListener(type, event => event.stopPropagation());
    }
    button.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (event.isTrusted) start(entry.media);
    });

    if (getComputedStyle(container).position === "static") container.setAttribute("data-xgs-anchor", "");
    container.append(button);
    buttons.set(container, entry);
    return entry;
  }

  function scan() {
    scheduled = false;
    const found = collect();
    for (const [container, { button }] of buttons) {
      if (found.has(container) && button.parentElement === container) continue;
      button.remove();
      container.removeAttribute("data-xgs-anchor");
      buttons.delete(container);
    }
    for (const [container, media] of found) {
      const entry = buttons.get(container) || mount(container, media);
      entry.media = media;
      paint(entry);
    }
    publish();
  }

  function relevant(node) {
    return node.nodeType === Node.ELEMENT_NODE &&
      (node.matches(candidates) || node.querySelector(candidates) || node.matches("source, .xgs-save"));
  }
  const observer = new MutationObserver(records => {
    if (scheduled) return;
    for (const record of records) {
      let changed;
      if (record.attributeName === "style") {
        changed = backgroundPosters.has(record.target) ||
          record.target.style?.backgroundImage?.includes("/tweet_video_thumb/");
        if (changed) backgroundPosters.delete(record.target);
      } else if (record.type === "attributes") {
        changed = record.target.matches("img,video,source");
      } else {
        changed = [...record.addedNodes, ...record.removedNodes].some(relevant);
      }
      if (changed) {
        scheduled = true;
        requestAnimationFrame(scan);
        break;
      }
    }
  });

  chrome.runtime.onMessage.addListener(message => {
    if (message.type === "progress" && states.get(message.id)?.phase === "working") {
      change(message.id, { phase: "working", step: message.step });
    }
  });
  chrome.runtime.onConnect.addListener(port => {
    if (port.name !== "gif-panel") return;
    panels.add(port);
    port.onDisconnect.addListener(() => panels.delete(port));
    port.onMessage.addListener(({ id }) => {
      const item = [...buttons.values()].find(entry => entry.media.id === id);
      if (item) start(item.media);
    });
    scan();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.language) setLanguage(changes.language.newValue);
  });
  chrome.storage.local.get("language").then(({ language }) => setLanguage(language));
  observer.observe(document.documentElement, {
    subtree: true, childList: true, attributes: true, attributeFilter: ["poster", "src", "srcset", "style"]
  });
  scan();
})();
