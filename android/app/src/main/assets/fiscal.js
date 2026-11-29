/* Decodificação dos formatos fiscais públicos. Nenhuma consulta de rede neste módulo. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./finance.js'));
  else root.Fiscal = factory(root.Finance);
})(typeof window === 'undefined' ? globalThis : window, function (F) {
  'use strict';
  const states = new Set(
    '11 12 13 14 15 16 17 21 22 23 24 25 26 27 28 29 31 32 33 35 41 42 43 50 51 52 53'.split(' '),
  );
  function validKey(key) {
    if (
      typeof key !== 'string' ||
      !/^\d{44}$/.test(key) ||
      !states.has(key.slice(0, 2)) ||
      !/^(0[1-9]|1[0-2])$/.test(key.slice(4, 6)) ||
      !['55', '59', '65'].includes(key.slice(20, 22))
    )
      return false;
    let sum = 0;
    for (let i = 42; i >= 0; i--) sum += Number(key[i]) * (2 + ((42 - i) % 8));
    const rest = sum % 11;
    return Number(key[43]) === (rest < 2 ? 0 : 11 - rest);
  }
  const norm = (text) =>
    String(text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  const clean = (text) =>
    String(text || '')
      .replace(/\s+/g, ' ')
      .trim();
  const monthOf = (key) => `20${key.slice(2, 4)}-${key.slice(4, 6)}`;
  const dateOf = (date, key) => (F.dateOK(date) && date.startsWith(monthOf(key) + '-') ? date : '');
  const amountOf = (text) => F.parseMoney(clean(text).replace(/^R\$\s*/i, ''));
  // vNF/vCFe usam ponto decimal e nunca trazem separador de milhar.
  const fiscalAmount = (value) =>
    /^\d+(?:[.,]\d{1,2})?$/.test(value || '') ? F.parseMoney(value) : null;
  const fail = (message) => {
    throw new Error(message);
  };
  const block = (message) => {
    throw Object.assign(new Error(message), { blocked: true });
  };
  function parseQR(input, portals) {
    const raw = String(input || '').trim();
    if (!raw || raw.length > 4096) fail('O código está vazio ou é muito longo.');
    let key,
      url = null,
      params = null,
      parts = [],
      cents = null,
      date = '';
    if (/^https?:\/\//i.test(raw)) {
      try {
        url = new URL(raw);
      } catch (_) {
        fail('O endereço do QR não é válido.');
      }
      if (
        url.username ||
        url.password ||
        url.hash ||
        url.port ||
        !Object.prototype.hasOwnProperty.call(portals, url.hostname) ||
        !/(?:nf-?ce|nfe|qrcode|consulta|danfe)/i.test(url.pathname)
      )
        fail('Este endereço não é de um portal fiscal aceito. Nenhum site foi aberto.');
      url.protocol = 'https:'; // Alguns cupons antigos imprimem HTTP. Nunca transmitir em claro.
      params = Object.fromEntries(Array.from(url.searchParams, ([k, v]) => [k.toLowerCase(), v]));
      parts = (params.p || '').split('|');
      key = parts[0] || params.chnfe || params.chaveacesso || params.chave || '';
    } else if (raw.includes('|')) {
      parts = raw.split('|');
      key = parts[0];
    } else key = raw.replace(/\s/g, '');
    if (!validKey(key))
      fail(
        'Não foi encontrada uma chave fiscal válida de NF-e, NFC-e ou CF-e-SAT. Confira o QR do documento.',
      );
    if (url && !['BR', key.slice(0, 2)].includes(portals[url.hostname]))
      fail('O portal não corresponde à UF da chave de acesso.');
    if (
      (parts.length >= 3 && key.slice(20, 22) !== '59' && parts[2] !== '1') ||
      (params && params.tpamb && params.tpamb !== '1')
    )
      fail('Documento de homologação ou ambiente desconhecido. Nenhum gasto foi registrado.');
    if (key.slice(20, 22) === '59' && !url && parts.length >= 5 && /^\d{14}$/.test(parts[1])) {
      date = dateOf(`${parts[1].slice(0, 4)}-${parts[1].slice(4, 6)}-${parts[1].slice(6, 8)}`, key);
      cents = fiscalAmount(parts[2]);
    } else if (
      parts.length === 8 &&
      ['2', '3'].includes(parts[1]) &&
      key[34] === '9' &&
      /^\d\d$/.test(parts[3])
    ) {
      // NFC-e em contingência: dia e vNF. Nos códigos on-line estas posições NÃO são valores.
      date = dateOf(monthOf(key) + '-' + parts[3], key);
      cents = fiscalAmount(parts[4]);
    } else if (params && params.chnfe === key && /^1(?:00)?$/.test(params.nversao || '')) {
      let dh = params.dhemi || '';
      if (/^(?:[0-9a-f]{2}){10,35}$/i.test(dh))
        dh = dh.replace(/../g, (b) => String.fromCharCode(parseInt(b, 16)));
      date = dateOf(dh.slice(0, 10), key);
      cents = fiscalAmount(params.vnf);
    }
    return {
      key,
      url: url ? url.href.replace(/\|/g, '%7C') : null,
      date,
      cents: cents || null,
      merchant: '',
      items: [],
    };
  }
  const rules = {
    alimentacao:
      /\b(supermercados?|mercados?|atacarejo|mercearias?|hortifruti|padarias?|panificadora|restaurantes?|lanchonetes?|pizzaria|cafeteria|acougue|arroz|feijao|leite|banana|macarrao|pao|paes|carne|frango|hortalicas?|iogurte|queijo|tomate|cafe|biscoito|ovos|refrigerante|chocolate)\b/,
    transporte:
      /\b(combustive(?:l|is)|gasolina|etanol|diesel|estacionamento|pedagio|onibus|passagem|auto posto|posto de gasolina|pneus?|bilhete unico|transporte|oleo lubrificante)\b/,
    saude:
      /\b(farmacias?|drogarias?|drogas? raia|drogasil|clinicas?|hospital|medicamentos?|dipirona|paracetamol|ibuprofeno|amoxicilina|consulta medica|laboratorio)\b/,
    moradia:
      /\b(materiais? de construcao|material de construcao|ferragens|cimento|tijolos?|aluguel|condominio|energia eletrica|gas de cozinha|moveis|imobiliaria)\b/,
    educacao:
      /\b(livrarias?|livros?|apostilas?|escolas?|papelarias?|faculdade|mensalidade escolar|cursos?|material escolar|cadernos?)\b/,
    lazer:
      /\b(cinemas?|ingressos?|teatros?|parque de diversoes|boliche|shows?|brinquedos?|videogame|museu|cinemark)\b/,
  };
  const tags = (text) => Object.keys(rules).filter((k) => rules[k].test(norm(text)));
  function classify(doc, history = []) {
    const shop = tags(doc.merchant),
      items = (doc.items || []).map(tags),
      known = items.filter((a) => a.length),
      categories = new Set([].concat(...known)),
      previous = new Set(history.map((t) => t.category));
    const review = (reason) => ({ category: '', reason });
    if (categories.size > 1)
      return review(
        'A nota contém itens de categorias diferentes. Escolha como classificar o total.',
      );
    if (categories.size === 1) {
      const cat = Array.from(categories)[0];
      if (shop.length && !shop.includes(cat))
        return review('Os produtos e o estabelecimento indicam categorias diferentes.');
      if (known.length >= Math.ceil(items.length / 2) || shop.includes(cat))
        return { category: cat, reason: 'Categoria identificada pelos produtos da nota.' };
    }
    if (shop.length === 1)
      return { category: shop[0], reason: 'Categoria identificada pelo estabelecimento.' };
    if (
      !shop.length &&
      previous.size === 1 &&
      !previous.has('outros') &&
      (!categories.size || categories.has(history[0].category))
    )
      return {
        category: history[0].category,
        reason: 'Categoria usada nas notas anteriores deste emitente.',
      };
    return review('Não foi possível identificar uma única categoria com segurança.');
  }
  async function fingerprint(key) {
    if (!globalThis.crypto || !crypto.subtle)
      fail('Para importar com proteção contra duplicatas, use o APK ou abra a prévia em HTTPS.');
    const hash = async (s) =>
      Array.from(
        new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
        (b) => b.toString(16).padStart(2, '0'),
      ).join('');
    return {
      id: await hash('prumo:nota:' + key),
      issuer: await hash('prumo:emitente:' + key.slice(6, 20)),
    };
  }
  // Recebe apenas dados; o documento consultado nunca é exibido ou executado.
  const text = (parent, selector) => clean(parent && parent.querySelector(selector)?.textContent);
  function parseXML(source, expectedKey = '') {
    if (source.length > 1024 * 1024 || /<!DOCTYPE|<!ENTITY/i.test(source))
      fail('O XML não tem um formato fiscal aceito.');
    const xml = new DOMParser().parseFromString(source, 'application/xml');
    if (xml.querySelector('parsererror')) fail('Não foi possível ler o XML.');
    const notes = xml.querySelectorAll('infNFe,infCFe');
    if (notes.length !== 1) fail('Selecione o XML de uma única NF-e, NFC-e ou CF-e.');
    const n = notes[0],
      key = (n.getAttribute('Id') || '').replace(/^(NFe|CFe)/, '');
    if (!validKey(key) || (expectedKey && key !== expectedKey))
      fail('A chave do XML não corresponde a uma nota válida ou ao QR lido.');
    const status = text(xml, 'protNFe infProt cStat');
    if (
      text(n, 'ide tpAmb') === '2' ||
      text(n, 'ide tpAmb') === '0' ||
      (status && !['100', '150'].includes(status)) ||
      xml.querySelector('infCFe[cancChave],retCancNFe') ||
      Array.from(xml.querySelectorAll('tpEvento')).some((e) => e.textContent.trim() === '110111')
    )
      block('Documento cancelado, não autorizado ou de homologação. Nada foi lançado.');
    let date = text(n, 'ide dhEmi,ide dEmi').slice(0, 10);
    if (/^\d{8}$/.test(date)) date = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
    return {
      key,
      merchant: (text(n, 'emit xFant') || text(n, 'emit xNome')).slice(0, 80),
      date: dateOf(date, key),
      cents: fiscalAmount(
        text(n, 'total vNFTot') || text(n, 'total ICMSTot vNF') || text(n, 'total vCFe'),
      ),
      items: Array.from(n.querySelectorAll('det prod xProd'), (e) => clean(e.textContent)),
    };
  }
  function parseHTML(source, key) {
    if (source.length > 1024 * 1024) fail('A página excede o limite da consulta.');
    const template = document.createElement('template');
    template.innerHTML = source;
    const root = template.content;
    root.querySelectorAll('script,style,noscript,template').forEach((n) => n.remove());
    const all = clean(root.textContent);
    if (
      /(?:nota fiscal|nfc-?e|documento|situa[çc][aã]o)\s*[:\-]?\s*cancelad[oa]|sem valor fiscal|ambiente de homologa[çc][aã]o/i.test(
        all,
      )
    )
      block('A nota está cancelada ou sem valor fiscal. Nada foi lançado.');
    const candidate =
      text(root, '.chave, #chaveAcesso, #lblChaveAcesso') ||
      (all.match(/chave\s+de\s+acesso\s*:?\s*((?:\d\s*){44})/i) || [])[1] ||
      '';
    if (candidate.replace(/\s/g, '') !== key)
      fail(
        'O portal não retornou os dados da chave lida. Pode haver verificação humana ou um layout não reconhecido.',
      );
    const merchant = text(root, '#u20, .txtTopo, .txtCenter .txtTit, #nomeEmitente').slice(0, 80);
    let total = text(root, '#totalNota .totalNumb.txtMax, .totalNumb.txtMax');
    if (!total) {
      const m = all.match(
        /(?:valor\s+a\s+pagar|total\s+a\s+pagar|valor\s+total\s+da\s+nota)\s*(?:R\$)?\s*:?\s*(?:R\$\s*)?(\d[\d.]*,\d{2})/i,
      );
      if (m) total = m[1];
    }
    const m = all.match(/emiss[aã]o\s*:?\s*(\d{2})\/(\d{2})\/(\d{4})/i);
    return {
      key,
      merchant,
      cents: amountOf(total),
      date: m ? dateOf(`${m[3]}-${m[2]}-${m[1]}`, key) : '',
      items: Array.from(
        root.querySelectorAll('#tabResult tr .txtTit, tr[id^="Item"] .txtTit'),
        (n) => clean(n.textContent),
      ),
    };
  }
  return { validKey, parseQR, classify, fingerprint, parseXML, parseHTML, monthOf };
});
