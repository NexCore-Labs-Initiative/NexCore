"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");
const pages = ["history.html", "ar/history.html"];
const videoId = "YPcrsx_Ku3w";

for (const file of pages) {
  const html = read(file);
  assert(html.includes("data-history-player"), `${file} must include the poster-first player facade`);
  assert(html.includes("development-history-poster.webp"), `${file} must use the local poster`);
  assert(html.includes(`data-youtube-id="${videoId}"`), `${file} must target the verified YouTube upload`);
  assert(html.includes('data-history-manage-consent'), `${file} must expose media preferences`);
  assert(html.includes(`https://www.youtube.com/watch?v=${videoId}`), `${file} must provide a direct YouTube fallback`);
  assert(html.includes('"@type": "VideoObject"'), `${file} must include VideoObject metadata`);
  assert(html.includes('"uploadDate": "2026-09-10"'), `${file} must include the verified upload date`);
  assert(!/<iframe\b/i.test(html), `${file} must not ship a network-active iframe in its HTML`);
  assert(html.includes("<noscript>"), `${file} must include a JavaScript-disabled fallback`);
  const localeLinks = [...html.matchAll(/<a\b[^>]*\bhref="([^":#]+)"/g)].map((match) => match[1]);
  assert(localeLinks.every((link) => link.startsWith("/") && !link.endsWith(".html")),
    `${file} internal navigation must use clean production paths`);
  assert(localeLinks.includes(file.startsWith("ar/") ? "/history" : "/ar/history"),
    `${file} must link to the other locale's history page`);
}

assert(read("ar/history.html").includes('<html lang="ar" dir="rtl">'), "Arabic history page must declare RTL direction");

for (const file of ["index.html", "ar/index.html"]) {
  const html = read(file);
  const about = html.indexOf('id="about"');
  const teaser = html.indexOf('class="panel history-showcase"');
  const tools = html.indexOf('id="tools"');
  assert(about !== -1 && teaser > about && tools > teaser, `${file} history teaser must sit between About and Core Tools`);
  assert(html.includes("development-history-poster.webp"), `${file} teaser must use the local poster`);
  assert(!html.includes("youtube-nocookie.com/embed/"), `${file} must not contain a YouTube embed`);
  const historyLinks = [...html.matchAll(/\bhref="([^"]*\bhistory(?:\.html)?)"/g)]
    .map((match) => match[1]).filter((link) => !link.startsWith("https://"));
  assert.strictEqual(historyLinks.length, 3, `${file} must link to history from the menu and both teaser actions`);
  assert(historyLinks.every((link) => link === (file.startsWith("ar/") ? "/ar/history" : "/history")),
    `${file} must use the clean history path for its locale`);
}

const historyJs = read("assets/js/history.js");
assert(historyJs.includes("preferences.external_media"), "History player must check external-media consent");
assert(historyJs.includes("document.createElement('iframe')"), "History player must create the iframe lazily");
assert(historyJs.includes("www.youtube-nocookie.com/embed/"), "History player must use YouTube privacy-enhanced mode");

const worker = read("service-worker.js");
let fetchHandler;
const origin = "https://nexcore.test";
const networkPending = new Promise(() => {});
const precachedUrls = vm.runInNewContext(`${worker}\nPRECACHE_URLS;`, {
  URL,
  self: {
    location: { origin },
    addEventListener(type, listener) {
      if (type === "fetch") fetchHandler = listener;
    },
  },
  caches: { open: () => networkPending },
});

for (const path of [
  "/study-hub-admin",
  "/study-hub-admin.html",
  "/ar/study-hub-admin",
  "/ar/study-hub-admin.html",
  "/api/admin/study-hub",
  "/api/admin/study-hub-sync",
  "/api/integrations/study-hub-ingest",
]) {
  const mode = path.startsWith("/api/") ? "cors" : "navigate";
  let intercepted = false;
  fetchHandler({
    request: { url: origin + path, method: "GET", mode, headers: new Headers() },
    preloadResponse: networkPending,
    respondWith() { intercepted = true; },
  });
  assert(!intercepted, `Service worker must leave ${path} network-only`);
  assert(!precachedUrls.includes(path), `Service worker must not precache ${path}`);
}
for (const asset of [
  "/history",
  "/history.html",
  "/ar/history",
  "/ar/history.html",
  "/assets/images/development-history-poster.webp",
]) {
  assert(precachedUrls.includes(asset), `Service worker must precache ${asset}`);
}

for (const file of ["index.html", "ar/index.html", ...pages]) {
  const html = read(file);
  const assets = pages.includes(file) ? ["history.css", "history.js"] : ["history.css"];
  for (const asset of assets) {
    const reference = [...html.matchAll(/(?:href|src)="([^"]+)"/g)]
      .map((match) => new URL(match[1], `https://nexcore.test/${file}`))
      .find((url) => url.pathname.endsWith(`/${asset}`));
    assert(reference && reference.searchParams.get("v"), `${file} must reference a versioned ${asset}`);
    const cacheKey = reference.pathname + reference.search;
    assert(precachedUrls.includes(cacheKey), `${file} must have an exact precache entry for ${cacheKey}`);
  }
}
assert(!worker.includes("development-history-publication.mp4"), "Service worker must never cache the publication MP4");
assert(worker.includes("googlevideo.com"), "Service worker must explicitly keep YouTube media network-only");

console.log("Development-history showcase tests passed.");
