const { test, expect } = require('@playwright/test');
const fs = require('fs');

const DISCLAIMER = 'Not legal, tax, accounting, or investment advice.';
const TABS = ['instructions', 'secondary', 'primary', 'followon', 'fund'];

test('the printed page carries the decision-support disclaimer', async ({ page }) => {
  await page.goto('/index.html');
  await page.emulateMedia({ media: 'print' });
  const el = page.locator('#printDisclaimer');
  await expect(el).toBeVisible();
  await expect(el).toContainText(DISCLAIMER);
  await page.emulateMedia({ media: 'screen' });
  await expect(el).toBeHidden();
});

test('CSV export has the notice row and does not hand a spreadsheet a live formula', async ({ page }) => {
  await page.goto('/index.html');
  await page.click('[data-tab="secondary"]');
  await page.fill('#aLabel', '=HYPERLINK("http://example.invalid","click")');
  await page.fill('#dealSize', '-5');
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#downloadCsvBtn')]);
  const csv = fs.readFileSync(await download.path(), 'utf8');
  expect(csv).toContain(DISCLAIMER);
  expect(csv).toContain(`'=HYPERLINK(""http://example.invalid"",""click"")`);
  expect(csv).not.toMatch(/(^|,|\n)=HYPERLINK/);
  expect(csv).toMatch(/dealSize,-5/); // a real negative number is left alone
});

for (const width of [320, 390]) {
  test(`every tab fits a ${width}px phone without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/index.html');
    for (const tab of TABS) {
      await page.click(`[data-tab="${tab}"]`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const culprits = overflow > 0 ? await page.evaluate((w) => [...document.querySelectorAll('body *')]
        .filter((e) => e.offsetParent !== null && e.getBoundingClientRect().right > w
          && !(e.parentElement && e.parentElement.closest('.table-wrap, .page-nav')))
        .slice(0, 6).map((e) => `${e.tagName}#${e.id}.${e.className}@${Math.round(e.getBoundingClientRect().right)}`), width) : [];
      expect(overflow, `${tab} overflows by ${overflow}px: ${culprits.join(' | ')}`).toBeLessThanOrEqual(0);
    }
  });
}

test('empty, zero and huge inputs never print NaN or Infinity', async ({ page }) => {
  await page.goto('/index.html');
  for (const tab of ['secondary', 'primary', 'followon', 'fund']) {
    await page.click(`[data-tab="${tab}"]`);
    for (const value of ['', '0', '99999999999999999999']) {
      await page.evaluate((v) => {
        document.querySelectorAll('.tab-panel.active input[type="number"]').forEach((i) => {
          i.value = v;
          i.dispatchEvent(new Event('input', { bubbles: true }));
          i.dispatchEvent(new Event('change', { bubbles: true }));
        });
      }, value);
      const text = await page.locator('.tab-panel.active').innerText();
      expect(text, `${tab} with "${value}"`).not.toMatch(/NaN|Infinity|undefined/);
    }
  }
});
