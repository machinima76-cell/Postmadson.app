const test = require('node:test');
const assert = require('node:assert/strict');
if (!globalThis.crypto) globalThis.crypto = require('node:crypto').webcrypto; // Node 18
const R = require('../android/app/src/main/assets/fiscal.js');
const F = require('../android/app/src/main/assets/finance.js');
const portals = require('../android/app/src/main/assets/portais.json');
const { key, link } = require('./fiscal-fixtures.cjs');

test('NFC-e on-line v2/v3: extrai a chave, não confunde tokens, versão ou ambiente com o total', () => {
  const k = key();
  for (const p of [`${k}|3|1`, `${k}|2|1|123|${'A'.repeat(40)}`]) {
    const q = R.parseQR(
      'http://sat.sef.sc.gov.br/nfce/consulta?p=' + encodeURIComponent(p),
      portals,
    );
    assert.equal(q.key, k);
    assert.equal(q.cents, null);
    assert.equal(q.date, '');
    assert.ok(q.url.startsWith('https://sat.sef.sc.gov.br/'));
  }
  assert.equal(R.parseQR(k.match(/.{4}/g).join(' '), portals).key, k);
});
test('NFC-e em contingência e CF-e-SAT têm campos específicos de data e valor', () => {
  const k = key({ mode: '9' });
  for (const qr of [`${k}|3|1|12|83.45|||assinatura`, `${k}|2|1|12|83.45|digest|1|hash`]) {
    const d = R.parseQR(link(qr), portals);
    assert.equal(d.cents, 8345);
    assert.equal(d.date, '2026-11-12');
  }
  const sat = R.parseQR(`${key({ model: '59' })}|20261123151208|19.30||assinatura`, portals);
  assert.equal(sat.date, '2026-11-23');
  assert.equal(sat.cents, 1930);
  assert.equal(sat.url, null);
  const v1 = R.parseQR(
    `https://sat.sef.sc.gov.br/nfce/consulta?chNFe=${k}&nVersao=100&tpAmb=1&vNF=34.25&dhEmi=${Buffer.from('2026-11-04T12:00:00-03:00').toString('hex')}`,
    portals,
  );
  assert.equal(v1.date, '2026-11-04');
  assert.equal(v1.cents, 3425);
});
test('rejeita dígito inválido, homologação, UF incompatível e endereços não fiscais', () => {
  const k = key();
  assert.equal(R.validKey(k), true);
  for (const raw of [
    k.slice(0, 43) + ((+k[43] + 1) % 10),
    link(k + '|3|2'),
    'https://example.invalid/?p=' + k,
    `https://www.fazenda.pr.gov.br/nfce/qrcode?p=${k}|3|1`,
    `https://sat.sef.sc.gov.br:8080/nfce/consulta?p=${k}`,
    `https://pessoa@sat.sef.sc.gov.br/nfce/consulta?p=${k}`,
    'texto comum',
    '000201PIX',
  ])
    assert.throws(() => R.parseQR(raw, portals));
});
test('classifica sem modelo remoto e pede conferência em caso desconhecido ou misto', () => {
  for (const [merchant, items, expected] of [
    ['Mercado da Serra', ['Arroz integral', 'Feijão'], 'alimentacao'],
    ['Loja 12', ['Gasolina comum'], 'transporte'],
    ['Drogaria Central', ['Dipirona'], 'saude'],
    ['Livraria Central', [], 'educacao'],
    ['Ferragens União', [], 'moradia'],
    ['Cinema Central', [], 'lazer'],
    ['Loja X', [], ''],
    ['Loja X', ['Arroz', 'Dipirona'], ''],
    ['Papelaria Central', ['Gasolina'], ''],
  ])
    assert.equal(R.classify({ merchant, items }).category, expected);
  assert.equal(R.classify({ items: [] }, [{ category: 'saude' }]).category, 'saude');
  assert.equal(
    R.classify({ items: [] }, [{ category: 'saude' }, { category: 'lazer' }]).category,
    '',
  );
});
test('identidade estável sem guardar a chave ou o QR e backups antigos continuam válidos', async () => {
  const k = key();
  const receipt = await R.fingerprint(k);
  assert.match(receipt.id, /^[0-9a-f]{64}$/);
  assert.deepEqual(receipt, await R.fingerprint(k));
  assert.equal((await R.fingerprint(key({ number: 2 }))).issuer, receipt.issuer);
  const d = F.empty(),
    t = {
      id: 'a',
      title: 'Gasto',
      date: '2026-11-01',
      type: 'expense',
      category: 'outros',
      cents: 100,
    };
  d.transactions.push(t);
  assert.ok(F.validData(d));
  t.receipt = receipt;
  assert.ok(F.validData(d));
  assert.ok(!JSON.stringify(d).includes(k));
  d.transactions.push({ ...t, id: 'b' });
  assert.equal(F.validData(d), false);
  d.transactions.pop();
  t.receipt = { id: 'inválido', issuer: receipt.issuer };
  assert.equal(F.validData(d), false);
});
