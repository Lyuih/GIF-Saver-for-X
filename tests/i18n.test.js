import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const read = file => readFileSync("extension/" + file, "utf8");
const { get, status } = runInNewContext(read("i18n.js") + "\nXGifI18n");

test("only an explicit Chinese selection changes the English default", () => {
  const en = get();
  assert.equal(en.lang, "en");
  assert.equal(get("fr"), en);
  assert.equal(get("zh-CN").lang, "zh-CN");
  assert.deepEqual(Object.keys(en).sort(), Object.keys(get("zh-CN")).sort());
  for (const value of Object.values(en)) assert.doesNotMatch(value, /\p{Script=Han}/u);
  for (const [, key] of read("popup.html").matchAll(/data-i18n="(\w+)"/g)) assert.ok(en[key], key);
});

test("all known processing errors and progress steps have localized text", () => {
  for (const copy of [get("en"), get("zh-CN")]) {
    for (const file of ["background.js", "offscreen.js", "encoding.js"]) {
      for (const [, key] of read(file).matchAll(/(?:new Error\(|error: )"(\w+)"/g)) {
        if (key === "http_") continue;
        assert.ok(copy[key], key);
        assert.equal(status(copy, { phase: "error", error: key }), copy[key]);
      }
    }
    for (const step of ["queued", "loading", "downloading", 0, 82]) {
      assert.ok(status(copy, { phase: "working", step }));
    }
    assert.equal(status(copy, { phase: "error", error: "unexpected browser error" }), copy.failed);
    assert.equal(status(copy, { phase: "success" }), copy.saved);
  }
});
