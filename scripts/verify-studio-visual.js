const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, '.studio-run', 'screenshots');
fs.mkdirSync(outDir, { recursive: true });

const frontendUrl = 'http://localhost:4200';
const results = [];
const errors = [];

const record = (name, ok, details = '') => {
  results.push({ name, ok, details });
  if (!ok) errors.push(`${name}: ${details}`);
};

(async () => {
  const loginUrl = execFileSync(process.execPath, [path.join(root, 'scripts/create-studio-login-url.js')], { encoding: 'utf8' }).trim();
  const fallbackChrome = path.join(os.homedir(), 'AppData', 'Local', 'ms-playwright', 'chromium-1234', 'chrome-win64', 'chrome.exe');
  const browser = await chromium.launch({ headless: true, executablePath: fs.existsSync(fallbackChrome) ? fallbackChrome : undefined });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, locale: 'fr-FR' });
  const consoleErrors = [];
  const failedRequestUrls = [];
  page.on('requestfailed', (request) => failedRequestUrls.push(request.url()));
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 300));
  });
  page.on('pageerror', (error) => consoleErrors.push(String(error).slice(0, 300)));

  await page.goto(loginUrl, { waitUntil: 'networkidle', timeout: 60000 });
  await page.goto(`${frontendUrl}/social-studio`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(2500);

  const dashboardChecks = [
    ['dashboard title', 'Tableau de bord'],
    ['dashboard refresh', 'Actualiser'],
    ['dashboard networks', 'Comptes et réseaux'],
    ['dashboard latest', 'Dernières publications'],
    ['dashboard operations', 'Suivi opérationnel'],
  ];
  for (const [name, text] of dashboardChecks) {
    record(name, await page.getByText(text, { exact: false }).first().isVisible().catch(() => false), `missing text ${text}`);
  }
  record('dashboard project selector', await page.getByLabel('Filtrer par projet').or(page.getByText('Tous les projets').first()).first().isVisible().catch(() => false));
  await page.screenshot({ path: path.join(outDir, 'dashboard-desktop.png'), fullPage: true });

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  record('dashboard no horizontal overflow', overflow <= 1, `overflow ${overflow}px`);

  await page.getByRole('button', { name: '7 j' }).click().catch(() => null);
  await page.waitForTimeout(900);
  record('dashboard period filter remains stable', await page.getByText('Évolution des performances').isVisible().catch(() => false));
  await page.getByRole('button', { name: 'Personnalisée' }).click().catch(() => null);
  await page.waitForTimeout(400);
  record('dashboard custom period inputs', await page.getByLabel('Date de début').isVisible().catch(() => false));
  await page.getByRole('button', { name: '30 j' }).click().catch(() => null);
  await page.waitForTimeout(700);
  await page.getByLabel('Filtrer par projet').selectOption({ label: 'Pianity' }).catch(() => null);
  await page.waitForTimeout(900);
  record('dashboard empty project state', await page.getByText('Aucun compte dans cette sélection').first().isVisible().catch(() => false));
  await page.getByLabel('Filtrer par projet').selectOption({ label: 'Tous les projets' }).catch(() => null);
  await page.waitForTimeout(700);

  await page.goto(`${frontendUrl}/studio/publications`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  record('publications page', await page.getByRole('heading', { name: 'Publications' }).first().isVisible().catch(() => false));
  record('publications search', await page.getByPlaceholder(/Rechercher/i).isVisible().catch(() => false));
  const cardCount = await page.locator('[data-testid=\"studio-publication-card\"]').count();
  record('publications gallery cards', cardCount > 0, `cards ${cardCount}`);
  await page.screenshot({ path: path.join(outDir, 'publications-desktop.png'), fullPage: true });

  const firstCard = page.locator('[data-testid="studio-publication-card"]').first();
  if (await firstCard.isVisible().catch(() => false)) {
    await firstCard.click();
    await page.waitForTimeout(1200);
    record('publication detail opens', await page.getByText('Historique des relevés').first().isVisible().catch(() => false));
    await page.screenshot({ path: path.join(outDir, 'publication-detail.png'), fullPage: true });
    await page.getByRole('button', { name: 'Fermer le détail' }).click().catch(() => page.keyboard.press('Escape'));
  } else {
    record('publication detail opens', false, 'no gallery card visible');
  }

  await page.getByRole('button', { name: 'Tableau' }).click().catch(() => null);
  await page.waitForTimeout(500);
  const rowCount = await page.locator('[data-testid="studio-publication-row"]').count();
  record('publications table mode', rowCount > 0, `rows ${rowCount}`);
  await page.screenshot({ path: path.join(outDir, 'publications-table.png'), fullPage: true });

  await page.goto(`${frontendUrl}/studio/statistiques`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  record('statistics page', await page.getByRole('heading', { name: 'Statistiques' }).first().isVisible().catch(() => false));
  record('statistics comparisons', await page.getByText('Comparaison par réseau').first().isVisible().catch(() => false));
  await page.screenshot({ path: path.join(outDir, 'statistics-desktop.png'), fullPage: true });

  await page.goto(`${frontendUrl}/studio/comptes`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  record('accounts page', await page.getByRole('heading', { name: /Comptes/i }).first().isVisible().catch(() => false));
  record('projects visible', await page.getByText('Vintalyze').first().isVisible().catch(() => false));
  await page.screenshot({ path: path.join(outDir, 'accounts-desktop.png'), fullPage: true });

  await page.setViewportSize({ width: 430, height: 900 });
  await page.goto(`${frontendUrl}/social-studio`, { waitUntil: 'networkidle', timeout: 60000 });
  await page.waitForTimeout(1500);
  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  record('mobile no horizontal overflow', mobileOverflow <= 1, `overflow ${mobileOverflow}px`);
  await page.screenshot({ path: path.join(outDir, 'dashboard-mobile.png'), fullPage: true });

  let copilotFailures = failedRequestUrls.filter((url) => url.includes('/copilot/chat')).length;
  const relevantConsoleErrors = consoleErrors.filter((error) => {
    if (error.includes('/copilot/chat') || error.includes('CopilotKit') || error.includes('runtime_info_fetch_failed')) return false;
    if (error.includes('Failed to load resource: net::ERR_FAILED') && copilotFailures > 0) {
      copilotFailures -= 1;
      return false;
    }
    return true;
  });
  record('no page console errors', relevantConsoleErrors.length === 0, relevantConsoleErrors.slice(0, 4).join(' | '));
  await browser.close();

  console.log(JSON.stringify({ ok: errors.length === 0, results, screenshotDir: outDir }, null, 2));
  if (errors.length) process.exitCode = 1;
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
