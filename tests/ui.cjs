/* Teste de ponta a ponta da interface. Use a prévia local (npm run dev). */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const palette = require('./palette.cjs');
const base = process.env.PRUMO_URL || 'http://127.0.0.1:8000';
const apk = path.resolve(__dirname, '../apk/Prumo.apk');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--no-zygote'],
  });
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-ui-'));
  const errors = [];
  try {
    const context = await browser.newContext({
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      viewport: { width: 1280, height: 860 },
      colorScheme: 'light', // o tema do Prumo é escuro também em um sistema claro
    });
    const page = await context.newPage();
    page.setDefaultTimeout(4500);
    page.on('pageerror', (e) => errors.push(e.message));
    const action = (name) => page.locator(`[data-action="${name}"]:visible`).first();
    const click = async (name) => action(name).click();
    const submit = async (id) => page.locator(`#${id} button[type="submit"]`).click();
    const fill = (id, name, value) => page.locator(`#${id} [name="${name}"]`).fill(value);
    const nav = (name) => page.locator(`nav [data-nav="${name}"]:visible`).first().click();
    const personal = () =>
      page.evaluate(() => JSON.parse(localStorage.getItem('prumo.finance.v1.personal')));
    const summary = () =>
      page.evaluate(() =>
        Finance.totals(JSON.parse(localStorage.getItem('prumo.finance.v1.personal')), '2026-02'),
      );
    const heading = () => page.locator('main h1').textContent();
    await page.goto(base);
    await page.locator('main h1').waitFor();
    assert.equal(await heading(), 'Visão geral');
    assert.equal(await page.locator('.mode-btn').textContent(), 'Demonstração');
    assert.equal(await page.locator('.bar-col').count(), 6);
    await palette.overview(page);
    await page.locator('#chart-range').selectOption('3');
    assert.equal(await page.locator('.bar-col').count(), 3);
    const demoBefore = await page.evaluate(() => localStorage.getItem('prumo.finance.v1.demo'));
    for (const width of [320, 390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        `horizontal overflow at ${width}`,
      );
    }
    await page.setViewportSize({ width: 390, height: 820 });
    await page.locator('.mode-btn').click();
    await page.locator('[data-action="mode"][data-value="personal"]').click();
    assert.deepEqual((await personal()).transactions, []);
    await click('new-tx');
    await palette.form(page);
    await page.locator('[data-action="tx-type"][data-value="income"]').click();
    await fill('tx-form', 'title', 'Salário de teste');
    await fill('tx-form', 'cents', '2.500,50');
    await fill('tx-form', 'date', '2026-02-05');
    await submit('tx-form');
    await click('new-tx');
    await fill('tx-form', 'title', 'Feira <local>');
    await fill('tx-form', 'cents', '0');
    await submit('tx-form');
    assert.ok((await page.locator('#form-error').textContent()).includes('positivo'));
    await fill('tx-form', 'cents', '120,35');
    await fill('tx-form', 'date', '2026-02-10');
    await submit('tx-form');
    assert.deepEqual(await summary(), { income: 250050, expense: 12035, balance: 238015 });
    await nav('transactions');
    await page.locator('#tx-search').fill('FEIRA');
    assert.equal(await page.locator('.ledger-row').count(), 1);
    assert.ok((await page.locator('.ledger-row').textContent()).includes('Feira <local>'));
    await page.locator('#filter-type').selectOption('income');
    assert.equal(await page.locator('.ledger-row').count(), 0);
    await click('clear-filters');
    await page.locator('#filter-category').selectOption('alimentacao');
    assert.equal(await page.locator('.ledger-row').count(), 1);
    await page.locator('.ledger-row').click();
    await fill('tx-form', 'cents', '125,50');
    await submit('tx-form');
    assert.equal((await summary()).balance, 237500);
    await click('month');
    assert.equal(await page.locator('.months .selected').textContent(), 'Fevereiro');
    await page.locator('[data-action="pick-month"][data-value="2026-03"]').click();
    assert.equal(await page.locator('.ledger-row').count(), 0);
    await click('month');
    await page.locator('[data-action="pick-month"][data-value="2026-02"]').click();
    assert.equal(await page.locator('.ledger-row').count(), 2);
    await nav('goals');
    await click('new-goal');
    await fill('goal-form', 'name', 'Bicicleta nova');
    await fill('goal-form', 'target', '2.000,00');
    await fill('goal-form', 'initial', '100,25');
    await fill('goal-form', 'deadline', '2027-08-31');
    await submit('goal-form');
    await click('deposit');
    await fill('deposit-form', 'cents', '250,75');
    await fill('deposit-form', 'date', '2026-02-15');
    await submit('deposit-form');
    assert.equal(await page.locator('.deposit-row').count(), 2);
    let g = (await personal()).goals[0];
    assert.equal(
      g.deposits.reduce((n, p) => n + p.cents, 0),
      35100,
    );
    assert.equal((await summary()).balance, 237500);
    await click('edit-goal');
    await fill('goal-form', 'name', 'Minha bicicleta');
    await submit('goal-form');
    assert.equal((await personal()).goals[0].deposits.length, 2);
    await click('deposit');
    await fill('deposit-form', 'cents', '1649');
    await submit('deposit-form');
    assert.equal(await page.locator('.detail-summary .percent').textContent(), '100%');
    await page.locator('.deposit-row').filter({ hasText: '1.649,00' }).locator('button').click();
    await click('confirm');
    assert.equal(await page.locator('.detail-summary .percent').textContent(), '17%');
    await page.keyboard.press('Escape');
    await page.reload();
    await nav('goals');
    assert.ok((await page.locator('.goal-card').textContent()).includes('Minha bicicleta'));
    // Exportação real e restauração com validação e confirmação.
    await page.locator('.mode-btn').click();
    const pending = page.waitForEvent('download');
    await click('export');
    const download = await pending;
    const filename = path.join(temp, 'backup.json');
    await download.saveAs(filename);
    const exported = JSON.parse(await fs.readFile(filename, 'utf8'));
    assert.deepEqual(exported, await personal());
    await page
      .locator('#backup-file')
      .setInputFiles({
        name: 'ruim.json',
        mimeType: 'application/json',
        buffer: Buffer.from('{"version":42}'),
      });
    await page.locator('#form-error:not(:empty)').waitFor();
    assert.ok((await page.locator('#form-error').textContent()).includes('inválido'));
    assert.deepEqual(await personal(), exported);
    await page.locator('#backup-file').setInputFiles(filename);
    await page.locator('.sheet .form-actions [data-action="back"]').click();
    assert.deepEqual(await personal(), exported);
    await page.locator('#backup-file').setInputFiles(filename);
    await click('confirm');
    assert.deepEqual(await personal(), exported);
    await nav('goals');
    await click('goal-detail');
    await click('edit-goal');
    await click('delete-goal');
    await click('confirm');
    assert.equal((await personal()).goals.length, 0);
    assert.equal((await personal()).transactions.length, 2);
    await nav('transactions');
    await click('month');
    const year = Number(await page.locator('.month-year strong').textContent());
    if (year !== 2026) {
      for (let y = year; y !== 2026; y += Math.sign(2026 - year))
        await page
          .locator(`[data-action="year"][data-value="${y + Math.sign(2026 - year)}"]`)
          .click();
    }
    await page.locator('[data-action="pick-month"][data-value="2026-02"]').click();
    await page.locator('.ledger-row').first().click();
    await click('delete-tx');
    await click('confirm');
    assert.equal((await personal()).transactions.length, 1);
    assert.equal(
      await page.evaluate(() => localStorage.getItem('prumo.finance.v1.demo')),
      demoBefore,
    );
    // Um formulário antigo não pode apagar um lançamento salvo em outra aba.
    const older = await context.newPage();
    await older.goto(base);
    await older.locator('[data-action="new-tx"]').first().click();
    await older.locator('#tx-form [name="title"]').fill('Formulário antigo');
    await older.locator('#tx-form [name="cents"]').fill('25,00');
    await click('new-tx');
    await fill('tx-form', 'title', 'Lançamento mais recente');
    await fill('tx-form', 'cents', '2,50');
    await submit('tx-form');
    await older.locator('#tx-form button[type="submit"]').click();
    assert.ok((await older.locator('#form-error').textContent()).includes('outra janela'));
    assert.ok((await personal()).transactions.some(t => t.title === 'Lançamento mais recente'));
    assert.ok(!(await personal()).transactions.some(t => t.title === 'Formulário antigo'));
    await older.close();
    const apkResponse = await context.request.get(base + '/apk/Prumo.apk');
    assert.equal(apkResponse.status(), 200);
    assert.deepEqual(await apkResponse.body(), await fs.readFile(apk));
    console.log(
      'OK: interface responsiva, transações, filtros, saldo, metas, aportes, persistência, cópias e download do APK.',
    );
    await context.close();

    // Exercita os assets extraídos do APK na mesma origem virtual da Activity,
    // sem rede. Isso não substitui a instalação em aparelho Android.
    execFileSync('unzip', ['-q', apk, 'assets/*', '-d', temp]);
    const offline = await browser.newContext({
      viewport: { width: 360, height: 720 },
      colorScheme: 'dark',
      locale: 'pt-BR',
    });
    const types = {
      '.html': 'text/html',
      '.css': 'text/css',
      '.js': 'application/javascript',
      '.woff2': 'font/woff2',
      '.svg': 'image/svg+xml',
    };
    await offline.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      assert.equal(url.origin, 'https://appassets.androidplatform.net');
      const f = path.join(temp, 'assets', url.pathname);
      await route.fulfill({ contentType: types[path.extname(f)], path: f });
    });
    const app = await offline.newPage();
    app.on('pageerror', (e) => errors.push(e.message));
    await app.goto('https://appassets.androidplatform.net/index.html');
    await app.locator('main h1').waitFor();
    assert.equal(await app.locator('.mode-btn').textContent(), 'Espaço pessoal');
    await palette.overview(app);
    assert.equal(await app.locator('a[download]').count(), 0);
    assert.equal(
      await app.locator('.balance .amount').textContent(),
      await app.evaluate(() => Finance.money(0)),
    );
    await app.locator('[data-action="new-tx"]').first().click();
    await palette.form(app);
    assert.equal(await app.evaluate(() => window.prumoBack()), true);
    assert.equal(await app.locator('.sheet').count(), 0);
    assert.equal(await app.evaluate(() => window.prumoBack()), false);
    await app.locator('nav [data-nav="transactions"]:visible').click();
    await app.locator('[data-action="new-fixed"]').click();
    await app.locator('#tx-form [name="title"]').fill('Assinatura offline');
    await app.locator('#tx-form [name="cents"]').fill('90,00');
    await app.locator('#tx-form [name="date"]').fill('2026-01-31');
    await app.locator('#tx-form button[type="submit"]').click();
    await app.locator('nav [data-nav="overview"]:visible').click();
    await app.locator('.compare-nav [data-value="1"]').click();
    await app.locator('#compare-measure').selectOption('fixed');
    const monthly = await app.evaluate(() => Finance.money(9000));
    assert.deepEqual(await app.locator('.compare-value').allTextContents(), [monthly, monthly]);
    assert.deepEqual(await app.locator('.compare-period b').allTextContents(), ['Jan 2026', 'Fev 2026']);
    await offline.close();
    assert.deepEqual(errors, []);
    console.log(
      'OK: o APK inicia no espaço pessoal e compara gastos fixos entre meses sem recursos externos.',
    );
  } finally {
    await browser.close();
    await fs.rm(temp, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
