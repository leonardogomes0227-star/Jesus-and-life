/* Conferência de recebimento: telas e armazenamento no aparelho (localStorage). Sem banco de dados, sem servidor. */
(function () {
  'use strict';
  const N = window.Nucleo;
  const CHAVE = 'conf.v1';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const qtdTxt = (n) => String(Math.round(n * 1000) / 1000).replace('.', ',');
  const dataBR = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

  // ---------- armazenamento ----------
  const vazio = () => ({ versao: 1, recebimentos: [], liga: {}, casam: {}, puxados: {}, problemas: [], testes: {}, config: { mensalidade: 99, curtaDias: 30, papelMinItem: '' } });
  let S = carregar();
  function carregar() {
    try { const t = localStorage.getItem(CHAVE); if (t) return Object.assign(vazio(), JSON.parse(t)); } catch (e) { /* segue vazio */ }
    return vazio();
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(S)); return true; }
    catch (e) { aviso('A memória do aparelho encheu. Baixe a cópia de segurança em "Dados" e apague entregas antigas.'); return false; }
  }
  function marca(k) { if (!S.testes[k]) { S.testes[k] = 1; salvar(); } }
  const achar = (id) => S.recebimentos.find((r) => r.id === id);
  const cfg = () => S.config;

  const ICONES = {
    home: '<path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    pen: '<path d="M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    truck: '<path d="M2 6h12v10H2zM14 10h5l3 3v3h-8z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    scan: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M7 12h10"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    cam: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    play: '<path d="M7 4l13 8-13 8z"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',
  };
  const ic = (n) => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONES[n] || '') + '</svg>';
  const nomeMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(a, m - 1, 1).toLocaleDateString('pt-BR', { month: 'long' }) + ' de ' + a; };
  const addDias = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  function listaValidade() {
    const base = N.hojeISO(), lista = [];
    S.recebimentos.forEach((r) => r.itens.forEach((i) => { if (i.contado != null && i.contado > 0 && i.validade) lista.push({ r, i, dias: N.diasAte(i.validade, base) }); }));
    return lista.sort((a, b) => a.dias - b.dias);
  }
  const paraPuxar = () => listaValidade().filter((x) => !S.puxados[x.r.id + ':' + x.i.id] && x.dias <= cfg().curtaDias);

  // ---------- util de tela ----------
  let UI = {};
  let timer = null;
  function aviso(txt) {
    const t = document.createElement('div'); t.className = 'toast'; t.textContent = txt; document.body.appendChild(t);
    setTimeout(() => t.remove(), 4200);
  }
  const chip = (txt, tipo) => '<span class="chip ' + (tipo || '') + '">' + esc(txt) + '</span>';
  function topo(titulo, volta) {
    return '<div class="topo">' + (volta ? '<a href="' + volta + '">←</a>' : '') + '<h1>' + esc(titulo) + '</h1></div>';
  }
  function navegacao() {
    const h = location.hash.replace(/^#\/?/, '').split('/')[0];
    const it = (href, ico, txt, ativo) => '<a href="' + href + '" class="' + (ativo ? 'on' : '') + '"><b>' + ic(ico) + '</b>' + txt + '</a>';
    return '<nav class="nav">' + it('#/', 'home', 'Início', h === '' || h === 'e' || h === 'nova' || h === 'teste') + it('#/hoje', 'clock', 'Hoje', h === 'hoje') + it('#/mes', 'chart', 'Mês', h === 'mes') + it('#/caderno', 'pen', 'Caderno', h === 'caderno') + it('#/dados', 'gear', 'Dados', h === 'dados') + '</nav>';
  }
  function pinta(html, rota) {
    clearInterval(timer);
    $('#app').innerHTML = html;
    document.body.querySelectorAll('.nav').forEach((n) => n.remove());
    document.body.insertAdjacentHTML('beforeend', navegacao());
    window.scrollTo(0, 0);
    if (rota && rota.depois) rota.depois();
  }

  // ---------- criar entrega ----------
  function criarEntrega(xmlTxt, pedTxt, fornecedorManual) {
    let nf = null, ped = null;
    if (xmlTxt.trim()) nf = N.lerNFe(xmlTxt);
    if (pedTxt.trim()) ped = N.lerEspelho(pedTxt);
    if (!nf && (!ped || !ped.itens.length)) throw new Error('Carregue o XML da nota ou cole o pedido (código;descrição;quantidade;preço).');
    if (nf) {
      const ja = S.recebimentos.find((r) => r.chave && r.chave === nf.chave);
      if (ja) return { existente: ja };
    }
    const cnpj = nf ? nf.cnpj : '';
    let itens, soPedido = [];
    if (nf) {
      const c = ped ? N.casar(ped.itens, nf.itens, S.casam[cnpj] || {}) : { pares: [], soPedido: [], soNota: nf.itens };
      itens = nf.itens.map((n, i) => {
        const par = c.pares.find((p) => p.nota === n);
        return { id: i + 1, cod: n.cod, ean: n.ean, desc: n.desc, un: n.un, qtd: n.qtd, preco: n.preco, ped: par ? Object.assign({}, par.ped, { como: par.como }) : null, extra: !!ped && !par, contado: null, avaria: 0, validade: n.validadeNota || '', obs: '' };
      });
      soPedido = c.soPedido;
    } else {
      itens = ped.itens.map((p, i) => ({ id: i + 1, cod: p.cod, ean: '', desc: p.desc, un: 'UN', qtd: p.qtd, preco: p.preco, ped: null, extra: false, contado: null, avaria: 0, validade: '', obs: '' }));
    }
    const rec = { id: uid(), criadoEm: Date.now(), fornecedor: (nf && nf.fornecedor) || fornecedorManual || 'Sem nome', cnpj, numero: nf ? nf.numero : '', chave: nf ? nf.chave : '', emissao: nf ? nf.emissao : '',
      semNota: !nf, itens, soPedido, estado: 'aberto', iniciadoEm: null, fechadoEm: null, fechadoEmISO: '', motorista: { nome: '', assinatura: '', foto: '' }, ignoradas: ped ? ped.ignoradas : [] };
    S.recebimentos.unshift(rec); salvar();
    return { rec };
  }
  const divergenciasPedido = (rec) => N.compararPedido({
    pares: rec.itens.filter((i) => i.ped).map((i) => ({ ped: i.ped, nota: i, como: i.ped.como })),
    soPedido: rec.soPedido, soNota: rec.itens.filter((i) => i.extra),
  });
  const resumoDe = (rec) => N.resumo(rec, N.hojeISO(), cfg().curtaDias);

  // ---------- câmera (só onde o navegador sabe ler código de barras) ----------
  const temCamera = () => 'BarcodeDetector' in window && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
  async function lerComCamera(aoLer) {
    const wrap = document.createElement('div'); wrap.className = 'cam';
    wrap.innerHTML = '<video playsinline muted></video><button class="btn hi" type="button">Fechar câmera</button>';
    document.body.appendChild(wrap);
    let stream, vivo = true;
    const fim = () => { vivo = false; if (stream) stream.getTracks().forEach((t) => t.stop()); wrap.remove(); };
    wrap.querySelector('button').onclick = fim;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = wrap.querySelector('video'); v.srcObject = stream; await v.play();
      const det = new window.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'itf', 'upc_a', 'code_39'] });
      const volta = async () => {
        if (!vivo) return;
        try { const r = await det.detect(v); if (r.length) { const val = r[0].rawValue; fim(); aoLer(val); return; } } catch (e) { /* tenta de novo */ }
        setTimeout(volta, 250);
      };
      volta();
    } catch (e) { fim(); aviso('Não consegui abrir a câmera. Digite o código.'); }
  }
  const botaoCamera = (alvo) => (temCamera() ? '<button type="button" class="btn sec fixo" style="width:72px;margin:0" data-acao="camera" data-alvo="' + alvo + '" aria-label="Ler com a câmera">📷</button>' : '');

  // ---------- telas ----------
  const rotas = {};

  rotas.inicio = function () {
    const mes = N.hojeISO().slice(0, 7), m = N.relatorioMes(S.recebimentos, mes, N.hojeISO(), cfg().curtaDias), nPuxar = paraPuxar().length;
    const abertas = S.recebimentos.filter((r) => r.estado === 'aberto');
    const fechadas = S.recebimentos.filter((r) => r.estado === 'fechado').slice(0, 5);
    const lista = (arr) => arr.map((r) => {
      const feitos = r.itens.filter((i) => i.contado != null).length;
      return '<a class="item" href="#/e/' + r.id + '"><div><div class="nome">' + esc(r.fornecedor) + '</div><div class="sub">' + (r.numero ? 'Nota ' + esc(r.numero) + ' · ' : '') + feitos + ' de ' + r.itens.length + ' conferidos</div></div>' + (r.estado === 'fechado' ? (resumoDe(r).comDivergencia ? chip('divergência', 'bad') : chip('ok', 'ok')) : chip('em aberto', 'warn')) + '</a>';
    }).join('');
    const feitos = Object.keys(S.testes).length, total = PASSOS.length, pct = Math.round(feitos / total * 100);
    pinta('<div class="marca"><span class="logo">' + ic('check') + '</span><div><b>Conferência</b><small>Recebimento e validade</small></div></div>' +
      '<div class="hero"><div class="rot">Perda evitada em ' + esc(nomeMes(mes)) + '</div><div class="hero-num">' + brl(m.perdaEvitada) + '</div>' +
      '<div class="hero-stats"><div><b>' + m.entregas + '</b>entregas<br>fechadas</div><div><b>' + m.comDivergencia + '</b>com<br>divergência</div><div><b>' + nPuxar + '</b>para puxar<br>da prateleira</div></div></div>' +
      (S.recebimentos.length ? '' : '<div class="card dest-demo"><b>Primeira vez aqui?</b><p class="mudo" style="margin:4px 0 12px">Carregue a demonstração: 7 entregas, problemas anotados e validades. Todas as telas ficam com dados para você testar.</p><button class="btn hi" data-acao="demo" style="margin:0">' + ic('play') + 'Carregar demonstração completa</button></div>') +
      '<a class="guia" href="#/teste"><div><b>Guia de teste: ' + feitos + ' de ' + total + ' funções</b><span>Passo a passo para testar tudo, com marca de feito</span><div class="barra"><i style="width:' + pct + '%"></i></div></div><em>›</em></a>' +
      '<div class="card"><label for="chave" style="margin-top:0">Chegou uma nota? Leia o código de barras grande</label><div class="linha"><input id="chave" inputmode="numeric" placeholder="44 números da nota" autocomplete="off">' + botaoCamera('chave') + '</div><button class="btn" data-acao="abrir-chave" style="margin-top:12px">' + ic('scan') + 'Abrir a lista da nota</button><a href="#" class="mudo" data-acao="chave-exemplo">Usar a chave da nota de exemplo</a></div>' +
      '<div class="grade2"><a class="tile dest" href="#/nova"><span class="ico">' + ic('truck') + '</span><b>Nova entrega</b><span>XML da nota e pedido</span></a><a class="tile" href="#/hoje"><span class="ico">' + ic('clock') + '</span><b>Vence logo</b><span>O que puxar da prateleira</span></a></div>' +
      (abertas.length ? '<h2>Em aberto</h2><div class="card suave">' + lista(abertas) + '</div>' : '') +
      (fechadas.length ? '<h2>Últimas conferidas</h2><div class="card suave">' + lista(fechadas) + '</div>' : '') +
      '<p class="mudo">Tudo fica só neste aparelho. Faça a cópia de segurança em Dados.</p>');
  };

  // ---------- guia de teste ----------
  const aberta = () => S.recebimentos.find((r) => r.estado === 'aberto' && r.demo);
  const comDiv = () => S.recebimentos.find((r) => r.estado === 'fechado' && resumoDe(r).comDivergencia);
  const lk = (sufixo) => () => { const r = aberta(); return r ? '#/e/' + r.id + '/' + sufixo : '#/dados'; };
  const lkd = () => { const r = comDiv(); return r ? '#/e/' + r.id + '/divergencia' : '#/dados'; };
  const PASSOS = [
    { k: 'demo', g: 'Preparar', t: 'Carregar a demonstração completa', d: 'Cria 7 entregas (5 fechadas, 2 abertas), problemas no caderno e validades. Toque em "Carregar demonstração".', h: () => '#/dados' },
    { k: 'nova', g: 'Preparar', t: 'Criar uma entrega colando XML e pedido', d: 'Em Nova entrega, escolha um XML e cole o pedido. Os arquivos de exemplo estão em Dados. Se a nota já existir, o app avisa e abre a existente.', h: () => '#/nova' },
    { k: 'comparar', g: 'Antes do caminhão sair', t: 'Ver diferenças entre pedido e nota', d: 'Preço diferente, item cortado, quantidade a menos e item que ninguém pediu, com o valor em risco.', h: lk('comparar') },
    { k: 'casar', g: 'Antes do caminhão sair', t: 'Casar um item de nome diferente', d: 'No fim da tela Antes, ligue o requeijão da nota ao presunto do pedido. O app lembra para as próximas notas.', h: lk('comparar') },
    { k: 'chave', g: 'Antes do caminhão sair', t: 'Abrir a nota pela chave de acesso', d: 'No Início, use "Usar a chave da nota de exemplo" e depois "Abrir a lista da nota".', h: () => '#/' },
    { k: 'contar', g: 'Conferência', t: 'Contar um item e digitar a validade', d: 'Na tela Conferir use o simulador de leitor (toque num código), digite a quantidade e a validade.', h: lk('conferir') },
    { k: 'ligar', g: 'Conferência', t: 'Ligar um código de caixa ao produto', d: 'Toque no código "caixa de leite", escolha o leite e informe 12 unidades por caixa.', h: lk('conferir') },
    { k: 'naochegou', g: 'Conferência', t: 'Marcar "não chegou nada"', d: 'Abra um item e use o botão "Não chegou nada deste item".', h: lk('conferir') },
    { k: 'bloqueio', g: 'Conferência', t: 'Ver que não fecha com item pendente', d: 'Abra a aba Fechar com itens sem contar: o botão fica travado. Não existe "veio certo".', h: lk('fechar') },
    { k: 'fechar', g: 'Conferência', t: 'Fechar a entrega', d: 'Conte tudo e feche. O app soma faltas, sobras, defeitos, preço acima e validade curta.', h: lk('fechar') },
    { k: 'comprovante', g: 'Divergência', t: 'Gerar comprovante com foto e assinatura', d: 'Tire ou escolha uma foto, escreva o nome do motorista, assine com o dedo (ou mouse) e gere.', h: lkd },
    { k: 'zap', g: 'Divergência', t: 'Enviar o comprovante pelo WhatsApp', d: 'No celular abre a folha de compartilhar. No computador abre o WhatsApp Web com o texto.', h: lkd },
    { k: 'reabrir', g: 'Divergência', t: 'Reabrir uma entrega fechada para corrigir', d: 'Na aba Fechar de uma entrega fechada, use "Reabrir para corrigir".', h: () => { const r = comDiv(); return r ? '#/e/' + r.id + '/fechar' : '#/dados'; } },
    { k: 'hoje', g: 'Rotina', t: 'Ver a lista "Vence logo"', d: 'Validades anotadas no recebimento, do mais urgente ao mais longe.', h: () => '#/hoje' },
    { k: 'puxar', g: 'Rotina', t: 'Marcar um produto como puxado', d: 'Marque a caixa à direita de um item da lista.', h: () => '#/hoje' },
    { k: 'caderno', g: 'Rotina', t: 'Anotar um problema no caderno', d: 'Fornecedor, o que houve, quanto foi e como resolveu.', h: () => '#/caderno' },
    { k: 'mes', g: 'Fim do mês', t: 'Ver o relatório do mês', d: 'Perda evitada em R$, fornecedores que mais erram, tempo por item.', h: () => '#/mes' },
    { k: 'mensalidade', g: 'Fim do mês', t: 'Mudar a mensalidade e ver a conta de 3 vezes', d: 'Troque R$ 99 por outro valor e veja o selo mudar.', h: () => '#/mes' },
    { k: 'papel', g: 'Fim do mês', t: 'Comparar celular com papel', d: 'Informe quantos minutos por item o papel leva. Passou de 20% mais lento, o app avisa.', h: () => '#/mes' },
    { k: 'backup', g: 'Dados', t: 'Baixar a cópia de segurança', d: 'Arquivo JSON com tudo. Guarde no e-mail ou no Drive.', h: () => '#/dados' },
    { k: 'importar', g: 'Dados', t: 'Restaurar uma cópia', d: 'Escolha o arquivo baixado no passo anterior.', h: () => '#/dados' },
  ];
  rotas.teste = function () {
    const feitos = PASSOS.filter((p) => S.testes[p.k]).length, pct = Math.round(feitos / PASSOS.length * 100);
    let g = '', html = '';
    PASSOS.forEach((p) => {
      if (p.g !== g) { g = p.g; html += '<h3 class="gr">' + esc(g) + '</h3>'; }
      const ok = !!S.testes[p.k];
      html += '<a class="passo ' + (ok ? 'feito' : '') + '" href="' + p.h() + '"><i>' + (ok ? ic('check') : '') + '</i><div><b>' + esc(p.t) + '</b><span>' + esc(p.d) + '</span></div></a>';
    });
    pinta(topo('Guia de teste', '#/') + '<div class="card"><div class="grande-num">' + feitos + ' <small>de ' + PASSOS.length + '</small></div><div class="barra"><i style="width:' + pct + '%"></i></div><p class="mudo" style="margin:8px 0 0">Cada passo é marcado sozinho quando você faz. A câmera de código de barras só aparece em Android com Chrome; no computador use o simulador.</p></div>' +
      (S.recebimentos.length ? '' : '<button class="btn hi" data-acao="demo">' + ic('play') + 'Carregar demonstração completa</button>') + html +
      '<button class="btn sec" data-acao="zerar-guia" style="margin-top:14px">Zerar as marcas do guia</button>');
  };

  // ---------- demonstração ----------
  function mkRec(f) {
    const hoje = N.hojeISO(), mes = hoje.slice(0, 7);
    let iso = addDias(hoje, -(f.dias || 0)); if (iso.slice(0, 7) !== mes) iso = hoje;
    const fechadoEm = Date.now() - (f.dias || 0) * 86400000;
    const itens = f.itens.map((x, n) => ({ id: n + 1, cod: 'P' + (n + 1), ean: '789' + String(f.num).padStart(4, '0') + String(n + 1).padStart(6, '0'), desc: x[0], un: x[1], qtd: x[2], preco: x[3],
      ped: { desc: x[0], qtd: x[2], preco: x[4], como: 'código' }, extra: false, contado: x[5], avaria: x[6] || 0, validade: x[7] == null ? '' : addDias(hoje, x[7]), obs: '' }));
    const fechado = f.estado !== 'aberto';
    return { id: uid(), demo: true, criadoEm: fechadoEm - 3600000, fornecedor: f.forn, cnpj: '', numero: String(f.num), chave: '', emissao: iso, semNota: false, itens, soPedido: [], estado: fechado ? 'fechado' : 'aberto',
      iniciadoEm: fechado ? fechadoEm - Math.round(itens.length * 1.4 * 60000) : Date.now() - 240000, fechadoEm: fechado ? fechadoEm : null, fechadoEmISO: fechado ? iso : '', motorista: { nome: '', assinatura: '', foto: '' }, ignoradas: [] };
  }
  async function carregarDemo() {
    S.recebimentos = S.recebimentos.filter((r) => !r.demo); S.problemas = S.problemas.filter((p) => !p.demo);
    const [x, p] = await Promise.all([fetch('/static/conf/exemplo-nfe.xml').then((r) => r.text()), fetch('/static/conf/exemplo-pedido.txt').then((r) => r.text())]);
    const ja = S.recebimentos.find((r) => r.chave && r.chave === N.lerNFe(x).chave); if (ja) S.recebimentos = S.recebimentos.filter((r) => r !== ja);
    const ex = criarEntrega(x, p, '').rec; ex.demo = true;
    const lista = [
      { forn: 'Laticínios Serra Azul', num: 8841, dias: 6, itens: [['IOGURTE MORANGO 170G', 'UN', 60, 2.15, 2.15, 60, 0, 5], ['LEITE UHT 1L', 'UN', 120, 4.39, 4.39, 114, 0, 90], ['QUEIJO PRATO FATIADO KG', 'KG', 12, 42.9, 42.9, 12, 1, 25], ['MANTEIGA 200G', 'UN', 24, 11.8, 11.8, 24, 0, 60], ['REQUEIJAO 200G', 'UN', 36, 5.9, 5.9, 36, 0, 40], ['CREME DE LEITE 200G', 'UN', 48, 3.2, 3.05, 48, 0, 120]] },
      { forn: 'Bebidas Rio Verde', num: 5520, dias: 4, itens: [['REFRIGERANTE COLA 2L', 'UN', 72, 7.6, 7.6, 72, 2, 150], ['REFRIGERANTE GUARANA 2L', 'UN', 48, 7.4, 7.4, 48, 0, 150], ['AGUA MINERAL 1,5L', 'UN', 120, 2.1, 2.1, 120, 0, 300], ['SUCO DE UVA 1L', 'UN', 36, 6.9, 6.9, 36, 0, 60]] },
      { forn: 'Distribuidora Pantanal', num: 3307, dias: 5, itens: [['ARROZ TIPO 1 5KG', 'UN', 40, 24.9, 23.5, 40, 0, 200], ['FEIJAO CARIOCA 1KG', 'UN', 60, 7.8, 7.8, 60, 0, 180], ['OLEO DE SOJA 900ML', 'UN', 48, 8.9, 8.9, 28, 0, 240], ['ACUCAR 5KG', 'UN', 20, 19.3, 19.3, 20, 0, 365], ['CAFE TORRADO 500G', 'UN', 30, 18.5, 18.5, 30, 0, 150]] },
      { forn: 'Laticínios Serra Azul', num: 8902, dias: 2, itens: [['IOGURTE MORANGO 170G', 'UN', 48, 2.15, 2.15, 42, 0, 3], ['LEITE UHT 1L', 'UN', 120, 4.39, 4.39, 120, 0, 90], ['QUEIJO PRATO FATIADO KG', 'KG', 8, 42.9, 42.9, 8, 0, 28], ['MANTEIGA 200G', 'UN', 24, 11.8, 11.8, 22, 0, 60]] },
      { forn: 'Hortifruti Central', num: 912, dias: 1, itens: [['BANANA PRATA KG', 'KG', 40, 5.2, 5.2, 40, 0, 4], ['TOMATE KG', 'KG', 30, 7.9, 7.9, 30, 0, 5], ['ALFACE UN', 'UN', 24, 3.5, 3.5, 24, 0, 4]] },
      { forn: 'Mercearia Bom Preço', num: 2210, dias: 0, estado: 'aberto', itens: [['MACARRAO ESPAGUETE 500G', 'UN', 60, 3.4, 3.4, 60, 0, 300], ['MOLHO DE TOMATE 340G', 'UN', 72, 2.2, 2.2, 70, 0, 250], ['FARINHA DE TRIGO 1KG', 'UN', 40, 4.6, 4.6, null], ['SAL REFINADO 1KG', 'UN', 30, 2.1, 2.1, null], ['MILHO VERDE LATA 170G', 'UN', 48, 3.0, 3.0, null]] },
    ].map(mkRec);
    S.recebimentos = S.recebimentos.filter((r) => r !== ex); S.recebimentos.unshift(ex, ...lista);
    const hoje = N.hojeISO();
    const pr = (d, f, o, v, r) => ({ demo: true, data: addDias(hoje, -d), fornecedor: f, o_que: o, valor: v, resolveu: r });
    S.problemas.unshift(pr(7, 'Distribuidora Pantanal', 'Óleo veio 20 unidades a menos e ninguém viu na hora', 178, 'Crédito na próxima nota'), pr(5, 'Laticínios Serra Azul', 'Iogurte chegou com 3 dias para vencer', 129, 'Trocaram, mas demorou 2 semanas'), pr(3, 'Bebidas Rio Verde', 'Caixa de refrigerante amassada, 2 garrafas quebradas', 15.2, 'Motorista assinou a divergência'), pr(1, 'Hortifruti Central', 'Preço de tomate acima do combinado', 24, 'Não resolveu'));
    S.config.papelMinItem = '1.2'; S.config.mensalidade = 99; S.puxados = {};
    salvar(); marca('demo'); return ex;
  }

  rotas.nova = function () {
    pinta(topo('Nova entrega', '#/') +
      '<p class="mudo">O XML chega por e-mail, do fornecedor ou do contador. O pedido é o espelho do e-mail, colado como texto.</p>' +
      '<label for="forn">Fornecedor (se não tiver o XML)</label><input id="forn" placeholder="Nome do fornecedor">' +
      '<label for="xmlf">1. XML da nota</label><input id="xmlf" type="file" accept=".xml,text/xml,application/xml"><textarea id="xml" placeholder="ou cole aqui o conteúdo do XML" style="margin-top:8px"></textarea>' +
      '<label for="ped">2. Pedido (opcional)</label><textarea id="ped" placeholder="código;descrição;quantidade;preço&#10;1001;IOGURTE NATURAL 170G;48;2,10"></textarea>' +
      '<p class="mudo">Uma linha por item. Serve também "descrição, quantidade, preço" separados por ponto e vírgula ou tab.</p>' +
      '<div id="erro"></div><button class="btn hi" data-acao="criar">Criar entrega</button>');
  };

  rotas.entrega = function (id, aba) {
    const rec = achar(id);
    if (!rec) return pinta(topo('Entrega', '#/') + '<div class="aviso bad">Não achei essa entrega neste aparelho.</div>');
    const feitos = rec.itens.filter((i) => i.contado != null).length;
    const sub = (a, t) => '<a href="#/e/' + id + '/' + a + '" class="btn pq ' + (aba === a ? '' : 'sec') + '" style="flex:1">' + t + '</a>';
    const cab = topo(rec.fornecedor, '#/') +
      '<div class="mudo" style="margin:-8px 0 12px">' + (rec.numero ? 'Nota ' + esc(rec.numero) + ' · ' : '') + (rec.emissao ? dataBR(rec.emissao) + ' · ' : '') + rec.itens.length + ' itens ' + (rec.estado === 'fechado' ? chip('fechada', 'ok') : '') + '</div>' +
      '<div style="display:flex;gap:8px;margin-bottom:16px">' + sub('comparar', 'Antes') + sub('conferir', 'Conferir') + sub('fechar', 'Fechar') + '</div>';
    if (aba === 'comparar') return rotas.comparar(rec, cab);
    if (aba === 'conferir') return rotas.conferir(rec, cab, feitos);
    if (aba === 'fechar') return rotas.fechar(rec, cab);
    if (aba === 'divergencia') return rotas.divergencia(rec, cab);
    location.hash = '#/e/' + id + (rec.estado === 'fechado' ? '/fechar' : '/comparar');
  };

  const TXT_DIV = {
    preco: (d) => ['Preço diferente: ' + d.desc, 'Pedido ' + brl(d.de) + ', nota ' + brl(d.para) + ' → ' + (d.valor > 0 ? 'a mais ' + brl(d.valor) : 'a menos ' + brl(-d.valor))],
    'qtd-menos': (d) => ['Veio menos na nota: ' + d.desc, 'Pedido ' + qtdTxt(d.pedido) + ', nota ' + qtdTxt(d.nota)],
    'qtd-mais': (d) => ['Veio mais na nota: ' + d.desc, 'Pedido ' + qtdTxt(d.pedido) + ', nota ' + qtdTxt(d.nota) + ' → ' + brl(d.valor) + ' que ninguém pediu'],
    cortado: (d) => ['Item cortado: ' + d.desc, 'Estava no pedido (' + qtdTxt(d.pedido) + ') e não está na nota'],
    extra: (d) => ['Item que ninguém pediu: ' + d.desc, qtdTxt(d.nota) + ' na nota → ' + brl(d.valor)],
  };

  rotas.comparar = function (rec, cab) {
    const tem = rec.itens.some((i) => i.ped) || rec.soPedido.length || rec.itens.some((i) => i.extra);
    const divs = divergenciasPedido(rec);
    if (divs.length) marca('comparar');
    const risco = N.riscoPedido(divs);
    const extras = rec.itens.filter((i) => i.extra);
    let corpo;
    if (rec.semNota) corpo = '<div class="aviso">Esta entrega foi criada só com o pedido, sem o XML. Não há o que comparar. A conferência usa o pedido como referência.</div>';
    else if (!tem) corpo = '<div class="aviso">Sem pedido nesta entrega, então não há comparação. A conferência vai usar a quantidade da nota.</div>';
    else {
      corpo = divs.length
        ? '<div class="aviso bad"><b>' + divs.length + ' diferença(s) entre pedido e nota.</b> Reclame <b>antes</b> do caminhão ir embora. Risco de pagar a mais: <b>' + brl(risco) + '</b>.</div><div class="card suave">' + divs.map((d) => { const t = TXT_DIV[d.tipo](d); return '<div class="dif"><div><b>' + esc(t[0]) + '</b><div class="mudo">' + esc(t[1]) + (d.provavel ? ' · casamento provável, confira' : '') + '</div></div></div>'; }).join('') + '</div>'
        : '<div class="aviso ok"><b>Pedido e nota batem</b> (preço, itens e quantidades).</div>';
      if (extras.length && rec.soPedido.length) {
        corpo += '<h3>Itens que podem ser o mesmo produto com nome diferente</h3><p class="mudo">Case uma vez e o sistema lembra nas próximas notas.</p><div class="card suave">' +
          extras.map((i) => '<label style="margin-top:0">' + esc(i.desc) + ' (nota)</label><select data-acao="casar" data-item="' + i.id + '"><option value="">Não estava no pedido</option>' + rec.soPedido.map((p, k) => '<option value="' + k + '">' + esc(p.desc) + ' (pedido)</option>').join('') + '</select>').join('') + '</div>';
      }
    }
    pinta(cab + corpo + '<a class="btn hi" href="#/e/' + rec.id + '/conferir">O caminhão chegou: conferir</a>');
  };

  function statusItem(i) {
    if (i.contado == null) return chip('falta contar', 'pend');
    const d = i.contado - i.qtd;
    if (d === 0 && !i.avaria) return chip('bateu', 'ok');
    if (d < 0) return chip('faltou ' + qtdTxt(-d), 'bad');
    if (d > 0) return chip('sobrou ' + qtdTxt(d), 'warn');
    return chip(i.avaria + ' com defeito', 'bad');
  }

  rotas.conferir = function (rec, cab, feitos) {
    if (rec.estado === 'fechado') return pinta(cab + '<div class="aviso ok">Esta entrega já foi fechada.</div><a class="btn sec" href="#/e/' + rec.id + '/fechar">Ver resumo</a>');
    const pct = Math.round((feitos / rec.itens.length) * 100);
    const prog = '<div class="mudo"><b>' + feitos + ' de ' + rec.itens.length + '</b> conferidos <span id="tempo"></span></div><div class="barra"><i style="width:' + pct + '%"></i></div>';
    const atual = UI.recId === rec.id && UI.itemId ? rec.itens.find((i) => i.id === UI.itemId) : null;
    let corpo;
    if (UI.desconhecido && UI.recId === rec.id) {
      corpo = '<div class="card"><b>Código novo: ' + esc(UI.desconhecido) + '</b><p class="mudo">Qual é o produto? O sistema lembra nas próximas vezes.</p><label>Produto</label><select id="lig-item">' + rec.itens.map((i) => '<option value="' + i.id + '">' + esc(i.desc) + '</option>').join('') + '</select><label>Quantas unidades vêm nesta embalagem? (1 se for a unidade)</label><input id="lig-mult" type="number" inputmode="numeric" min="1" value="1"><button class="btn" style="margin-top:12px" data-acao="ligar">Ligar e contar</button><button class="btn sec" data-acao="cancelar-lig">Cancelar</button></div>';
    } else if (atual) {
      const m = UI.mult || 1;
      corpo = '<div class="card"><div class="mudo">' + esc(atual.cod || '') + (atual.ean ? ' · ' + esc(atual.ean) : '') + '</div><div class="produto">' + esc(atual.desc) + '</div>' +
        '<label for="q">' + (m > 1 ? 'Quantas caixas? (cada uma com ' + m + ' un)' : 'Quantas ' + (atual.un === 'KG' ? 'kg' : 'unidades') + ' chegaram?') + '</label><input id="q" class="gigante" type="number" inputmode="decimal" step="any" min="0" value="' + (atual.contado != null ? atual.contado / m : '') + '" autofocus>' +
        '<label for="av">Quantas com defeito ou quebradas?</label><input id="av" type="number" inputmode="numeric" min="0" value="' + (atual.avaria || 0) + '">' +
        '<label for="val">Validade (a mais curta da caixa)</label><input id="val" type="date" value="' + esc(atual.validade) + '">' +
        '<button class="btn ok" style="margin-top:14px" data-acao="salvar-item" data-mult="' + m + '">Salvar e próximo</button>' +
        '<button class="btn sec" data-acao="nao-chegou">Não chegou nada deste item</button><button class="btn sec" data-acao="voltar-lista">Voltar à lista</button></div>';
    } else {
      corpo = '<div class="card"><label for="cod" style="margin-top:0">Pegue o produto. Leia o código de barras ou digite</label><div class="linha"><input id="cod" inputmode="numeric" placeholder="código do produto" autocomplete="off" autofocus>' + botaoCamera('cod') + '</div><button class="btn" style="margin-top:12px" data-acao="buscar">Buscar</button></div>' +
        (rec.demo ? '<details class="sim"><summary>Simular leitor de código de barras</summary><p class="mudo">No computador não há câmera. Toque num código para "ler" o produto.</p><div class="chips">' + rec.itens.filter((i) => i.contado == null && i.ean).map((i) => '<button type="button" class="chip bt" data-acao="sim" data-cod="' + esc(i.ean) + '">' + esc(i.ean.slice(-6)) + ' · ' + esc(i.desc.slice(0, 18)) + '</button>').join('') + '<button type="button" class="chip bt" data-acao="sim" data-cod="9990000000001">caixa de leite (novo código)</button></div></details>' : '') +
        '<h3>Itens da nota</h3><div class="card suave">' + rec.itens.map((i) => '<a class="item" href="#" data-acao="abrir-item" data-item="' + i.id + '"><div><div class="nome">' + esc(i.desc) + '</div><div class="sub">' + (i.contado != null ? 'contado ' + qtdTxt(i.contado) + ' · nota ' + qtdTxt(i.qtd) : 'toque para contar') + '</div></div>' + statusItem(i) + '</a>').join('') + '</div>' +
        '<a class="btn hi" href="#/e/' + rec.id + '/fechar">Terminei: ver resumo e fechar</a>';
    }
    pinta(cab + prog + corpo, { depois: () => {
      const ini = $('#tempo');
      if (ini && rec.iniciadoEm) { const f = () => { const m = Math.floor((Date.now() - rec.iniciadoEm) / 60000); ini.textContent = '· ' + m + ' min'; }; f(); timer = setInterval(f, 15000); }
      const c = $('#q') || $('#cod'); if (c) setTimeout(() => c.focus(), 50);
    } });
  };

  rotas.fechar = function (rec, cab) {
    const s = resumoDe(rec);
    if (!s.podeFechar && rec.estado === 'aberto') marca('bloqueio');
    const bloco = (tit, arr, fn, tipo) => arr.length ? '<h3>' + tit + '</h3><div class="card suave">' + arr.map((x) => '<div class="dif"><span>' + fn(x) + '</span></div>').join('') + '</div>' : '';
    let corpo = '';
    if (!s.podeFechar) corpo += '<div class="aviso bad"><b>Faltam ' + s.pendentes.length + ' item(ns) sem conferir.</b> Não dá para fechar assim: conte cada um ou marque "não chegou".</div><div class="card suave">' + s.pendentes.map((i) => '<a class="item" href="#" data-acao="abrir-item-fecha" data-item="' + i.id + '"><div class="nome">' + esc(i.desc) + '</div>' + chip('contar', 'pend') + '</a>').join('') + '</div>';
    else if (!s.comDivergencia && !s.validades.length) corpo += '<div class="aviso ok"><b>Tudo bateu.</b> Quantidades e preços conferem.</div>';
    corpo += bloco('Faltou', s.faltas, (f) => '<b>' + qtdTxt(f.qtd) + ' x</b> ' + esc(f.it.desc) + ' <b>' + brl(f.valor) + '</b>');
    corpo += bloco('Sobrou', s.sobras, (f) => '<b>' + qtdTxt(f.qtd) + ' x</b> ' + esc(f.it.desc));
    corpo += bloco('Com defeito', s.avarias, (f) => '<b>' + f.qtd + ' x</b> ' + esc(f.it.desc) + ' <b>' + brl(f.valor) + '</b>');
    corpo += bloco('Preço acima do pedido', s.precos, (f) => esc(f.it.desc) + ': pedido ' + brl(f.it.ped.preco) + ', nota ' + brl(f.it.preco) + ' <b>' + brl(f.valor) + '</b>');
    corpo += bloco('Validade', s.validades, (v) => esc(v.it.desc) + ' ' + (v.classe === 'vencido' ? chip('VENCIDO', 'bad') : chip(v.dias === 0 ? 'vence hoje' : v.dias === 1 ? 'vence amanhã' : 'vence em ' + v.dias + ' dias', 'warn')));
    if (s.perdaEvitada > 0) corpo += '<div class="card"><div class="mudo">Para reclamar com o fornecedor</div><div class="grande-num">' + brl(s.perdaEvitada) + '</div></div>';
    if (rec.estado === 'aberto') corpo += '<button class="btn ' + (s.comDivergencia ? 'ruim' : 'ok') + '" data-acao="fechar-entrega" ' + (s.podeFechar ? '' : 'disabled') + '>Fechar entrega</button>';
    else {
      corpo += '<div class="aviso ok">Entrega fechada.' + (rec.fechadoEm && rec.iniciadoEm ? ' Levou ' + Math.max(1, Math.round((rec.fechadoEm - rec.iniciadoEm) / 60000)) + ' min.' : '') + '</div>';
      if (s.comDivergencia) corpo += '<a class="btn ruim" href="#/e/' + rec.id + '/divergencia">Comprovante de divergência</a>';
      corpo += '<button class="btn sec" data-acao="reabrir">Reabrir para corrigir</button>';
    }
    corpo += '<a href="#" class="mudo" data-acao="apagar-entrega">Apagar esta entrega</a>';
    pinta(cab + corpo);
  };

  // ---------- divergência: foto, motorista, assinatura, comprovante ----------
  function reduzFoto(arq, max) {
    return new Promise((ok, falha) => {
      const fr = new FileReader();
      fr.onerror = falha;
      fr.onload = () => { const img = new Image(); img.onerror = falha; img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)); const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.6)); }; img.src = fr.result; };
      fr.readAsDataURL(arq);
    });
  }
  function prepararAssinatura() {
    const c = $('#assina'); if (!c) return;
    const r = c.getBoundingClientRect(); c.width = r.width * 2; c.height = r.height * 2;
    const g = c.getContext('2d'); g.scale(2, 2); g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = '#17191c';
    let desenhando = false;
    const pt = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    c.onpointerdown = (e) => { desenhando = true; c.setPointerCapture(e.pointerId); const [x, y] = pt(e); g.beginPath(); g.moveTo(x, y); UI.assinou = true; };
    c.onpointermove = (e) => { if (!desenhando) return; const [x, y] = pt(e); g.lineTo(x, y); g.stroke(); };
    c.onpointerup = c.onpointercancel = () => { desenhando = false; };
    const rec = achar(UI.recId);
    if (rec && rec.motorista.assinatura) { const im = new Image(); im.onload = () => g.drawImage(im, 0, 0, r.width, r.height); im.src = rec.motorista.assinatura; UI.assinou = true; }
  }
  function desenharComprovante(rec, s) {
    const larg = 800, margem = 36, linhas = N.textoComprovante(rec, s).replace(/\*/g, '').split('\n').slice(1);
    const c = document.createElement('canvas'); c.width = larg;
    const medir = c.getContext('2d'); medir.font = '30px sans-serif';
    const quebra = []; linhas.forEach((l) => { let atual = ''; l.split(' ').forEach((p) => { const t = atual ? atual + ' ' + p : p; if (medir.measureText(t).width > larg - 2 * margem && atual) { quebra.push(atual); atual = p; } else atual = t; }); quebra.push(atual); });
    const fotoImg = rec.motorista.foto ? new Image() : null, assImg = rec.motorista.assinatura ? new Image() : null;
    const carrega = (im, src) => new Promise((ok) => { if (!im) return ok(); im.onload = im.onerror = ok; im.src = src; });
    return Promise.all([carrega(fotoImg, rec.motorista.foto), carrega(assImg, rec.motorista.assinatura)]).then(() => {
      const hFoto = fotoImg && fotoImg.width ? Math.round((larg - 2 * margem) * fotoImg.height / fotoImg.width) : 0;
      const hAss = assImg ? 200 : 0;
      c.height = margem + 60 + quebra.length * 40 + 20 + (hFoto ? hFoto + 20 : 0) + (hAss ? hAss + 70 : 0) + 70;
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#17191c'; g.fillRect(0, 0, larg, 14);
      let y = margem + 34; g.font = 'bold 34px sans-serif'; g.fillText('Comprovante de divergência', margem, y); y += 40;
      g.font = '30px sans-serif'; quebra.forEach((l) => { g.fillText(l, margem, y); y += 40; });
      y += 10;
      if (hFoto) { g.drawImage(fotoImg, margem, y, larg - 2 * margem, hFoto); y += hFoto + 20; }
      if (hAss) { g.strokeStyle = '#999'; g.strokeRect(margem, y, larg - 2 * margem, hAss); g.drawImage(assImg, margem, y, larg - 2 * margem, hAss); y += hAss + 36; g.font = '24px sans-serif'; g.fillStyle = '#555'; g.fillText('Assinatura do motorista' + (rec.motorista.nome ? ': ' + rec.motorista.nome : ''), margem, y); y += 36; }
      g.font = '22px sans-serif'; g.fillStyle = '#777'; g.fillText('Gerado em ' + new Date().toLocaleString('pt-BR'), margem, c.height - 24);
      return c;
    });
  }
  rotas.divergencia = function (rec, cab) {
    const s = resumoDe(rec);
    UI.recId = rec.id; UI.assinou = !!rec.motorista.assinatura;
    pinta(cab + '<h2>Comprovante de divergência</h2><pre class="txt">' + esc(N.textoComprovante(rec, s).replace(/\*/g, '')) + '</pre>' +
      '<label for="foto">Foto do problema</label><input id="foto" type="file" accept="image/*" capture="environment">' + (rec.motorista.foto ? '<img class="prev" src="' + rec.motorista.foto + '" alt="foto salva">' : '') +
      '<label for="mot">Nome do motorista</label><input id="mot" value="' + esc(rec.motorista.nome) + '" autocomplete="off">' +
      '<label>Assinatura do motorista (com o dedo)</label><canvas id="assina" class="assina"></canvas><button class="btn sec" style="margin-top:10px" data-acao="limpar-ass">Limpar assinatura</button>' +
      '<button class="btn" data-acao="gerar-comprovante">Gerar comprovante</button><div id="saida"></div>', { depois: prepararAssinatura });
  };

  // ---------- validade de hoje ----------
  rotas.hoje = function () {
    marca('hoje');
    const lista = listaValidade(), pend = paraPuxar();
    const linha = (x) => { const k = x.r.id + ':' + x.i.id, feito = !!S.puxados[k]; return '<label class="item" style="margin:0;font-weight:400"><div style="flex:1"><div class="nome" ' + (feito ? 'style="text-decoration:line-through"' : '') + '>' + esc(x.i.desc) + '</div><div class="sub">' + esc(x.r.fornecedor) + ' · vence ' + dataBR(x.i.validade) + '</div></div>' + (x.dias < 0 ? chip('VENCIDO', 'bad') : chip(x.dias === 0 ? 'hoje' : x.dias === 1 ? 'amanhã' : x.dias + ' dias', x.dias <= 7 ? 'bad' : 'warn')) + '<input type="checkbox" data-acao="puxar" data-k="' + k + '" ' + (feito ? 'checked' : '') + ' style="width:32px;height:32px;flex:none"></label>'; };
    pinta(topo('Vence logo') + '<p class="mudo">Validades anotadas no recebimento. Marque o que já puxou da prateleira. Novo vai atrás; o que vence primeiro fica na frente.</p>' +
      (pend.length ? '<div class="aviso bad"><b>' + pend.length + ' para puxar</b> (vencidos ou até ' + cfg().curtaDias + ' dias)</div>' : '<div class="aviso ok">Nada pendente para puxar.</div>') +
      (lista.length ? '<div class="card suave">' + lista.filter((x) => x.dias <= 90 || S.puxados[x.r.id + ':' + x.i.id]).map(linha).join('') + '</div>' : '<p class="mudo">Nenhuma validade anotada ainda. Digite a validade na conferência.</p>'));
  };

  // ---------- fim do mês ----------
  rotas.mes = function (mes) {
    marca('mes');
    mes = mes || N.hojeISO().slice(0, 7);
    const m = N.relatorioMes(S.recebimentos, mes, N.hojeISO(), cfg().curtaDias);
    const mens = Number(cfg().mensalidade) || 0, mult = mens ? m.perdaEvitada / mens : 0;
    const papel = Number(cfg().papelMinItem), lento = papel && m.minPorItem != null ? Math.round((m.minPorItem / papel - 1) * 100) : null;
    const avulsos = S.problemas.filter((p) => (p.data || '').slice(0, 7) === mes).reduce((s, p) => s + (Number(p.valor) || 0), 0);
    pinta(topo('Fim do mês') + '<label for="mes" style="margin-top:0">Mês</label><input id="mes" type="month" value="' + mes + '" data-acao="mudar-mes">' +
      '<div class="card" style="margin-top:14px"><div class="mudo">Perda evitada na conferência (faltas, defeitos, preço acima do pedido)</div><div class="grande-num">' + brl(m.perdaEvitada) + '</div><p class="mudo" style="margin:8px 0 0">' + m.entregas + ' entrega(s) fechada(s), ' + m.comDivergencia + ' com divergência</p></div>' +
      '<div class="card suave"><b>Conta de meta, não previsão</b><p class="mudo" style="margin:6px 0 10px">Mensalidade proposta no plano de teste (a validar):</p><input id="mens" type="number" inputmode="decimal" value="' + mens + '" data-acao="cfg-mens">' +
      (mens ? '<p style="margin:10px 0 0">A perda evitada deste mês é <b>' + (Math.round(mult * 10) / 10).toString().replace('.', ',') + ' vez(es)</b> a mensalidade. ' + (mult >= 3 ? chip('acima do mínimo de 3x', 'ok') : chip('abaixo de 3x: ponto de parar ou mudar', 'bad')) + '</p>' : '') + '</div>' +
      '<div class="card suave"><b>Celular x papel</b><p class="mudo" style="margin:6px 0 10px">Se o celular ficar mais de 20% mais lento que o papel, a ideia não serve. Informe quantos minutos por item o papel leva:</p><input id="papel" type="number" inputmode="decimal" step="any" placeholder="min por item no papel" value="' + esc(cfg().papelMinItem) + '" data-acao="cfg-papel">' +
      '<p style="margin:10px 0 0">Celular: <b>' + (m.minPorItem == null ? 'sem dados' : String(m.minPorItem).replace('.', ',') + ' min por item') + '</b>' + (lento == null ? '' : ' ' + (lento > 20 ? chip(lento + '% mais lento: ponto de parar', 'bad') : chip(lento <= 0 ? 'mais rápido que o papel' : lento + '% mais lento: dentro do limite', 'ok'))) + '</p></div>' +
      '<h2>Fornecedores que mais erram</h2>' + (m.fornecedores.length ? '<div class="card suave"><table><tr><th>Fornecedor</th><th class="n">Entr.</th><th class="n">Erros</th><th class="n">R$</th></tr>' + m.fornecedores.map((f) => '<tr><td>' + esc(f.nome) + '</td><td class="n">' + f.entregas + '</td><td class="n">' + f.comDiv + '</td><td class="n">' + brl(f.valor) + '</td></tr>').join('') + '</table></div>' : '<p class="mudo">Nenhuma entrega fechada neste mês.</p>') +
      (avulsos ? '<div class="card suave"><span class="mudo">Problemas anotados no caderno neste mês:</span> <b>' + brl(avulsos) + '</b></div>' : '') +
      '<div class="linha sem-imp" style="margin-top:14px"><button class="btn sec" data-acao="csv-mes" data-mes="' + mes + '">Baixar planilha (CSV)</button><button class="btn sec" data-acao="imprimir">Imprimir</button></div>');
  };

  // ---------- caderno de problemas ----------
  rotas.caderno = function () {
    pinta(topo('Caderno de problemas') + '<p class="mudo">Anote cada problema no recebimento, mesmo fora do sistema. É a Ficha 1 do plano de teste.</p>' +
      '<div class="card"><label for="cf" style="margin-top:0">Fornecedor</label><input id="cf"><label for="co">O que houve</label><input id="co" placeholder="falta, sobra, preço errado, vencido..."><label for="cv">Quanto foi (R$)</label><input id="cv" type="number" inputmode="decimal" step="any"><label for="cr">Resolveu? Como?</label><input id="cr"><button class="btn" style="margin-top:12px" data-acao="add-problema">Anotar</button></div>' +
      (S.problemas.length ? '<div class="card suave">' + S.problemas.map((p, k) => '<div class="dif"><div><b>' + esc(p.fornecedor || 'Sem fornecedor') + '</b> · ' + dataBR(p.data) + '<div>' + esc(p.o_que) + (p.resolveu ? ' <span class="mudo">→ ' + esc(p.resolveu) + '</span>' : '') + '</div></div><div style="text-align:right"><b>' + brl(p.valor) + '</b><br><a href="#" data-acao="del-problema" data-k="' + k + '" class="mudo">apagar</a></div></div>').join('') + '</div>' : '<p class="mudo">Nenhum problema anotado.</p>') +
      '<p class="mudo"><a href="/plano" target="_blank">Plano de teste e fichas para imprimir</a></p>');
  };

  // ---------- dados / cópia de segurança ----------
  rotas.dados = function () {
    pinta(topo('Dados e cópia de segurança') +
      '<div class="aviso"><b>Tudo fica só neste aparelho.</b> Não há servidor nem banco de dados. Se limpar os dados do navegador ou trocar de celular, perde tudo. Baixe a cópia de segurança com frequência.</div>' +
      '<button class="btn" data-acao="exportar">Baixar cópia de segurança</button>' +
      '<label for="imp">Restaurar uma cópia</label><input id="imp" type="file" accept="application/json,.json" data-acao="importar">' +
      '<h2>Testar sem dados reais</h2><p class="mudo">Tudo aqui é inventado e marcado como demonstração.</p><button class="btn hi" data-acao="demo">' + ic('play') + 'Carregar demonstração completa</button><button class="btn sec" data-acao="tirar-demo">Remover só a demonstração</button><button class="btn sec" data-acao="exemplo">Criar só uma entrega de exemplo</button><p class="mudo"><a href="/static/conf/exemplo-nfe.xml" download>exemplo-nfe.xml</a> · <a href="/static/conf/exemplo-pedido.txt" download>exemplo-pedido.txt</a> (para testar Nova entrega) · <a href="#/teste">Guia de teste</a></p>' +
      '<h2>Apagar tudo</h2><button class="btn ruim" data-acao="apagar">Apagar todos os dados deste aparelho</button>' +
      '<p class="mudo">' + S.recebimentos.length + ' entrega(s), ' + S.problemas.length + ' problema(s) anotado(s). <a href="/plano" target="_blank">Plano de teste e fichas</a> · <a href="/mercado">Inteligência do mercado</a></p>');
  };

  // ---------- ações (um só ouvinte) ----------
  const lerArquivoTexto = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsText(f); });
  const recAtual = () => achar(UI.recId);
  function abrirItem(rec, id, mult) { UI.recId = rec.id; UI.itemId = id; UI.mult = mult || 1; UI.desconhecido = null; render(); }
  function irPara(h) { if (location.hash === h) render(); else location.hash = h; }

  document.addEventListener('click', async (ev) => {
    const el = ev.target.closest('[data-acao]'); if (!el || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && el.type !== 'checkbox')) return;
    const a = el.dataset.acao;
    if (el.tagName === 'A') ev.preventDefault();
    try {
      if (a === 'camera') return lerComCamera((v) => { const alvo = $('#' + el.dataset.alvo); if (alvo) { alvo.value = v; alvo.focus(); } if (el.dataset.alvo === 'cod') $('[data-acao="buscar"]').click(); if (el.dataset.alvo === 'chave') $('[data-acao="abrir-chave"]').click(); });
      if (a === 'abrir-chave') {
        const v = N.validarChave($('#chave').value);
        if (!v.ok) return aviso(v.motivo);
        const rec = S.recebimentos.find((r) => r.chave === v.chave);
        if (rec) marca('chave');
        if (rec) return irPara('#/e/' + rec.id + (rec.estado === 'fechado' ? '/fechar' : '/conferir'));
        const d = N.dadosDaChave(v.chave);
        return aviso('Não tenho o XML desta nota (nota ' + d.numero + '). Crie a entrega em "Nova entrega" com o XML.');
      }
      if (a === 'criar') {
        let xml = $('#xml').value; const f = $('#xmlf').files[0]; if (f) xml = await lerArquivoTexto(f);
        let r; try { r = criarEntrega(xml, $('#ped').value, $('#forn').value.trim()); } catch (e) { $('#erro').innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div>'; return; }
        marca('nova');
        if (r.existente) { aviso('Esta nota já estava cadastrada. Abri a existente.'); return irPara('#/e/' + r.existente.id + '/comparar'); }
        return irPara('#/e/' + r.rec.id + '/comparar');
      }
      if (a === 'abrir-item' || a === 'abrir-item-fecha') { const rec = recAtual() || achar(location.hash.split('/')[2]); UI.recId = rec.id; UI.itemId = Number(el.dataset.item); UI.mult = 1; UI.desconhecido = null; return irPara('#/e/' + rec.id + '/conferir'); }
      if (a === 'voltar-lista') { UI.itemId = null; return render(); }
      if (a === 'buscar') {
        const rec = achar(location.hash.split('/')[2]); UI.recId = rec.id;
        const cod = $('#cod').value.trim(); if (!cod) return aviso('Digite ou leia o código do produto.');
        let it = rec.itens.find((i) => i.ean === cod || i.cod === cod), mult = 1;
        if (!it && S.liga[cod]) { const l = S.liga[cod]; it = rec.itens.find((i) => N.chaveItem(i) === l.chave || i.ean === l.chave || i.cod === l.chave); mult = l.mult || 1; }
        if (it) return abrirItem(rec, it.id, mult);
        UI.desconhecido = cod; UI.itemId = null; return render();
      }
      if (a === 'cancelar-lig') { UI.desconhecido = null; return render(); }
      if (a === 'ligar') {
        const rec = recAtual(), it = rec.itens.find((i) => i.id === Number($('#lig-item').value)), mult = Math.max(1, Number($('#lig-mult').value) || 1);
        S.liga[UI.desconhecido] = { chave: N.chaveItem(it), mult }; salvar(); marca('ligar'); return abrirItem(rec, it.id, mult);
      }
      if (a === 'salvar-item' || a === 'nao-chegou') {
        const rec = recAtual(), it = rec.itens.find((i) => i.id === UI.itemId); const mult = Number(el.dataset.mult) || UI.mult || 1;
        if (a === 'nao-chegou') { if (!confirm('Confirma que NADA deste item chegou?')) return; it.contado = 0; it.avaria = 0; marca('naochegou'); }
        else {
          const q = $('#q').value; if (q === '' || isNaN(Number(q)) || Number(q) < 0) return aviso('Conte e digite a quantidade. Pode ser zero.');
          it.contado = Math.round(Number(q) * mult * 1000) / 1000; it.avaria = Math.max(0, Number($('#av').value) || 0); it.validade = $('#val').value || '';
        }
        if (!rec.iniciadoEm) rec.iniciadoEm = Date.now();
        if (a === 'salvar-item') marca('contar');
        salvar(); UI.itemId = null; UI.mult = 1;
        const d = it.contado - it.qtd; aviso(d === 0 ? '✓ Bateu: ' + it.desc : d < 0 ? 'Faltou ' + qtdTxt(-d) + ': ' + it.desc : 'Sobrou ' + qtdTxt(d) + ': ' + it.desc);
        return render();
      }
      if (a === 'fechar-entrega') {
        const rec = achar(location.hash.split('/')[2]); const s = resumoDe(rec); if (!s.podeFechar) return;
        if (!rec.iniciadoEm) rec.iniciadoEm = Date.now();
        rec.estado = 'fechado'; rec.fechadoEm = Date.now(); rec.fechadoEmISO = N.hojeISO(); salvar(); marca('fechar'); return render();
      }
      if (a === 'limpar-ass') { const c = $('#assina'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); UI.assinou = false; const rec = recAtual(); rec.motorista.assinatura = ''; return; }
      if (a === 'gerar-comprovante') {
        const rec = recAtual(), s = resumoDe(rec);
        rec.motorista.nome = $('#mot').value.trim();
        if (UI.assinou) rec.motorista.assinatura = $('#assina').toDataURL('image/png');
        const fi = $('#foto').files[0]; if (fi) rec.motorista.foto = await reduzFoto(fi, 900);
        salvar(); marca('comprovante');
        const cv = await desenharComprovante(rec, s); const url = cv.toDataURL('image/png');
        const texto = N.textoComprovante(rec, s);
        $('#saida').innerHTML = '<img class="prev" src="' + url + '" alt="comprovante"><button class="btn ok" data-acao="enviar-zap">Enviar pelo WhatsApp</button><a class="btn sec" download="comprovante-divergencia.png" href="' + url + '">Baixar a imagem</a>';
        UI.comp = { url, texto }; $('#saida').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (a === 'enviar-zap') {
        marca('zap'); const { url, texto } = UI.comp; const blob = await (await fetch(url)).blob(); const arq = new File([blob], 'comprovante.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [arq] })) { try { await navigator.share({ files: [arq], text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; } }
        window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); return aviso('Mandei o texto. Anexe a imagem baixada, se precisar.');
      }
      if (a === 'demo') { const ex = await carregarDemo(); aviso('Demonstração carregada.'); return irPara('#/teste'); }
      if (a === 'tirar-demo') { S.recebimentos = S.recebimentos.filter((r) => !r.demo); S.problemas = S.problemas.filter((p) => !p.demo); salvar(); aviso('Demonstração removida.'); return render(); }
      if (a === 'zerar-guia') { S.testes = {}; salvar(); return render(); }
      if (a === 'chave-exemplo') { $('#chave').value = '35261212345678000199550010000012341000012347'; return; }
      if (a === 'sim') { const c = $('#cod'); c.value = el.dataset.cod; return $('[data-acao="buscar"]').click(); }
      if (a === 'reabrir') { const rec = achar(location.hash.split('/')[2]); rec.estado = 'aberto'; rec.fechadoEm = null; rec.fechadoEmISO = ''; salvar(); marca('reabrir'); return irPara('#/e/' + rec.id + '/conferir'); }
      if (a === 'apagar-entrega') { if (!confirm('Apagar esta entrega?')) return; S.recebimentos = S.recebimentos.filter((r) => r.id !== location.hash.split('/')[2]); salvar(); return irPara('#/'); }
      if (a === 'imprimir') return window.print();
      if (a === 'csv-mes') {
        const q = (v) => '"' + (typeof v === 'number' ? String(v).replace('.', ',') : String(v)).replace(/"/g, '""') + '"';
        const L = [['Data', 'Fornecedor', 'Nota', 'Itens', 'Faltas R$', 'Defeitos R$', 'Preco acima R$', 'Perda evitada R$', 'Com divergencia']];
        S.recebimentos.filter((r) => r.estado === 'fechado' && (r.fechadoEmISO || '').slice(0, 7) === el.dataset.mes).forEach((r) => { const s = resumoDe(r); L.push([r.fechadoEmISO, r.fornecedor, r.numero, r.itens.length, s.valorFaltas, s.valorAvarias, s.valorPrecos, s.perdaEvitada, s.comDivergencia ? 'sim' : 'nao']); });
        const b = new Blob(['\ufeff' + L.map((l) => l.map(q).join(';')).join('\n')], { type: 'text/csv' }), u = URL.createObjectURL(b), l = document.createElement('a');
        l.href = u; l.download = 'conferencia-' + el.dataset.mes + '.csv'; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); return;
      }
      if (a === 'puxar') { marca('puxar'); const k = el.dataset.k; if (el.checked) S.puxados[k] = true; else delete S.puxados[k]; salvar(); return render(); }
      if (a === 'add-problema') {
        const o = $('#co').value.trim(); if (!o) return aviso('Escreva o que houve.');
        S.problemas.unshift({ data: N.hojeISO(), fornecedor: $('#cf').value.trim(), o_que: o, valor: Number($('#cv').value) || 0, resolveu: $('#cr').value.trim() }); salvar(); marca('caderno'); return render();
      }
      if (a === 'del-problema') { if (confirm('Apagar este problema?')) { S.problemas.splice(Number(el.dataset.k), 1); salvar(); render(); } return; }
      if (a === 'exportar') {
        const b = new Blob([JSON.stringify(S)], { type: 'application/json' }), u = URL.createObjectURL(b), l = document.createElement('a');
        l.href = u; l.download = 'conferencia-copia-' + N.hojeISO() + '.json'; document.body.appendChild(l); l.click(); l.remove(); marca('backup'); setTimeout(() => URL.revokeObjectURL(u), 2000); return;
      }
      if (a === 'exemplo') {
        const [x, p] = await Promise.all([fetch('/static/conf/exemplo-nfe.xml').then((r) => r.text()), fetch('/static/conf/exemplo-pedido.txt').then((r) => r.text())]);
        const r = criarEntrega(x, p, ''); const rec = r.rec || r.existente; return irPara('#/e/' + rec.id + '/comparar');
      }
      if (a === 'apagar') { if (confirm('Apagar TODAS as entregas e anotações deste aparelho? Não dá para desfazer.') && confirm('Tem certeza? Baixe a cópia de segurança antes se quiser guardar.')) { S = vazio(); salvar(); UI = {}; aviso('Dados apagados.'); render(); } return; }
    } catch (e) { aviso('Erro: ' + e.message); }
  });
  document.addEventListener('change', async (ev) => {
    const el = ev.target, a = el.dataset && el.dataset.acao; if (!a) return;
    if (a === 'casar') {
      const rec = achar(location.hash.split('/')[2]), it = rec.itens.find((i) => i.id === Number(el.dataset.item));
      if (el.value === '') return;
      const p = rec.soPedido.splice(Number(el.value), 1)[0];
      it.ped = Object.assign({}, p, { como: 'à mão' }); it.extra = false;
      S.casam[rec.cnpj] = S.casam[rec.cnpj] || {}; S.casam[rec.cnpj][N.normalizar(p.desc)] = N.chaveItem(it);
      salvar(); marca('casar'); return render();
    }
    if (a === 'mudar-mes') return rotas.mes(el.value);
    if (a === 'cfg-mens') { S.config.mensalidade = Number(el.value) || 0; salvar(); marca('mensalidade'); return rotas.mes($('#mes').value); }
    if (a === 'cfg-papel') { S.config.papelMinItem = el.value; salvar(); marca('papel'); return rotas.mes($('#mes').value); }
    if (a === 'importar') {
      const f = el.files[0]; if (!f) return;
      try { const d = JSON.parse(await lerArquivoTexto(f)); if (!d || !Array.isArray(d.recebimentos)) throw new Error('Este arquivo não é uma cópia da Conferência.'); if (!confirm('Substituir os dados deste aparelho pela cópia? Os dados atuais serão perdidos.')) return; S = Object.assign(vazio(), d); salvar(); marca('importar'); aviso('Cópia restaurada.'); render(); }
      catch (e) { aviso('Não deu: ' + e.message); }
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return; const id = ev.target.id;
    if (id === 'cod') $('[data-acao="buscar"]').click(); else if (id === 'chave') $('[data-acao="abrir-chave"]').click(); else if (id === 'q') { const b = $('[data-acao="salvar-item"]'); if (b) b.click(); }
  });

  // ---------- roteador ----------
  function render() {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!p.length) { UI.itemId = null; return rotas.inicio(); }
    if (p[0] === 'nova') return rotas.nova();
    if (p[0] === 'teste') return rotas.teste();
    if (p[0] === 'e') { if (UI.recId !== p[1]) { UI.itemId = null; UI.desconhecido = null; } UI.recId = p[1]; return rotas.entrega(p[1], p[2]); }
    if (p[0] === 'hoje') return rotas.hoje();
    if (p[0] === 'mes') return rotas.mes();
    if (p[0] === 'caderno') return rotas.caderno();
    if (p[0] === 'dados') return rotas.dados();
    rotas.inicio();
  }
  window.addEventListener('hashchange', render);
  render();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('/sw.js').catch(() => {});
  window.__conf = { get estado() { return S; }, render };
})();
