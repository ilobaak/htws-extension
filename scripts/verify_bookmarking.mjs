/* global chrome, console, document, performance */

import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath, URL } from "node:url";

import puppeteer from "puppeteer-core";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const extensionPath = resolve(root, "dist");
const bravePath =
  process.env.BRAVE_PATH ??
  "C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe";
const profilePath = await mkdtemp(resolve(tmpdir(), "htws-archive-"));
if (
  dirname(resolve(profilePath)) !== resolve(tmpdir()) ||
  !resolve(profilePath).startsWith(resolve(tmpdir(), "htws-archive-"))
)
  throw new Error("Unexpected profile");
let browser;
try {
  browser = await puppeteer.launch({
    args: [
      `--disable-extensions-except=${extensionPath}`,
      `--load-extension=${extensionPath}`,
      `--user-data-dir=${profilePath}`,
    ],
    executablePath: bravePath,
    headless: true,
  });
  const worker = await browser.waitForTarget(
    (target) =>
      target.type() === "service_worker" &&
      target.url().startsWith("chrome-extension://"),
    { timeout: 15_000 },
  );
  const extensionId = new URL(worker.url()).host;
  const extensionPage = await browser.newPage();
  await extensionPage.goto(`chrome-extension://${extensionId}/options.html`, {
    waitUntil: "domcontentloaded",
  });

  await extensionPage.evaluate(async () => {
    const now = Date.now();
    const windows = Object.fromEntries(
      Array.from({ length: 1100 }, (_, i) => {
        const id = "tab-" + i;
        const tab = {
          active: true,
          bookmarkId: id,
          createdAt: now - i,
          index: 0,
          pinned: false,
          title: "Entry " + i,
          url: "https://example.com/" + i,
          ...(i ? { savedBookmarkId: String(900000 + i) } : {}),
        };
        return [
          id,
          {
            createdAt: now - i,
            entryType: "tab",
            sourceWindowId: 7,
            groups: {},
            tabs: { [id]: tab },
          },
        ];
      }),
    );
    await chrome.storage.local.set({
      hibernateArchiveStore: {
        schemaVersion: 4,
        windows,
        sessions: {},
        topLevelOrder: Object.keys(windows).map((id) => "tab:" + id),
      },
    });
  });
  const page = await browser.newPage();
  await page.goto(
    `chrome-extension://${extensionId}/offloaded.html?bookmarkDiagnostics=1`,
  );
  const row = '[data-bookmark-id="tab-0"]';
  await page.waitForSelector(row);
  const bookmarkButton = row + " .bookmark-action";
  const toolbar = "#bookmark-selected";
  await page.$eval(row + " input", (checkbox) => checkbox.click());
  const results = [];
  for (const [source, selector, pressed] of [
    ["toolbar", toolbar, true],
    ["toolbar", toolbar, false],
    ["row", bookmarkButton, true],
    ["row", bookmarkButton, false],
  ]) {
    const start = performance.now();
    // Dispatch the normal click handler without including browser scrolling time.
    await page.$eval(selector, (button) => button.click());
    await page.waitForFunction(
      (buttonSelector, expected, count) => {
        const button = document.querySelector(buttonSelector);
        const output = document.querySelector("#bookmark-timing-log");
        return (
          button?.getAttribute("aria-pressed") === String(expected) &&
          output &&
          JSON.parse(output.textContent).length === count
        );
      },
      { timeout: 15_000 },
      bookmarkButton,
      pressed,
      results.length + 1,
    );
    const confirmedMs = Math.round(performance.now() - start);
    const trace = await page.$eval("#bookmark-timing-log", (output) =>
      JSON.parse(output.textContent).at(-1),
    );
    assert.equal(trace.source, source);
    assert.equal(trace.operation, pressed ? "add" : "remove");
    assert.equal(trace.outcome, "confirmed");
    assert.deepEqual(
      trace.page.map(({ stage }) => stage),
      [
        "page sent request",
        "page received response",
        "first frame opportunity after response",
      ],
    );
    for (const stage of [
      "worker received request",
      "mutation started",
      "archive loaded",
      pressed ? "browser bookmark created" : "browser bookmark removed",
      "archive saved",
      "undo history saved",
      "worker sending response",
    ]) {
      assert.ok(
        trace.worker.some((entry) => entry.stage === stage),
        stage,
      );
    }
    for (const stages of [trace.page, trace.worker]) {
      assert.ok(
        stages.every(({ ms }, index) => ms >= (stages[index - 1]?.ms ?? 0)),
      );
    }
    const saved = await extensionPage.evaluate(
      async () =>
        (await chrome.bookmarks.search({ url: "https://example.com/0" }))
          .length,
    );
    assert.equal(saved, Number(pressed));
    results.push({
      source,
      confirmedMs,
      ...trace,
    });
  }
  console.log(JSON.stringify(results, null, 2));
} finally {
  if (browser !== undefined) await browser.close();
  await rm(profilePath, { force: true, recursive: true });
}
