const get = id => document.getElementById(id);
const rows = new Map();
let copy = XGifI18n.get();
let currentItems = [];
let port;

function applyLanguage(language) {
  copy = XGifI18n.get(language);
  document.documentElement.lang = copy.lang;
  get("language").value = copy.lang;
  get("language").setAttribute("aria-label", copy.language);
  for (const node of document.querySelectorAll("[data-i18n]")) {
    node.textContent = copy[node.dataset.i18n];
  }
  if (!get("results").hidden) render(currentItems);
}

function empty(title, hint, showLink = false) {
  get("results").hidden = true;
  get("empty").hidden = false;
  get("empty-title").dataset.i18n = title;
  get("hint").dataset.i18n = hint;
  get("empty-title").textContent = copy[title];
  get("hint").textContent = copy[hint];
  get("open").hidden = !showLink;
}

function render(items) {
  currentItems = items;
  for (const [id, row] of rows) {
    if (!items.some(item => item.id === id)) {
      row.remove();
      rows.delete(id);
    }
  }
  if (!items.length) {
    empty("noGifs", "scrollHint");
    return;
  }
  get("empty").hidden = true;
  get("results").hidden = false;
  get("count").textContent = items.length;
  items.forEach((item, index) => {
    const { id, preview, author, phase, error, direct } = item;
    const status = XGifI18n.status(copy, item);
    let row = rows.get(id);
    if (!row) {
      row = get("item").content.firstElementChild.cloneNode(true);
      row.querySelector("button").onclick = () => port.postMessage({ id });
      rows.set(id, row);
      get("items").append(row);
    }
    const image = row.querySelector("img");
    if (!preview) image.hidden = true;
    else if (preview !== image.src) {
      image.hidden = false;
      image.onerror = () => { image.hidden = true; };
      image.src = preview;
    }
    const number = copy.item + " " + String(index + 1).padStart(2, "0");
    const title = row.querySelector("strong");
    title.textContent = author ? "@" + author : number;
    title.title = title.textContent;
    const info = row.querySelector("small");
    info.className = error ? "error" : "";
    info.textContent = error ? status : (direct ? copy.original : (author ? number : copy.looping));
    const button = row.querySelector("button");
    button.disabled = phase === "working" || phase === "success";
    button.querySelector("svg").style.display = phase ? "none" : "";
    button.querySelector("span").textContent = error ? copy.retry : status;
  });
}

async function init() {
  const { compact, language } = await chrome.storage.local.get(["compact", "language"]);
  applyLanguage(language);
  get("language").onchange = event => {
    applyLanguage(event.target.value);
    chrome.storage.local.set({ language: copy.lang });
  };
  const small = document.querySelector('[value="compact"]');
  if (compact) small.checked = true;
  document.querySelector("fieldset").onchange = () => {
    chrome.storage.local.set({ compact: small.checked });
  };

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    empty("unavailable", "refreshHint", true);
    return;
  }
  port = chrome.tabs.connect(tab.id, { name: "gif-panel" });
  port.onMessage.addListener(render);
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError;
    empty("welcome", "welcomeHint", true);
  });
}
init().catch(() => empty("unavailable", "refreshHint"));
