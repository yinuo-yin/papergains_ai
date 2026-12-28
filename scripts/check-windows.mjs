/* global Buffer, process, console, document */
// Pop-up windows with a keyboard and a mouse: typed text survives an outside click, the CSV picker
// is reachable, Tab stays inside and focus comes back. Also the import checks behind those windows.
// Run like check-phone-layout.mjs, against `npm run dev` or `vite preview`.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const { chromium } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173';
const w = (await import('../src/i18n/en.ts')).en;

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
const page = await browser.newPage();
page.setDefaultTimeout(8000);
const dialog = page.getByRole('dialog');
const clickOutside = () => page.mouse.click(5, 5);
const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));

await page.goto(url, { waitUntil: 'domcontentloaded' });
const add = page.getByRole('button', { name: w.empty.addManually });
await add.click();
await clickOutside();
assert.equal(await dialog.count(), 0, 'an untouched window closes on an outside click');
await add.click();
await page.locator('#manual-account').fill('Taxable');
await clickOutside();
assert.equal(await page.locator('#manual-account').inputValue(), 'Taxable', 'typed text is kept');
for (let i = 0; i < 8; i++) {
  await page.keyboard.press(i < 4 ? 'Tab' : 'Shift+Tab');
  assert.ok(await inDialog(), 'Tab stays in the window');
}
await page.keyboard.press('Escape');
assert.equal(await dialog.count(), 0);
assert.ok(await add.evaluate(el => el === document.activeElement), 'focus returns to the opener');

await page.getByRole('button', { name: w.empty.importCsv }).click();
const drop = dialog.getByRole('button', { name: new RegExp(w.importing.dropHere) });
for (let i = 0; i < 12 && !await drop.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Tab');
const chooser = page.waitForEvent('filechooser');
await page.waitForTimeout(250); // the browser starts listening for the picker a moment later
await page.keyboard.press('Enter');
const csv = [
  'Account Number,Account Name,Symbol,Description,Quantity,Last Price,Current Value',
  'X1110979,Individual,AAPL,APPLE INC,10,200,$2000', 'X1110979,Individual,AAPL,APPLE INC,5,200,$1000',
  'X1110979,Individual,SPAXX**,MONEY MARKET,,,$1000', 'X2221234,Individual,KO,COCA COLA,3,60,$180',
].join('\n');
await (await chooser).setFiles({ name: 'Portfolio_Positions_test.CSV', mimeType: 'text/csv', buffer: Buffer.from(csv) });

const names = dialog.getByPlaceholder(w.common.accountName);
await names.first().waitFor();
assert.deepEqual([await names.nth(0).inputValue(), await names.nth(1).inputValue()], ['Individual', 'Individual 1234']);
await names.nth(1).fill('Individual');
assert.ok(await dialog.getByText(w.importing.sameName).isVisible());
assert.ok(await dialog.getByRole('button', { name: w.importing.importSelected }).isDisabled());
await names.nth(1).fill('Joint');
await dialog.getByRole('button', { name: w.importing.importSelected }).click();
await dialog.getByText(w.importing.only).click();
await dialog.getByRole('button', { name: w.importing.continue }).click();
const cash = dialog.getByLabel(w.importing.cashFor('Individual'));
const next = dialog.getByRole('button', { name: w.importing.continue });
await cash.fill('abc');
assert.ok(await dialog.getByText(w.importing.cashRefused.invalid).isVisible());
assert.ok(await next.isDisabled());
await dialog.getByRole('button', { name: w.importing.percentOfCash }).click();
await cash.fill('150');
assert.ok(await dialog.getByText(w.importing.cashRefused.over100).isVisible());
assert.ok(await next.isDisabled());
await cash.fill('50');
await next.click();
assert.ok(await dialog.getByText(w.importing.doneLine(3, 2)).isVisible(), 'the two AAPL rows become one');

await browser.close();
console.log('Windows behave.');
