/* global Buffer, process, console, window, document, localStorage, getComputedStyle */
// Walks the demo portfolio at phone and tablet widths and fails on sideways overflow or small tap targets.
// Needs Playwright (not a dependency of the app) and a running `npm run dev`:
//   NODE_PATH=$(npm root -g) node scripts/check-phone-layout.mjs [url] [screenshot folder]
// APP_LANG=zh walks the Chinese screens.
// CHROMIUM_PATH picks a browser other than Playwright's own.
import { createRequire } from 'node:module';

const { chromium, devices } = createRequire(import.meta.url)('playwright');
const url = process.argv[2] ?? 'http://localhost:5173';
const shots = process.argv[3];
const LONG_NAME = 'Retirement-rollover-from-an-old-employer';
const lang = process.env.APP_LANG === 'zh' ? 'zh' : 'en';
// The app's own words, so the walk finds buttons in either language (Node strips the types).
const w = (await import(`../src/i18n/${lang}.ts`))[lang];

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] });
const problems = new Set();

/** Fictional earnings, so the Earnings rows have something to lay out without any API. */
function seedEarnings() {
  const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
  const now = Date.now();
  const entry = ticker => ({
    ticker,
    next: { date: day(5), hour: 'amc', epsEstimate: 1.23, revenueEstimate: 45600000000, quarter: 1, year: 2027 },
    last: { date: day(-80), hour: 'amc', epsActual: 1.3, epsEstimate: 1.2, revenueActual: 44000000000, revenueEstimate: 43000000000, quarter: 4, year: 2026 },
    history: [1, 2, 3, 4].map(q => ({ period: `2026-0${q * 2}-28`, quarter: q, year: 2026, actual: 1.3, estimate: 1.2, surprisePct: 8.3 })),
    analyst: [{ period: day(-10), strongBuy: 10, buy: 12, hold: 8, sell: 2, strongSell: 1 }],
    calendarFetchedAt: now, historyFetchedAt: now, analystFetchedAt: now,
  });
  localStorage.setItem('pg:me:earnings-v2', JSON.stringify(Object.fromEntries(['AAPL', 'KO', 'JPM'].map(t => [t, entry(t)]))));
}

async function check(page, where) {
  await page.waitForTimeout(250);
  const found = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out = [];
    const extra = document.documentElement.scrollWidth - width;
    if (extra > 0) out.push(`page scrolls sideways by ${extra}px`);
    const name = el => `${el.tagName.toLowerCase()}.${el.className?.baseVal ?? el.className} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40)}"`;
    const root = document.querySelector('[role=dialog]') ?? document.body;
    for (const el of root.querySelectorAll('*')) {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!box.width || !box.height || style.visibility === 'hidden' || el.closest('.sr-only, svg')) continue;
      if (box.right > width + 1 || box.left < -1) out.push(`off screen: ${name(el)}`);
      if (/auto|scroll/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1 && !el.matches('input, textarea')) out.push(`scrolls inside: ${name(el)}`);
      if (el.matches('button, a, select, summary, input:not([type=checkbox], [type=radio], [type=file], [type=range])')) {
        if (box.height < 43.5 || (el.matches('button, a') && box.width < 43.5)) out.push(`under 44px (${Math.round(box.width)}x${Math.round(box.height)}): ${name(el)}`);
      }
    }
    return out;
  });
  for (const f of found) problems.add(`${where}: ${f}`);
}

