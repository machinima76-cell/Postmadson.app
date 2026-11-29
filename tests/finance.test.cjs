const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../android/app/src/main/assets/finance.js');

function sample() {
  const d = F.empty();
  d.transactions = [
    {
      id: 's',
      title: 'Salário',
      type: 'income',
      category: 'salario',
      cents: 180035,
      date: '2026-01-31',
    },
    {
      id: 'a',
      title: 'Almoço',
      type: 'expense',
      category: 'alimentacao',
      cents: 1120,
      date: '2026-01-01',
    },
    {
      id: 'b',
      title: 'Mercado',
      type: 'expense',
      category: 'alimentacao',
      cents: 34995,
      date: '2026-01-10',
    },
    {
      id: 'c',
      title: 'Ônibus',
      type: 'expense',
      category: 'transporte',
      cents: 500,
      date: '2026-02-01',
    },
  ];
  d.goals = [
    {
      id: 'g',
      name: 'Bicicleta',
      target: 10000,
      icon: 'flag',
      deadline: '',
      deposits: [{ id: 'p', date: '2026-01-02', cents: 2000 }],
    },
  ];
  return d;
}

test('valores em reais são convertidos exatamente para centavos', () => {
  for (const [s, c] of [
    ['1', 100],
    ['0,01', 1],
    ['10,1', 1010],
    ['1.345,67', 134567],
    ['12.34', 1234],
    ['5.000', 500000],
    [' 0 ', 0],
    ['999.999.999,99', F.MAX_CENTS],
  ])
    assert.equal(F.parseMoney(s), c, s);
  for (const s of [
    '',
    null,
    '-10,00',
    '1,234',
    '1..000',
    '1.000,100',
    '0x10',
    '5e2',
    '1 2',
    'NaN',
    '1000000000,00',
  ])
    assert.equal(F.parseMoney(s), null, String(s));
});
test('datas locais e mudanças de ano respeitam o calendário', () => {
  assert.equal(F.dateOK('2024-02-29'), true);
  assert.equal(F.dateOK('2026-02-29'), false);
  for (const day of ['2025-04-31', '2026-13-01', '2026-00-12', '2026-2-1', '1899-01-01', ''])
    assert.equal(F.dateOK(day), false, day);
  assert.equal(F.offsetMonth('2026-01', -1), '2025-12');
  assert.equal(F.offsetMonth('2026-12', 1), '2027-01');
  assert.equal(F.isoDate(F.localDate('2026-06-30')), '2026-06-30');
});
test('saldo, categorias e série usam apenas o período escolhido', () => {
  const d = sample();
  assert.equal(F.validData(d), true);
  assert.deepEqual(F.totals(d, '2026-01'), { income: 180035, expense: 36115, balance: 143920 });
  assert.deepEqual(F.byCategory(d, '2026-01'), [{ id: 'alimentacao', cents: 36115 }]);
  assert.deepEqual(
    F.series(d, '2026-02', 3).map((m) => [m.month, m.balance]),
    [
      ['2025-12', 0],
      ['2026-01', 143920],
      ['2026-02', -500],
    ],
  );
});
test('aportes não são despesas; meta ultrapassada não excede a barra de 100%', () => {
  const d = sample(),
    g = d.goals[0],
    before = F.totals(d, '2026-01');
  assert.equal(F.progress(g), 20);
  g.deposits.push({ id: 'more', date: '2026-01-10', cents: 9000 });
  assert.equal(F.saved(g), 11000);
  assert.equal(F.progress(g), 100);
  assert.deepEqual(F.totals(d, '2026-01'), before);
  g.deposits = [];
  assert.equal(F.progress(g), 0);
  assert.equal(F.validData(d), true);
});
test('cópias inválidas ou incompatíveis não podem substituir registros', () => {
  for (const change of [
    (d) => (d.version = 2),
    (d) => (d.transactions[0].cents = 1.5),
    (d) => (d.transactions[0].cents = 0),
    (d) => (d.transactions[0].category = 'alimentacao'),
    (d) => (d.transactions[0].category = 'constructor'),
    (d) => (d.transactions[1].id = 's'),
    (d) => (d.transactions[1].title = ' '),
    (d) => (d.goals[0].target = -1),
    (d) => (d.goals[0].icon = 'n/a'),
    (d) => (d.goals[0].deadline = '2026-02-30'),
    (d) => d.goals[0].deposits.push(d.goals[0].deposits[0]),
    (d) => (d.goals[0].deposits[0].cents = F.MAX_CENTS + 1),
    (d) => (d.goals = null),
  ]) {
    const d = sample();
    change(d);
    assert.equal(F.validData(d), false, change.toString());
  }
  assert.equal(F.validData(F.empty()), true);
  for (const bad of [null, {}, [], false, 'prumo']) assert.equal(F.validData(bad), false);
});
test('limite total de registros considera também os aportes', () => {
  const d = sample();
  d.goals[0].deposits = Array.from({ length: 9996 }, (_, n) => ({
    id: 'p' + n,
    date: '2026-01-01',
    cents: 1,
  }));
  assert.equal(F.validData(d), false);
  d.goals[0].deposits.pop();
  assert.equal(F.validData(d), true);
});
test('demonstração é separada e tem datas e somas válidas mesmo no primeiro dia do ano', () => {
  for (const now of [
    new Date(2026, 0, 1, 12),
    new Date(2024, 1, 29, 12),
    new Date(2026, 10, 29, 12),
  ]) {
    const d = F.demo(now),
      today = F.isoDate(now),
      m = today.slice(0, 7);
    assert.equal(F.validData(d), true);
    assert.ok(d.transactions.every((t) => t.date <= today));
    assert.equal(F.series(d, m, 6).filter((p) => p.income > 0 && p.expense > 0).length, 6);
    assert.equal(
      F.byCategory(d, m).reduce((n, c) => n + c.cents, 0),
      F.totals(d, m).expense,
    );
    d.transactions.length = 0;
    assert.equal(F.empty().transactions.length, 0);
    assert.ok(F.demo(now).transactions.length > 0);
  }
});
