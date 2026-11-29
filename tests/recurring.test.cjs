const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../android/app/src/main/assets/finance.js');

const bill = (date = '2025-12-31') =>
  F.makeFixed('bill', {
    type: 'expense',
    title: 'Internet',
    category: 'moradia',
    cents: 10000,
    date,
  });
const dataWith = (rule) => ({ ...F.empty(), fixedExpenses: [rule] });
const amount = (rule, month) => F.fixedOccurrence(rule, month)?.cents;

test('um único fixo por mês, inclusive após saltos, virada do ano e fevereiro bissexto', () => {
  const d = dataWith(bill('2023-12-31')),
    original = JSON.stringify(d);
  for (const [month, day] of [
    ['2023-12', 31],
    ['2024-01', 31],
    ['2024-02', 29],
    ['2024-03', 31],
    ['2026-02', 28],
    ['2026-04', 30],
    ['2199-12', 31],
  ]) {
    const rows = F.inMonth(d, month);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].date, month + '-' + day);
    assert.equal(rows[0].cents, 10000);
    assert.equal(F.inMonth(d, month)[0].id, rows[0].id);
    assert.equal(F.totals(d, month).expense, 10000);
    assert.deepEqual(F.byCategory(d, month), [{ id: 'moradia', cents: 10000 }]);
  }
  assert.deepEqual(F.inMonth(d, '2023-11'), []);
  assert.equal(d.transactions.length, 0);
  assert.equal(JSON.stringify(d), original, 'navegar, calcular e revisitar não grava ocorrências');
});

test('exceção mensal, reajustes prospectivos e ajustes futuros independentes', () => {
  const base = bill(),
    jan = F.reviseFixed(base, '2026-01', 12000, 'month');
  assert.deepEqual(
    ['2025-12', '2026-01', '2026-02'].map((m) => amount(jan, m)),
    [10000, 12000, 10000],
  );
  const july = F.reviseFixed(jan, '2026-07', 18000, 'forward'),
    april = F.reviseFixed(july, '2026-04', 15550, 'month');
  const newRate = F.reviseFixed(april, '2026-02', 14000, 'forward');
  assert.deepEqual(
    ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-07', '2027-01'].map(
      (m) => amount(newRate, m),
    ),
    [10000, 12000, 14000, 14000, 15550, 14000, 18000, 18000],
  );
  const standard = F.reviseFixed(newRate, '2026-04', 14000, 'month');
  assert.equal(F.fixedOccurrence(standard, '2026-04').adjusted, false);
  const promote = F.reviseFixed(newRate, '2026-01', 12500, 'forward');
  assert.equal(F.fixedOccurrence(promote, '2026-01').adjusted, false);
  assert.equal(amount(promote, '2025-12'), 10000);
  const noChange = F.reviseFixed(base, '2026-06', 10000, 'forward');
  assert.deepEqual(
    noChange.rates,
    base.rates,
    'salvar o mesmo padrão não agenda reajuste sem querer',
  );
  assert.equal(base.rates.length, 1);
  assert.equal(base.exceptions.length, 0);
  assert.ok(F.validData(dataWith(promote)));
});

test('pular, reativar e encerrar preservam histórico e não somam o mês pulado', () => {
  const r = F.reviseFixed(bill(), '2026-01', null, 'month'),
    d = dataWith(r);
  assert.equal(F.inMonth(d, '2026-01').length, 0);
  assert.equal(F.fixedInMonth(d, '2026-01', true)[0].skipped, true);
  assert.equal(F.totals(d, '2026-01').expense, 0);
  assert.equal(amount(r, '2026-02'), 10000);
  assert.equal(amount(F.reviseFixed(r, '2026-01', 10000, 'month'), '2026-01'), 10000);
  const future = F.reviseFixed(
    F.reviseFixed(r, '2026-09', 20000, 'forward'),
    '2026-10',
    20500,
    'month',
  );
  const ended = F.reviseFixed(future, '2026-04', null, 'forward');
  assert.equal(ended.rates.length, 1);
  assert.equal(ended.exceptions.length, 1);
  assert.equal(amount(ended, '2026-03'), 10000);
  assert.equal(amount(ended, '2026-04'), undefined);
  assert.equal(amount(ended, '2027-10'), undefined);
  assert.equal(F.reviseFixed(ended, '2025-12', null, 'forward'), null);
  assert.ok(F.validData(dataWith(ended)));
});

