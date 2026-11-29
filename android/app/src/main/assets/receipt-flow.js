/* Coordena leitura, consulta opcional e lançamento. Somente dados persistidos passam por mutate(). */
'use strict';
window.createReceiptFlow = function ({
  state,
  native,
  modal,
  mutate,
  uid,
  render,
  resetFilters,
  formError,
}) {
  const V = Views,
    F = Finance,
    R = Fiscal,
    { icon, esc, action } = V;
  const $ = (id) => document.getElementById(id);
  let portalList,
    requestId = 0,
    pending = null,
    pause = null;
  const portals = () =>
    portalList ||
    (portalList = fetch('portais.json')
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .catch(() => {
        portalList = null;
        throw Error('A lista local de portais não foi carregada. Reabra o Prumo.');
      }));
  const existing = (ref) => state.data.transactions.find((t) => t.receipt?.id === ref.id);
  function cancelLookup() {
    if (pending) {
      const p = pending;
      pending = null;
      clearTimeout(p.timer);
      window.PrumoFiscal?.cancelar(p.id);
      p.reject(Error('Consulta interrompida.'));
    }
  }
  function lookup(q) {
    cancelLookup();
    return new Promise((resolve, reject) => {
      const id = ++requestId;
      const timer = setTimeout(() => {
        if (pending?.id !== id) return;
        pending = null;
        window.PrumoFiscal?.cancelar(id);
        reject(Error('O portal não respondeu a tempo.'));
      }, 15000);
      pending = { id, timer, resolve, reject };
      try {
        window.PrumoFiscal.consultar(id, q.url, q.key.slice(0, 2));
      } catch (_) {
        clearTimeout(timer);
        pending = null;
        reject(Error('Consulta ao portal indisponível.'));
      }
    });
  }
  window.prumoFiscalReply = (id, b64) => {
    const p = pending;
    if (!p || id !== p.id) return;
    pending = null;
    clearTimeout(p.timer);
    try {
      if (!b64) throw Error();
      p.resolve(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
    } catch (_) {
      p.reject(
        Error(
          'Não foi possível consultar o portal oficial. Verifique a conexão ou use o XML da nota.',
        ),
      );
    }
  };
  window.prumoPauseReader = () => {
    if (pause) pause();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) window.prumoPauseReader();
  });
  function showResult(t, reason, duplicate = false) {
    const cat = F.categories[t.category];
    modal(
      { kind: 'receipt-result' },
      duplicate ? 'Nota já registrada' : 'Gasto registrado',
      duplicate ? 'Nenhum lançamento foi duplicado.' : reason,
      `<div class="receipt-result"><div class="receipt-stamp">${icon(duplicate ? 'receipt' : 'check', 25)}</div><span class="receipt-kicker">${duplicate ? 'Lançamento existente' : 'Despesa por nota fiscal'}</span><strong class="receipt-amount">${F.money(t.cents)}</strong><b>${esc(t.title)}</b><small>${V.dateText(t.date, true)}</small><span class="receipt-category">${icon(cat.icon, 15)}${cat.name}</span></div><div class="form-actions">${action('edit-tx', 'Revisar lançamento', 'btn', `data-id="${t.id}"`)}${action('back', 'Concluir', 'btn primary')}</div>`,
    );
  }
  function register(values, ref, reason) {
    const prior = existing(ref);
    if (prior) {
      showResult(prior, '', true);
      return;
    }
    const t = {
      id: uid(),
      type: 'expense',
      title: values.title,
      cents: values.cents,
      date: values.date,
      category: values.category,
      receipt: ref,
    };
    if (!mutate((d) => d.transactions.push(t))) return;
    state.month = t.date.slice(0, 7);
    resetFilters();
    render();
    showResult(t, reason);
  }
  function review(doc, ref, guess, title, message) {
    let live = true;
    modal(
      {
        kind: 'receipt-review',
        dispose: () => {
          live = false;
        },
      },
      'Revisar gasto',
      'A nota foi lida, mas precisa de conferência. Nada foi lançado.',
      `<div class="receipt-info">${icon('info', 17)}<span>${esc(message || guess.reason)}</span></div><form id="receipt-review"><label class="field"><span>Estabelecimento ou descrição</span><input name="title" required maxlength="80" value="${esc(title)}" placeholder="Nome que aparece na nota"></label><div class="fields-two"><label class="field"><span>Valor total (R$)</span><input name="cents" required inputmode="decimal" maxlength="18" value="${doc.cents ? V.amountText(doc.cents) : ''}" placeholder="0,00"></label><label class="field"><span>Data de emissão</span><input name="date" required type="date" value="${doc.date}" min="${R.monthOf(doc.key)}-01" max="${R.monthOf(doc.key)}-${String(new Date(+('20' + doc.key.slice(2, 4)), +doc.key.slice(4, 6), 0).getDate())}"></label></div><label class="field"><span>Categoria ${guess.category ? 'sugerida' : ''}</span><select name="category" required><option value="" ${guess.category ? '' : 'selected'} disabled>Escolha a categoria</option>${V.catOptions('expense', guess.category)}</select></label><button id="attach-xml" type="button" class="text-link">${icon('upload', 14)} Preencher com o XML desta nota</button><input type="file" id="receipt-xml" hidden accept="application/xml,text/xml,.xml"><p class="form-error" id="form-error" role="alert"></p><div class="form-actions">${action('back', 'Cancelar', 'btn')}<button type="submit" class="btn primary">Registrar gasto</button></div></form>`,
    );
    $('receipt-review').addEventListener('submit', (e) => {
      e.preventDefault();
      if (!live) return;
      const data = new FormData(e.target),
        cents = F.parseMoney(data.get('cents')),
        date = data.get('date'),
        category = data.get('category'),
        title = data.get('title').trim();
      if (
        !cents ||
        !F.dateOK(date) ||
        !date.startsWith(R.monthOf(doc.key) + '-') ||
        !title ||
        F.categories[category]?.type !== 'expense'
      )
        return formError('Confira o valor, a categoria e a data de emissão do documento.');
      register({ title, cents, date, category }, ref, 'Gasto registrado após sua conferência.');
    });
    $('attach-xml').onclick = () => $('receipt-xml').click();
    $('receipt-xml').onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = await xmlFile(file, doc.key);
        if (live) complete(data, ref);
      } catch (err) {
        if (live) formError(err.message);
      }
    };
  }
  function complete(doc, ref, message = '', forceReview = false) {
    const prior = existing(ref);
    if (prior) {
      showResult(prior, '', true);
      return;
    }
    const history = state.data.transactions.filter((t) => t.receipt?.issuer === ref.issuer),
      guess = R.classify(doc, history);
    const title = (doc.merchant || (history.length ? history[history.length - 1].title : ''))
      .trim()
      .slice(0, 80);
    if (!forceReview && guess.category && title && doc.cents > 0 && F.dateOK(doc.date))
      register(
        { title, cents: doc.cents, date: doc.date, category: guess.category },
        ref,
        'Classificado automaticamente. ' + guess.reason,
      );
    else
      review(
        doc,
        ref,
        guess,
        title,
        message ||
          (!doc.cents || !doc.date
            ? 'O QR não trouxe todos os dados da compra. Use o XML ou preencha os campos que faltam.'
            : ''),
      );
  }
  async function xmlFile(file, expectedKey = '') {
    if (!file || file.size > 1024 * 1024) throw Error('Escolha o XML de uma nota, de até 1 MB.');
    return R.parseXML(
      await new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(r.result);
        r.onerror = () => reject(Error('Não foi possível ler o arquivo.'));
        r.readAsText(file);
      }),
      expectedKey,
    );
  }
  function open() {
    let alive = true,
      sequence = 0,
      busy = false,
      stopCamera = null;
    function stop() {
      if (stopCamera) {
        stopCamera();
        stopCamera = null;
      }
      if ($('scan-stage')) $('scan-stage').classList.remove('live');
    }
    function dispose() {
      alive = false;
      sequence++;
      stop();
      cancelLookup();
      pause = null;
    }
    modal(
      { kind: 'scanner', dispose },
      'Ler nota fiscal',
      'Aponte para o QR da nota ou do cupom fiscal.',
      `<div id="scan-stage" class="scan-stage"><video id="scan-video" autoplay muted playsinline aria-label="Prévia da câmera"></video><div class="scan-grid"></div><div class="scan-tag"><i></i><span id="scan-tag">Leitor de QR code</span></div><div class="scan-reticle"><i></i><i></i><i></i><i></i>${icon('qr', 47)}</div><span class="scan-caption">Enquadre o código inteiro</span></div><p id="scan-status" class="scan-status" role="status">Compras identificadas são registradas automaticamente. Se faltar algum dado, você confere antes.</p><button id="scan-camera" type="button" class="btn primary scan-main">${icon('camera', 18)} Ativar câmera</button><div class="scan-alternatives"><button id="scan-choose" type="button" class="btn">${icon('upload', 16)} Imagem ou XML</button><button id="scan-paste" type="button" class="btn" aria-expanded="false">${icon('receipt', 16)} Colar código</button></div><input type="file" id="scan-file" hidden accept="image/*,application/xml,text/xml,.xml"><form id="scan-code-form" hidden><label class="field"><span>Conteúdo do QR ou chave de acesso</span><textarea name="code" rows="2" maxlength="4096" placeholder="Cole o link fiscal ou a chave de 44 dígitos" required></textarea></label><button type="submit" class="btn action-outline">Ler código</button></form><p class="form-error" id="form-error" role="alert"></p>${native ? `<label class="scan-consent"><input type="checkbox" id="scan-online" checked><span><strong>Consultar o portal fiscal</strong><small>Somente o link da nota vai para o portal oficial. As imagens ficam no aparelho.</small></span></label>` : '<p class="info-line">' + icon('lock', 14) + 'Na prévia, a leitura é local. Para consultar a SEFAZ pela internet, use o APK.</p>'}${state.mode === 'demo' ? `<button id="scan-demo" type="button" class="text-link">${icon('spark', 14)} Testar com uma nota de exemplo</button>` : ''}`,
    );
    const active = (t) => alive && t === sequence;
    function status(s) {
      if (alive) $('scan-status').textContent = s;
    }
    function controls(disabled) {
      for (const el of document.querySelectorAll(
        '#scan-camera,#scan-choose,#scan-paste,#scan-code-form button,#scan-demo',
      ))
        el.disabled = disabled;
    }
    function resetCameraButton() {
      if (alive) {
        $('scan-camera').innerHTML = icon('camera', 18) + ' Ativar câmera';
        $('scan-tag').textContent = 'Leitor de QR code';
      }
    }
    pause = () => {
      if (!alive) return;
      if (stopCamera && $('scan-stage')?.classList.contains('live')) {
        stop();
        resetCameraButton();
        status('Leitura pausada. Toque para ativar a câmera novamente.');
      }
      if (busy) {
        sequence++;
        cancelLookup();
        busy = false;
        controls(false);
        status('Leitura interrompida. Nenhum dado foi lançado.');
      }
    };
    async function run(fn) {
      if (!alive || busy) return;
      busy = true;
      const token = ++sequence;
      stop();
      resetCameraButton();
      controls(true);
      $('form-error').textContent = '';
      status('Lendo os dados da nota…');
      try {
        await fn(token);
      } catch (err) {
        if (active(token)) {
          formError(err.message || 'Não foi possível ler a nota.');
          status('Nenhum gasto foi lançado. Tente outro método de leitura.');
        }
      } finally {
        if (active(token)) {
          busy = false;
          controls(false);
        }
      }
    }
    async function processQR(raw, token, example = false) {
      const q = R.parseQR(raw, await portals()),
        ref = await R.fingerprint(q.key);
      if (!active(token)) return;
      const prior = existing(ref);
      if (prior) {
        showResult(prior, '', true);
        return;
      }
      if (example && state.mode === 'demo') {
        const doc = R.parseXML(await (await fetch('examples/nota-exemplo.xml')).text(), q.key);
        if (active(token)) complete(doc, ref);
        return;
      }
      if (q.url && native && $('scan-online').checked) {
        let body;
        status('Consultando ' + new URL(q.url).hostname + '…');
        try {
          body = await lookup(q);
        } catch (err) {
          if (active(token)) complete(q, ref, err.message, true);
          return;
        }
        if (!active(token)) return;
        let doc;
        try {
          doc = /<(?:nfeProc|NFe|CFe)(?:\s|>)/.test(body.slice(0, 2048))
            ? R.parseXML(body, q.key)
            : R.parseHTML(body, q.key);
        } catch (err) {
          if (err.blocked) throw err;
          complete(q, ref, err.message, true);
          return;
        }
        const conflict =
          (q.cents != null && doc.cents != null && q.cents !== doc.cents) ||
          (q.date && doc.date && q.date !== doc.date);
        if (conflict) {
          complete(
            { ...doc, cents: null, date: '' },
            ref,
            'Os dados do QR diferem da consulta. Confira o valor e a data no documento.',
            true,
          );
          return;
        }
        complete({ ...doc, cents: doc.cents ?? q.cents, date: doc.date || q.date }, ref);
        return;
      }
      complete(
        q,
        ref,
        q.url && !native
          ? 'A prévia não consulta portais externos. No APK, o link pode preencher a compra automaticamente. Você também pode usar o XML.'
          : '',
      );
    }
    $('scan-camera').onclick = () => {
      if (stopCamera) {
        stop();
        resetCameraButton();
        status('Câmera desligada.');
        return;
      }
      $('form-error').textContent = '';
      status('Aguardando autorização da câmera…');
      $('scan-camera').textContent = 'Desligar câmera';
      stopCamera = QRReader.camera(
        $('scan-video'),
        (raw) => run((t) => processQR(raw, t)),
        () => {
          if (alive) {
            if (document.hidden) {
              stop();
              resetCameraButton();
              status('Leitura pausada. Ative a câmera novamente.');
              return;
            }
            $('scan-stage').classList.add('live');
            $('scan-tag').textContent = 'Câmera ativa';
            status('Aproxime o QR do centro e mantenha o celular parado.');
          }
        },
        (message) => {
          if (alive) {
            stopCamera = null;
            resetCameraButton();
            $('scan-stage').classList.remove('live');
            formError(message);
            status('Você ainda pode usar uma imagem, um XML ou o conteúdo do código.');
          }
        },
      );
    };
    $('scan-choose').onclick = () => {
      stop();
      resetCameraButton();
      $('scan-file').value = '';
      $('scan-file').click();
    };
    $('scan-file').onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      run(async (t) => {
        if (/\.xml$/i.test(file.name) || /xml/i.test(file.type)) {
          const doc = await xmlFile(file),
            ref = await R.fingerprint(doc.key);
          if (active(t)) complete(doc, ref);
        } else {
          const raw = await QRReader.image(file);
          if (active(t)) await processQR(raw, t);
        }
      });
    };
    $('scan-paste').onclick = () => {
      stop();
      resetCameraButton();
      const form = $('scan-code-form');
      form.hidden = !form.hidden;
      $('scan-paste').setAttribute('aria-expanded', String(!form.hidden));
      if (!form.hidden) form.elements.code.focus();
    };
    $('scan-code-form').onsubmit = (e) => {
      e.preventDefault();
      const raw = e.target.elements.code.value;
      run((t) => processQR(raw, t));
    };
    if ($('scan-demo'))
      $('scan-demo').onclick = () =>
        run(async (t) => {
          const img = await (await fetch('examples/cupom-exemplo.png')).blob();
          if (!active(t)) return;
          const raw = await QRReader.image(img);
          if (active(t)) await processQR(raw, t, true);
        });
  }
  return { open };
};
