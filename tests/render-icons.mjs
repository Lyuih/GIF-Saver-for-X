import { chromium } from "playwright";
import { readFile } from "node:fs/promises";

const svg = await readFile("extension/icons/mark.svg", "utf8");
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  await page.setContent("<style>body { margin: 0 } svg { display: block }</style>" + svg);
  for (const size of [16, 32, 48, 128]) {
    await page.setViewportSize({ width: size, height: size });
    await page.screenshot({ path: "extension/icons/" + size + ".png", omitBackground: true });
  }
} finally {
  await browser.close();
}
