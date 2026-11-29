/* Funções de apresentação. Textos vindos dos registros são sempre escapados. */
window.Views = (() => {
  'use strict';
  const F = Finance,
    { icon, mark, relief } = Art;
  const names = { overview: 'Visão geral', transactions: 'Transações', goals: 'Metas' };
  const navIcons = { overview: 'overview', transactions: 'swap', goals: 'flag' };
  const esc = (s) =>
    String(s).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const monthName = (key, short = false) =>
    cap(
      F.localDate(key)
        .toLocaleDateString('pt-BR', { month: short ? 'short' : 'long' })
        .replace(/\.$/, ''),
    );
  const monthText = (key) => `${monthName(key)} ${key.slice(0, 4)}`;
  const dateText = (key, year = false) =>
    F.localDate(key)
      .toLocaleDateString(
        'pt-BR',
        year
          ? { day: '2-digit', month: 'short', year: 'numeric' }
          : { day: '2-digit', month: 'short' },
      )
      .replace(/ de /g, ' ')
      .replace(/\./g, '');
  const amountText = (cents) => (cents / 100).toFixed(2).replace('.', ',');
  const pct = (n) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%';
  const box = (symbol, tone = '#476a4d', tint = '#edf4e6', size = 18) =>
    `<span class="icon-box" style="--tone:${tone};--tint:${tint}">${icon(symbol, size)}</span>`;
  const action = (act, body, cls = 'btn', extra = '') =>
    `<button type="button" class="${cls}" data-action="${act}" ${extra}>${body}</button>`;
  const brand = () =>
    `<button class="brand" data-nav="overview" aria-label="Prumo, visão geral">${mark}<span class="brand-name">prumo<b>.</b></span></button>`;
  function nav(state, small = false) {
    return Object.entries(names)
      .map(
        ([key, label]) =>
          `<button class="${small ? '' : 'nav-item '}${state.page === key ? 'active' : ''}" data-nav="${key}" title="${label}" aria-label="${label}" ${state.page === key ? 'aria-current="page"' : ''}>${icon(navIcons[key], 19)}<span>${label}</span></button>`,
      )
      .join('');
  }
  function shell(state, native) {
    document.getElementById('sidebar').innerHTML =
      `${brand()}<div class="brand-caption">Finanças pessoais</div><div class="nav-label">Principal</div><nav class="side-nav" aria-label="Principal">${nav(state)}</nav><div class="nav-divider"></div><div class="nav-tools">${action('settings', icon('tune', 19) + '<span>Preferências</span>', 'nav-item', 'aria-label="Preferências" title="Preferências"')}</div><div class="sidebar-bottom">${!native ? `<div class="install-card"><div class="install-art">${icon('phone', 20)}</div><strong>Prumo no Android</strong><p>Suas finanças no bolso,<br>mesmo sem internet.</p><a class="install-link" href="/apk/Prumo.apk" download="Prumo.apk" aria-label="Baixar APK do Prumo"><span>Baixar APK</span>${icon('download', 15)}</a></div>` : ''}<div class="side-foot"><span>${icon('lock', 12)} Uso local</span><span>v1.2.0</span></div></div>`;
    document.getElementById('bottom-nav').innerHTML =
      nav(state, true) +
      action(
        'settings',
        icon('tune', 19) + '<span>Ajustes</span>',
        '',
        'aria-label="Preferências"',
      );
    document.getElementById('topbar').innerHTML =
      `<div class="top-mobile">${brand()}</div><div class="breadcrumbs">${icon('layers', 16)}<span>Meu espaço</span>${icon('right', 11)}<strong>${names[state.page]}</strong></div><div class="top-actions"><span class="status">Armazenamento local</span>${action('settings', icon(state.mode === 'demo' ? 'layers' : 'lock', 14) + (state.mode === 'demo' ? 'Demonstração' : 'Espaço pessoal') + icon('chevron', 13), 'mode-btn', 'aria-label="Escolher espaço e preferências"')}</div>`;
  }
  const emptyState = (symbol, title, desc, act = '', label = '', compact = false) =>
    `<div class="empty ${compact ? 'compact' : ''}">${box(symbol)}<strong>${title}</strong><p>${desc}</p>${act ? action(act, label + icon('arrow', 14), 'text-link') : ''}</div>`;
  function heading(s) {
    const isGoals = s.page === 'goals';
    const sub = {
      overview: 'Entradas, saídas e metas em um só lugar.',
      transactions: 'Organize e consulte os lançamentos do seu mês.',
      goals: 'Transforme seus planos em reservas, passo a passo.',
    };
    const buttons = isGoals
      ? action('new-goal', icon('plus', 17) + 'Nova meta', 'btn primary')
      : [
          action(
            'month',
            icon('calendar', 16) + monthText(s.month) + icon('chevron', 13),
            'btn period-btn',
            'aria-label="Selecionar mês: ' + monthText(s.month) + '"',
          ),
          action(
            'new-tx',
            icon('plus', 16) + 'Novo gasto',
            'btn manual-expense',
            'data-value="manual"',
          ),
          ...(s.page === 'overview'
            ? [action('new-goal', icon('flag', 15) + 'Nova meta', 'btn manual-goal')]
            : []),
          action('scan-receipt', icon('qr', 17) + 'Ler nota fiscal', 'btn primary fiscal-cta'),
        ].join('');
    return `<section class="page-heading ${isGoals ? '' : 'finance-heading'}"><div class="heading-copy"><div class="eyebrow">${isGoals ? 'Planejamento' : 'Painel financeiro'}</div><h1>${names[s.page]}</h1><p>${sub[s.page]}</p></div><div class="heading-actions ${isGoals ? '' : 'fiscal-actions'}">${buttons}</div></section>`;
  }
  function metric(s, type, total, previous) {
    const income = type === 'income',
      label = income ? 'Receitas' : 'Despesas';
    const count = F.inMonth(s.data, s.month).filter((t) => t.type === type).length;
    let note = `${count} ${count === 1 ? 'lançamento' : 'lançamentos'} no mês`;
    if (previous > 0) {
      const delta = ((total - previous) / previous) * 100,
        bad = income ? delta < 0 : delta > 0;
      note = `<span class="delta${bad ? ' downside' : ''}">${delta > 0 ? '+' : ''}${pct(delta)}</span> vs. mês anterior`;
    }
    return `<article class="metric"><div class="label">${box(income ? 'incoming' : 'outgoing', income ? '#447452' : '#a3714a', income ? '#eaf4e5' : '#fbefdf', 17)}${label}</div><strong class="amount">${F.money(total)}</strong><div class="metric-note">${note}</div></article>`;
  }
  function metrics(s) {
    const now = F.totals(s.data, s.month),
      prev = F.totals(s.data, F.offsetMonth(s.month, -1));
    return `<section class="metric-grid" aria-label="Resumo do mês"><article class="metric balance">${relief()}<div class="label">${box('wallet', '#dcead0', '#ffffff13', 17)}Saldo do mês</div>${action('hide-balance', icon(s.hidden ? 'eyeoff' : 'eye', 15), 'icon-btn eye', `aria-label="${s.hidden ? 'Mostrar' : 'Ocultar'} saldo do mês"`)}<strong class="amount">${s.hidden ? '••••••' : F.money(now.balance)}</strong><div class="metric-note">Receitas menos despesas</div></article>${metric(s, 'income', now.income, prev.income)}${metric(s, 'expense', now.expense, prev.expense)}</section>`;
  }
  const signedMoney = (cents) =>
    (cents > 0 ? '+ ' : cents < 0 ? '− ' : '') + F.money(Math.abs(cents));
  function comparison(s) {
    const c = F.compareMonths(s.data, s.month, s.compareMeasure),
      scale = Math.max(c.previous, c.current, 1);
    const favorable = c.measure === 'income' ? c.difference > 0 : c.difference < 0;
    const tone = c.difference === 0 ? 'neutral' : favorable ? 'less-cost' : 'more-cost';
    const change =
      c.percent === null
        ? c.current
          ? 'Mês anterior zerado · sem %'
          : 'Sem movimento nos dois meses'
        : c.difference === 0
          ? '0% · sem alteração'
          : `${pct(Math.abs(c.percent))} ${c.difference > 0 ? 'a mais' : 'a menos'}`;
    const bar = (month, cents, current) =>
      `<div class="compare-row ${current ? 'selected-period' : ''}"><span class="compare-period"><small>${current ? 'Selecionado' : 'Anterior'}</small><b>${monthName(month, true)} ${month.slice(0, 4)}</b></span><span class="compare-track" aria-hidden="true"><i style="width:${(100 * cents) / scale}%"></i></span><strong class="compare-value">${F.money(cents)}</strong></div>`;
    const options = (group) =>
      Object.entries(F.comparisonMeasures)
        .filter(([k]) => k.startsWith('cat:') === group)
        .map(([k, v]) => `<option value="${k}" ${c.measure === k ? 'selected' : ''}>${v}</option>`)
        .join('');
    const arrow = (step, label, symbol) => {
      const month = F.offsetMonth(s.month, step);
      return action(
        'compare-step',
        icon(symbol, 14),
        'icon-btn',
        `data-value="${step}" aria-label="${label}: ${monthText(month)}" title="${label}: ${monthText(month)}" ${F.monthOK(month) ? '' : 'disabled'}`,
      );
    };
    const insight =
      c.measure === 'expense' && c.biggest
        ? action(
            'compare-set',
            `Maior variação: <b>${F.comparisonMeasures[c.biggest.measure]}</b> (${signedMoney(c.biggest.difference)}) ${icon('right', 12)}`,
            'compare-insight',
            `data-value="${c.biggest.measure}"`,
          )
        : '';
    return `<section class="panel comparison-panel" aria-labelledby="compare-title"><div class="panel-head"><div><h2 id="compare-title">Comparação mensal</h2><p class="panel-desc">Veja a diferença entre o mês selecionado e o anterior.</p></div><div class="compare-tools"><label class="range-select">${F.comparisonMeasures[c.measure]} ${icon('chevron', 12)}<select id="compare-measure" aria-label="O que comparar">${options(false)}<optgroup label="Despesas por categoria">${options(true)}</optgroup></select></label><div class="compare-nav">${arrow(-1, 'Comparar mês anterior', 'left')}${arrow(1, 'Comparar mês seguinte', 'right')}</div></div></div><div class="compare-body"><div class="compare-bars" role="group" aria-label="${F.comparisonMeasures[c.measure]} nos dois meses">${bar(c.previousMonth, c.previous, false)}${bar(c.month, c.current, true)}</div><div class="compare-change ${tone}"><small>Diferença entre os meses</small><strong>${signedMoney(c.difference)}</strong><span>${change}</span></div></div><div class="compare-foot"><span>${icon('info', 13)} ${c.measure === 'income' ? 'Receitas registradas em cada mês.' : 'Os gastos fixos já estão incluídos nos totais.'}</span>${insight}</div></section>`;
  }
  function axisValue(cents) {
    const value = cents / 100,
      unit =
        value >= 1e9
          ? [1e9, ' bi']
          : value >= 1e6
            ? [1e6, ' mi']
            : value >= 1e3
              ? [1e3, ' mil']
              : [1, ''];
    return (
      (value / unit[0]).toLocaleString('pt-BR', { maximumFractionDigits: value >= 1000 ? 1 : 2 }) +
      unit[1]
    );
  }
  function flow(s) {
    const points = F.series(s.data, s.month, s.range),
      max = Math.max(...points.map((p) => Math.max(p.income, p.expense)), 0);
    const top = Math.max(
      3,
      Math.ceil(max / (3 * Math.pow(10, Math.floor(Math.log10(Math.max(1, max / 3)))))) *
        3 *
        Math.pow(10, Math.floor(Math.log10(Math.max(1, max / 3)))),
    );
    const head = `<div class="panel-head"><div><h2>Fluxo de caixa</h2><p class="panel-desc">Evolução das receitas e despesas.</p></div><label class="range-select">${s.range} meses ${icon('chevron', 12)}<select aria-label="Período do fluxo de caixa" id="chart-range"><option value="3" ${s.range === 3 ? 'selected' : ''}>3 meses</option><option value="6" ${s.range === 6 ? 'selected' : ''}>6 meses</option></select></label></div>`;
    const chart = `<div class="legend"><span><i class="key" style="--key:#3b7052"></i>Receitas</span><span><i class="key" style="--key:#bcda91"></i>Despesas</span></div><div class="chart-area"><div class="axis">${[3, 2, 1, 0].map((n) => `<span>${axisValue(Math.round((top * n) / 3))}</span>`).join('')}</div><div class="plot"><div class="grid-lines" aria-hidden="true"><i></i><i></i><i></i><i></i></div>${points
      .map((p) => {
        const tip = `${monthText(p.month)} · Receitas: ${F.money(p.income)} · Despesas: ${F.money(p.expense)}`;
        return `<button class="bar-col ${p.month === s.month ? 'current' : ''}" data-action="chart-month" data-value="${p.month}" ${F.monthOK(p.month) ? '' : 'disabled'} data-tip="${tip}" title="${tip}" aria-label="Ver ${tip}"><span class="bars"><i class="bar" style="height:${(p.income / top) * 100}%"></i><i class="bar expense" style="height:${(p.expense / top) * 100}%"></i></span><span class="bar-label">${monthName(p.month, true)}</span></button>`;
      })
      .join(
        '',
      )}</div></div><p class="chart-hint" id="chart-hint">Valores em reais · selecione um mês para ver o resumo.</p>`;
    return `<article class="panel flow-card">${head}${max ? chart : emptyState('chart', 'Seu histórico começa aqui', 'Registre uma transação para ver o fluxo de caixa.', 'new-tx', 'Registrar transação')}</article>`;
  }
  function categoryCard(s) {
    const list = F.byCategory(s.data, s.month),
      total = list.reduce((n, a) => n + a.cents, 0);
    let start = 0;
    const arcs = list
      .map((c) => {
        const p = (c.cents / total) * 100,
          gap = list.length > 1 ? Math.min(1.3, p * 0.15) : 0;
        const circle = `<circle cx="50" cy="50" r="40" pathLength="100" fill="none" stroke="${F.categories[c.id].color}" stroke-width="13" stroke-dasharray="${p - gap} ${100 - p + gap}" stroke-dashoffset="${-start}"/>`;
        start += p;
        return circle;
      })
      .join('');
    const body = `<div class="category-body"><div class="donut" aria-hidden="true"><svg viewBox="0 0 100 100">${arcs}</svg><div class="donut-center"><strong>${list.length}</strong><span>${list.length === 1 ? 'categoria' : 'categorias'}</span></div></div><div class="cat-legend">${list.map((c) => `<div class="cat-row" title="${F.money(c.cents)}"><span class="category-key"><i class="key round" style="--key:${F.categories[c.id].color}"></i>${F.categories[c.id].name}</span><b>${pct((c.cents / total) * 100)}</b></div>`).join('')}</div></div><div class="category-foot"><span>Total de despesas</span><strong class="num">${F.money(total)}</strong></div>`;
    return `<article class="panel"><div class="panel-head"><div><h2>Gastos por categoria</h2><p class="panel-desc">Para onde seu dinheiro foi neste mês.</p></div></div>${total ? body : emptyState('shapes', 'Nenhuma despesa no mês', 'Suas categorias aparecerão conforme você registrar gastos.', 'new-tx', 'Adicionar despesa')}</article>`;
  }
  const sortedTx = (s) =>
    F.inMonth(s.data, s.month)
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date));
  function txRow(t, full = false) {
    const cat = F.categories[t.category],
      income = t.type === 'income';
    const skipped = t.fixedId && t.skipped;
    const badge = box(cat.icon, '#52694b', cat.tint, 17),
      value = skipped
        ? '<span class="row-amount skipped-value">Não lançado</span>'
        : `<span class="row-amount ${income ? 'positive' : ''}">${income ? '+' : '−'} ${F.money(t.cents)}</span>`;
    const title = t.fixedId
        ? `<span class="fixed-row-title"><strong>${esc(t.title)}</strong><span class="fixed-tag">${icon('repeat', 10)}${t.skipped ? 'Pulado' : 'Fixo'}</span></span>`
        : `<strong>${esc(t.title)}</strong>`,
      date = `<time class="row-date" datetime="${t.date}">${dateText(t.date)}</time>`;
    const label = esc(
      `${t.fixedId ? 'Ajustar gasto fixo' : 'Editar'} ${t.title}, ${cat.name}, ${dateText(t.date, true)}, ${skipped ? 'não lançado' : F.money(t.cents)}`,
    );
    return `<button class="list-row ${full ? 'ledger-row' : ''}" data-action="${t.fixedId ? 'edit-fixed' : 'edit-tx'}" data-id="${t.fixedId || t.id}" data-value="${t.date.slice(0, 7)}" aria-label="${label}">${full ? `<span class="desc-cell">${badge}<span class="row-copy">${title}<small>${cat.name} · ${dateText(t.date)}</small></span></span><span class="category-cell">${cat.name}</span>${date}${value}${icon('right', 12)}` : `${badge}<span class="row-copy">${title}<small>${cat.name}</small></span>${date}${value}`}</button>`;
  }
  function recent(s) {
    const tx = sortedTx(s).slice(0, 4);
    return `<article class="panel recent-card"><div class="panel-head"><div><h2>Transações recentes</h2><p class="panel-desc">Últimos lançamentos do período.</p></div>${action('all-tx', 'Ver todas ' + icon('arrow', 13), 'text-link')}</div>${tx.length ? `<div class="recent-list">${tx.map((t) => txRow(t)).join('')}</div>` : emptyState('receipt', 'Sem lançamentos por aqui', 'Adicione sua primeira receita ou despesa.', 'new-tx', 'Nova transação', true)}</article>`;
  }
  const track = (g, color) =>
    `<div class="track" role="progressbar" aria-label="${esc(g.name)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${F.progress(g)}"><span style="width:${F.progress(g)}%;--tone:${color}"></span></div>`;
  function goalPreview(s) {
    const goals = s.data.goals.slice(0, 2);
    return `<article class="panel preview-goals"><div class="panel-head"><div><h2>Minhas metas</h2><p class="panel-desc">Seus objetivos em andamento.</p></div>${action('all-goals', 'Ver metas ' + icon('arrow', 13), 'text-link')}</div>${
      goals.length
        ? `<div class="goal-preview-list">${goals
            .map((g) => {
              const t = F.themes[g.icon];
              return `<button class="goal-mini" data-action="goal-detail" data-id="${g.id}"><span class="goal-mini-head">${box(g.icon, t.color, t.tint, 16)}<strong>${esc(g.name)}</strong><span class="percent">${F.progress(g)}%</span></span>${track(g, t.color)}<span class="mini-amounts"><strong>${F.money(F.saved(g))}</strong><span>de ${F.money(g.target)}</span></span></button>`;
            })
            .join('')}</div>`
        : emptyState(
            'flag',
            'Qual é o seu próximo plano?',
            'Crie uma meta e acompanhe cada valor guardado.',
            'new-goal',
            'Criar meta',
            true,
          )
    }</article>`;
  }
  const overview = (s) =>
    metrics(s) +
    `<div id="month-comparison">${comparison(s)}</div><section class="data-grid" aria-label="Análise financeira">${flow(s)}${categoryCard(s)}</section><section class="data-grid" aria-label="Atividade e objetivos">${recent(s)}${goalPreview(s)}</section>`;
  function catOptions(type, selected = '', all = false) {
    return (
      (all ? '<option value="">Todas as categorias</option>' : '') +
      Object.entries(F.categories)
        .filter(([, v]) => !type || v.type === type)
        .map(
          ([k, v]) => `<option value="${k}" ${selected === k ? 'selected' : ''}>${v.name}</option>`,
        )
        .join('')
    );
  }
  const normalize = (str) =>
    str
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  function ledgerResults(s) {
    const q = normalize(s.query.trim()),
      source =
        s.type === 'fixed'
          ? F.fixedInMonth(s.data, s.month, true).sort((a, b) => b.date.localeCompare(a.date))
          : sortedTx(s),
      result = source.filter(
        (t) =>
          (!s.type || s.type === 'fixed' || t.type === s.type) &&
          (!s.category || t.category === s.category) &&
          (!q || normalize(t.title + ' ' + F.categories[t.category].name).includes(q)),
      );
    const pages = Math.max(1, Math.ceil(result.length / 25)),
      idx = Math.min(s.listPage, pages - 1);
    if (!result.length)
      return emptyState(
        'search',
        s.query || s.type || s.category ? 'Nenhum resultado' : 'Nenhuma transação neste mês',
        s.query || s.type || s.category
          ? 'Experimente outro termo ou remova os filtros.'
          : 'Registre uma entrada ou saída para começar.',
        s.query || s.type || s.category ? 'clear-filters' : 'new-tx',
        s.query || s.type || s.category ? 'Limpar filtros' : 'Nova transação',
      );
    return `<div class="ledger-headrow" aria-hidden="true"><span>Descrição</span><span>Categoria</span><span>Data</span><span>Valor</span><span></span></div>${result
      .slice(idx * 25, idx * 25 + 25)
      .map((t) => txRow(t, true))
      .join(
        '',
      )}${pages > 1 ? `<div class="pager">${action('prev-page', icon('left', 15), 'icon-btn', `aria-label="Página anterior" ${idx === 0 ? 'disabled' : ''}`)}<span>${idx + 1} de ${pages}</span>${action('next-page', icon('right', 15), 'icon-btn', `aria-label="Próxima página" ${idx === pages - 1 ? 'disabled' : ''}`)}</div>` : ''}`;
  }
  function fixedSummary(s) {
    const all = F.fixedInMonth(s.data, s.month, true),
      active = all.filter((t) => !t.skipped),
      total = active.reduce((n, t) => n + t.cents, 0);
    const count =
      active.length === 1 ? '1 gasto já incluído' : `${active.length} gastos já incluídos`;
    const skipped = all.length - active.length;
    const note = all.length
      ? `${count} no total de ${monthName(s.month).toLowerCase()}.${skipped ? ` ${skipped} ${skipped === 1 ? 'pulado' : 'pulados'}.` : ''}`
      : 'Cadastre uma vez para repetir nos próximos meses.';
    return `<section class="fixed-summary" aria-label="Gastos fixos do mês"><div class="fixed-summary-heading">${box('repeat', '#476745', '#dcecc8', 20)}<div><h2>Gastos fixos</h2><p>${note}</p></div></div><strong class="fixed-summary-amount">${F.money(total)}</strong><div class="fixed-summary-tools">${all.length || s.type === 'fixed' ? action(s.type === 'fixed' ? 'clear-filters' : 'show-fixed', s.type === 'fixed' ? 'Ver todos' : 'Ver fixos', 'text-link') : ''}${action('new-fixed', icon('plus', 14) + 'Novo fixo', 'btn small')}</div></section>`;
  }
  function transactions(s) {
    const t = F.totals(s.data, s.month);
    return `<section class="ledger-summary" aria-label="Resumo de transações">${[
      ['wallet', 'Saldo', t.balance],
      ['incoming', 'Receitas', t.income],
      ['outgoing', 'Despesas', t.expense],
    ]
      .map(
        ([i, n, v]) =>
          `<div><span>${icon(i, 15)}${n}</span><strong>${n === 'Saldo' && s.hidden ? '••••••' : F.money(v)}</strong></div>`,
      )
      .join(
        '',
      )}</section>${fixedSummary(s)}<section class="panel"><div class="panel-head"><div><h2>Lançamentos do mês</h2><p class="panel-desc">Selecione uma transação para editar seus detalhes.</p></div></div><div class="ledger-filters"><label class="search">${icon('search', 16)}<input id="tx-search" type="search" value="${esc(s.query)}" maxlength="80" placeholder="Buscar transação…" aria-label="Buscar transação"></label><select class="filter-select" id="filter-type" aria-label="Filtrar por tipo">${[
      ['', 'Todos os tipos'],
      ['income', 'Receitas'],
      ['expense', 'Despesas'],
      ['fixed', 'Gastos fixos'],
    ]
      .map(([k, v]) => `<option value="${k}" ${s.type === k ? 'selected' : ''}>${v}</option>`)
      .join(
        '',
      )}</select><select class="filter-select" id="filter-category" aria-label="Filtrar por categoria">${catOptions(s.type === 'fixed' ? 'expense' : s.type, s.category, true)}</select></div><div id="ledger-results">${ledgerResults(s)}</div></section>`;
  }
  const goalDate = (g) => (g.deadline ? `Até ${dateText(g.deadline, true)}` : 'Sem prazo definido');
  function goalCard(g) {
    const t = F.themes[g.icon],
      p = F.progress(g);
    return `<article class="panel goal-card"><div class="card-top">${box(g.icon, t.color, t.tint, 20)}<span class="${p === 100 ? 'goal-finish' : 'percent'}">${p === 100 ? 'Meta alcançada' : p + '% concluído'}</span></div><h3>${esc(g.name)}</h3><p class="goal-date">${icon('calendar', 13)}${goalDate(g)}</p><div class="goal-values"><strong>${F.money(F.saved(g))}</strong><span>de ${F.money(g.target)}</span></div>${track(g, t.color)}<div class="goal-actions">${action('deposit', icon('plus', 14) + ' Guardar valor', 'btn small soft', `data-id="${g.id}"`)}${action('goal-detail', 'Detalhes ' + icon('right', 13), 'text-link', `data-id="${g.id}"`)}</div></article>`;
  }
  function goals(s) {
    const gs = s.data.goals,
      complete = gs.filter((g) => F.saved(g) >= g.target).length,
      total = gs.reduce((v, g) => v + F.saved(g), 0);
    return `<section class="goals-banner"><div class="banner-icon">${icon('flag', 30)}</div><div class="intro"><span>Total reservado</span><strong>${F.money(total)}</strong></div><div class="banner-stats"><div><b>${gs.length - complete}</b><small>Em andamento</small></div><div><b>${complete}</b><small>Concluídas</small></div></div></section><div class="subheading"><h2>Meus objetivos</h2><span class="panel-tag">${gs.length} ${gs.length === 1 ? 'meta' : 'metas'}</span></div>${gs.length ? `<div class="goal-grid">${gs.map(goalCard).join('')}</div>` : `<div class="goal-empty">${emptyState('flag', 'Crie sua primeira meta', 'Dê um nome ao seu objetivo, defina um valor e registre suas reservas.', 'new-goal', 'Criar meta')}</div>`}<p class="info-line">${icon('info', 15)}As reservas das metas são acompanhadas separadamente e não alteram o saldo das transações.</p>`;
  }
  function page(s) {
    return (
      heading(s) +
      { overview, transactions, goals }[s.page](s) +
      `<footer class="page-foot"><span>${icon('shield', 12)} Seus dados ficam neste dispositivo.</span><span>Prumo · Finanças pessoais</span></footer>`
    );
  }
  return {
    names,
    esc,
    icon,
    box,
    action,
    monthName,
    monthText,
    dateText,
    amountText,
    catOptions,
    track,
    goalDate,
    shell,
    page,
    comparison,
    ledgerResults,
  };
})();
