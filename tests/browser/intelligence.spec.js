'use strict';
const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const core = require('../../assets/js/intelligence-core');

for (const locale of ['en', 'ar']) {
  test(`Intelligence ${locale}: discovery, optional AI, recovery, mobile and accessibility`, async ({ page }) => {
    const ar = locale === 'ar';
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    let aiCalls = 0, searchCalls = 0, failure = 503;
    await page.route(/^https:\/\/(?!fonts\.googleapis\.com|fonts\.gstatic\.com|cdnjs\.cloudflare\.com)/, route => route.abort());
    await page.route('**/api/ai?**', async route => {
      const url = new URL(route.request().url());
      if (url.searchParams.get('discover') === '1') {
        searchCalls++;
        const q = url.searchParams.get('q');
        const study = core.intent(q, url.searchParams.get('filter')) === 'study';
        await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ intent: study ? 'study' : 'project', sources: {}, results: [{
          id: 'one', type: study ? 'study' : 'project', source: study ? 'studyhub' : 'projects',
          title: study ? (ar ? 'ملاحظات التفاضل والتكامل 1' : 'Calculus 1 notes') : 'Software Club',
          description: study ? 'Limits and derivatives' : 'Programming tools',
          url: study ? core.STUDY_ORIGIN + '/?q=Calculus' : '/project.html?slug=software-club'
        }] }) });
      } else {
        aiCalls++;
        await new Promise(resolve => setTimeout(resolve, 150));
        if (failure === -1) return route.abort();
        await route.fulfill({ status: failure, contentType: 'application/json', body: JSON.stringify(failure === 200 ? {
          generated: true, reply: ar ? 'تساعدك أدوات NexCore على التعاون.' : 'NexCore tools help you collaborate.',
          sources: [{ title: 'NexCore', url: '/index.html#tools' }]
        } : { code: failure === 429 ? 'daily_limit' : 'quota_exhausted' }) });
      }
    });
    await page.goto(ar ? '/ar/intelligence.html' : '/intelligence.html');
    await page.locator('#ncc-reject-opt').click();
    await expect(page.locator('.intelligence-result')).toHaveCount(4);
    expect(aiCalls).toBe(0); expect(searchCalls).toBe(0);
    const query = page.locator('#intelligence-query');
    await query.fill(ar ? 'كيف أضيف مشروعًا؟' : 'How do I submit a project?');
    await query.press('Enter');
    await expect(page.locator('#intelligence-results a')).toHaveAttribute('href', new RegExp('/' + (ar ? 'ar/' : '') + 'dashboard.html$'));
    expect(searchCalls).toBe(0);
    await page.locator('[data-query]').first().click();
    await expect(page.locator('.intelligence-result h3')).toContainText(ar ? 'التفاضل' : 'Calculus');
    await query.press('Enter'); expect(searchCalls).toBe(1);
    await page.locator('#intelligence-ask').click(); expect(aiCalls).toBe(0);
    await page.locator('[data-action="project"]').click();
    await expect(page.locator('.intelligence-result h3')).toHaveText('Software Club');
    await query.fill(ar ? 'اشرح أدوات NexCore' : 'Explain NexCore tools');
    await page.locator('[data-filter="all"]').click();
    await page.locator('#intelligence-ask').click();
    await expect(page.locator('#intelligence-signin')).toBeVisible(); expect(aiCalls).toBe(0);
    await page.evaluate(() => { window.supabaseClient = { auth: { getSession: async () => ({ data: { session: { access_token: 'test-token' } } }) } }; });
    for (const code of [503, 429, 500, -1]) {
      failure = code;
      await page.locator('#intelligence-ask').click();
      await expect(page.locator('#intelligence-ask')).toBeDisabled();
      await expect(page.locator('#intelligence-ask')).toBeEnabled();
      await expect(page.locator('#intelligence-answer')).toContainText(ar ? 'متاح' : 'available');
      await expect(page.locator('#intelligence-results')).toBeVisible();
      await expect(query).toBeEnabled();
    }
    failure = 200;
    await page.locator('#intelligence-ask').click();
    await expect(page.locator('#intelligence-answer')).toContainText(ar ? 'التعاون' : 'collaborate');
    await expect(page.locator('#intelligence-ai-sources a')).toHaveCount(1);
    const before = aiCalls;
    await page.locator('[data-action="study"]').click();
    await expect(page.locator('.intelligence-result h3')).toContainText(ar ? 'التفاضل' : 'Calculus');
    expect(aiCalls).toBe(before);
    await page.route('**/api/ai?discover**', route => route.abort());
    await query.fill('unknown course'); await query.press('Enter');
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'غير متاح' : 'unavailable');
    await expect(page.locator('#intelligence-related a')).not.toHaveCount(0);
    await page.locator('[data-action="explore"]').click();
    await expect(page.locator('.intelligence-result')).not.toHaveCount(0);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.evaluate(() => { document.body.scrollTop = 0; window.scrollTo(0, 0); });
    expect((await query.boundingBox()).width).toBeGreaterThan(600);
    await page.locator('#intelligence-ask').scrollIntoViewIfNeeded();
    await expect(page.locator('#intelligence-ask')).toHaveCSS('opacity', '1');
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `test-results/intelligence-${locale}-desktop.png`, fullPage: true });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await expect(page.locator('#intelligence-ask')).toBeVisible();
    }
    if (ar) await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await page.evaluate(() => { document.body.scrollTop = 0; window.scrollTo(0, 0); });
    const axe = await new AxeBuilder({ page }).include('#main-content').analyze();
    expect(axe.violations).toEqual([]);
    await page.screenshot({ path: `test-results/intelligence-${locale}-mobile.png`, fullPage: true });
    expect(errors).toEqual([]);
  });
}
