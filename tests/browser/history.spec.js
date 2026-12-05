"use strict";

const { test, expect } = require("@playwright/test");

const routes = ["/history.html", "/ar/history.html"];
const preferenceKey = "nexcore_cookie_preferences";

test.beforeEach(async ({ context, page }) => {
  await context.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ body: "" }));
  await context.route("https://www.youtube.com/iframe_api", (route) => route.fulfill({
    contentType: "application/javascript",
    body: `
      window.YT = { Player: class {
        constructor(iframe, { events }) { window.historyPlayerEvents = events; }
        destroy() {}
      }};
      window.onYouTubeIframeAPIReady?.();
    `,
  }));
  await page.addInitScript(({ key }) => {
    localStorage.setItem(key, JSON.stringify({
      necessary: true,
      analytics: false,
      external_media: false,
      ai_services: false,
      timestamp: 1,
    }));
  }, { key: preferenceKey });
});

for (const route of routes) {
  test(`${route} waits for external-media consent before loading YouTube`, async ({ page }) => {
    const youtubeRequests = [];
    page.on("request", (request) => {
      if (/youtube(?:-nocookie)?\.com|googlevideo\.com/.test(request.url())) youtubeRequests.push(request.url());
    });

    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page.locator("[data-history-player]")).toHaveAttribute("data-player-state", "poster");
    await expect(page.locator("[data-history-embed] iframe")).toHaveCount(0);
    expect(youtubeRequests).toEqual([]);

    await page.locator("[data-history-play]").click();
    await expect(page.locator("[data-history-consent-note]")).toBeVisible();
    await expect(page.locator("[data-history-embed] iframe")).toHaveCount(0);
    expect(youtubeRequests).toEqual([]);

    await page.evaluate(({ key }) => {
      const preferences = { necessary: true, analytics: false, external_media: true, ai_services: false, timestamp: 2 };
      localStorage.setItem(key, JSON.stringify(preferences));
      window.dispatchEvent(new CustomEvent("nexcore:consent", { detail: preferences }));
    }, { key: preferenceKey });

    const iframe = page.locator("[data-history-embed] iframe");
    await expect(iframe).toHaveCount(1);
    await expect(iframe).toHaveAttribute("src", /youtube-nocookie\.com\/embed\/YPcrsx_Ku3w/);

    await page.evaluate(({ key }) => {
      const preferences = { necessary: true, analytics: false, external_media: false, ai_services: false, timestamp: 3 };
      localStorage.setItem(key, JSON.stringify(preferences));
      window.dispatchEvent(new CustomEvent("nexcore:consent", { detail: preferences }));
    }, { key: preferenceKey });
    await expect(iframe).toHaveCount(0);
    await expect(page.locator("[data-history-player]")).toHaveAttribute("data-player-state", "poster");
  });

  test(`${route} exposes preferences and remains responsive`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.locator("[data-history-play]").click();
    await page.locator("[data-history-manage-consent]").click();
    await expect(page.locator("#nexcore-cookie-overlay")).toHaveAttribute("aria-hidden", "false");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    expect(overflow).toBe(false);
  });
}

for (const { action, route, changePreferences } of [
  {
    action: "revoking external media",
    route: "/history.html",
    changePreferences: (tab) => tab.evaluate(() => window.nexcoreConsent.reject()),
  },
  {
    action: "deleting preferences",
    route: "/ar/history.html",
    changePreferences: (tab) => tab.evaluate((key) => localStorage.removeItem(key), preferenceKey),
  },
  {
    action: "clearing local storage",
    route: "/history.html",
    changePreferences: (tab) => tab.evaluate(() => localStorage.clear()),
  },
]) {
  test(`${action} in another tab unloads the history video`, async ({ context, page }) => {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await page.evaluate((key) => {
      const preferences = JSON.parse(localStorage.getItem(key));
      preferences.external_media = true;
      localStorage.setItem(key, JSON.stringify(preferences));
    }, preferenceKey);
    await page.locator("[data-history-play]").click();
    const iframe = page.locator("[data-history-embed] iframe");
    await expect(iframe).toHaveCount(1);
    await page.waitForFunction(() => window.historyPlayerEvents);
    await page.evaluate(() => window.historyPlayerEvents.onReady());
    await expect(page.locator("[data-history-player]")).toHaveAttribute("data-player-state", "ready");

    const otherTab = await context.newPage();
    await otherTab.goto(route, { waitUntil: "domcontentloaded" });
    await changePreferences(otherTab);

    await expect(iframe).toHaveCount(0);
    await expect(page.locator("[data-history-player]")).toHaveAttribute("data-player-state", "poster");
    await expect(page.locator("[data-history-consent-note]")).toBeVisible();
  });
}

