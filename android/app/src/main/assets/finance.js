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
  const empty = () => ({ version: 1, transactions: [], goals: [] });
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
  function validData(d) {
    if (!d || d.version !== 1 || !unique(d.transactions) || !unique(d.goals)) return false;
    if (
      !d.transactions.every(
        (t) =>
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
  const inMonth = (data, month) => data.transactions.filter((t) => t.date.slice(0, 7) === month);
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
      tx('Aluguel do apartamento', 145000, 'moradia', 6);
      tx('Compras do mês', 61050, 'alimentacao', 9);
      tx('Transporte do mês', 42000, 'transporte', 12);
      tx('Farmácia', 17500, 'saude', 14);
      tx('Passeio de fim de semana', 23900, 'lazer', 17);
      tx('Projeto freelance', 165000, 'extra', 21);
      tx('Mercado da semana', 16450, 'alimentacao', 24);
    }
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
    inMonth,
    totals,
    byCategory,
    series,
    saved,
    progress,
    demo,
  };
});