for (const width of [375, 390, 768]) {
  const phone = width < 768;
  const context = await browser.newContext({ ...devices['iPhone 13'], viewport: { width, height: phone ? 844 : 1024 } });
  await context.addInitScript(l => localStorage.setItem('pg:language', l), lang);
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  const tap = (name, scope = page) => scope.getByRole('button', { name, exact: true }).first().click();
  const close = () => page.keyboard.press('Escape');
  const at = label => check(page, `${width} ${label}`);

  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(8000);
  await at('empty');
  await tap(w.empty.importCsv); await at('import');
  // A fictional backup file, walked up to the last step without importing it.
  const csv = `Account,Ticker,Name,Shares,Avg Cost (per share),Last Price,Asset Type\n${LONG_NAME},AAPL,Apple,1234567,150,200,stock\n${LONG_NAME},SPAXX,Cash,1000000,1,1,cash`;
  await page.locator('input[type=file]').setInputFiles({ name: 'papergains-2026-01-01.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  for (let step = 1; step <= 4; step++) {
    await page.waitForTimeout(300);
    await at(`import step ${step}`);
    const next = page.getByRole('dialog').locator('.btn-primary:enabled');
    const name = await next.count() ? await next.last().textContent() : '';
    if (!name || [w.importing.importSelected, w.importing.yesUpdate].includes(name.trim())) break;
    await next.last().click();
  }
  await close();
  await tap(w.empty.addManually); await at('manual name');
  await page.locator('#manual-account').fill(LONG_NAME);
  await page.getByRole('dialog').locator('.btn-primary').click();
  await page.locator('#manual-ticker').fill('AAPL');
  await page.locator('#manual-shares').fill('1234567');
  await page.locator('#manual-cost').fill('1234.56');
  await page.getByRole('dialog').locator('#manual-type ~ button, .btn-primary').first().click();
  await at('manual list'); await close();
  if (await page.getByRole('dialog').count()) await page.getByRole('dialog').locator('.btn-danger').click();

  await page.evaluate(seedEarnings);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: w.empty.demo }).click();

  // Demo accounts cannot be renamed, so the long name goes straight into storage.
  await page.evaluate(name => {
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, localStorage.getItem(key).replaceAll('Roth IRA', name));
  }, LONG_NAME);
  await page.reload({ waitUntil: 'domcontentloaded' });

  const openMore = async () => { if (phone) await tap(w.nav.more); };
  const openAccounts = async () => {
    if (phone) await openMore(); else await tap(w.nav.expand);
  };
  await openAccounts();
  await at('accounts menu');
  await page.getByRole('button', { name: new RegExp(`^${LONG_NAME}`) }).first().click();
  await at('one account');
  await openAccounts();
  await page.getByRole('button', { name: new RegExp(`^${w.common.allAccounts}`) }).first().click();
  if (!phone) await page.keyboard.press('Escape');

  const shot = async file => { if (shots && width === 390) await page.screenshot({ path: `${shots}/phone-${file}.png` }); };
  await at('portfolio'); await shot('portfolio');
  const aapl = page.getByRole('list', { name: w.sections.holdings }).locator('li', { hasText: 'AAPL' }).locator('button[aria-expanded]');
  await aapl.click();
  await page.getByLabel(w.holdings.decisionFor('AAPL')).selectOption('add');
  await at('holding open');
  await aapl.scrollIntoViewIfNeeded();
  await shot('holdings');
  await page.getByRole('button', { name: w.holdings.snapshot, exact: true }).click(); await at('snapshot'); await close();
  await page.getByRole('button', { name: w.common.edit, exact: true }).click(); await at('edit position'); await close();
  await page.getByRole('list', { name: w.sections.holdings }).getByRole('button', { name: w.common.remove, exact: true }).click(); await at('remove holding'); await tap(w.common.cancel);
  await page.getByLabel(w.board.tickerToWatch).fill('MSFT'); await tap(w.board.watch);
  await tap(w.common.import); await at('import with holdings'); await close();
  await page.getByRole('button', { name: new RegExp(`^${w.sections.recent}`) }).click(); await at('recent changes');
  await tap(w.header.record); await at('trade');
  await tap(w.trade.typeIt);
  await page.locator('#typed-trades').fill(`bought 10 AAPL at 190 in Taxable\nsold 5 KO @ 61 in ${LONG_NAME}\nnonsense-line-that-cannot-be-read-by-anything-at-all`);
  await tap(w.trade.review); await at('typed review'); await close();
  if (phone) {
    await tap(w.header.options); await tap(w.header.customize); await at('options menu'); await shot('menu'); await tap(w.header.options);
  }
  await tap(w.header.buddy); await at('buddy');
  await page.getByRole('tab', { name: w.buddy.ownAi }).click(); await at('own AI'); await tap(w.buddy.closeChat);
  for (const [label, opener] of [['profile', w.nav.profile], ['settings', w.nav.settings], ['sync', new RegExp(`^${w.sync.title}`)]]) {
    await openMore();
    await page.getByRole('button', { name: opener }).click();
    await at(label); await close();
  }
  if (phone) { await tap(w.nav.more); await at('more'); await close(); }

  await page.getByRole('navigation').getByRole('button', { name: w.tabs.earnings }).click();
  await at('earnings');
  await page.locator('.stack-table').first().evaluate(el => el.closest('section').scrollIntoView());
  await shot('earnings');
  await tap(w.earnings.detailsFor('AAPL')); await at('earnings open');
  await page.getByRole('navigation').getByRole('button', { name: w.tabs.analytics }).click();
  await page.evaluate(() => window.scrollTo(0, 0));
  await at('overview');
  await tap(w.signals.settings); await at('signal settings');
  await tap(w.app.ideas); await at('ideas');
  await page.getByRole('heading', { name: new RegExp(`^${w.ideas.cashWaiting('')}`) }).evaluate(el => el.closest('section').scrollIntoView());
  await shot('ideas');
  await openAccounts();
  await page.getByRole('button', { name: new RegExp(`^${LONG_NAME}`) }).first().click();
  await at('ideas one account');

  // The playground, with made-up prices so it can be filled in without any API.
  await page.route('**/api/finnhub?**', route => route.fulfill({ json: { c: 100, dp: 0, t: Math.floor(Date.now() / 1000) } }));
  await page.route('**/api/history?**', route => route.fulfill({ json: { closes: [], splits: [] } }));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('navigation').getByRole('button', { name: w.tabs.playground }).click();
  await at('playground start');
  await tap(w.playground.start);
  await tap(w.playground.buy); await at('pretend buy');
  await page.getByRole('dialog').locator('input:not([readonly])').first().fill('AAPL');
  await page.getByRole('dialog').locator('input[inputmode=decimal]').fill('500');
  await page.getByRole('dialog').locator('button[type=submit]:enabled').click();
  await page.getByRole('list', { name: w.playground.holdingsList }).waitFor();
  await at('playground'); await shot('playground');
  await tap(w.playground.sellOf('AAPL')); await at('pretend sell'); await close();
  await tap(w.playground.startOver); await at('start over'); await close();

  // "How past ideas did" needs holdings of your own (it is hidden in the demo), a log and made-up closes.
  await page.route('**/api/history?**', route => {
    const ticker = new URL(route.request().url()).searchParams.get('ticker');
    const close = (days, price) => ({ date: new Date(Date.now() - days * 86400000).toISOString().slice(0, 10), close: price });
    return ticker === 'PEP' ? route.fulfill({ status: 502, json: {} })
      : route.fulfill({ json: { closes: [close(40, 100), close(0, ticker === 'VOO' ? 103 : 1234567)], splits: [] } });
  });
  await page.evaluate(name => {
    const date = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const holdings = [{ id: 'manual-1', ticker: 'AAPL', shares: 1, lastPrice: 100, account: name, assetType: 'stock' }];
    localStorage.setItem('pg:me:portfolio', JSON.stringify({ userId: 'me', holdings, quotes: {}, dryPowder: null, updatedAt: 1 }));
    const idea = (ticker, long) => ({ ticker, name: long, sector: 'Consumer', kind: 'company', date });
    localStorage.setItem('pg:me:idea-log', JSON.stringify([
      idea('BRK.B', 'Berkshire Hathaway'), idea('VOO', 'Vanguard S&P 500 ETF'), idea('PEP', 'PepsiCo'), idea('PEG', 'Public Service Enterprise'),
    ]));
  }, LONG_NAME);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByRole('navigation').getByRole('button', { name: w.tabs.analytics }).click();
  await tap(w.app.ideas);
  await page.getByText(w.ideaRecord.leftOut(1)).waitFor();
  await tap(w.ideaRecord.showAll(4)); await at('past ideas');
  await page.getByRole('heading', { name: w.ideaRecord.title }).evaluate(el => el.closest('section').scrollIntoView());
  await shot('past-ideas');
  await context.close();
}

await browser.close();
if (problems.size) {
  console.error([...problems].join('\n'));
  process.exit(1);
}
console.log('No sideways overflow or small tap targets.');