test('comparativo mensal agrega os mesmos centavos do extrato (inclusive fixos e notas)', () => {
  const d = dataWith(F.reviseFixed(bill(), '2026-01', 12500, 'month'));
  d.transactions = [
    {
      id: 'g',
      type: 'expense',
      title: 'Mercado',
      category: 'alimentacao',
      cents: 5000,
      date: '2025-12-20',
    },
    {
      id: 'i',
      type: 'income',
      title: 'Salário',
      category: 'salario',
      cents: 150000,
      date: '2026-01-03',
    },
    {
      id: 'n',
      type: 'expense',
      title: 'Cinema',
      category: 'lazer',
      cents: 3000,
      date: '2026-01-10',
      receipt: { id: 'a'.repeat(64), issuer: 'b'.repeat(64) },
    },
  ];
  const c = F.compareMonths(d, '2026-01');
  assert.equal(c.previousMonth, '2025-12');
  assert.equal(c.previous, F.totals(d, '2025-12').expense);
  assert.equal(c.current, F.totals(d, '2026-01').expense);
  assert.equal(c.difference, 500);
  assert.equal(c.biggest.measure, 'cat:alimentacao');
  const fixed = F.compareMonths(d, '2026-01', 'fixed');
  assert.deepEqual([fixed.previous, fixed.current, fixed.percent], [10000, 12500, 25]);
  assert.equal(F.compareMonths(d, '2026-01', 'cat:alimentacao').percent, -100);
  assert.equal(F.compareMonths(d, '2026-01', 'income').percent, null);
  assert.equal(F.compareMonths(d, '2026-01', 'cat:saude').percent, null);
  assert.deepEqual(
    F.series(d, '2026-01', 2).map((v) => v.expense),
    [15000, 15500],
  );
});

test('carrega backups antigos sem inferir fixos e preserva todas as regras no JSON novo', () => {
  const old = {
    version: 1,
    transactions: [
      {
        id: 'a',
        title: 'Aluguel',
        type: 'expense',
        cents: 100,
        category: 'moradia',
        date: '2025-12-31',
      },
    ],
    goals: [],
  };
  old.goals.push({
    id: 'meta',
    name: 'Casa',
    icon: 'home',
    target: 150000,
    deadline: '',
    deposits: [{ id: 'p', date: '2025-12-28', cents: 2000 }],
  });
  old.transactions[0].receipt = { id: 'c'.repeat(64), issuer: 'd'.repeat(64) };
  const bytes = JSON.stringify(old),
    v2 = F.readData(old);
  assert.equal(JSON.stringify(old), bytes);
  assert.equal(v2.version, 2);
  assert.deepEqual(v2.fixedExpenses, []);
  assert.deepEqual(v2.transactions, old.transactions);
  assert.deepEqual(v2.goals, old.goals);
  assert.equal(F.inMonth(v2, '2026-01').length, 0);
  const data = dataWith(F.reviseFixed(bill(), '2026-02', 11000, 'month'));
  const restored = F.readData(JSON.parse(JSON.stringify(data)));
  assert.deepEqual(restored, data);
  assert.equal(F.totals(restored, '2026-02').expense, 11000);
});

test('validação rejeita regras incoerentes, valores inválidos e excedentes no backup', () => {
  for (const change of [
    (r) => (r.day = 32),
    (r) => (r.category = 'salario'),
    (r) => (r.title = ' '),
    (r) => (r.rates = []),
    (r) => (r.rates[0].cents = -1),
    (r) => (r.rates[0].from = '2025-13'),
    (r) => r.rates.push({ ...r.rates[0] }),
    (r) => (r.endBefore = '2025-11'),
    (r) => (r.exceptions = [{ month: '2025-11', cents: 1 }]),
    (r) => (r.exceptions = [{ month: '2026-01', cents: 0 }]),
    (r) =>
      (r.exceptions = [
        { month: '2026-01', cents: null },
        { month: '2026-01', cents: 5 },
      ]),
  ]) {
    const d = dataWith(bill());
    change(d.fixedExpenses[0]);
    assert.equal(F.readData(d), null, change.toString());
  }
  const d = dataWith(bill());
  d.fixedExpenses.push(bill());
  assert.equal(F.validData(d), false);
  const max = F.empty();
  max.fixedExpenses = Array.from({ length: 10000 }, (_, i) => ({ ...bill(), id: 'f' + i }));
  assert.ok(F.validData(max));
  max.fixedExpenses[0].exceptions.push({ month: '2026-01', cents: 10 });
  assert.equal(F.validData(max), false);
  assert.throws(() => F.reviseFixed(bill(), '2025-11', 100, 'month'));
  assert.throws(() => F.reviseFixed(bill(), '2026-01', 0, 'forward'));
  assert.throws(() => F.reviseFixed(bill(), '2026-01', 1, 'invalido'));
  const ordinary = {
    date: '2025-12-01',
    title: 'Conta',
    cents: 99,
    type: 'expense',
    category: 'outros',
  };
  assert.throws(() => F.makeFixed('r', { ...ordinary, receipt: {} }));
  assert.throws(() => F.makeFixed('r', { ...ordinary, type: 'income' }));
});