test("both history pages load their player assets on the first offline visit", async ({ context, page }) => {
  await page.goto("/offline.html", { waitUntil: "domcontentloaded" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.register("/service-worker.js");
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) => navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }));
    }
  });
  await context.setOffline(true);

  for (const route of ["/history", "/ar/history"]) {
    const navigation = await page.goto(route, { waitUntil: "domcontentloaded" });
    expect(navigation.fromServiceWorker()).toBe(true);
    const responses = await page.evaluate(async () => {
      const urls = [
        document.querySelector('link[href*="/history.css"]').href,
        document.querySelector('script[src*="/history.js"]').src,
      ];
      return Promise.all(urls.map(async (url) => {
        const response = await caches.match(url);
        return response?.headers.get("content-type");
      }));
    });
    expect(responses[0]).toMatch(/text\/css/);
    expect(responses[1]).toMatch(/javascript/);
    const poster = page.locator(".history-player__poster");
    await expect.poll(() => poster.evaluate((image) => image.naturalWidth)).toBe(1600);
    const consentNote = page.locator("[data-history-consent-note]");
    await expect(consentNote).toBeHidden();
    await page.locator("[data-history-play]").click();
    await expect(consentNote).toBeVisible();
    await expect(page.locator("[data-history-embed] iframe")).toHaveCount(0);
  }
});

test("keyboard enters the consent dialog, returns on Escape, and follows the locale links", async ({ page }) => {
  await page.goto("/history", { waitUntil: "domcontentloaded" });
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("main")).toBeFocused();
  await page.keyboard.press("Tab");
  const play = page.locator("[data-history-play]");
  await expect(play).toBeFocused();
  await page.keyboard.press("Enter");
  const manage = page.locator("[data-history-manage-consent]");
  await expect(manage).toBeFocused();
  await page.keyboard.press("Enter");
  const dialog = page.getByRole("dialog");
  const accept = dialog.getByRole("button", { name: "Accept all" });
  await expect(accept).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(dialog.getByRole("link", { name: "Privacy Policy" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(accept).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(manage).toBeFocused();

  await page.locator("#coreMenu").press("Enter");
  await page.getByRole("link", { name: "عرض الصفحة بالعربية" }).press("Enter");
  await expect(page).toHaveURL(/\/ar\/history$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.locator("#coreMenu").press("Enter");
  await page.getByRole("link", { name: "View in English" }).press("Enter");
  await expect(page).toHaveURL(/\/history$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("the player announces loading, recovers from provider failure, and hands off focus", async ({ page }) => {
  await page.goto("/history", { waitUntil: "domcontentloaded" });
  await page.evaluate((key) => {
    const preferences = JSON.parse(localStorage.getItem(key));
    preferences.external_media = true;
    localStorage.setItem(key, JSON.stringify(preferences));
  }, preferenceKey);

  const player = page.locator("[data-history-player]");
  const embed = page.locator("[data-history-embed]");
  await page.locator("[data-history-play]").press("Enter");
  await expect(player).toHaveAttribute("data-player-state", "loading");
  await expect(page.getByRole("status", { name: "" }).filter({ hasText: "Loading YouTube player" })).toBeFocused();
  await expect(embed).toHaveAttribute("inert", "");
  await page.waitForFunction(() => window.historyPlayerEvents);
  await page.evaluate(() => window.historyPlayerEvents.onError({ data: 150 }));
  await expect(player).toHaveAttribute("data-player-state", "unavailable");
  await expect(embed.locator("iframe")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Watch on YouTube", exact: true })).toBeVisible();

  const retry = page.getByRole("button", { name: "Try again" });
  await expect(retry).toBeFocused();
  await retry.press("Enter");
  await page.evaluate(() => window.historyPlayerEvents.onReady());
  await expect(player).toHaveAttribute("data-player-state", "ready");
  await expect(embed).toBeFocused();
  await expect(embed).not.toHaveAttribute("inert", "");
});

test("consented offline playback keeps the poster and avoids YouTube requests", async ({ context, page }) => {
  await page.goto("/history", { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await page.evaluate((key) => {
    const preferences = JSON.parse(localStorage.getItem(key));
    preferences.external_media = true;
    localStorage.setItem(key, JSON.stringify(preferences));
  }, preferenceKey);

  const requests = [];
  page.on("request", (request) => {
    if (/youtube(?:-nocookie)?\.com|googlevideo\.com/.test(request.url())) requests.push(request.url());
  });
  await context.setOffline(true);
  await page.locator("[data-history-play]").press("Enter");
  await expect(page.locator("[data-history-error]")).toBeVisible();
  await expect(page.locator(".history-player__poster")).toBeVisible();
  await expect(page.locator("[data-history-embed] iframe")).toHaveCount(0);
  expect(requests).toEqual([]);
});

test("history page keeps a usable fallback when JavaScript is disabled", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto("/history.html", { waitUntil: "domcontentloaded" });
  await expect(page.locator("noscript .history-consent-note")).toBeVisible();
  await expect(page.locator('noscript a[href*="youtube.com/watch"]')).toBeVisible();
  await expect(page.locator("[data-history-play]")).toBeHidden();
  await context.close();
});
