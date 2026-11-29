/* Exercita criação/conversão, escopo das alterações e comparação com a UI real da prévia. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { chromium } = require('playwright-core');
const url = process.env.PRUMO_URL || 'http://127.0.0.1:8000';
const storageKey = 'prumo.finance.v1.personal';
const legacy = {
  version: 1,
  goals: [],
  transactions: [
    {
      id: 'internet',
      type: 'expense',
      category: 'moradia',
      title: 'Internet de casa',
      date: '2025-12-31',
      cents: 10000,
    },
    {
      id: 'mercado',
      type: 'expense',
      category: 'alimentacao',
      title: 'Mercado',
      date: '2025-12-02',
      cents: 5000,
    },
    {
      id: 'salario',
      type: 'income',
      category: 'salario',
      title: 'Salário',
      date: '2025-12-10',
      cents: 200000,
    },
  ],
};
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--no-zygote'],
  });
  try {
    const ctx = await browser.newContext({
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      viewport: { width: 390, height: 844 },
    });
    await ctx.addInitScript(
      ({ k, old }) => {
        if (localStorage.getItem(k) === null) {
          localStorage.setItem(k, JSON.stringify(old));
          localStorage.setItem('prumo.mode', 'personal');
        }
      },
      { k: storageKey, old: legacy },
    );
    const p = await ctx.newPage(),
      errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.setDefaultTimeout(5000);
    const raw = () => p.evaluate((k) => localStorage.getItem(k), storageKey);
    const read = async () => JSON.parse(await raw());
    const money = (n) => p.evaluate((n) => Finance.money(n), n);
    const sum = (m) =>
      p.evaluate(({ k, m }) => Finance.totals(JSON.parse(localStorage.getItem(k)), m).expense, {
        k: storageKey,
        m,
      });
    const click = (name) => p.locator(`[data-action="${name}"]:visible`).first().click();
    const nav = (name) => p.locator(`nav [data-nav="${name}"]:visible`).first().click();
    const submit = (id) => p.locator(`#${id} button[type="submit"]`).click();
    async function pick(month) {
      await click('month');
      const year = Number(month.slice(0, 4));
      let current = Number(await p.locator('.month-year strong').textContent());
      while (current !== year) {
        current += Math.sign(year - current);
        await p.locator(`[data-action="year"][data-value="${current}"]`).click();
      }
      await p.locator(`.months [data-value="${month}"]`).click();
    }
    await p.goto(url);
    await p.locator('main h1').waitFor();
    assert.equal((await read()).version, 1, 'a leitura não regrava a base antiga');
    await pick('2025-12');
    await nav('transactions');
    await p.locator('.ledger-row[data-id="internet"]').click();
    await p.locator('[name="repeat"]').check();
    await submit('tx-form');
    const converted = await read();
    assert.equal(converted.version, 2);
    assert.equal(converted.fixedExpenses.length, 1);
    assert.equal(converted.transactions.length, 2);
    assert.equal(await sum('2025-12'), 15000);
    assert.equal(await p.locator('.ledger-row[data-action="edit-fixed"]').count(), 1);
    assert.equal(await p.locator('.fixed-summary-amount').textContent(), await money(10000));
    // Atalho de criação de um fixo novo. A mudança para receita desarma a repetição.
    await click('new-fixed');
    assert.ok(await p.locator('[name="repeat"]').isChecked());
    await p.locator('[data-action="tx-type"][data-value="income"]').click();
    assert.ok(await p.locator('[name="repeat"]').isDisabled());
    assert.ok(!(await p.locator('[name="repeat"]').isChecked()));
    await p.keyboard.press('Escape');
    await nav('overview');
    await p.getByRole('button', { name: 'Comparar mês seguinte' }).click();
    assert.deepEqual(await p.locator('.compare-period b').allTextContents(), [
      'Dez 2025',
      'Jan 2026',
    ]);
    assert.deepEqual(await p.locator('.compare-value').allTextContents(), [
      await money(15000),
      await money(10000),
    ]);
    await click('compare-set');
    assert.equal(await p.locator('#compare-measure').inputValue(), 'cat:alimentacao');
    assert.match(await p.locator('.compare-change span').textContent(), /100% a menos/);
    await p.locator('#compare-measure').selectOption('fixed');
    assert.deepEqual(await p.locator('.compare-value').allTextContents(), [
      await money(10000),
      await money(10000),
    ]);
    assert.match(await p.locator('.compare-change span').textContent(), /sem alteração/);
    await p.locator('.bar-col[data-value="2025-12"]').click();
    assert.deepEqual(await p.locator('.compare-period b').allTextContents(), [
      'Nov 2025',
      'Dez 2025',
    ]);
    assert.equal(await p.locator('#compare-measure').inputValue(), 'fixed');
    await p.getByRole('button', { name: 'Comparar mês seguinte' }).click();
    await nav('transactions');
    await click('show-fixed');
    await click('edit-fixed');
    await p.locator('#fixed-form [name="cents"]').fill('120,00');
    assert.ok(await p.locator('[name="scope"][value="month"]').isChecked());
    await submit('fixed-form');
    assert.equal(await sum('2026-01'), 12000);
    assert.equal(await sum('2026-02'), 10000);
    assert.equal(await sum('2025-12'), 15000);
    await pick('2026-02');
    await click('edit-fixed');
    await p.locator('#fixed-form [name="cents"]').fill('155,55');
    await p.locator('[name="scope"][value="forward"]').check();
    await submit('fixed-form');
    assert.equal(await sum('2026-03'), 15555);
    assert.equal(await sum('2026-01'), 12000);
    await pick('2026-03');
    await click('edit-fixed');
    await click('remove-fixed');
    await click('confirm');
    assert.equal(await sum('2026-03'), 0);
    assert.equal(await sum('2026-04'), 15555);
    assert.ok((await p.locator('.ledger-row').textContent()).includes('Não lançado'));
    await click('edit-fixed');
    await submit('fixed-form');
    assert.equal(await sum('2026-03'), 15555);
    await pick('2026-04');
    await click('edit-fixed');
    await p.locator('[name="scope"][value="forward"]').check();
    await click('remove-fixed');
    await p.locator('.sheet .form-actions [data-action="back"]').click();
    assert.ok(await p.locator('[name="scope"][value="forward"]').isChecked());
    assert.equal(await sum('2026-05'), 15555);
    await click('remove-fixed');
    await click('confirm');
    assert.equal(await sum('2026-04'), 0);
    assert.equal(await sum('2026-05'), 0);
    assert.equal(await sum('2026-03'), 15555);
    // Segunda regra via Novo gasto, criada em outro mês; não é uma transação avulsa.
    await click('new-tx');
    await p.locator('#tx-form [name="title"]').fill('Mensalidade');
    await p.locator('#tx-form [name="date"]').fill('2026-05-12');
    await p.locator('#tx-form [name="cents"]').fill('40,10');
    await p.locator('#tx-form [name="repeat"]').check();
    await submit('tx-form');
    assert.equal(await sum('2026-05'), 4010);
    assert.equal(await sum('2030-08'), 4010);
    const bytes = await raw();
    await p.reload();
    await pick('2030-08');
    await nav('transactions');
    assert.equal(await p.locator('.ledger-row').count(), 1);
    await pick('2026-05');
    await pick('2030-08');
    assert.equal(await raw(), bytes, 'navegação não duplica lançamentos');
    // Backup completo com exceção, reajuste e encerramento; restaura também a base 1.x.
    await p.locator('.mode-btn').click();
    const wait = p.waitForEvent('download');
    await click('export');
    const saved = await wait;
    const backup = JSON.parse(await fs.readFile(await saved.path(), 'utf8'));
    assert.deepEqual(backup, await read());
    const restore = async (data) => {
      await p
        .locator('#backup-file')
        .setInputFiles({
          name: 'prumo.json',
          mimeType: 'application/json',
          buffer: Buffer.from(JSON.stringify(data)),
        });
      await click('confirm');
    };
    await restore(legacy);
    assert.equal((await read()).fixedExpenses.length, 0);
    assert.deepEqual((await read()).transactions, legacy.transactions);
    await p.locator('.mode-btn').click();
    await restore(backup);
    assert.deepEqual(await read(), backup);
    assert.equal(await sum('2026-01'), 12000);
    assert.equal(await sum('2026-04'), 0);
    assert.equal(await sum('2030-08'), 4010);
    await pick('2026-05');
    await p.locator('#compare-measure').selectOption('fixed');
    assert.match(await p.locator('.compare-change span').textContent(), /zerado/);
    assert.ok(!(await p.locator('.comparison-panel').innerText()).match(/NaN|Infinity/));
    assert.deepEqual(errors, []);
    console.log(
      'OK: conversão e criação de fixos, edição mensal/futura, pular, reativar, encerrar, comparação real, migração e backup.',
    );
    await ctx.close();
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
