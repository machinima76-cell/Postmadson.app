(() => {
  'use strict';
  const F = Finance,
    V = Views,
    { esc, icon, action, box } = V;
  const $ = (id) => document.getElementById(id);
  const native = location.hostname === 'appassets.androidplatform.net';
  const today = () => F.isoDate(new Date());
  const key = (mode) => 'prumo.finance.v1.' + mode;
  const initialMode = native ? 'personal' : 'demo';
  const MAX_BACKUP_BYTES = 4 * 1024 * 1024;
  const state = {
    mode: initialMode,
    data: null,
    page: 'overview',
    month: today().slice(0, 7),
    range: 6,
    hidden: false,
    query: '',
    type: '',
    category: '',
    listPage: 0,
  };
  let dialog = null,
    returnFocus = null,
    toastTimer = null;
  function load(mode) {
    const raw = localStorage.getItem(key(mode));
    if (raw !== null) {
      const data = JSON.parse(raw);
      if (!F.validData(data)) throw Error('Formato de dados inválido');
      return { data, snapshot: raw };
    }
    const fresh = mode === 'demo' ? F.demo() : F.empty();
    const snapshot = JSON.stringify(fresh);
    localStorage.setItem(key(mode), snapshot);
    return { data: fresh, snapshot };
  }
  function render() {
    V.shell(state, native);
    $('view').innerHTML = V.page(state);
    document.title = V.names[state.page] + ' · Prumo';
  }
  function notify(text) {
    const t = $('toast');
    clearTimeout(toastTimer);
    t.textContent = text;
    t.classList.add('active');
    toastTimer = setTimeout(() => t.classList.remove('active'), 3400);
  }
  function formError(text) {
    const e = $('form-error');
    if (e) e.textContent = text;
    else notify(text);
    return false;
  }
  function save(data) {
    if (!F.validData(data))
      return formError(
        'Não foi possível salvar. Confira os campos e o limite de 10 mil registros.',
      );
    try {
      // Não perder um lançamento feito em outra aba enquanto um formulário estava aberto.
      if (localStorage.getItem(key(state.mode)) !== state.snapshot)
        return formError(
          'Este espaço mudou em outra janela. Reabra o Prumo antes de salvar. Nada foi substituído.',
        );
      const snapshot = JSON.stringify(data);
      if (new Blob([snapshot]).size > MAX_BACKUP_BYTES)
        return formError(
          'Limite de 4 MB atingido. Exporte uma cópia antes de reorganizar os registros.',
        );
      localStorage.setItem(key(state.mode), snapshot);
      Object.assign(state, { data, snapshot });
      return true;
    } catch (_) {
      return formError(
        'Não foi possível gravar neste dispositivo. Seus registros anteriores não foram alterados.',
      );
    }
  }
  function mutate(fn) {
    const next = JSON.parse(JSON.stringify(state.data));
    fn(next);
    return save(next);
  }
  function uid() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('');
  }
  const goal = (id) => state.data.goals.find((g) => g.id === id);
  const transaction = (id) => state.data.transactions.find((t) => t.id === id);
  function resetFilters() {
    Object.assign(state, { query: '', type: '', category: '', listPage: 0 });
  }
  function navigate(page) {
    if (!Object.prototype.hasOwnProperty.call(V.names, page)) return;
    closeModal(false);
    state.page = page;
    render();
    window.scrollTo(0, 0);
    $('view').focus({ preventScroll: true });
  }
  function chooseMonth(month) {
    if (!F.dateOK(month + '-01')) return;
    state.month = month;
    state.listPage = 0;
    closeModal(false);
    render();
  }
  function errorSlot() {
    return '<p class="form-error" role="alert" id="form-error"></p>';
  }
  function modal(meta, title, description, body) {
    if (!dialog) returnFocus = document.activeElement;
    if (dialog?.dispose) dialog.dispose();
    dialog = meta;
    $('modal-root').innerHTML =
      `<div class="overlay"><section class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div class="sheet-header"><div><div class="eyebrow">Prumo</div><h2 id="sheet-title" tabindex="-1">${title}</h2>${description ? `<p>${description}</p>` : ''}</div>${action('back', icon('close', 18), 'icon-btn', 'aria-label="Fechar"')}</div>${body}</section></div>`;
    document.body.classList.add('modal-open');
    for (const el of [$('sidebar'), document.querySelector('.workspace'), $('bottom-nav')])
      el.inert = true;
    $('sheet-title').focus({ preventScroll: true });
  }
  function closeModal(restore = true) {
    if (!dialog) return;
    if (dialog.dispose) dialog.dispose();
    $('modal-root').textContent = '';
    document.body.classList.remove('modal-open');
    dialog = null;
    for (const el of [$('sidebar'), document.querySelector('.workspace'), $('bottom-nav')])
      el.inert = false;
    if (restore)
      (returnFocus && returnFocus.isConnected ? returnFocus : $('view')).focus({
        preventScroll: true,
      });
    returnFocus = null;
  }
  function back() {
    if (dialog) {
      if (dialog.cancel) dialog.cancel();
      else if ((dialog.kind === 'deposit' || dialog.kind === 'goal-form') && dialog.id)
        goalDetail(dialog.id);
      else closeModal();
      return true;
    }
    if (state.page !== 'overview') {
      navigate('overview');
      return true;
    }
    return false;
  }
  window.prumoBack = back;
  function finish(message) {
    closeModal(false);
    render();
    notify(message);
    $('view').focus({ preventScroll: true });
  }
  function confirmDialog(title, copy, label, accept, cancel, destructive = true) {
    modal(
      { kind: 'confirm', accept, cancel },
      title,
      '',
      `<p class="confirm-copy">${copy}</p>${errorSlot()}<div class="form-actions">${action('back', 'Cancelar', 'btn')}${action('confirm', label, destructive ? 'btn danger' : 'btn primary')}</div>`,
    );
  }
  function settings() {
    const options = [
      ['personal', 'lock', 'Espaço pessoal', 'Seus registros reais, somente neste aparelho.'],
      ['demo', 'layers', 'Demonstração', 'Exemplos separados dos seus dados pessoais.'],
    ];
    modal(
      { kind: 'settings' },
      'Preferências',
      'Escolha o espaço e cuide dos seus dados.',
      `<section class="settings-section"><h3>Espaço de trabalho</h3><div class="setting-options">${options.map(([m, i, n, desc]) => action('mode', box(i) + `<span class="row-copy"><strong>${n}</strong><small>${desc}</small></span>` + (state.mode === m ? icon('check', 17) : ''), 'space-option ' + (state.mode === m ? 'active' : ''), `data-value="${m}" aria-pressed="${state.mode === m}"`)).join('')}</div></section><section class="settings-section"><h3>Cópia de segurança</h3><p>Exporte os dados do espaço atual antes de desinstalar o app ou limpar o armazenamento. O arquivo JSON contém seus registros em texto legível; guarde-o em local seguro.</p><div class="settings-actions">${action('export', icon('download', 15) + 'Exportar JSON', 'btn')}${action('import', icon('upload', 15) + 'Restaurar cópia', 'btn')}<input hidden id="backup-file" type="file" accept="application/json,.json"></div></section>${!native ? `<section class="settings-section"><h3>Aplicativo Android</h3><p>O APK começa com um espaço pessoal vazio. Os dados da prévia não são sincronizados.</p><div class="settings-actions"><a class="btn soft" href="/apk/Prumo.apk" download="Prumo.apk">${icon('phone', 15)}Baixar APK</a></div></section>` : ''}${errorSlot()}`,
    );
  }
  function setMode(mode) {
    if (!['personal', 'demo'].includes(mode)) return;
    if (mode === state.mode) {
      closeModal();
      return;
    }
    try {
      const loaded = load(mode);
      localStorage.setItem('prumo.mode', mode);
      Object.assign(state, loaded, { mode, month: today().slice(0, 7), page: 'overview' });
      resetFilters();
      finish(mode === 'demo' ? 'Demonstração aberta.' : 'Espaço pessoal aberto.');
      window.scrollTo(0, 0);
    } catch (_) {
      formError('Não foi possível abrir esse espaço. Os dados não foram substituídos.');
    }
  }
  function monthPicker(year = Number(state.month.slice(0, 4))) {
    const yearBtn = (delta, name, symbol) =>
      action(
        'year',
        icon(symbol, 17),
        'icon-btn',
        `data-value="${year + delta}" aria-label="${name}" ${year + delta < 1900 || year + delta > 2199 ? 'disabled' : ''}`,
      );
    const months = Array.from({ length: 12 }, (_, i) => {
      const k = `${year}-${String(i + 1).padStart(2, '0')}`;
      return action(
        'pick-month',
        V.monthName(k),
        k === state.month ? 'selected' : '',
        `data-value="${k}" aria-pressed="${k === state.month}"`,
      );
    });
    modal(
      { kind: 'month' },
      'Selecionar mês',
      'O resumo e as transações usam o período escolhido.',
      `<div class="month-year">${yearBtn(-1, 'Ano anterior', 'left')}<strong>${year}</strong>${yearBtn(1, 'Próximo ano', 'right')}</div><div class="months">${months.join('')}</div><div class="form-actions">${action('pick-month', 'Ir para o mês atual', 'btn soft', `data-value="${today().slice(0, 7)}"`)}</div>`,
    );
  }
  function field(label, input) {
    return `<label class="field"><span>${label}</span>${input}</label>`;
  }
  function priceInput(name, value = '', required = true) {
    return `<input name="${name}" type="text" inputmode="decimal" maxlength="18" autocomplete="off" placeholder="0,00" value="${value}" ${required ? 'required' : ''}>`;
  }
  function dateInput(name, value, required = true) {
    return `<input name="${name}" type="date" min="1900-01-01" max="2199-12-31" value="${value}" ${required ? 'required' : ''}>`;
  }
  function formActions(saveLabel, id, deleteAct) {
    return (
      errorSlot() +
      `<div class="form-actions">${id ? action(deleteAct, icon('trash', 15) + 'Excluir', 'btn danger-quiet left-action', `data-id="${id}"`) : ''}${action('back', 'Cancelar', 'btn')}<button class="btn primary" type="submit">${saveLabel}</button></div>`
    );
  }
  const typeButtons = (type) =>
    [
      ['expense', 'outgoing', 'Despesa'],
      ['income', 'incoming', 'Receita'],
    ]
      .map(([k, i, n]) =>
        action(
          'tx-type',
          icon(i, 16) + n,
          `${k}-toggle ${k === type ? 'selected' : ''}`,
          `data-value="${k}" aria-pressed="${k === type}"`,
        ),
      )
      .join('');
  function txForm(id = '', manual = false) {
    const existing = id ? transaction(id) : null;
    if (id && !existing) return;
    const t = existing || {
      title: '',
      type: 'expense',
      category: 'alimentacao',
      date: today().startsWith(state.month) ? today() : state.month + '-01',
    };
    modal(
      { kind: 'tx-form', id, type: t.type, fiscal: Boolean(t.receipt) },
      id ? 'Editar transação' : manual ? 'Novo gasto' : 'Nova transação',
      'Registre uma entrada ou saída de dinheiro.',
      `<form id="tx-form">${t.receipt ? '<p class="receipt-info">' + icon('qr', 16) + ' Gasto importado de nota fiscal.</p>' : `<div class="segmented" id="tx-types" role="group" aria-label="Tipo de transação">${typeButtons(t.type)}</div>`}${field('Descrição', `<input name="title" required maxlength="80" autocomplete="off" value="${esc(t.title)}" placeholder="Ex.: Mercado da semana">`)}${field('Valor (R$)', priceInput('cents', id ? V.amountText(t.cents) : ''))}<div class="fields-two">${field('Categoria', `<select name="category" id="tx-category">${V.catOptions(t.type, t.category)}</select>`)}${field('Data', dateInput('date', t.date))}</div>${formActions('Salvar transação', id, 'delete-tx')}</form>`,
    );
  }
  function saveTx(form) {
    const fd = new FormData(form),
      id = dialog.id,
      title = fd.get('title').trim(),
      type = dialog.type,
      category = fd.get('category'),
      date = fd.get('date'),
      cents = F.parseMoney(fd.get('cents'));
    if (
      !title ||
      !cents ||
      !F.dateOK(date) ||
      !F.categories[category] ||
      F.categories[category].type !== type
    )
      return formError(
        'Informe uma descrição, um valor positivo com até dois decimais e uma data válida.',
      );
    const t = { id: id || uid(), title, type, category, date, cents };
    // Manter a proteção contra releitura mesmo após corrigir a categoria ou o valor.
    if (id && transaction(id)?.receipt) t.receipt = transaction(id).receipt;
    if (
      mutate((d) => {
        if (id) d.transactions[d.transactions.findIndex((x) => x.id === id)] = t;
        else d.transactions.push(t);
      })
    ) {
      state.month = date.slice(0, 7);
      resetFilters();
      finish(id ? 'Transação atualizada.' : 'Transação registrada.');
    }
  }
  function goalForm(id = '') {
    const existing = id ? goal(id) : null;
    if (id && !existing) return;
    const g = existing || { name: '', icon: 'flag', deadline: '' };
    const icons = Object.entries(F.themes)
      .map(
        ([i, t]) =>
          `<label title="${t.name}"><input type="radio" name="icon" value="${i}" aria-label="${t.name}" ${g.icon === i ? 'checked' : ''}>${box(i, t.color, t.tint, 17)}</label>`,
      )
      .join('');
    modal(
      { kind: 'goal-form', id },
      id ? 'Editar meta' : 'Nova meta',
      'Escolha um objetivo e quanto deseja guardar.',
      `<form id="goal-form">${field('Nome da meta', `<input name="name" required maxlength="80" value="${esc(g.name)}" placeholder="Ex.: Reserva de emergência">`)}<div class="field-label" id="icon-label">Ícone</div><div class="choice-icons" role="radiogroup" aria-labelledby="icon-label">${icons}</div>${field('Valor da meta (R$)', priceInput('target', id ? V.amountText(g.target) : ''))}<div class="${id ? '' : 'fields-two'}">${id ? '' : field('Já guardado (R$) <small>opcional</small>', priceInput('initial', '', false))}${field('Prazo <small>opcional</small>', dateInput('deadline', g.deadline, false))}</div>${formActions('Salvar meta', id, 'delete-goal')}</form>`,
    );
  }
  function saveGoal(form) {
    const fd = new FormData(form),
      id = dialog.id,
      name = fd.get('name').trim(),
      symbol = fd.get('icon'),
      target = F.parseMoney(fd.get('target')),
      deadline = fd.get('deadline') || '',
      initial = F.parseMoney(fd.get('initial') || '0');
    if (!name || !target || initial === null || (deadline && !F.dateOK(deadline)))
      return formError(
        'Confira o nome, os valores e o prazo. O valor da meta deve ser maior que zero.',
      );
    if (
      mutate((d) => {
        const props = { name, target, deadline, icon: symbol };
        if (id)
          Object.assign(
            d.goals.find((g) => g.id === id),
            props,
          );
        else
          d.goals.push({
            ...props,
            id: uid(),
            deposits: initial ? [{ id: uid(), cents: initial, date: today() }] : [],
          });
      })
    ) {
      state.page = 'goals';
      finish(id ? 'Meta atualizada.' : 'Meta criada.');
      window.scrollTo(0, 0);
    }
  }
  function goalDetail(id) {
    const g = goal(id);
    if (!g) return;
    const theme = F.themes[g.icon],
      saved = F.saved(g);
    const deposits = g.deposits
      .slice()
      .reverse()
      .sort((a, b) => b.date.localeCompare(a.date))
      .map(
        (p) =>
          `<div class="deposit-row">${icon('incoming', 15)}<span class="row-copy">${V.dateText(p.date, true)}</span><b class="num positive">+ ${F.money(p.cents)}</b>${action('delete-deposit', icon('trash', 14), 'icon-btn', `data-id="${id}" data-value="${p.id}" aria-label="Excluir aporte de ${F.money(p.cents)} em ${V.dateText(p.date, true)}"`)}</div>`,
      )
      .join('');
    modal(
      { kind: 'goal-detail', id },
      esc(g.name),
      V.goalDate(g),
      `<div class="detail-summary"><div class="card-top">${box(g.icon, theme.color, theme.tint)}<span class="percent">${F.progress(g)}%</span></div><div class="goal-values"><strong>${F.money(saved)}</strong><span>de ${F.money(g.target)}</span></div>${V.track(g, theme.color)}<p>${saved >= g.target ? 'Meta alcançada. Seu objetivo saiu do papel!' : 'Faltam ' + F.money(g.target - saved) + ' para chegar lá.'}</p></div>${action('deposit', icon('plus', 16) + 'Guardar valor', 'btn primary', `data-id="${id}"`)}<div class="deposit-head"><h3>Histórico de aportes</h3><span class="panel-tag">${g.deposits.length}</span></div><div class="deposit-list">${deposits || '<p class="info-line">Nenhum valor guardado ainda.</p>'}</div><div class="form-actions">${action('edit-goal', icon('edit', 15) + 'Editar meta', 'btn', `data-id="${id}"`)}${action('back', 'Fechar', 'btn soft')}</div>`,
    );
  }
  function depositForm(id) {
    const g = goal(id);
    if (!g) return;
    modal(
      { kind: 'deposit', id },
      'Guardar valor',
      `Novo aporte em <strong>${esc(g.name)}</strong>.`,
      `<form id="deposit-form">${field('Valor do aporte (R$)', priceInput('cents'))}${field('Data do aporte', dateInput('date', today()))}<p class="info-line">${icon('info', 14)}O aporte atualiza a meta, sem lançar uma despesa.</p>${formActions('Salvar aporte', '', '')}</form>`,
    );
  }
  function saveDeposit(form) {
    const fd = new FormData(form),
      id = dialog.id,
      cents = F.parseMoney(fd.get('cents')),
      date = fd.get('date');
    if (!cents || !F.dateOK(date))
      return formError('Informe um valor positivo com até dois decimais e uma data válida.');
    if (mutate((d) => d.goals.find((g) => g.id === id).deposits.push({ id: uid(), cents, date }))) {
      render();
      goalDetail(id);
      notify('Aporte registrado.');
    }
  }
  function deleteTx(id) {
    const t = transaction(id);
    if (!t) return;
    confirmDialog(
      'Excluir transação?',
      `“${esc(t.title)}” (${F.money(t.cents)}) será removida. O saldo do mês será recalculado.`,
      'Excluir transação',
      () => {
        if (
          mutate((d) => {
            d.transactions = d.transactions.filter((x) => x.id !== id);
          })
        )
          finish('Transação excluída.');
      },
      () => txForm(id),
    );
  }
  function deleteGoal(id) {
    const g = goal(id);
    if (!g) return;
    confirmDialog(
      'Excluir meta?',
      `A meta “${esc(g.name)}” e todo o seu histórico de aportes serão removidos. Suas transações não serão alteradas.`,
      'Excluir meta',
      () => {
        if (
          mutate((d) => {
            d.goals = d.goals.filter((x) => x.id !== id);
          })
        )
          finish('Meta excluída.');
      },
      () => goalForm(id),
    );
  }
  function deleteDeposit(id, pid) {
    const g = goal(id),
      p = g && g.deposits.find((x) => x.id === pid);
    if (!p) return;
    confirmDialog(
      'Excluir aporte?',
      `O aporte de ${F.money(p.cents)} será retirado do progresso de “${esc(g.name)}”.`,
      'Excluir aporte',
      () => {
        if (
          mutate((d) => {
            const x = d.goals.find((x) => x.id === id);
            x.deposits = x.deposits.filter((p) => p.id !== pid);
          })
        ) {
          render();
          goalDetail(id);
          notify('Aporte excluído.');
        }
      },
      () => goalDetail(id),
    );
  }
  function exportBackup() {
    const text = JSON.stringify(state.data),
      filename = `prumo-${state.mode === 'demo' ? 'exemplo' : 'pessoal'}-${today()}.json`;
    if (native) {
      if (window.PrumoFiles) window.PrumoFiles.exportBackup(text, filename);
      else formError('Não foi possível abrir o seletor de arquivos.');
      return;
    }
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' })),
      a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    notify('Download da cópia iniciado.');
  }
  window.prumoExportResult = (ok) => notify(ok ? 'Cópia salva.' : 'A cópia não foi salva.');
  function importBackup(file) {
    if (!file) return;
    if (file.size > MAX_BACKUP_BYTES) return formError('A cópia deve ter no máximo 4 MB.');
    const reader = new FileReader(),
      mode = state.mode;
    reader.onerror = () => formError('Não foi possível ler o arquivo.');
    reader.onload = () => {
      if (!dialog || dialog.kind !== 'settings' || state.mode !== mode) return;
      let data;
      try {
        data = JSON.parse(reader.result);
        if (!F.validData(data)) throw Error();
      } catch (_) {
        return formError(
          'Arquivo inválido. Selecione uma cópia JSON do Prumo. Seus dados foram preservados.',
        );
      }
      confirmDialog(
        'Restaurar cópia?',
        `A cópia contém <strong>${data.transactions.length} transações</strong> e <strong>${data.goals.length} metas</strong>. Ela substituirá apenas os dados do espaço ${mode === 'demo' ? 'de demonstração' : 'pessoal'}. Exporte os registros atuais se quiser mantê-los.`,
        'Substituir dados',
        () => {
          if (save(data)) {
            state.page = 'overview';
            resetFilters();
            finish('Cópia restaurada.');
          }
        },
        settings,
      );
    };
    reader.readAsText(file, 'UTF-8');
  }
  const reader = createReceiptFlow({
    state,
    native,
    modal,
    mutate,
    uid,
    render,
    resetFilters,
    formError,
  });
  const actions = {
    'scan-receipt': reader.open,
    settings,
    back,
    confirm: () => {
      if (dialog && dialog.accept) dialog.accept();
    },
    mode: (_, v) => setMode(v),
    month: () => monthPicker(),
    year: (_, v) => monthPicker(Number(v)),
    'pick-month': (_, v) => chooseMonth(v),
    'chart-month': (_, v) => chooseMonth(v),
    'hide-balance': () => {
      try {
        localStorage.setItem('prumo.hide', String(!state.hidden));
        state.hidden = !state.hidden;
        render();
        const b = document.querySelector('[data-action="hide-balance"]');
        if (b) b.focus({ preventScroll: true });
      } catch (_) {
        notify('Não foi possível salvar a preferência.');
      }
    },
    'new-tx': (_, v) => txForm('', v === 'manual'),
    'edit-tx': (id) => txForm(id),
    'delete-tx': deleteTx,
    'tx-type': (_, v) => {
      if (
        dialog &&
        dialog.kind === 'tx-form' &&
        !dialog.fiscal &&
        ['expense', 'income'].includes(v)
      ) {
        dialog.type = v;
        $('tx-types').innerHTML = typeButtons(v);
        $('tx-category').innerHTML = V.catOptions(v, v === 'income' ? 'salario' : 'alimentacao');
      }
    },
    'new-goal': () => goalForm(),
    'edit-goal': (id) => goalForm(id),
    'goal-detail': goalDetail,
    'delete-goal': deleteGoal,
    deposit: depositForm,
    'delete-deposit': deleteDeposit,
    'all-tx': () => navigate('transactions'),
    'all-goals': () => navigate('goals'),
    'clear-filters': () => {
      resetFilters();
      render();
    },
    'prev-page': () => {
      state.listPage = Math.max(0, state.listPage - 1);
      render();
    },
    'next-page': () => {
      state.listPage++;
      render();
    },
    export: exportBackup,
    import: () => {
      $('backup-file').value = '';
      $('backup-file').click();
    },
  };
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-action],[data-nav]');
    if (!t) {
      if (e.target.classList.contains('overlay')) back();
      return;
    }
    if (t.disabled) return;
    if (t.dataset.nav) {
      navigate(t.dataset.nav);
      return;
    }
    const handler = actions[t.dataset.action];
    if (handler) handler(t.dataset.id || '', t.dataset.value || '');
  });
  document.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!dialog) return;
    const forms = { 'tx-form': saveTx, 'goal-form': saveGoal, 'deposit-form': saveDeposit };
    if (forms[e.target.id]) forms[e.target.id](e.target);
  });
  document.addEventListener('input', (e) => {
    if (e.target.id === 'tx-search') {
      state.query = e.target.value;
      state.listPage = 0;
      $('ledger-results').innerHTML = V.ledgerResults(state);
    }
  });
  document.addEventListener('change', (e) => {
    const el = e.target;
    switch (el.id) {
      case 'chart-range':
        state.range = el.value === '3' ? 3 : 6;
        render();
        break;
      case 'filter-type':
        state.type = el.value;
        state.category = '';
        state.listPage = 0;
        render();
        break;
      case 'filter-category':
        state.category = el.value;
        state.listPage = 0;
        render();
        break;
      case 'backup-file':
        importBackup(el.files[0]);
        break;
    }
  });
  const updateHint = (e) => {
    const b = e.target.closest('[data-tip]');
    if (b && $('chart-hint')) $('chart-hint').textContent = b.dataset.tip;
  };
  document.addEventListener('mouseover', updateHint);
  document.addEventListener('focusin', updateHint);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && dialog) {
      e.preventDefault();
      back();
      return;
    }
    if (e.key !== 'Tab' || !dialog) return;
    const els = Array.from(
      $('modal-root').querySelectorAll(
        'button:not(:disabled),a[href],input:not([hidden]):not(:disabled),select:not(:disabled)',
      ),
    ).filter((el) => el.offsetWidth > 0);
    if (!els.length) return;
    const first = els[0],
      last = els[els.length - 1];
    if (
      e.shiftKey &&
      (document.activeElement === first || document.activeElement === $('sheet-title'))
    ) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  // Não sobrescrever uma base ilegível com um conjunto vazio.
  try {
    const stored = localStorage.getItem('prumo.mode');
    state.mode = ['demo', 'personal'].includes(stored) ? stored : initialMode;
    Object.assign(state, load(state.mode));
    state.hidden = localStorage.getItem('prumo.hide') === 'true';
    render();
  } catch (_) {
    $('view').innerHTML =
      '<div class="fatal"><h2>Armazenamento indisponível</h2><p>Não foi possível abrir os registros locais. Nenhum dado existente foi substituído. Verifique o espaço disponível e se o armazenamento está habilitado antes de reabrir o Prumo.</p></div>';
  }
})();
