'use strict';

const { test, expect } = require('@playwright/test');
const AxeBuilder = require('@axe-core/playwright').default;
const { setup, call, fixtures } = require('../../scripts/intelligence-test');

for (const locale of ['en', 'ar']) {
  test('Intelligence search and FAQ in ' + locale, async ({ page }) => {
    const ar = locale === 'ar';
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https:\/\//, route => route.abort());

    const populated = setup();
    const healthy = setup({
      projects: fixtures.projects.filter(row => row.published),
      study_hub_resources: fixtures.study_hub_resources.filter(row => row.status === 'published')
    });
    const partial = setup({ ...fixtures, study_hub_resources: null });
    let service = populated;
    let searches = 0;
    let throttle = false;
    let offline = false;
    await page.route('**/api/ai?**', async route => {
      const request = route.request();
      expect(request.method()).toBe('GET');
      const query = Object.fromEntries(new URL(request.url()).searchParams);
      expect(query.discover).toBe('1');
      searches++;
      if (offline) return route.abort();
      if (throttle) {
        return route.fulfill({
          status: 429, headers: { 'Retry-After': '60' }, json: { code: 'rate_limited' }
        });
      }
      const response = await call(service.handle, query.q, { query, ip: 'browser-' + locale });
      return route.fulfill({ status: response.statusCode, json: response.body });
    });

    await page.goto(ar ? '/ar/intelligence.html' : '/intelligence.html');
    await page.locator('#ncc-reject-opt').click();
    await expect(page.locator('#intelligence-results article')).toHaveCount(4);
    expect(searches).toBe(0);

    const input = page.locator('#intelligence-query');
    const submit = async value => {
      await input.fill(value);
      await input.press('Enter');
    };
    await input.fill(ar ? 'مشاريع الفيزياء' : 'physics projects');
    expect(searches).toBe(0);
    await input.press('Enter');
    await expect(page.locator('#intelligence-results article')).toHaveCount(3);
    const project = page.getByRole('link', { name: 'Physics Demonstrator' });
    await expect(project).toHaveAttribute('href', (ar ? '/ar' : '') + '/project.html?slug=physics-demo');
    const study = page.getByRole('link', { name: ar ? 'ملخص فيزياء ٢' : 'Physics II Notes' });
    await expect(study).toHaveAttribute('href', 'https://nexcore-study-hub.vercel.app/' + (ar ? 'ar/' : '') + '?q=Physics%20II%20Notes#catalogue');
    await expect(page.locator('#intelligence-results')).not.toContainText('Private');

    await submit('PHYS2102');
    await expect(page.locator('.intelligence-meta')).toHaveText('PHYS2102');
    await page.locator('[data-query]').last().click();
    await expect(page.locator('#intelligence-answer')).toBeVisible();
    await expect(page.locator('#intelligence-answer a')).toHaveAttribute('href', ar ? '/ar/dashboard' : '/dashboard');

    service = healthy;
    await submit(ar ? 'كيف أنضم إلى نكست كور؟' : 'How can I join NexCore?');
    await expect(page.locator('#intelligence-answer a')).toHaveAttribute('href', ar ? '/ar/careers' : '/careers');
    await expect(page.locator('#intelligence-related a').first()).toHaveAttribute('href', ar ? '/ar/contribute' : '/contribute');
    await submit(ar ? 'موارد الفيزياء' : 'Physcis resources');
    await expect(page.locator('#intelligence-results h3 a').first()).toHaveAttribute('href', /#catalogue$/);
    await expect(page.locator('#intelligence-related a[href*="physics-demo"]')).toBeVisible();
    await page.setViewportSize({ width: 320, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    offline = true;
    await submit(ar ? 'أين مركز الدراسة؟' : 'Where is Study Hub?');
    await expect(page.locator('#intelligence-results h3 a').first()).toHaveAttribute('href', /^https:\/\/nexcore-study-hub/);
    await submit(ar ? 'أبغى أضيف مشروعي' : 'I want to add my project');
    await expect(page.locator('#intelligence-answer a')).toHaveAttribute('href', ar ? '/ar/dashboard' : '/dashboard');
    await expect(page.locator('#intelligence-retry')).toBeVisible();
    offline = false;

    await submit('How do I delete my project?');
    await expect(page.locator('#intelligence-answer')).toBeHidden();
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'لا توجد نتائج' : 'No matching results');

    service = partial;
    await submit(ar ? 'مشاريع الفيزياء' : 'physics projects');
    await expect(project).toBeVisible();
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'تعذّر البحث' : 'Could not search Study Hub');
    await expect(page.locator('#intelligence-retry')).toBeVisible();
    await submit('nothing matches here');
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'تعذّر البحث' : 'Could not search Study Hub');
    await expect(page.locator('#intelligence-status')).not.toContainText(ar ? 'لا توجد نتائج' : 'No matching results');

    service = healthy;
    await page.locator('#intelligence-retry').click();
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'لا توجد نتائج' : 'No matching results');

    await page.locator('[data-action="study"]').click();
    await expect(page.locator('#intelligence-results article')).toHaveCount(2);
    await expect(page.locator('[data-filter="study"]')).toHaveAttribute('aria-pressed', 'true');

    throttle = true;
    await submit('PHYS2102');
    await expect(page.locator('#intelligence-status')).toContainText(ar ? 'طلبات البحث كثيرة' : 'Too many searches');
    const requestsAtThrottle = searches;
    await input.press('Enter');
    expect(searches).toBe(requestsAtThrottle);
    await expect(page.locator('#intelligence-ask')).toHaveCount(0);

    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    if (ar) await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    const axe = await new AxeBuilder({ page }).include('#main-content').analyze();
    expect(axe.violations).toEqual([]);
    expect(errors).toEqual([]);
  });
}
