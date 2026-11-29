/* Fluxo do APK em Chromium: câmera virtual real (Y4M) + documentos sintéticos, sem consultar a SEFAZ. */
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');
const { chromium } = require('playwright-core');
const encodeQR = require('qrcode-generator');
const { key, link, portalHTML, invoiceXML } = require('./fiscal-fixtures.cjs');
const host = 'https://appassets.androidplatform.net',
  apk = path.resolve(__dirname, '../apk/Prumo.apk');
function cameraFrame(text) {
  const qr = encodeQR(0, 'M');
  qr.addData(text);
  qr.make();
  const w = 640,
    h = 480,
    n = qr.getModuleCount(),
    step = Math.floor((h - 64) / n),
    x0 = (w - n * step) >> 1,
    y0 = (h - n * step) >> 1,
    y = Buffer.alloc(w * h, 235);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++)
      if (qr.isDark(r, c))
        for (let j = 0; j < step; j++) {
          const pos = (y0 + r * step + j) * w + x0 + c * step;
          y.fill(16, pos, pos + step);
        }
  return Buffer.concat([
    Buffer.from(`YUV4MPEG2 W${w} H${h} F10:1 Ip A1:1 C420jpeg\nFRAME\n`),
    y,
    Buffer.alloc((w * h) / 2, 128),
  ]);
}
(async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-fiscal-test-'));
  let browser;
  try {
    execFileSync('unzip', ['-q', apk, 'assets/*', '-d', tmp]);
    const video = path.join(tmp, 'cupom.y4m');
    const k = key(),
      qr = link(k + '|3|1');
    await fs.writeFile(video, cameraFrame(qr));
    browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-gpu',
        '--no-zygote',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--use-file-for-fake-video-capture=' + video,
      ],
    });
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      locale: 'pt-BR',
      permissions: ['camera'],
    });
    const types = {
      '.html': 'text/html',
      '.js': 'application/javascript',
      '.css': 'text/css',
      '.json': 'application/json',
      '.png': 'image/png',
      '.svg': 'image/svg+xml',
      '.xml': 'application/xml',
      '.woff2': 'font/woff2',
    };
    await ctx.route('**/*', async (r) => {
      const url = new URL(r.request().url());
      assert.equal(url.origin, host);
      const f = path.join(tmp, 'assets', url.pathname);
      await r.fulfill({ path: f, contentType: types[path.extname(f)] });
    });
    await ctx.addInitScript(() => {
      window.requests = [];
      window.cancelled = [];
      window.PrumoFiscal = {
        consultar: (id, url, uf) => window.requests.push({ id, url, uf }),
        cancelar: (id) => window.cancelled.push(id),
      };
      const acquire = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (opts) => {
        if (window.denyCamera) throw new DOMException('Teste de permissão', 'NotAllowedError');
        const s = await acquire(opts);
        window.tracks = s.getTracks();
        return s;
      };
    });
    const page = await ctx.newPage(),
      errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.goto(host + '/index.html');
    const scan = () => page.locator('[data-action="scan-receipt"]').click();
    const close = () => page.keyboard.press('Escape');
    const tx = () =>
      page.evaluate(
        () => JSON.parse(localStorage.getItem('prumo.finance.v1.personal')).transactions,
      );
    const paste = async (v) => {
      await page.locator('#scan-paste').click();
      await page.locator('#scan-code-form textarea').fill(v);
      await page.locator('#scan-code-form button').click();
    };
    const reply = async (n, body) => {
      await page.waitForFunction((n) => requests.length >= n, n);
      await page.evaluate(({ n, b64 }) => window.prumoFiscalReply(requests[n - 1].id, b64), {
        n,
        b64: body === null ? null : Buffer.from(body).toString('base64'),
      });
    };
    await page.locator('[data-action="new-tx"][data-value="manual"]').click();
    assert.equal(await page.locator('#sheet-title').textContent(), 'Novo gasto');
    assert.equal(await page.locator('.expense-toggle.selected').count(), 1);
    await close();
    await page.getByRole('button', { name: 'Nova meta', exact: true }).first().click();
    assert.ok(await page.locator('#goal-form').isVisible());
    await close();
    await scan();
    await page.evaluate(() => (window.denyCamera = true));
    await page.locator('#scan-camera').click();
    await page.locator('#form-error:not(:empty)').waitFor();
    assert.match(await page.locator('#form-error').textContent(), /não autorizada/);
    assert.equal((await tx()).length, 0);
    await page.evaluate(() => (window.denyCamera = false));
    await page.locator('#scan-camera').click();
    await reply(1, portalHTML(k));
    await page.locator('.receipt-result').waitFor();
    assert.equal(await page.evaluate(() => requests[0].uf), '42');
    assert.ok(await page.evaluate(() => tracks.every((t) => t.readyState === 'ended')));
    let [t] = await tx();
    assert.deepEqual(
      [t.title, t.date, t.cents, t.category],
      ['Auto Posto Exemplo', '2026-11-22', 17327, 'transporte'],
    );
    assert.ok(!JSON.stringify(t).includes(k));
    await page.locator('.sheet [data-action="edit-tx"]').click();
    await page.locator('#tx-category').selectOption('outros');
    await page.locator('#tx-form button[type="submit"]').click();
    const id = t.id,
      ref = t.receipt;
    await page.reload();
    await scan();
    await page
      .locator('#scan-file')
      .setInputFiles(path.join(tmp, 'assets/examples/cupom-exemplo.png'));
    await page.locator('.receipt-result').waitFor();
    assert.equal(await page.locator('#sheet-title').textContent(), 'Nota já registrada');
    assert.equal((await tx()).length, 1);
    assert.deepEqual((await tx())[0].receipt, ref);
    assert.equal((await tx())[0].id, id);
    assert.equal(await page.evaluate(() => requests.length), 0);
    await close();
    // Falha de consulta: não inventar preço, data nem categoria. XML posterior precisa ter a mesma chave.
    const k2 = key({ number: 2, issuer: '00000000000001' });
    await scan();
    await paste(link(k2 + '|3|1'));
    await reply(1, null);
    await page.locator('#receipt-review').waitFor();
    assert.equal(await page.locator('#receipt-review [name="cents"]').inputValue(), '');
    assert.equal(await page.locator('#receipt-review [name="date"]').inputValue(), '');
    assert.equal((await tx()).length, 1);
    await page
      .locator('#receipt-xml')
      .setInputFiles({
        name: 'outra.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(invoiceXML(k, 'Teste', [])),
      });
    await page.locator('#form-error:not(:empty)').waitFor();
    assert.equal((await tx()).length, 1);
    await page
      .locator('#receipt-xml')
      .setInputFiles({
        name: 'correta.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(invoiceXML(k2, 'Farmácia Exemplo', ['Dipirona'])),
      });
    await page.locator('.receipt-result').waitFor();
    assert.equal((await tx())[1].category, 'saude');
    assert.equal((await tx())[1].cents, 1830);
    await close();
    // Itens mistos exigem escolha explícita.
    const k3 = key({ number: 3 });
    await scan();
    await page
      .locator('#scan-file')
      .setInputFiles({
        name: 'mista.xml',
        mimeType: 'application/xml',
        buffer: Buffer.from(invoiceXML(k3, 'Loja Exemplo', ['Arroz', 'Gasolina'])),
      });
    await page.locator('#receipt-review').waitFor();
    assert.equal(await page.locator('#receipt-review select').inputValue(), '');
    assert.equal((await tx()).length, 2);
    await page.locator('#receipt-review select').selectOption('outros');
    await page.locator('#receipt-review [type="submit"]').click();
    await page.locator('.receipt-result').waitFor();
    assert.equal((await tx()).length, 3);
    await close();
    // Fechar o leitor durante uma consulta invalida a resposta atrasada.
    const k4 = key({ number: 4 });
    await scan();
    await paste(link(k4 + '|3|1'));
    await page.waitForFunction(() => requests.length === 2);
    await close();
    await reply(2, portalHTML(k4));
    assert.equal((await tx()).length, 3);
    assert.equal(await page.locator('.sheet').count(), 0);
    assert.ok((await page.evaluate(() => cancelled)).length > 0);
    await scan();
    await paste(link(k4 + '|3|1'));
    await reply(3, portalHTML(k4) + '<p>NFC-e cancelada</p>');
    await page.locator('#form-error:not(:empty)').waitFor();
    assert.match(await page.locator('#form-error').textContent(), /cancelada/);
    assert.equal((await tx()).length, 3);
    await close();
    // Com a consulta desmarcada, uma chave on-line isolada nunca vira gasto nem gera requisição.
    await scan();
    await page.locator('#scan-online').uncheck();
    await paste(link(k4 + '|3|1'));
    await page.locator('#receipt-review').waitFor();
    assert.equal(await page.evaluate(() => requests.length), 3);
    await close();
    assert.equal((await tx()).length, 3);
    assert.deepEqual(errors, []);
    console.log(
      'OK: QR em vídeo e foto, consulta simulada, classificação, revisão, edição, duplicatas, cancelamento e persistência no APK.',
    );
  } finally {
    if (browser) await browser.close();
    await fs.rm(tmp, { recursive: true, force: true });
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
