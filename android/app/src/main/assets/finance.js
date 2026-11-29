/* O modelo usa centavos inteiros. Não há dependências de DOM, rede ou fuso UTC. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Finance = api;
})(typeof window === 'undefined' ? globalThis : window, function () {
  'use strict';
  const categories = {
    moradia: { name: 'Moradia', type: 'expense', icon: 'home', color: '#39765a', tint: '#e5f0e7' },
    alimentacao: {
      name: 'Alimentação',
      type: 'expense',
      icon: 'basket',
      color: '#b5d87b',
      tint: '#eff6df',
    },
    transporte: {
      name: 'Transporte',
      type: 'expense',
      icon: 'car',
      color: '#e4b478',
      tint: '#fbefdd',
    },
    lazer: { name: 'Lazer', type: 'expense', icon: 'ticket', color: '#99bdcd', tint: '#e8f2f6' },
    saude: { name: 'Saúde', type: 'expense', icon: 'heart', color: '#cbabae', tint: '#f5e9eb' },
    educacao: {
      name: 'Educação',
      type: 'expense',
      icon: 'book',
      color: '#a49dc7',
      tint: '#eeeaf7',
    },
    outros: { name: 'Outros', type: 'expense', icon: 'shapes', color: '#9aa79c', tint: '#eef1ed' },
    salario: {
      name: 'Salário',
      type: 'income',
      icon: 'briefcase',
      color: '#44836a',
      tint: '#e6f2ea',
    },
    extra: {
      name: 'Renda extra',
      type: 'income',
      icon: 'spark',
      color: '#718950',
      tint: '#eff4e4',
    },
    recebimento: {
      name: 'Outras receitas',
      type: 'income',
      icon: 'wallet',
      color: '#648e80',
      tint: '#e5f0eb',
    },
  };
  const themes = {
    shield: { name: 'Reserva', color: '#3b7959', tint: '#e5f0e6' },
    plane: { name: 'Viagem', color: '#61869b', tint: '#e6f0f5' },
    home: { name: 'Casa', color: '#ad8553', tint: '#fbefdc' },
    book: { name: 'Estudo', color: '#8976ad', tint: '#f0eaf8' },
    monitor: { name: 'Tecnologia', color: '#617d88', tint: '#e8f0f1' },
    flag: { name: 'Outra meta', color: '#9b7b5a', tint: '#f4ece2' },
  };
  const MAX_CENTS = 99999999999;
  const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const money = (cents) => brl.format(cents / 100);
  const pad = (n) => String(n).padStart(2, '0');
  const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const localDate = (s) => {
    const [y, m, d] = s.split('-').map(Number);
    return new Date(y, m - 1, d || 1, 12);
  };
  const dateOK = (s) =>
    typeof s === 'string' &&
    /^(19\d\d|20\d\d|21\d\d)-\d\d-\d\d$/.test(s) &&
    isoDate(localDate(s)) === s;
  const offsetMonth = (month, delta) => {
    const d = localDate(month);
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    return isoDate(d).slice(0, 7);
  };
  function parseMoney(input) {
    const s = String(input == null ? '' : input).trim();
    let whole, fraction;
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s))
      [whole, fraction] = s.replace(/\./g, '').split(',');
    else if (/^\d+([,.]\d{1,2})?$/.test(s)) [whole, fraction] = s.split(/[,.]/);
    else return null;
    const cents = Number(whole) * 100 + Number((fraction || '').padEnd(2, '0'));
    return Number.isSafeInteger(cents) && cents <= MAX_CENTS ? cents : null;
  }
  const empty = () => ({ version: 2, transactions: [], goals: [], fixedExpenses: [] });
  const monthOK = (s) =>
    typeof s === 'string' && /^(19\d\d|20\d\d|21\d\d)-(0[1-9]|1[0-2])$/.test(s);
  const validCents = (n) => Number.isSafeInteger(n) && n > 0 && n <= MAX_CENTS;
  const validName = (s) => typeof s === 'string' && s.trim().length > 0 && s.length <= 80;
  const validId = (s) => typeof s === 'string' && /^[\w-]{1,80}$/.test(s);
  const owns = (obj, key) =>
    typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
  const unique = (arr) =>
    Array.isArray(arr) &&
    arr.length <= 10000 &&
    arr.every((x) => x && validId(x.id)) &&
    new Set(arr.map((x) => x.id)).size === arr.length;
  // Uma regra guarda o dia original, uma linha do tempo de valores e exceções mensais.
  // Não gravamos cópias de lançamentos futuros ao consultar um mês.
  function validRule(r) {
    if (
      !validName(r.title) ||
      !owns(categories, r.category) ||
      categories[r.category].type !== 'expense' ||
      !Number.isInteger(r.day) ||
      r.day < 1 ||
      r.day > 31 ||
      !(r.endBefore === '' || monthOK(r.endBefore)) ||
      !Array.isArray(r.rates) ||
      !r.rates.length ||
      r.rates.length > 10000 ||
      !Array.isArray(r.exceptions) ||
      r.exceptions.length > 10000
    )
      return false;
    const beforeEnd = (m) => !r.endBefore || m < r.endBefore;
    return (
      r.rates.every(
        (v, i, a) =>
          v &&
          monthOK(v.from) &&
          validCents(v.cents) &&
          beforeEnd(v.from) &&
          (!i || v.from > a[i - 1].from),
      ) &&
      r.exceptions.every(
        (v, i, a) =>
          v &&
          monthOK(v.month) &&
          (v.cents === null || validCents(v.cents)) &&
          v.month >= r.rates[0].from &&
          beforeEnd(v.month) &&
          (!i || v.month > a[i - 1].month),
      )
    );
  }
  function validData(d) {
    if (!d || ![1, 2].includes(d.version) || !unique(d.transactions) || !unique(d.goals))
      return false;
    if (d.version === 1 ? d.fixedExpenses !== undefined : !unique(d.fixedExpenses)) return false;
    if (
      !d.transactions.every(
        (t) =>
          t.fixedId === undefined &&
          validName(t.title) &&
          dateOK(t.date) &&
          validCents(t.cents) &&
          owns(categories, t.category) &&
          categories[t.category].type === t.type,
      )
    )
      return false;
    // Campo opcional: registros e backups da versão 1.0 continuam válidos.
    const receiptIds = new Set();
    for (const t of d.transactions) {
      if (t.receipt === undefined) continue;
      const r = t.receipt;
      if (
        !r ||
        t.type !== 'expense' ||
        typeof r.id !== 'string' ||
        typeof r.issuer !== 'string' ||
        !/^[a-f0-9]{64}$/.test(r.id) ||
        !/^[a-f0-9]{64}$/.test(r.issuer) ||
        receiptIds.has(r.id)
      )
        return false;
      receiptIds.add(r.id);
    }
    let count = d.transactions.length + d.goals.length;
    for (const r of d.fixedExpenses || []) {
      if (!validRule(r)) return false;
      count += r.rates.length + r.exceptions.length; // a primeira faixa já conta a própria regra
      if (count > 10000) return false;
    }
    return (
      d.goals.every((g) => {
        if (
          !validName(g.name) ||
          !validCents(g.target) ||
          !owns(themes, g.icon) ||
          !(g.deadline === '' || dateOK(g.deadline)) ||
          !unique(g.deposits)
        )
          return false;
        count += g.deposits.length;
        return count <= 10000 && g.deposits.every((p) => dateOK(p.date) && validCents(p.cents));
      }) && count <= 10000
    );
  }
  function readData(d) {
    if (!validData(d)) return null;
    return d.version === 1 ? { ...d, version: 2, fixedExpenses: [] } : d;
  }
  function makeFixed(id, t) {
    if (
      !validId(id) ||
      t.type !== 'expense' ||
      t.receipt ||
      !validName(t.title) ||
      !validCents(t.cents) ||
      !dateOK(t.date) ||
      !owns(categories, t.category) ||
      categories[t.category].type !== 'expense'
    )
      throw new RangeError('Gasto fixo inválido.');
    return {
      id,
      title: t.title,
      category: t.category,
      day: Number(t.date.slice(8)),
      endBefore: '',
      rates: [{ from: t.date.slice(0, 7), cents: t.cents }],
      exceptions: [],
    };
  }
  const lastDay = (month) =>
    new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0, 12).getDate();
  function fixedOccurrence(rule, month, days = lastDay(month)) {
    if (
      !monthOK(month) ||
      month < rule.rates[0].from ||
      (rule.endBefore && month >= rule.endBefore)
    )
      return null;
    let base = rule.rates[0].cents;
    for (const rate of rule.rates) {
      if (rate.from > month) break;
      base = rate.cents;
    }
    const change = rule.exceptions.find((x) => x.month === month);
    return {
      id: `fixed:${rule.id}:${month}`,
      fixedId: rule.id,
      type: 'expense',
      title: rule.title,
      category: rule.category,
      date: `${month}-${pad(Math.min(days, rule.day))}`,
      cents: change ? (change.cents ?? 0) : base,
      standardCents: base,
      skipped: change?.cents === null,
      adjusted: Boolean(change && change.cents !== null),
    };
  }
  function fixedInMonth(data, month, includeSkipped = false) {
    const days = lastDay(month);
    return (data.fixedExpenses || [])
      .map((rule) => fixedOccurrence(rule, month, days))
      .filter((t) => t && (includeSkipped || !t.skipped));
  }
  function inMonth(data, month) {
    return data.transactions
      .filter((t) => t.date.slice(0, 7) === month)
      .concat(fixedInMonth(data, month));
  }
  // Uma revisão devolve outra regra (ou null se não restar histórico). Nunca muda a original.
  // cents === null pula a ocorrência ou encerra a repetição, conforme o escopo explícito.
  function reviseFixed(rule, month, cents, scope) {
    const occurrence = fixedOccurrence(rule, month);
    if (
      !occurrence ||
      !['month', 'forward'].includes(scope) ||
      (cents !== null && !validCents(cents))
    )
      throw new RangeError('Ajuste de gasto fixo inválido.');
    let exceptions = rule.exceptions.filter((x) => x.month !== month);
    if (scope === 'month') {
      if (cents !== occurrence.standardCents)
        exceptions = exceptions
          .concat({ month, cents })
          .sort((a, b) => a.month.localeCompare(b.month));
      return { ...rule, exceptions };
    }
    if (cents === null) {
      const rates = rule.rates.filter((v) => v.from < month);
      return rates.length
        ? {
            ...rule,
            endBefore: month,
            rates,
            exceptions: exceptions.filter((x) => x.month < month),
          }
        : null;
    }
    // Reajustes já agendados e exceções de OUTROS meses não são sobrescritos.
    if (cents === occurrence.standardCents) return { ...rule, exceptions };
    const rates = rule.rates
      .filter((v) => v.from !== month)
      .concat({ from: month, cents })
      .sort((a, b) => a.from.localeCompare(b.from));
    return { ...rule, rates, exceptions };
  }
  function totals(data, month) {
    let income = 0,
      expense = 0;
    for (const t of inMonth(data, month)) {
      if (t.type === 'income') income += t.cents;
      else expense += t.cents;
    }
    return { income, expense, balance: income - expense };
  }
  function byCategory(data, month) {
    const sums = {};
    for (const t of inMonth(data, month))
      if (t.type === 'expense') sums[t.category] = (sums[t.category] || 0) + t.cents;
    return Object.entries(sums)
      .map(([id, cents]) => ({ id, cents }))
      .sort((a, b) => b.cents - a.cents);
  }
  function series(data, month, length) {
    return Array.from({ length }, (_, i) => {
      const key = offsetMonth(month, i - length + 1);
      return { month: key, ...totals(data, key) };
    });
  }
  const comparisonMeasures = {
    expense: 'Despesas totais',
    fixed: 'Gastos fixos',
    income: 'Receitas',
    ...Object.fromEntries(
      Object.entries(categories)
        .filter(([, c]) => c.type === 'expense')
        .map(([id, c]) => ['cat:' + id, c.name]),
    ),
  };
  function compareMonths(data, month, measure = 'expense') {
    if (!owns(comparisonMeasures, measure)) measure = 'expense';
    const previousMonth = offsetMonth(month, -1);
    const group = (m) => {
      const sums = { expense: 0, income: 0, fixed: 0 };
      for (const t of inMonth(data, m)) {
        sums[t.type] += t.cents;
        if (t.type === 'expense') {
          const k = 'cat:' + t.category;
          sums[k] = (sums[k] || 0) + t.cents;
        }
        if (t.fixedId) sums.fixed += t.cents;
      }
      return sums;
    };
    const a = group(previousMonth),
      b = group(month),
      previous = a[measure] || 0,
      current = b[measure] || 0,
      difference = current - previous;
    let biggest = null;
    for (const k of Object.keys(comparisonMeasures).filter((k) => k.startsWith('cat:'))) {
      const delta = (b[k] || 0) - (a[k] || 0);
      if (Math.abs(delta) > Math.abs(biggest?.difference || 0))
        biggest = { measure: k, difference: delta };
    }
    return {
      month,
      previousMonth,
      measure,
      previous,
      current,
      difference,
      percent: previous ? (100 * difference) / previous : null,
      biggest,
    };
  }
  const saved = (goal) => goal.deposits.reduce((v, p) => v + p.cents, 0);
  const progress = (goal) => Math.min(100, Math.floor((saved(goal) * 100) / goal.target));
  function demo(now = new Date()) {
    const data = empty(),
      today = isoDate(now),
      current = today.slice(0, 7);
    const scales = [0.72, 0.82, 0.79, 0.91, 0.85, 1];
    for (let i = 0; i < 6; i++) {
      const month = offsetMonth(current, i - 5);
      const lastDay =
        i === 5
          ? now.getDate()
          : new Date(localDate(month).getFullYear(), localDate(month).getMonth() + 1, 0).getDate();
      function tx(title, cents, category, day) {
        const type = categories[category].type,
          factor = type === 'income' ? scales[i] : [0.78, 0.91, 0.68, 1.03, 0.96, 1][i];
        data.transactions.push({
          id: `ex-${data.transactions.length}`,
          title,
          type,
          category,
          cents: Math.round(cents * factor),
          date: `${month}-${pad(Math.min(day, lastDay))}`,
        });
      }
      tx('Salário mensal', 680000, 'salario', 5);
      tx('Compras do mês', 61050, 'alimentacao', 9);
      tx('Transporte do mês', 42000, 'transporte', 12);
      tx('Farmácia', 17500, 'saude', 14);
      tx('Passeio de fim de semana', 23900, 'lazer', 17);
      tx('Projeto freelance', 165000, 'extra', 21);
      tx('Mercado da semana', 16450, 'alimentacao', 24);
    }
    const rent = makeFixed('ex-aluguel', {
      title: 'Aluguel do apartamento',
      type: 'expense',
      category: 'moradia',
      date: offsetMonth(current, -5) + '-06',
      cents: 139200,
    });
    data.fixedExpenses = [reviseFixed(rent, current, 145000, 'forward')];
    data.goals = [
      {
        id: 'ex-reserva',
        name: 'Reserva de emergência',
        icon: 'shield',
        target: 1500000,
        deadline: '',
        deposits: [{ id: 'ex-reserva-1', cents: 675000, date: today }],
      },
      {
        id: 'ex-viagem',
        name: 'Viagem de férias',
        icon: 'plane',
        target: 800000,
        deadline: `${offsetMonth(current, 6)}-20`,
        deposits: [{ id: 'ex-viagem-1', cents: 480000, date: today }],
      },
    ];
    return data;
  }
  return {
    categories,
    themes,
    MAX_CENTS,
    money,
    isoDate,
    localDate,
    dateOK,
    offsetMonth,
    parseMoney,
    empty,
    validData,
    readData,
    monthOK,
    makeFixed,
    reviseFixed,
    fixedOccurrence,
    fixedInMonth,
    comparisonMeasures,
    compareMonths,
    inMonth,
    totals,
    byCategory,
    series,
    saved,
    progress,
    demo,
  };
});
