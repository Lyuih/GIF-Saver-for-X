// English is the default even when the browser or X uses another language.
const XGifI18n = (() => {
  const en = {
    lang: "en",
    name: "GIF Saver for X",
    language: "Language",
    results: "GIFs on this page",
    open: "Open X",
    quality: "GIF quality",
    clear: "High quality",
    clearLimit: "Up to 720 px · 20 fps",
    compact: "Smaller file",
    compactLimit: "Up to 420 px · 12 fps",
    privacy: "GIFs are converted on your device.",
    noGifs: "No GIFs found yet",
    scrollHint: "Scroll through your timeline or open a post with a GIF.",
    welcome: "Save a GIF from X",
    welcomeHint: "Open a post and click Save GIF in the top right corner of the GIF. If X is already open, refresh the page.",
    unavailable: "Can’t connect to this tab",
    refreshHint: "Refresh the X page and reopen this extension.",
    item: "GIF",
    original: "Original GIF",
    looping: "Looping GIF",
    save: "Save GIF",
    saveHint: "Download as a GIF",
    retry: "Retry",
    retryHint: "Click to retry.",
    queued: "Queued",
    loading: "Loading…",
    downloading: "Saving…",
    saved: "Saved",
    failed: "Couldn’t save GIF",
    refresh: "Refresh the page and try again",
    invalidUrl: "Invalid GIF link",
    queueFull: "Download queue full",
    interrupted: "Download interrupted",
    blocked: "Download canceled or blocked",
    conversionFailed: "GIF conversion failed",
    timedOut: "Request timed out",
    offline: "Can’t reach X’s media server",
    http: "GIF unavailable",
    tooLarge: "File exceeds 32 MiB",
    emptyFile: "Media file is empty",
    invalidGif: "Invalid GIF file",
    invalidVideo: "Can’t read video size or duration",
    tooLong: "GIF exceeds 2 minutes",
    decodeTimeout: "Decoding timed out",
    decodeFailed: "Can’t decode this GIF"
  };

  const zh = {
    lang: "zh-CN",
    name: "拾帧 · X 动图保存",
    language: "界面语言",
    results: "当前页动图",
    open: "打开 X",
    quality: "导出画质",
    clear: "清晰",
    clearLimit: "最高 720 px · 20 帧/秒",
    compact: "小体积",
    compactLimit: "最高 420 px · 12 帧/秒",
    privacy: "动图在你的设备上转换。",
    noGifs: "暂未发现动图",
    scrollHint: "滚动时间线，或打开带有 GIF 标记的帖子。",
    welcome: "在 X 上保存动图",
    welcomeHint: "打开帖子，点击动图右上角的「保存 GIF」。已打开的 X 页面请先刷新。",
    unavailable: "无法连接当前标签页",
    refreshHint: "刷新 X 页面后，再次点击扩展图标。",
    item: "动图",
    original: "原始 GIF",
    looping: "循环 GIF",
    save: "保存 GIF",
    saveHint: "保存为 GIF 动图",
    retry: "重试",
    retryHint: "点击重试。",
    queued: "排队中",
    loading: "读取中",
    downloading: "下载中",
    saved: "已保存",
    failed: "保存失败",
    refresh: "请刷新页面后重试",
    invalidUrl: "无法识别动图链接",
    queueFull: "下载队列已满",
    interrupted: "下载已中断",
    blocked: "下载已取消或被浏览器拦截",
    conversionFailed: "动图转换失败",
    timedOut: "读取超时",
    offline: "无法连接 X 的媒体服务器",
    http: "无法读取动图",
    tooLarge: "原文件超过 32 MiB",
    emptyFile: "动图内容为空",
    invalidGif: "原文件不是 GIF",
    invalidVideo: "无法读取动图尺寸或时长",
    tooLong: "动图超过 2 分钟",
    decodeTimeout: "解码超时",
    decodeFailed: "浏览器无法解码这张动图"
  };

  function get(language) {
    return language === "zh-CN" ? zh : en;
  }

  // Keep the raw state language-neutral so even an in-progress job can switch languages.
  function status(copy, { phase, step, error } = {}) {
    if (phase === "error") {
      const http = /^http_(\d{3})$/.exec(error);
      if (http) return copy.http + " (" + http[1] + ")";
      return Object.hasOwn(copy, error) ? copy[error] : copy.failed;
    }
    if (phase === "success") return copy.saved;
    if (phase === "working") return typeof step === "number" ? step + "%" : copy[step];
    return copy.save;
  }

  return { get, status };
})();
