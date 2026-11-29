/* Documentos sintéticos de teste. Não consultar com estes dados fora da suíte. */
function key({
  number = 1,
  month = '2611',
  model = '65',
  mode = '1',
  issuer = '00000000000000',
} = {}) {
  const base =
    '42' + month + issuer + model + '001' + String(number).padStart(9, '0') + mode + '00000001';
  let sum = 0;
  for (let i = 42; i >= 0; i--) sum += +base[i] * (2 + ((42 - i) % 8));
  return base + (sum % 11 < 2 ? 0 : 11 - (sum % 11));
}
const link = (p) => 'https://sat.sef.sc.gov.br/nfce/consulta?p=' + p;
const portalHTML = (k, name = 'Auto Posto Exemplo', item = 'Gasolina comum') =>
  `<!doctype html><html><body><div class="txtTopo" id="u20">${name}</div><table id="tabResult"><tr id="Item + 1"><td><span class="txtTit">${item}</span></td></tr></table><div id="totalNota"><div>Qtd. total de itens:<span class="totalNumb">1</span></div><div>Valor a pagar R$: <span class="totalNumb txtMax">173,27</span></div></div><div id="infos"><strong>Emissão:</strong> 22/11/2026 10:30:00 <span class="chave">${k.match(/.{4}/g).join(' ')}</span></div></body></html>`;
const invoiceXML = (k, name, items) =>
  `<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><infNFe Id="NFe${k}"><ide><dhEmi>2026-11-22T10:30:00-03:00</dhEmi><tpAmb>1</tpAmb></ide><emit><xNome>${name}</xNome></emit>${items.map((i) => `<det><prod><xProd>${i}</xProd></prod></det>`).join('')}<total><ICMSTot><vNF>18.30</vNF></ICMSTot></total></infNFe></NFe>`;
module.exports = { key, link, portalHTML, invoiceXML };
