/* Núcleo de regras da Conferência de Recebimento.
   Funções puras, sem tela e sem armazenamento: rodam no navegador e no Node (testes).
   XML da NF-e lido por regra fixa (sem IA); número em formato do XML (ponto) ou brasileiro (vírgula). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Nucleo = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
  const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

  function tag(bloco, nome) {
    const m = new RegExp('<(?:\\w+:)?' + nome + '(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?' + nome + '>').exec(bloco || '');
    return m ? dec(m[1].trim()) : '';
  }

  // ---------- chave de acesso (código de barras grande da nota) ----------
  function dvChave(c43) {
    let soma = 0, peso = 2;
    for (let i = 42; i >= 0; i--) { soma += Number(c43[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
    const r = soma % 11;
    return r === 0 || r === 1 ? 0 : 11 - r;
  }
  function limparChave(txt) { return String(txt || '').replace(/\D/g, ''); }
  function validarChave(txt) {
    const c = limparChave(txt);
    if (c.length !== 44) return { ok: false, motivo: 'A chave tem 44 números; vieram ' + c.length + '.' };
    if (dvChave(c.slice(0, 43)) !== Number(c[43])) return { ok: false, motivo: 'Algum número está errado (o dígito final não bate). Leia de novo.' };
    return { ok: true, chave: c };
  }
  function dadosDaChave(chave) {
    const c = limparChave(chave);
    return { uf: c.slice(0, 2), aamm: c.slice(2, 6), cnpj: c.slice(6, 20), modelo: c.slice(20, 22), serie: String(Number(c.slice(22, 25))), numero: String(Number(c.slice(25, 34))) };
  }

  // ---------- XML da NF-e ----------
  function lerNFe(xml) {
    xml = String(xml || '');
    if (!/<det[\s>]/.test(xml)) throw new Error('Não encontrei itens neste XML. É o XML da NF-e?');
    let chave = (/<infNFe[^>]*\sId="NFe(\d{44})"/.exec(xml) || [])[1] || limparChave(tag(xml, 'chNFe'));
    const ide = tag(xml, 'ide'), emit = tag(xml, 'emit');
    const itens = [];
    const re = /<det\b([^>]*)>([\s\S]*?)<\/det>/g;
    let m;
    while ((m = re.exec(xml))) {
      const prod = tag(m[2], 'prod');
      const rastro = tag(prod, 'rastro');
      const gt = (t) => { const v = tag(prod, t).replace(/\D/g, ''); return v.length >= 8 ? v : ''; };
      const qtd = parseFloat(tag(prod, 'qCom')), preco = parseFloat(tag(prod, 'vUnCom'));
      itens.push({
        n: Number((/nItem="(\d+)"/.exec(m[1]) || [])[1]) || itens.length + 1,
        cod: tag(prod, 'cProd'), ean: gt('cEAN') || gt('cEANTrib'), desc: tag(prod, 'xProd'), un: tag(prod, 'uCom') || 'UN',
        qtd: isNaN(qtd) ? 0 : qtd, preco: isNaN(preco) ? 0 : preco, total: r2((isNaN(qtd) ? 0 : qtd) * (isNaN(preco) ? 0 : preco)),
        lote: tag(rastro, 'nLote'), validadeNota: tag(rastro, 'dVal'),
      });
    }
    if (!itens.length) throw new Error('Não consegui ler nenhum item deste XML.');
    return {
      chave, numero: tag(ide, 'nNF'), serie: tag(ide, 'serie'),
      emissao: (tag(ide, 'dhEmi') || tag(ide, 'dEmi')).slice(0, 10),
      fornecedor: tag(emit, 'xNome'), cnpj: tag(emit, 'CNPJ').replace(/\D/g, ''), itens,
      total: r2(itens.reduce((s, i) => s + i.total, 0)),
    };
  }

  // ---------- pedido (espelho do e-mail) colado como texto ----------
  const numBR = (s) => {
    s = String(s == null ? '' : s).trim().replace(/^R\$\s*/i, '');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    return parseFloat(s);
  };
  function lerEspelho(texto) {
    const itens = [], ignoradas = [];
    String(texto || '').split(/\r?\n/).forEach((bruta) => {
      const l = bruta.trim();
      if (!l) return;
      let campos = l.split(/\t|;/).map((c) => c.trim()).filter((c, i, a) => c !== '' || i < a.length);
      if (campos.length >= 3) {
        const preco = numBR(campos[campos.length - 1]), qtd = numBR(campos[campos.length - 2]);
        const resto = campos.slice(0, -2);
        let cod = '', desc;
        if (resto.length >= 2 && /^[\w.-]{3,}$/.test(resto[0]) && /\d/.test(resto[0])) { cod = resto[0]; desc = resto.slice(1).join(' '); } else desc = resto.join(' ');
        if (desc && !isNaN(qtd) && !isNaN(preco)) { itens.push({ cod, desc, qtd, preco }); return; }
      }
      const m = /^(.*?)\s+(\d+(?:[.,]\d+)?)\s*(?:un|cx|kg|pc|und|unid)?\s+(?:R\$\s*)?(\d+(?:\.\d{3})*[.,]\d{2})$/i.exec(l);
      if (m) { itens.push({ cod: '', desc: m[1].trim(), qtd: numBR(m[2]), preco: numBR(m[3]) }); return; }
      ignoradas.push(l);
    });
    return { itens, ignoradas };
  }

  // ---------- casar pedido x nota ----------
  const normalizar = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const chaveItem = (it) => it.ean || it.cod;
  function jaccard(a, b) {
    const A = new Set(normalizar(a).split(' ').filter(Boolean)), B = new Set(normalizar(b).split(' ').filter(Boolean));
    if (!A.size || !B.size) return 0;
    let c = 0; A.forEach((t) => { if (B.has(t)) c++; });
    return c / (A.size + B.size - c);
  }
  /* memoria: { [normalizar(desc do pedido)]: chaveItem da nota } — o que a pessoa já casou à mão */
  function casar(pedido, nota, memoria) {
    memoria = memoria || {};
    const livresNota = nota.slice(), pares = [], soPedido = [];
    pedido.forEach((p) => {
      let idx = -1, como = '';
      if (p.cod) { idx = livresNota.findIndex((n) => n.ean === p.cod || n.cod === p.cod); como = 'código'; }
      if (idx < 0 && memoria[normalizar(p.desc)]) { idx = livresNota.findIndex((n) => chaveItem(n) === memoria[normalizar(p.desc)]); como = 'memória'; }
      if (idx < 0) { idx = livresNota.findIndex((n) => normalizar(n.desc) === normalizar(p.desc)); como = 'nome'; }
      if (idx < 0) {
        let melhor = -1, nota2 = 0, empate = false;
        livresNota.forEach((n, i) => { const s = jaccard(n.desc, p.desc); if (s > nota2) { nota2 = s; melhor = i; empate = false; } else if (s === nota2 && s > 0) empate = true; });
        if (melhor >= 0 && nota2 >= 0.6 && !empate) { idx = melhor; como = 'parecido'; }
      }
      if (idx >= 0) pares.push({ ped: p, nota: livresNota.splice(idx, 1)[0], como }); else soPedido.push(p);
    });
    return { pares, soPedido, soNota: livresNota };
  }

  // ---------- divergências de pedido x nota (antes do caminhão chegar) ----------
  function compararPedido(c) {
    const out = [];
    c.pares.forEach(({ ped, nota, como }) => {
      if (Math.abs(nota.preco - ped.preco) > 0.005)
        out.push({ tipo: 'preco', desc: nota.desc, de: ped.preco, para: nota.preco, qtd: nota.qtd, valor: r2((nota.preco - ped.preco) * nota.qtd), provavel: como === 'parecido' });
      if (nota.qtd < ped.qtd) out.push({ tipo: 'qtd-menos', desc: nota.desc, pedido: ped.qtd, nota: nota.qtd, valor: 0 });
      if (nota.qtd > ped.qtd) out.push({ tipo: 'qtd-mais', desc: nota.desc, pedido: ped.qtd, nota: nota.qtd, valor: r2((nota.qtd - ped.qtd) * nota.preco) });
    });
    c.soPedido.forEach((p) => out.push({ tipo: 'cortado', desc: p.desc, pedido: p.qtd, valor: 0 }));
    c.soNota.forEach((n) => out.push({ tipo: 'extra', desc: n.desc, nota: n.qtd, valor: r2(n.qtd * n.preco) }));
    return out;
  }
  const riscoPedido = (divs) => r2(divs.filter((d) => d.valor > 0).reduce((s, d) => s + d.valor, 0));

  // ---------- validade ----------
  const hojeISO = (d) => { d = d || new Date(); const p = (n) => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); };
  function diasAte(dataISO, base) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataISO || '')) return null;
    const a = Date.UTC(...(base || hojeISO()).split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
    const b = Date.UTC(...dataISO.split('-').map((n, i) => (i === 1 ? n - 1 : +n)));
    return Math.round((b - a) / 86400000);
  }
  function classeValidade(dias, curta) {
    if (dias == null) return 'sem';
    if (dias < 0) return 'vencido';
    return dias <= (curta == null ? 30 : curta) ? 'curta' : 'ok';
  }

  // ---------- fechamento ----------
  function resumo(rec, base, curta) {
    const faltas = [], sobras = [], avarias = [], validades = [], pendentes = [], precos = [];
    rec.itens.forEach((it) => {
      if (it.contado == null) { pendentes.push(it); return; }
      const dif = it.contado - it.qtd;
      if (dif < 0) faltas.push({ it, qtd: -dif, valor: r2(-dif * it.preco) });
      if (dif > 0) sobras.push({ it, qtd: dif, valor: r2(dif * it.preco) });
      if (it.avaria > 0) avarias.push({ it, qtd: it.avaria, valor: r2(it.avaria * it.preco) });
      if (it.ped && it.preco - it.ped.preco > 0.005) precos.push({ it, valor: r2((it.preco - it.ped.preco) * Math.max(0, it.contado - (it.avaria || 0))) });
      const d = diasAte(it.validade, base), cl = classeValidade(d, curta);
      if (cl === 'vencido' || cl === 'curta') validades.push({ it, dias: d, classe: cl });
    });
    const soma = (a) => r2(a.reduce((s, x) => s + x.valor, 0));
    const perda = r2(soma(faltas) + soma(avarias) + soma(precos));
    return { faltas, sobras, avarias, validades, pendentes, precos, valorFaltas: soma(faltas), valorAvarias: soma(avarias), valorPrecos: soma(precos), perdaEvitada: perda,
      comDivergencia: faltas.length + sobras.length + avarias.length + precos.length > 0, podeFechar: pendentes.length === 0 };
  }

  // ---------- fim do mês ----------
  function relatorioMes(recs, mes, base, curta) {
    const doMes = recs.filter((r) => r.estado === 'fechado' && (r.fechadoEmISO || '').slice(0, 7) === mes);
    const forn = {};
    let total = 0, comDiv = 0, ms = 0, nItens = 0;
    doMes.forEach((r) => {
      const s = resumo(r, base, curta);
      total += s.perdaEvitada; if (s.comDivergencia) comDiv++;
      const f = (forn[r.fornecedor || 'Sem nome'] = forn[r.fornecedor || 'Sem nome'] || { nome: r.fornecedor || 'Sem nome', entregas: 0, comDiv: 0, valor: 0 });
      f.entregas++; f.valor = r2(f.valor + s.perdaEvitada); if (s.comDivergencia) f.comDiv++;
      if (r.iniciadoEm != null && r.fechadoEm != null) { ms += r.fechadoEm - r.iniciadoEm; nItens += r.itens.length; }
    });
    return {
      entregas: doMes.length, comDivergencia: comDiv, perdaEvitada: r2(total),
      fornecedores: Object.values(forn).sort((a, b) => b.valor - a.valor || b.comDiv - a.comDiv),
      minPorItem: nItens ? r2(ms / 60000 / nItens) : null,
    };
  }

  function textoPedidoDiv(d) {
    const q = (v) => String(Math.round(v * 1000) / 1000).replace('.', ',');
    if (d.tipo === 'cortado') return 'Não veio (estava no pedido): ' + q(d.pedido) + ' x ' + d.desc;
    if (d.tipo === 'qtd-menos') return 'Veio menos que o pedido: ' + d.desc + ' (pedido ' + q(d.pedido) + ', nota ' + q(d.nota) + ')';
    if (d.tipo === 'qtd-mais') return 'Veio mais que o pedido: ' + d.desc + ' (pedido ' + q(d.pedido) + ', nota ' + q(d.nota) + ')';
    return 'Cobrado sem ter pedido: ' + q(d.nota) + ' x ' + d.desc;
  }
  function textoComprovante(rec, s) {
    const brl = (v) => 'R$ ' + v.toFixed(2).replace('.', ',');
    const L = ['*Divergência no recebimento*'];
    if (rec.loja) L.push('Loja: ' + rec.loja);
    L.push('Fornecedor: ' + (rec.fornecedor || '-'), 'Nota: ' + (rec.numero || '-') + (rec.emissao ? ' (' + rec.emissao.split('-').reverse().join('/') + ')' : ''));
    s.faltas.forEach((f) => L.push('Faltou: ' + f.qtd + ' x ' + f.it.desc + ' (' + brl(f.valor) + ')'));
    s.sobras.forEach((f) => L.push('Sobrou: ' + f.qtd + ' x ' + f.it.desc));
    s.avarias.forEach((f) => L.push('Com defeito: ' + f.qtd + ' x ' + f.it.desc + ' (' + brl(f.valor) + ')'));
    s.precos.forEach((f) => L.push('Preço acima do pedido: ' + f.it.desc + ' (pedido ' + brl(f.it.ped.preco) + ', nota ' + brl(f.it.preco) + ')'));
    (s.pd || []).forEach((d) => L.push(textoPedidoDiv(d) + (d.valor ? ' (' + brl(d.valor) + ')' : '')));
    (s.condicoes || []).concat(s.condInfo || []).forEach((c) => L.push(c));
    s.validades.filter((v) => v.classe === 'vencido').forEach((v) => L.push('Vencido: ' + v.it.desc));
    if (s.perdaEvitada > 0) L.push('Total a reclamar: ' + brl(s.perdaEvitada));
    if (rec.motorista && rec.motorista.nome) L.push('Motorista: ' + rec.motorista.nome);
    if (rec.conferente) L.push('Conferido por: ' + rec.conferente);
    return L.join('\n');
  }

  return { r2, tag, lerNFe, lerEspelho, validarChave, dadosDaChave, limparChave, dvChave, normalizar, casar, compararPedido, riscoPedido, hojeISO, diasAte, classeValidade, resumo, relatorioMes, textoComprovante, textoPedidoDiv, chaveItem, numBR };
});
