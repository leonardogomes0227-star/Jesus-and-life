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
  const vazio = () => ({ versao: 1, recebimentos: [], liga: {}, casam: {}, puxados: {}, problemas: [], testes: {}, fornecedores: {}, produtos: {}, estoque: [], plano: { inicio: '', feitos: {}, contactados: 0, aceitaram: 0, concorrente: '' }, config: { mensalidade: 99, curtaDias: 30, papelMinItem: '', loja: '', conferente: '' } });
  let S = carregar();
  function carregar() {
    try { const t = localStorage.getItem(CHAVE); if (t) return (() => { const d = JSON.parse(t), r = Object.assign(vazio(), d); r.config = Object.assign(vazio().config, d.config || {}); r.plano = Object.assign(vazio().plano, d.plano || {}); return r; })(); } catch (e) { try { localStorage.setItem(CHAVE + '.corrompido', localStorage.getItem(CHAVE)); } catch (e2) { /* sem espaço */ } setTimeout(() => aviso('Os dados salvos estavam danificados. Guardei uma cópia à parte e comecei limpo.'), 600); }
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
    (S.estoque || []).forEach((e) => lista.push({ r: { id: 'e' + e.id, fornecedor: 'Prateleira' }, i: { id: e.id, desc: e.desc, validade: e.validade, contado: e.qtd, preco: e.preco || 0 }, dias: N.diasAte(e.validade, base), est: e.id }));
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
    return '<header class="topo">' + (volta ? '<a href="' + volta + '" aria-label="Voltar">‹</a>' : '') + '<h1>' + esc(titulo) + '</h1></header>';
  }
  function navegacao() {
    const h = location.hash.replace(/^#\/?/, '').split('/')[0];
    const it = (href, ico, txt, ativo, cl) => '<a href="' + href + '" class="' + (ativo ? 'on ' : '') + (cl || '') + '"><b>' + ic(ico) + '</b><span>' + txt + '</span></a>';
    const ent = ['', 'e', 'nova', 'livre'].includes(h), mais = ['dados', 'teste'].includes(h);
    return '<nav class="nav"><a class="brand" href="#/"><span class="logo">' + ic('check') + '</span><span><b>Conferência</b><small>Recebimento e validade</small></span></a>' +
      '<a class="novo" href="#/nova">' + ic('truck') + '<span>Nova entrega</span></a><a class="novo2" href="#/livre">Conferir sem nota</a><div class="menu">' +
      it('#/', 'truck', 'Entregas', ent) + it('#/historico', 'list', 'Histórico', h === 'historico') + it('#/hoje', 'clock', 'Validade', h === 'hoje') + it('#/mes', 'chart', 'Relatório', h === 'mes') +
      it('#/cobrancas', 'list', 'Cobranças', h === 'cobrancas', 'so-desk') + it('#/fornecedores', 'box', 'Fornecedores', h === 'fornecedores' || h === 'f', 'so-desk') + it('#/produtos', 'scan', 'Produtos', h === 'produtos' || h === 'p', 'so-desk') + it('#/caderno', 'pen', 'Caderno', h === 'caderno', 'so-desk') + it('#/plano-teste', 'check', 'Plano de teste', h === 'plano-teste', 'so-desk') + it('#/dados', 'gear', 'Mais', mais) + '</div>' +
      '<p class="rodape-nav">Os dados ficam só neste aparelho. Faça a cópia de segurança em Mais.</p></nav>';
  }
  function pinta(html, rota) {
    clearInterval(timer);
    $('#app').innerHTML = html;
    document.body.querySelectorAll('.nav').forEach((n) => n.remove());
    document.body.insertAdjacentHTML('beforeend', navegacao());
    window.scrollTo(0, 0);
    if (rota && rota.depois) rota.depois();
  }

  // ---------- componentes visuais ----------
  function barras(s) {
    s = String(s || '0'); if (s.length < 24) s = s.repeat(Math.ceil(24 / s.length)); let x = 0, r = '';
    for (let n = 0; n < s.length * 3; n++) { const bw = 1 + ((s.charCodeAt(n % s.length) + n * 7) % 3); if (n % 2 === 0) r += '<rect x="' + x + '" y="0" width="' + bw + '" height="40"/>'; x += bw; }
    return '<svg viewBox="0 0 ' + x + ' 40" preserveAspectRatio="none" aria-hidden="true">' + r + '</svg>';
  }
  function ticket(o) {
    return '<div class="ticket"><div class="t-top"><b>' + esc(o.forn) + '</b><span>' + esc(o.sub) + '</span></div><div class="barras">' + barras(o.chave) + '</div>' +
      '<div class="t-linhas">' + (o.linhas.length ? o.linhas.map((l) => '<div class="tl ' + (l[2] || '') + '"><span>' + esc(l[0]) + '</span><i></i><b>' + esc(l[1]) + '</b></div>').join('') : '<div class="tl"><span>Quantidades e preços batem</span></div>') + '</div>' +
      '<div class="t-selo"><div class="carimbo ' + o.tipo + '">' + esc(o.veredito) + '</div></div>' +
      '<div class="t-total"><span>' + esc(o.rotuloTotal) + '</span><b>' + esc(o.total) + '</b></div></div>';
  }
  const kpi = (rot, val, sub, cl) => '<div class="kpi ' + (cl || '') + '"><span>' + rot + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>';
  const listaFornecedores = (arr) => {
    const mx = Math.max(1, ...arr.map((f) => f.valor));
    return arr.length ? arr.slice(0, 6).map((f) => '<div class="fbar"><div class="fl"><span>' + esc(f.nome) + '</span><b>' + brl(f.valor) + '</b></div><div class="trilho"><i style="width:' + Math.max(f.valor ? 4 : 0, f.valor / mx * 100) + '%"></i></div><small>' + f.comDiv + ' de ' + f.entregas + ' entrega(s) com problema</small></div>').join('') : '<p class="mudo">Nenhuma entrega fechada neste mês.</p>';
  };

  // ---------- criar entrega ----------
  function criarEntrega(xmlTxt, pedTxt, fornecedorManual) {
    let nf = null, ped = null;
    if (xmlTxt.trim()) nf = N.lerNFe(xmlTxt);
    if (pedTxt.trim()) ped = N.lerEspelho(pedTxt);
    if (!nf && (!ped || !ped.itens.length)) throw new Error('Não consegui ler produtos neste arquivo. Escolha o XML da nota (NF-e) ou um pedido em PDF com texto, TXT ou CSV (código;produto;quantidade;preço). Se o PDF for foto de papel, não dá para ler.');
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
    rec.loja = cfg().loja; rec.conferente = cfg().conferente;
    S.recebimentos.unshift(rec); registraForn(rec); if (nf) aprende(itens, true); salvar();
    return { rec };
  }
  const divergenciasPedido = (rec) => N.compararPedido({
    pares: rec.itens.filter((i) => i.ped).map((i) => ({ ped: i.ped, nota: i, como: i.ped.como })),
    soPedido: rec.soPedido, soNota: rec.itens.filter((i) => i.extra),
  });
  const resumoDe = (rec) => {
    const s = N.resumo(rec, N.hojeISO(), cfg().curtaDias);
    s.pd = (rec.livre || (!rec.soPedido.length && !rec.itens.some((i) => i.ped || i.extra))) ? [] : divergenciasPedido(rec).filter((d) => d.tipo !== 'preco');
    s.pd.forEach((d) => { s.perdaEvitada = Math.round((s.perdaEvitada + d.valor) * 100) / 100; });
    if (s.pd.length) s.comDivergencia = true;
    const c = rec.cond || {}; s.condicoes = []; s.condInfo = [];
    if (c.emb) s.condicoes.push('Embalagem amassada ou aberta'); if (c.lacre) s.condicoes.push('Lacre rompido'); if (c.limpo) s.condicoes.push('Caminhão sujo ou sem refrigeração');
    if (c.temp !== '' && c.temp != null) s.condInfo.push('Temperatura medida: ' + String(c.temp).replace('.', ',') + ' °C'); if (c.obs) s.condInfo.push('Obs.: ' + c.obs);
    return s;
  };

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
    const hoje = N.hojeISO(), mes = hoje.slice(0, 7);
    if (!S.recebimentos.length) {
      return pinta('<section class="vazio"><div class="vz-txt"><span class="selo">Recebimento de mercadoria</span><h1>Nenhuma entrega passa sem ser conferida.</h1><p>Pedido e nota lado a lado. Cada produto contado com a mão. O que faltou, estragou ou vence cedo vira um aviso pronto para o fornecedor.</p>' +
        '<a class="btn hi grande" href="#/nova">' + ic('truck') + 'Chegou uma entrega</a><a class="btn sec" href="#/livre">Conferir sem nota</a><button class="btn sec" data-acao="exemplo">' + ic('play') + 'Ver com um exemplo</button></div>' +
        '<div class="vz-ticket">' + ticket({ forn: 'Distribuidora Exemplo', sub: 'Nota 1234 · exemplo', chave: '35261212345678000199', linhas: [['Faltou 3 · IOGURTE NATURAL', 'R$ 6,30', 'bad'], ['Faltou 6 · QUEIJO MUSSARELA KG', 'R$ 228,00', 'bad'], ['Estragado 2 · REFRIGERANTE 2L', 'R$ 16,80', 'bad'], ['Preço acima · LEITE CX12', 'R$ 17,40', 'bad']], rotuloTotal: 'A cobrar', total: 'R$ 268,50', tipo: 'ruim', veredito: 'Com divergência' }) + '</div></section>' +
        '<div class="tres"><div><b>1</b><h3>Compare</h3><p>A nota que chegou contra o pedido que você fez. Preço trocado, item cortado e quantidade a menos aparecem antes do caminhão ir embora.</p></div><div><b>2</b><h3>Conte</h3><p>Um produto por vez, com o produto na mão. Não existe botão "veio certo": quem não contou não termina.</p></div><div><b>3</b><h3>Cobre</h3><p>O resultado já sai em reais, com o texto pronto para mandar no WhatsApp para o fornecedor.</p></div></div>');
    }
    const m = N.relatorioMes(S.recebimentos, mes, hoje, cfg().curtaDias), puxar = paraPuxar();
    const abertas = S.recebimentos.filter((r) => r.estado === 'aberto'), fechadas = S.recebimentos.filter((r) => r.estado === 'fechado').slice(0, 6);
    const pct = m.entregas ? Math.round(m.comDivergencia / m.entregas * 100) : 0;
    const linha = (r) => {
      const feitos = r.itens.filter((i) => i.contado != null).length, s = r.estado === 'fechado' ? resumoDe(r) : null;
      const tag = s ? (s.comDivergencia ? chip('problema · ' + brl(s.perdaEvitada), 'bad') : chip('tudo certo', 'ok')) : chip(feitos + ' de ' + r.itens.length + ' contados', 'warn');
      return '<a class="item" href="#/e/' + r.id + '"><div><div class="nome">' + esc(r.fornecedor) + '</div><div class="sub">' + (r.numero ? 'Nota ' + esc(r.numero) : 'Sem número') + ' · ' + r.itens.length + ' produtos' + (r.emissao ? ' · ' + dataBR(r.emissao) : '') + '</div></div>' + tag + '</a>';
    };
    pinta('<header class="topo"><h1>Entregas</h1><a class="novo-top" href="#/nova">+ Nova entrega</a></header>' +
      '<a class="btn hi grande so-mob" href="#/nova">' + ic('truck') + 'Chegou uma entrega</a><a class="btn sec so-mob" href="#/livre">Conferir sem nota</a>' +
      '<div class="kpis">' + kpi('Perda evitada em ' + nomeMes(mes), brl(m.perdaEvitada), 'o que foi cobrado ou não pago', 'escuro') + kpi('Entregas fechadas', m.entregas, 'neste mês') + kpi('Com problema', pct + '%', m.comDivergencia + ' de ' + m.entregas, pct > 50 ? 'alerta' : '') + kpi('Para puxar', puxar.length, 'vencidos ou perto de vencer', puxar.length ? 'alerta' : '') + '</div>' +
      '<div class="dash"><div>' +
      (abertas.length ? '<h2>Em andamento</h2><div class="card suave">' + abertas.map(linha).join('') + '</div>' : '') +
      '<h2>Últimas entregas</h2><div class="card suave">' + (fechadas.length ? fechadas.map(linha).join('') : '<p class="mudo" style="margin:8px">Nenhuma entrega terminada ainda.</p>') + '</div></div>' +
      '<div><h2>Quem mais errou</h2><div class="card suave">' + listaFornecedores(m.fornecedores) + '</div>' +
      '<h2>Vence logo</h2><div class="card suave">' + (puxar.length ? puxar.slice(0, 4).map((x) => '<a class="item" href="#/hoje"><div><div class="nome">' + esc(x.i.desc) + '</div><div class="sub">' + esc(x.r.fornecedor) + '</div></div>' + (x.dias < 0 ? chip('VENCIDO', 'bad') : chip(x.dias === 0 ? 'hoje' : x.dias === 1 ? 'amanhã' : x.dias + ' dias', x.dias <= 7 ? 'bad' : 'warn')) + '</a>').join('') : '<p class="mudo" style="margin:8px">Nada para puxar agora.</p>') + '</div>' +
      '<details class="sim"><summary>Abrir pelo código de barras da nota</summary><label for="chave">Os 44 números da nota</label><div class="linha"><input id="chave" inputmode="numeric" placeholder="44 números" autocomplete="off">' + botaoCamera('chave') + '</div><button class="btn" data-acao="abrir-chave" style="margin-top:12px">Abrir</button><a href="#" class="mudo" data-acao="chave-exemplo">Usar a chave do exemplo</a></details></div></div>');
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
    { k: 'chave', g: 'Antes do caminhão sair', t: 'Abrir a nota pela chave de acesso', d: 'No Início, abra "Abrir pelo código de barras da nota", use a chave do exemplo e toque em Abrir.', h: () => '#/' },
    { k: 'contar', g: 'Conferência', t: 'Contar um item e digitar a validade', d: 'Digite a quantidade do produto que aparece e, se tiver, abra "validade ou estragado".', h: lk('conferir') },
    { k: 'ligar', g: 'Conferência', t: 'Ligar um código de caixa ao produto', d: 'Em "Outro produto", abra o simulador e toque em "caixa de leite". Escolha o leite e informe 12 por caixa.', h: lk('conferir') },
    { k: 'naochegou', g: 'Conferência', t: 'Marcar "não chegou nada"', d: 'Na contagem, toque em "Não chegou".', h: lk('conferir') },
    { k: 'bloqueio', g: 'Conferência', t: 'Ver que não fecha com item pendente', d: 'Com produtos sem contar, a tela de resultado não deixa terminar. Não existe "veio certo".', h: lk('fechar') },
    { k: 'fechar', g: 'Conferência', t: 'Fechar a entrega', d: 'Conte tudo e feche. O app soma faltas, sobras, defeitos, preço acima e validade curta.', h: lk('fechar') },
    { k: 'comprovante', g: 'Divergência', t: 'Gerar comprovante com foto e assinatura', d: 'Tire ou escolha uma foto, escreva o nome do motorista, assine com o dedo (ou mouse) e gere.', h: lkd },
    { k: 'zap', g: 'Divergência', t: 'Enviar o comprovante pelo WhatsApp', d: 'No celular abre a folha de compartilhar. No computador abre o WhatsApp Web com o texto.', h: lkd },
    { k: 'reabrir', g: 'Divergência', t: 'Reabrir uma entrega fechada para corrigir', d: 'No resultado de uma entrega terminada, use "Reabrir para corrigir".', h: () => { const r = comDiv(); return r ? '#/e/' + r.id + '/fechar' : '#/dados'; } },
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
    const chv = N.lerNFe(x).chave; S.recebimentos = S.recebimentos.filter((r) => !(r.chave && r.chave === chv));
    const ex = criarEntrega(x, p, '').rec; ex.demo = true;
    const lista = [
      { forn: 'Laticínios Serra Azul', num: 8841, dias: 6, itens: [['IOGURTE MORANGO 170G', 'UN', 60, 2.15, 2.15, 60, 0, 5], ['LEITE UHT 1L', 'UN', 120, 4.39, 4.39, 114, 0, 90], ['QUEIJO PRATO FATIADO KG', 'KG', 12, 42.9, 42.9, 12, 1, 25], ['MANTEIGA 200G', 'UN', 24, 11.8, 11.8, 24, 0, 60], ['REQUEIJAO 200G', 'UN', 36, 5.9, 5.9, 36, 0, 40], ['CREME DE LEITE 200G', 'UN', 48, 3.2, 3.05, 48, 0, 120]] },
      { forn: 'Bebidas Rio Verde', num: 5520, dias: 4, itens: [['REFRIGERANTE COLA 2L', 'UN', 72, 7.6, 7.6, 72, 2, 150], ['REFRIGERANTE GUARANA 2L', 'UN', 48, 7.4, 7.4, 48, 0, 150], ['AGUA MINERAL 1,5L', 'UN', 120, 2.1, 2.1, 120, 0, 300], ['SUCO DE UVA 1L', 'UN', 36, 6.9, 6.9, 36, 0, 60]] },
      { forn: 'Distribuidora Pantanal', num: 3307, dias: 5, itens: [['ARROZ TIPO 1 5KG', 'UN', 40, 24.9, 23.5, 40, 0, 200], ['FEIJAO CARIOCA 1KG', 'UN', 60, 7.8, 7.8, 60, 0, 180], ['OLEO DE SOJA 900ML', 'UN', 48, 8.9, 8.9, 28, 0, 240], ['ACUCAR 5KG', 'UN', 20, 19.3, 19.3, 20, 0, 365], ['CAFE TORRADO 500G', 'UN', 30, 18.5, 18.5, 30, 0, 150]] },
      { forn: 'Laticínios Serra Azul', num: 8902, dias: 2, itens: [['IOGURTE MORANGO 170G', 'UN', 48, 2.15, 2.15, 42, 0, 3], ['LEITE UHT 1L', 'UN', 120, 4.39, 4.39, 120, 0, 90], ['QUEIJO PRATO FATIADO KG', 'KG', 8, 42.9, 42.9, 8, 0, 28], ['MANTEIGA 200G', 'UN', 24, 11.8, 11.8, 22, 0, 60]] },
      { forn: 'Hortifruti Central', num: 912, dias: 1, itens: [['BANANA PRATA KG', 'KG', 40, 5.2, 5.2, 40, 0, 4], ['TOMATE KG', 'KG', 30, 7.9, 7.9, 30, 0, 5], ['ALFACE UN', 'UN', 24, 3.5, 3.5, 24, 0, 4]] },
      { forn: 'Mercearia Bom Preço', num: 2210, dias: 0, estado: 'aberto', itens: [['MACARRAO ESPAGUETE 500G', 'UN', 60, 3.4, 3.4, 60, 0, 300], ['MOLHO DE TOMATE 340G', 'UN', 72, 2.2, 2.2, 70, 0, 250], ['FARINHA DE TRIGO 1KG', 'UN', 40, 4.6, 4.6, null], ['SAL REFINADO 1KG', 'UN', 30, 2.1, 2.1, null], ['MILHO VERDE LATA 170G', 'UN', 48, 3.0, 3.0, null]] },
    ].map(mkRec);
    S.recebimentos = S.recebimentos.filter((r) => r !== ex); S.recebimentos.unshift(ex, ...lista); lista.forEach((r) => { registraForn(r); aprende(r.itens, true); });
    const hoje = N.hojeISO();
    const pr = (d, f, o, v, r) => ({ demo: true, data: addDias(hoje, -d), fornecedor: f, o_que: o, valor: v, resolveu: r });
    S.problemas.unshift(pr(7, 'Distribuidora Pantanal', 'Óleo veio 20 unidades a menos e ninguém viu na hora', 178, 'Crédito na próxima nota'), pr(5, 'Laticínios Serra Azul', 'Iogurte chegou com 3 dias para vencer', 129, 'Trocaram, mas demorou 2 semanas'), pr(3, 'Bebidas Rio Verde', 'Caixa de refrigerante amassada, 2 garrafas quebradas', 15.2, 'Motorista assinou a divergência'), pr(1, 'Hortifruti Central', 'Preço de tomate acima do combinado', 24, 'Não resolveu'));
    S.config.papelMinItem = '1.2'; S.config.mensalidade = 99; S.puxados = {};
    salvar(); marca('demo'); return ex;
  }

  rotas.nova = function () {
    pinta(topo('Nova entrega', '#/') +
      '<label class="drop" for="arqs"><b>' + ic('truck') + 'Escolher os arquivos</b><span>A nota (XML) e o pedido (PDF, texto ou planilha). Pode escolher os dois juntos, ou arrastar para cá.</span><input id="arqs" type="file" multiple accept=".xml,.pdf,.txt,.csv,text/*,application/pdf,application/xml" data-acao="arquivos"></label>' +
      '<div id="erro"></div>' +
      '<div class="ou"><span>ou</span></div>' +
      '<a class="btn sec" href="#/livre">Conferir sem nota, lendo produto por produto</a>' +
      '<details class="sim"><summary>Colar o texto da nota ou do pedido</summary><label for="xml">Texto do XML da nota</label><textarea id="xml"></textarea><label for="ped">Pedido (uma linha por produto: código;produto;quantidade;preço)</label><textarea id="ped"></textarea><label for="forn">Nome do fornecedor (se não tiver a nota)</label><input id="forn"><button class="btn hi" style="margin-top:12px" data-acao="criar">Criar e comparar ›</button></details>' +
      '<button class="btn sec" data-acao="exemplo">' + ic('play') + 'Usar um exemplo pronto</button>' +
      '<p class="mudo">Arquivos de exemplo para testar: <a href="/static/conf/exemplo-nfe.xml" download>nota (XML)</a> · <a href="/static/conf/exemplo-espelho.pdf" download>pedido (PDF)</a>.</p>');
  };

  const PASSO_TXT = ['Pedido e nota', 'Contar', 'Resultado'];
  const PASSO_LIVRE = ['Fornecedor', 'Ler produtos', 'Resultado'];
  const passoBar = (n, livre) => '<div class="passos">' + (livre ? PASSO_LIVRE : PASSO_TXT).map((t, i) => '<span class="' + (i + 1 === n ? 'on' : i + 1 < n ? 'feito' : '') + '"><i>' + (i + 1 < n ? '✓' : i + 1) + '</i>' + t + '</span>').join('') + '</div>';

  rotas.entrega = function (id, aba) {
    const rec = achar(id);
    if (!rec) return pinta(topo('Entrega', '#/') + '<div class="aviso bad">Não achei essa entrega neste aparelho.</div>');
    const n = aba === 'comparar' ? 1 : aba === 'conferir' ? 2 : 3;
    const cab = topo(rec.fornecedor, '#/') + (rec.numero ? '<div class="mudo" style="margin:-8px 0 8px">Nota ' + esc(rec.numero) + (rec.emissao ? ' · ' + dataBR(rec.emissao) : '') + '</div>' : '') + passoBar(n, rec.livre);
    if (aba === 'comparar') return rotas.comparar(rec, cab);
    if (aba === 'conferir') return rotas.conferir(rec, cab);
    if (aba === 'fechar') return rotas.fechar(rec, cab);
    if (aba === 'divergencia') return rotas.divergencia(rec, cab);
    location.hash = '#/e/' + id + (rec.estado === 'fechado' ? '/fechar' : (rec.livre || rec.itens.some((i) => i.contado != null) ? '/conferir' : '/comparar'));
  };

  const TXT_DIV = {
    preco: (d) => ['Preço diferente: ' + d.desc, 'Pedido ' + brl(d.de) + ', nota ' + brl(d.para)],
    'qtd-menos': (d) => ['Veio menos na nota: ' + d.desc, 'Pedido ' + qtdTxt(d.pedido) + ', nota ' + qtdTxt(d.nota)],
    'qtd-mais': (d) => ['Veio mais na nota: ' + d.desc, 'Pedido ' + qtdTxt(d.pedido) + ', nota ' + qtdTxt(d.nota)],
    cortado: (d) => ['Cortaram da nota: ' + d.desc, 'Estava no pedido e não veio na nota'],
    extra: (d) => ['Ninguém pediu: ' + d.desc, qtdTxt(d.nota) + ' na nota'],
  };

  rotas.comparar = function (rec, cab) {
    const tem = rec.itens.some((i) => i.ped) || rec.soPedido.length || rec.itens.some((i) => i.extra);
    const divs = divergenciasPedido(rec);
    if (divs.length) marca('comparar');
    const risco = N.riscoPedido(divs), extras = rec.itens.filter((i) => i.extra);
    let corpo;
    if (rec.semNota || !tem) corpo = '<div class="card"><b>Sem pedido para comparar.</b><p class="mudo" style="margin:6px 0 0">Tudo bem. Conte os produtos e veja o resultado no fim.</p></div>';
    else if (divs.length) corpo = '<div class="aviso bad"><b>A nota não bate com o pedido.</b><br>Fale com o motorista <b>antes</b> dele ir embora. Pode custar ' + brl(risco) + '.</div><div class="card suave">' + divs.map((d) => { const t = TXT_DIV[d.tipo](d); return '<div class="dif"><div><b>' + esc(t[0]) + '</b><div class="mudo">' + esc(t[1]) + '</div></div></div>'; }).join('') + '</div>';
    else corpo = '<div class="aviso ok"><b>Pedido e nota batem.</b></div>';
    if (extras.length && rec.soPedido.length) {
      corpo += '<details class="sim"><summary>Algum produto veio com outro nome?</summary><p class="mudo">Ligue uma vez e o app lembra nas próximas notas.</p>' +
        extras.map((i) => '<label>' + esc(i.desc) + ' (na nota) é o mesmo que:</label><select data-acao="casar" data-item="' + i.id + '"><option value="">Nenhum, ninguém pediu</option>' + rec.soPedido.map((p, k) => '<option value="' + k + '">' + esc(p.desc) + ' (no pedido)</option>').join('') + '</select>').join('') + '</details>';
    }
    pinta(cab + corpo + '<a class="btn hi grande" href="#/e/' + rec.id + '/conferir">Começar a contar ›</a>');
  };

  function statusItem(i) {
    if (i.contado == null) return chip('falta contar', 'pend');
    const d = i.contado - i.qtd;
    if (d === 0 && !i.avaria) return chip('bateu', 'ok');
    if (d < 0) return chip('faltou ' + qtdTxt(-d), 'bad');
    if (d > 0) return chip('sobrou ' + qtdTxt(d), 'warn');
    return chip(i.avaria + ' com defeito', 'bad');
  }

  rotas.conferir = function (rec, cab) {
    if (rec.livre && rec.estado === 'aberto') return rotas.livre(rec, cab);
    if (rec.estado === 'fechado') return pinta(cab + '<div class="aviso ok">Esta entrega já foi terminada.</div><a class="btn hi grande" href="#/e/' + rec.id + '/fechar">Ver resultado ›</a>');
    const total = rec.itens.length, feitos = rec.itens.filter((i) => i.contado != null).length, pend = rec.itens.filter((i) => i.contado == null);
    if (!UI.modoLista && !UI.desconhecido && UI.itemId == null) {
      if (!pend.length) return irPara('#/e/' + rec.id + '/fechar');
      let livre = pend.filter((i) => !(UI.pulou || []).includes(i.id)); if (!livre.length) { UI.pulou = []; livre = pend; }
      UI.itemId = livre[0].id; UI.mult = 1;
    }
    const prog = '<div class="mudo"><b>' + feitos + ' de ' + total + '</b> contados <span id="tempo"></span></div><div class="barra"><i style="width:' + Math.round(feitos / total * 100) + '%"></i></div>';
    const atual = UI.itemId != null ? rec.itens.find((i) => i.id === UI.itemId) : null;
    let corpo;
    if (UI.desconhecido) {
      corpo = '<div class="card"><b>Código novo: ' + esc(UI.desconhecido) + '</b><p class="mudo">Que produto é esse? O app lembra da próxima vez.</p><label>Produto</label><select id="lig-item">' + rec.itens.map((i) => '<option value="' + i.id + '">' + esc(i.desc) + '</option>').join('') + '</select><label>Quantas unidades vêm nessa embalagem? (1 se for uma só)</label><input id="lig-mult" type="number" inputmode="numeric" min="1" value="1"><button class="btn hi" style="margin-top:12px" data-acao="ligar">Ligar e contar ›</button><button class="btn sec" data-acao="cancelar-lig">Cancelar</button></div>';
    } else if (atual) {
      const m = UI.mult || 1, un = m > 1 ? 'caixas (cada uma com ' + m + ')' : atual.un === 'KG' ? 'kg' : 'unidades';
      corpo = '<div class="card"><div class="produto">' + esc(atual.desc) + '</div>' +
        '<label for="q" style="margin-top:6px">Quantas ' + un + ' chegaram?</label><div class="step"><button type="button" class="btn sec" data-acao="menos" aria-label="menos">−</button><input id="q" class="gigante" type="number" inputmode="decimal" step="any" min="0" value="' + (UI.qTmp != null ? UI.qTmp : atual.contado != null ? atual.contado / m : '') + '" placeholder="0"><button type="button" class="btn sec" data-acao="mais" aria-label="mais">+</button></div>' +
        '<details class="extra"' + (atual.validade || atual.avaria || atual.porCaixa || atual.foto ? ' open' : '') + '><summary>Tem validade ou produto estragado?</summary><label for="val">Validade (a mais curta)</label><input id="val" type="date" value="' + esc(atual.validade) + '"><label for="av">Quantos estragados ou quebrados?</label><input id="av" type="number" inputmode="numeric" min="0" value="' + (atual.avaria || 0) + '"><label for="cx">Contou em caixas? Quantas unidades tem cada caixa (deixe vazio se contou unidades)</label><input id="cx" type="number" inputmode="numeric" min="1" value="' + (atual.porCaixa || '') + '" placeholder="ex.: 12"><label>Foto do estrago ou do problema (opcional)</label>' + (atual.foto ? '<img class="prev" src="' + atual.foto + '" alt="foto"><button type="button" class="btn sec pq" data-acao="foto-del">Tirar foto</button>' : '<input type="file" accept="image/*" capture="environment" data-acao="foto-item">') + '</details></div>' +
        '<button class="btn ok grande" data-acao="salvar-item" data-mult="' + m + '">Próximo ›</button>' +
        '<div class="links"><a href="#" data-acao="nao-chegou">Não chegou</a><a href="#" data-acao="pular">Pular</a><a href="#" data-acao="lista">Outro produto</a></div>';
    } else {
      corpo = '<h3 style="margin-top:0">Escolher outro produto</h3><div class="card"><label for="cod" style="margin-top:0">Leia o código de barras do produto ou digite</label><div class="linha"><input id="cod" inputmode="numeric" placeholder="código do produto" autocomplete="off">' + botaoCamera('cod') + '</div><button class="btn" style="margin-top:12px" data-acao="buscar">Buscar</button></div>' +
        (rec.demo ? '<details class="sim"><summary>Simular leitor de código de barras</summary><p class="mudo">No computador não há câmera. Toque num código para "ler" o produto.</p><div class="chips">' + rec.itens.filter((i) => i.contado == null && i.ean).map((i) => '<button type="button" class="chip bt" data-acao="sim" data-cod="' + esc(i.ean) + '">' + esc(i.ean.slice(-6)) + ' · ' + esc(i.desc.slice(0, 18)) + '</button>').join('') + '<button type="button" class="chip bt" data-acao="sim" data-cod="9990000000001">caixa de leite (código novo)</button></div></details>' : '') +
        '<div class="card suave">' + rec.itens.map((i) => '<a class="item" href="#" data-acao="abrir-item" data-item="' + i.id + '"><div><div class="nome">' + esc(i.desc) + '</div></div>' + statusItem(i) + '</a>').join('') + '</div>' +
        '<button class="btn sec" data-acao="sair-lista">‹ Voltar a contar</button>';
    }
    const lateral = (UI.modoLista || UI.desconhecido) ? '' : '<aside class="lateral"><h3>Produtos desta nota</h3>' + rec.itens.map((i) => '<a class="lat' + (atual && atual.id === i.id ? ' on' : '') + '" href="#" data-acao="abrir-item" data-item="' + i.id + '"><span>' + esc(i.desc) + '</span>' + statusItem(i) + '</a>').join('') + '</aside>';
    pinta(cab + prog + '<div class="duas"><div>' + corpo + '</div>' + lateral + '</div>', { depois: () => {
      const ini = $('#tempo');
      if (ini && rec.iniciadoEm) { const f = () => { ini.textContent = '· ' + Math.floor((Date.now() - rec.iniciadoEm) / 60000) + ' min'; }; f(); timer = setInterval(f, 15000); }
      const c = $('#q') || $('#cod'); if (c) setTimeout(() => c.focus(), 50);
    } });
  };

  rotas.fechar = function (rec, cab) {
    const s = resumoDe(rec);
    if (!s.podeFechar && rec.estado === 'aberto') marca('bloqueio');
    if (!s.podeFechar) {
      return pinta(cab + '<div class="aviso"><b>Faltam ' + s.pendentes.length + ' produto(s) para contar.</b> Só dá para terminar depois de contar todos.</div><a class="btn hi grande" href="#/e/' + rec.id + '/conferir">Continuar contando ›</a>');
    }
    const L = [];
    if (rec.livre) rec.itens.forEach((i) => L.push(['Contado ' + qtdTxt(i.contado) + ' · ' + i.desc, '', '']));
    s.faltas.forEach((f) => L.push(['Faltou ' + qtdTxt(f.qtd) + ' · ' + f.it.desc, brl(f.valor), 'bad']));
    s.avarias.forEach((f) => L.push(['Estragado ' + f.qtd + ' · ' + f.it.desc, f.valor ? brl(f.valor) : '', 'bad']));
    s.precos.forEach((f) => L.push(['Preço acima · ' + f.it.desc, brl(f.valor), 'bad']));
    s.pd.forEach((d) => L.push([N.textoPedidoDiv(d), d.valor ? brl(d.valor) : '', 'bad']));
    s.condicoes.forEach((c) => L.push([c, '', 'warn'])); s.condInfo.forEach((c) => L.push([c, '', '']));
    s.sobras.forEach((f) => L.push(['Sobrou ' + qtdTxt(f.qtd) + ' · ' + f.it.desc, '', 'warn']));
    s.validades.forEach((v) => L.push([(v.classe === 'vencido' ? 'VENCIDO' : v.dias === 0 ? 'Vence hoje' : v.dias === 1 ? 'Vence amanhã' : 'Vence em ' + v.dias + ' dias') + ' · ' + v.it.desc, '', v.classe === 'vencido' ? 'bad' : 'warn']));
    const tk = ticket({ forn: rec.fornecedor, sub: (rec.numero ? 'Nota ' + rec.numero : 'Sem número') + (rec.emissao ? ' · ' + dataBR(rec.emissao) : ''), chave: rec.chave || rec.numero || rec.id, linhas: L, rotuloTotal: rec.livre ? 'Estragados' : s.comDivergencia ? 'A cobrar do fornecedor' : 'Diferença', total: rec.livre ? s.avarias.reduce((t, x) => t + x.qtd, 0) + ' un' : brl(s.perdaEvitada), tipo: (s.comDivergencia || s.validades.length || s.condicoes.length) ? 'ruim' : 'bom', veredito: s.comDivergencia ? (rec.livre ? 'Com alerta' : 'Com divergência') : s.validades.length ? 'Atenção: validade' : s.condicoes.length ? 'Atenção: condições' : 'Conferido' });
    let ac;
    if (rec.estado === 'aberto') ac = '<h3 style="margin-top:0">Tudo contado</h3><p class="mudo">Confira o ticket ao lado. Se estiver certo, termine a entrega.</p>' + (() => { const cd = rec.cond || {}, ck = (k, t) => '<label class="chk"><input type="checkbox" data-acao="cond-chk" data-k="' + k + '"' + (cd[k] ? ' checked' : '') + '>' + t + '</label>'; return '<details class="extra"' + (cd.emb || cd.lacre || cd.limpo || cd.temp || cd.obs ? ' open' : '') + '><summary>Condições da entrega (opcional)</summary>' + ck('emb', 'Embalagem amassada ou aberta') + ck('lacre', 'Lacre rompido') + ck('limpo', 'Caminhão sujo ou sem refrigeração') + '<label for="temp">Temperatura do refrigerado (°C)</label><input id="temp" type="number" inputmode="decimal" step="any" value="' + esc(cd.temp == null ? '' : cd.temp) + '" data-acao="cond-temp"><label for="cobs">Observação</label><input id="cobs" value="' + esc(cd.obs || '') + '" data-acao="cond-obs" autocomplete="off"></details>'; })() + '<button class="btn ' + (s.comDivergencia ? 'ruim' : 'ok') + ' grande" data-acao="fechar-entrega">Terminar entrega</button><a class="btn sec" href="#/e/' + rec.id + '/conferir">Corrigir uma contagem</a>' + ((rec.livre || rec.semNota) ? '<label class="btn sec arq">Comparar com a nota (XML)<input type="file" accept=".xml,text/xml" data-acao="anexar" hidden></label>' : '');
    else ac = '<h3 style="margin-top:0">Entrega terminada</h3>' + ((s.comDivergencia || s.validades.length || s.condicoes.length) ? '<button class="btn ok grande" data-acao="zap-rapido">' + ic('check') + 'Enviar aviso pelo WhatsApp</button><a class="btn sec" href="#/e/' + rec.id + '/divergencia">Adicionar foto e assinatura do motorista</a>' : '<p class="mudo">Nada a cobrar nesta entrega.</p>') +
      '<a class="btn ' + (s.comDivergencia ? 'sec' : 'hi grande') + '" href="#/">Voltar ao início</a><div class="links"><a href="#" data-acao="reabrir">Reabrir para corrigir</a><a href="#" data-acao="apagar-entrega">Apagar</a></div>';
    pinta(cab + '<div class="duas inv"><div class="tkw">' + tk + '</div><aside class="acoes card">' + ac + '</aside></div>');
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
  rotas.mes = function (mes) {
    marca('mes');
    mes = mes || N.hojeISO().slice(0, 7);
    const base = N.hojeISO(), m = N.relatorioMes(S.recebimentos, mes, base, cfg().curtaDias);
    const recs = S.recebimentos.filter((r) => r.estado === 'fechado' && (r.fechadoEmISO || '').slice(0, 7) === mes);
    let vf = 0, va = 0, vp = 0; const dia = {};
    recs.forEach((r) => { const s = resumoDe(r); vf += s.valorFaltas; va += s.valorAvarias; vp += s.valorPrecos; dia[r.fechadoEmISO] = (dia[r.fechadoEmISO] || 0) + s.perdaEvitada; });
    const tot = vf + va + vp, dias = Object.keys(dia).sort(), maxd = Math.max(1, ...dias.map((d) => dia[d]));
    const mens = Number(cfg().mensalidade) || 0, mult = mens ? m.perdaEvitada / mens : 0, papel = Number(cfg().papelMinItem), lento = papel && m.minPorItem != null ? Math.round((m.minPorItem / papel - 1) * 100) : null;
    const avulsos = S.problemas.filter((p) => (p.data || '').slice(0, 7) === mes).reduce((s, p) => s + (Number(p.valor) || 0), 0);
    const pct = m.entregas ? Math.round(m.comDivergencia / m.entregas * 100) : 0;
    const seg = (v, cl) => (tot ? '<i class="' + cl + '" style="width:' + (v / tot * 100) + '%"></i>' : '');
    const leg = (cl, t, v) => '<div><span class="pt ' + cl + '"></span>' + t + '<b>' + brl(v) + '</b></div>';
    pinta(topo('Relatório do mês') + '<div class="filtro"><label for="mes">Mês</label><input id="mes" type="month" value="' + mes + '" data-acao="mudar-mes"></div>' +
      '<div class="kpis">' + kpi('Perda evitada', brl(m.perdaEvitada), mens ? (Math.round(mult * 10) / 10).toString().replace('.', ',') + ' vez(es) a mensalidade de ' + brl(mens) : '', 'escuro') + kpi('Entregas fechadas', m.entregas, 'no mês') + kpi('Com problema', pct + '%', m.comDivergencia + ' de ' + m.entregas, pct > 50 ? 'alerta' : '') + kpi('Tempo por item', m.minPorItem == null ? '—' : String(m.minPorItem).replace('.', ',') + ' min', lento == null ? 'informe o tempo do papel abaixo' : lento > 20 ? lento + '% mais lento que o papel' : lento <= 0 ? 'mais rápido que o papel' : lento + '% mais lento que o papel', lento != null && lento > 20 ? 'alerta' : '') + '</div>' +
      '<div class="grid2"><section class="painel"><h3>De onde vem a perda</h3>' + (tot ? '<div class="pilha">' + seg(vf, 'bad') + seg(va, 'warn') + seg(vp, 'ink') + '</div><div class="leg">' + leg('bad', 'Faltou na entrega', vf) + leg('warn', 'Chegou estragado', va) + leg('ink', 'Preço acima do pedido', vp) + '</div>' : '<p class="mudo">Sem perdas neste mês.</p>') + '</section>' +
      '<section class="painel"><h3>Perda por dia</h3>' + (dias.length ? '<div class="colunas">' + dias.map((d) => '<div><span class="val">' + (dia[d] ? Math.round(dia[d]) : '') + '</span><i style="height:' + Math.max(dia[d] ? 6 : 2, dia[d] / maxd * 100) + '%"></i><em>' + d.slice(8) + '</em></div>').join('') + '</div>' : '<p class="mudo">Nenhuma entrega fechada neste mês.</p>') + '</section></div>' +
      '<div class="grid2"><section class="painel"><h3>Fornecedores que mais erram</h3>' + listaFornecedores(m.fornecedores) + '</section>' +
      '<section class="painel"><h3>O app se paga?</h3><p class="mudo">Metas do plano de teste. Mude os valores para simular.</p><label for="mens">Mensalidade (R$)</label><input id="mens" type="number" inputmode="decimal" value="' + mens + '" data-acao="cfg-mens">' +
      (mens ? '<p style="margin:10px 0 0">A perda evitada é <b>' + (Math.round(mult * 10) / 10).toString().replace('.', ',') + ' vez(es)</b> a mensalidade. ' + (mult >= 3 ? chip('acima do mínimo de 3x', 'ok') : chip('abaixo de 3x', 'bad')) + '</p>' : '') +
      '<label for="papel">Minutos por item no papel</label><input id="papel" type="number" inputmode="decimal" step="any" placeholder="ex.: 1,2" value="' + esc(cfg().papelMinItem) + '" data-acao="cfg-papel">' +
      (lento == null ? '' : '<p style="margin:10px 0 0">' + (lento > 20 ? chip(lento + '% mais lento: passou do limite de 20%', 'bad') : chip(lento <= 0 ? 'mais rápido que o papel' : lento + '% mais lento: dentro do limite', 'ok')) + '</p>') +
      (avulsos ? '<p class="mudo" style="margin:12px 0 0">Problemas anotados no caderno neste mês: <b>' + brl(avulsos) + '</b></p>' : '') + '</section></div>' +
      relExtra(recs, mes) + '<div class="linha sem-imp" style="margin-top:6px;max-width:520px"><button class="btn sec" data-acao="csv-mes" data-mes="' + mes + '">Baixar planilha (CSV)</button><button class="btn sec" data-acao="imprimir">Imprimir</button></div>');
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
    pinta(topo('Mais') + '<div class="card suave"><a class="item" href="#/cobrancas"><div class="nome">Cobranças</div><em class="seta">›</em></a><a class="item" href="#/fornecedores"><div class="nome">Fornecedores</div><em class="seta">›</em></a><a class="item" href="#/produtos"><div class="nome">Produtos</div><em class="seta">›</em></a><a class="item" href="#/caderno"><div class="nome">Caderno de problemas</div><em class="seta">›</em></a><a class="item" href="#/plano-teste"><div class="nome">Plano de teste de 90 dias</div><em class="seta">›</em></a><a class="item" href="#/teste"><div class="nome">Guia de teste (todas as funções)</div><em class="seta">›</em></a><a class="item" href="/plano" target="_blank"><div class="nome">Plano de teste e fichas para imprimir</div><em class="seta">›</em></a><a class="item" href="/mercado"><div class="nome">Inteligência do mercado</div><em class="seta">›</em></a></div><h2>Minha loja</h2><div class="card suave"><label for="cl" style="margin-top:0">Nome da loja</label><input id="cl" value="' + esc(cfg().loja) + '" data-acao="cfg-loja" autocomplete="off"><label for="cc">Quem confere (aparece no aviso)</label><input id="cc" value="' + esc(cfg().conferente) + '" data-acao="cfg-conf" autocomplete="off"></div><h2>Dados e cópia de segurança</h2>' +
      '<div class="aviso"><b>Tudo fica só neste aparelho.</b> Não há servidor nem banco de dados. Se limpar os dados do navegador ou trocar de celular, perde tudo. Baixe a cópia de segurança com frequência.</div>' +
      '<button class="btn" data-acao="exportar">Baixar cópia de segurança</button>' +
      '<label for="imp">Restaurar uma cópia</label><input id="imp" type="file" accept="application/json,.json" data-acao="importar">' +
      '<h2>Testar sem dados reais</h2><p class="mudo">Tudo aqui é inventado. Enche o relatório e a lista de validade para você ver.</p><button class="btn hi" data-acao="demo">' + ic('play') + 'Carregar demonstração completa</button><button class="btn sec" data-acao="tirar-demo">Remover só a demonstração</button><button class="btn sec" data-acao="exemplo">Criar só uma entrega de exemplo</button><p class="mudo"><a href="/static/conf/exemplo-nfe.xml" download>exemplo-nfe.xml</a> · <a href="/static/conf/exemplo-pedido.txt" download>exemplo-pedido.txt</a> (para testar Nova entrega) · <a href="#/teste">Guia de teste</a></p>' +
      '<h2>Apagar tudo</h2><button class="btn ruim" data-acao="apagar">Apagar todos os dados deste aparelho</button>' +
      '<p class="mudo">' + S.recebimentos.length + ' entrega(s), ' + S.problemas.length + ' problema(s) anotado(s). <a href="/plano" target="_blank">Plano de teste e fichas</a> · <a href="/mercado">Inteligência do mercado</a></p>');
  };

  // ---------- cadastros (fornecedores e produtos) ----------
  const fornKey = (cnpj, nome) => cnpj || N.normalizar(nome) || 'sem-nome';
  function registraForn(rec) {
    const k = fornKey(rec.cnpj, rec.fornecedor); rec.fornId = k;
    const f = S.fornecedores[k] = S.fornecedores[k] || { id: k, nome: rec.fornecedor, cnpj: rec.cnpj || '', whats: '', obs: '' };
    if (!f.cnpj && rec.cnpj) f.cnpj = rec.cnpj;
    return f;
  }
  const sincForn = () => S.recebimentos.forEach((r) => registraForn(r));
  function aprende(itens, fonte) {
    itens.forEach((i) => {
      if (!i.ean) return;
      const p = S.produtos[i.ean] = S.produtos[i.ean] || { ean: i.ean, cod: i.cod || '', nome: i.desc, un: i.un || 'UN', preco: 0, vezes: 0, ultima: '' };
      if (!p.nome) p.nome = i.desc;
      if (i.preco) p.preco = i.preco;
      if (i.validade) p.ultima = i.validade;
      if (fonte) p.vezes++;
    });
  }
  const zapNumero = (rec) => { const f = S.fornecedores[rec.fornId || fornKey(rec.cnpj, rec.fornecedor)]; const n = ((f && f.whats) || '').replace(/\D/g, ''); return n ? (n.length <= 11 ? '55' + n : n) : ''; };

  // ---------- leitura de arquivos (XML, PDF de texto, texto, CSV) ----------
  function carregaPDFJS() {
    if (window.pdfjsLib) return Promise.resolve();
    return new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = '/static/conf/pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = '/static/conf/pdf.worker.min.js'; ok(); };
      s.onerror = () => no(new Error('Não consegui abrir o leitor de PDF. Tente de novo com internet, ou cole o texto do pedido.'));
      document.head.appendChild(s);
    });
  }
  async function lerPDF(arq) {
    await carregaPDFJS();
    const pdf = await window.pdfjsLib.getDocument({ data: await arq.arrayBuffer() }).promise, linhas = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const tc = await (await pdf.getPage(p)).getTextContent(), rows = {};
      tc.items.forEach((it) => { if (!it.str.trim()) return; const y = Math.round(it.transform[5] / 3); (rows[y] = rows[y] || []).push(it); });
      Object.keys(rows).map(Number).sort((a, b) => b - a).forEach((y) => linhas.push(rows[y].sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str.trim()).join('\t')));
    }
    const txt = linhas.join('\n');
    if (!txt.trim()) throw new Error('Este PDF parece ser uma foto (sem texto). Peça o pedido em PDF de texto, ou cole o texto.');
    return txt;
  }
  async function processaArquivos(lista) {
    let xml = '', ped = '', base = '';
    for (const f of Array.from(lista)) {
      const nome = f.name.toLowerCase(); base = base || f.name.replace(/\.[^.]+$/, '');
      if (nome.endsWith('.pdf')) { let tp; try { tp = await lerPDF(f); } catch (e) { throw new Error(/sem texto|foto/i.test(e.message) ? e.message : 'Esse PDF está com defeito ou não abre. Baixe de novo ou use o XML/CSV.'); } ped += (ped ? '\n' : '') + tp; }
      else { const t = await lerArquivoTexto(f); if (/<\s*(nfeProc|NFe|infNFe)/i.test(t.slice(0, 4000))) xml = t; else ped += (ped ? '\n' : '') + t; }
    }
    return criarEntrega(xml, ped, base);
  }

  // ---------- conferir sem nota ----------
  rotas.livreInicio = function () {
    sincForn();
    pinta(topo('Conferir sem nota', '#/') + '<p class="mudo">Você vai lendo ou digitando os produtos que chegam, um por um. O app lembra o nome de cada código para a próxima vez.</p>' +
      '<label for="lf" style="margin-top:0">De qual fornecedor?</label><input id="lf" list="lforn" placeholder="Nome do fornecedor" autocomplete="off"><datalist id="lforn">' + Object.values(S.fornecedores).map((f) => '<option value="' + esc(f.nome) + '">').join('') + '</datalist>' +
      '<button class="btn hi grande" data-acao="livre-iniciar" style="margin-top:16px">Começar a ler produtos ›</button>');
  };
  rotas.livre = function (rec, cab) {
    const cur = UI.livre;
    const feitos = rec.itens.filter((i) => i.contado != null);
    let corpo;
    if (cur) {
      const it = cur.id ? rec.itens.find((i) => i.id === cur.id) : null, nome = it ? it.desc : cur.nome;
      corpo = '<div class="card">' + (cur.ean ? '<div class="mudo">Código ' + esc(cur.ean) + '</div>' : '') +
        (nome ? '<div class="produto">' + esc(nome) + '</div>' : '<label for="ln" style="margin-top:0">Nome do produto (só desta primeira vez)</label><input id="ln" placeholder="Ex.: Iogurte natural 170g" autocomplete="off">') +
        '<label for="q">Quantas chegaram?</label><div class="step"><button type="button" class="btn sec" data-acao="menos" aria-label="menos">−</button><input id="q" class="gigante" type="number" inputmode="decimal" step="any" min="0" value="' + (it ? it.contado : '') + '" placeholder="0"><button type="button" class="btn sec" data-acao="mais" aria-label="mais">+</button></div>' +
        '<details class="extra"' + (it && (it.validade || it.avaria) ? ' open' : '') + '><summary>Tem validade ou produto estragado?</summary><label for="val">Validade (a mais curta)</label><input id="val" type="date" value="' + esc(it ? it.validade : (cur.ean && S.produtos[cur.ean] ? '' : '')) + '"><label for="av">Quantos estragados ou quebrados?</label><input id="av" type="number" inputmode="numeric" min="0" value="' + (it ? it.avaria || 0 : 0) + '"></details></div>' +
        '<button class="btn ok grande" data-acao="livre-salvar">Salvar e próximo ›</button><div class="links"><a href="#" data-acao="livre-cancelar">Cancelar</a>' + (it ? '<a href="#" data-acao="livre-del">Tirar da lista</a>' : '') + '</div>';
    } else {
      corpo = '<div class="card"><label for="cod" style="margin-top:0">Leia o código de barras do produto (ou digite)</label><div class="linha"><input id="cod" inputmode="numeric" placeholder="código do produto" autocomplete="off">' + botaoCamera('cod') + '</div><button class="btn hi" style="margin-top:12px" data-acao="livre-buscar">Adicionar produto ›</button><a href="#" class="mudo" data-acao="livre-semcodigo">Produto sem código? Digitar o nome</a></div>' +
        (rec.demo ? '' : '') +
        '<h3>Já conferidos (' + feitos.length + ')</h3>' + (feitos.length ? '<div class="card suave">' + feitos.map((i) => '<a class="item" href="#" data-acao="livre-editar" data-item="' + i.id + '"><div><div class="nome">' + esc(i.desc) + '</div><div class="sub">' + qtdTxt(i.contado) + (i.un === 'KG' ? ' kg' : ' un') + (i.validade ? ' · vence ' + dataBR(i.validade) : '') + (i.avaria ? ' · ' + i.avaria + ' estragado(s)' : '') + '</div></div><em class="seta">›</em></a>').join('') + '</div><a class="btn ok grande" href="#/e/' + rec.id + '/fechar">Terminar e ver resultado ›</a>' : '<p class="mudo">Nenhum produto ainda. Leia o primeiro código acima.</p>');
    }
    pinta(cab + corpo, { depois: () => { const c = $('#ln') || $('#q') || $('#cod'); if (c) setTimeout(() => c.focus(), 50); } });
  };
  function anexarNota(rec, xml) {
    const nf = N.lerNFe(xml), livres = rec.itens.slice();
    const asPed = livres.map((i, k) => ({ cod: i.ean || i.cod || '', desc: i.desc, qtd: i.contado || 0, preco: 0, _k: k }));
    const c = N.casar(asPed, nf.itens, S.casam[nf.cnpj] || {});
    const itens = nf.itens.map((n, k) => { const par = c.pares.find((p) => p.nota === n), l = par ? livres[par.ped._k] : null;
      return { id: k + 1, cod: n.cod, ean: n.ean, desc: n.desc, un: n.un, qtd: n.qtd, preco: n.preco, ped: null, extra: false, contado: l ? l.contado : 0, avaria: l ? l.avaria : 0, validade: l ? l.validade : (n.validadeNota || ''), obs: '' }; });
    c.soPedido.forEach((p) => { const l = livres[p._k]; itens.push({ id: itens.length + 1, cod: '', ean: l.ean, desc: l.desc, un: l.un, qtd: 0, preco: 0, ped: null, extra: true, contado: l.contado, avaria: l.avaria, validade: l.validade, obs: '' }); });
    Object.assign(rec, { itens, semNota: false, livre: false, cnpj: nf.cnpj, numero: nf.numero, chave: nf.chave, emissao: nf.emissao });
    if (nf.fornecedor) rec.fornecedor = nf.fornecedor;
    registraForn(rec); aprende(itens, true); salvar();
  }

  // ---------- histórico ----------
  const mesAnterior = () => { const [a, m] = N.hojeISO().slice(0, 7).split('-').map(Number), d = new Date(a, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  function dataRec(r) { return r.fechadoEmISO || r.emissao || new Date(r.criadoEm).toISOString().slice(0, 10); }
  function listaHist() {
    const h = UI.h = UI.h || { q: '', forn: '', st: '', per: 'tudo' }, q = N.normalizar(h.q), atual = N.hojeISO().slice(0, 7);
    const arr = S.recebimentos.filter((r) => {
      if (h.forn && fornKey(r.cnpj, r.fornecedor) !== h.forn) return false;
      const mes = dataRec(r).slice(0, 7); if (h.per === 'mes' && mes !== atual) return false; if (h.per === 'ant' && mes !== mesAnterior()) return false;
      const s = r.estado === 'fechado' ? resumoDe(r) : null;
      if (h.st === 'aberto' && r.estado !== 'aberto') return false; if (h.st === 'problema' && !(s && s.comDivergencia)) return false; if (h.st === 'ok' && !(s && !s.comDivergencia)) return false;
      if (q && !N.normalizar([r.fornecedor, r.numero, r.itens.map((i) => i.desc).join(' ')].join(' ')).includes(q)) return false;
      return true;
    }).sort((a, b) => dataRec(b).localeCompare(dataRec(a)) || b.criadoEm - a.criadoEm);
    const tot = arr.reduce((t, r) => t + (r.estado === 'fechado' ? resumoDe(r).perdaEvitada : 0), 0);
    return '<p class="mudo">' + arr.length + ' entrega(s) · perda evitada ' + brl(tot) + '</p>' + (arr.length ? '<div class="card suave">' + arr.map((r) => {
      const s = r.estado === 'fechado' ? resumoDe(r) : null, feitos = r.itens.filter((i) => i.contado != null).length;
      return '<a class="item" href="#/e/' + r.id + '"><div><div class="nome">' + esc(r.fornecedor) + '</div><div class="sub">' + dataBR(dataRec(r)) + ' · ' + (r.numero ? 'Nota ' + esc(r.numero) + ' · ' : '') + r.itens.length + ' produtos' + (r.livre ? ' · sem nota' : '') + '</div></div>' +
        (s ? (s.comDivergencia ? chip('problema · ' + brl(s.perdaEvitada), 'bad') : chip('tudo certo', 'ok')) : chip(feitos + ' de ' + r.itens.length, 'warn')) + '</a>'; }).join('') + '</div>' : '<div class="aviso">Nenhuma entrega com esses filtros.</div>');
  }
  rotas.historico = function () {
    sincForn(); const h = UI.h = UI.h || { q: '', forn: '', st: '', per: 'tudo' };
    const op = (v, t, sel) => '<option value="' + esc(v) + '"' + (sel === v ? ' selected' : '') + '>' + esc(t) + '</option>';
    pinta(topo('Histórico') + '<div class="filtros"><input id="hq" type="search" placeholder="Buscar por fornecedor, nota ou produto" value="' + esc(h.q) + '" data-acao="hbusca">' +
      '<select data-acao="hfiltro" data-k="forn">' + op('', 'Todos os fornecedores', h.forn) + Object.values(S.fornecedores).sort((a, b) => a.nome.localeCompare(b.nome)).map((f) => op(f.id, f.nome, h.forn)).join('') + '</select>' +
      '<select data-acao="hfiltro" data-k="st">' + op('', 'Todas', h.st) + op('problema', 'Com problema', h.st) + op('ok', 'Tudo certo', h.st) + op('aberto', 'Em andamento', h.st) + '</select>' +
      '<select data-acao="hfiltro" data-k="per">' + op('tudo', 'Todo o período', h.per) + op('mes', 'Este mês', h.per) + op('ant', 'Mês passado', h.per) + '</select></div><div id="hlista">' + listaHist() + '</div>');
  };

  // ---------- fornecedores ----------
  function statsForn(key) {
    const recs = S.recebimentos.filter((r) => fornKey(r.cnpj, r.fornecedor) === key), fech = recs.filter((r) => r.estado === 'fechado');
    let val = 0, div = 0; fech.forEach((r) => { const s = resumoDe(r); val += s.perdaEvitada; if (s.comDivergencia) div++; });
    return { recs, fech, entregas: recs.length, div, val: N.r2(val), pct: fech.length ? Math.round(div / fech.length * 100) : 0 };
  }
  rotas.fornecedores = function () {
    sincForn(); const lista = Object.values(S.fornecedores).map((f) => Object.assign({ f }, statsForn(f.id))).sort((a, b) => b.val - a.val || a.f.nome.localeCompare(b.f.nome));
    pinta(topo('Fornecedores') + '<p class="mudo">Criados sozinhos a partir das notas e das conferências. Guarde o WhatsApp para mandar o aviso direto.</p>' +
      (lista.length ? '<div class="card suave">' + lista.map((x) => '<a class="item" href="#/f/' + encodeURIComponent(x.f.id) + '"><div><div class="nome">' + esc(x.f.nome) + '</div><div class="sub">' + x.entregas + ' entrega(s) · ' + (x.f.whats ? esc(x.f.whats) : 'sem WhatsApp') + '</div></div>' + (x.fech.length ? chip(x.pct + '% com problema', x.pct > 50 ? 'bad' : x.pct ? 'warn' : 'ok') : chip('sem dados', 'pend')) + '</a>').join('') + '</div>' : '<div class="aviso">Nenhum fornecedor ainda. Eles aparecem quando você cria a primeira entrega.</div>'));
  };
  rotas.forn = function (key) {
    sincForn(); const f = S.fornecedores[key];
    if (!f) return pinta(topo('Fornecedor', '#/fornecedores') + '<div class="aviso bad">Fornecedor não encontrado.</div>');
    const st = statsForn(key), num = zapNumero({ fornId: key });
    pinta(topo(f.nome, '#/fornecedores') + '<div class="kpis">' + kpi('Entregas', st.entregas, '') + kpi('Com problema', st.pct + '%', st.div + ' de ' + st.fech.length, st.pct > 50 ? 'alerta' : '') + kpi('Perda evitada', brl(st.val), 'somando as entregas', 'escuro') + '</div>' +
      '<div class="grid2"><section class="painel"><h3>Dados</h3><label for="fn" style="margin-top:0">Nome</label><input id="fn" value="' + esc(f.nome) + '" data-acao="forn-campo" data-campo="nome" data-key="' + esc(key) + '"><label for="fw">WhatsApp (com DDD)</label><input id="fw" inputmode="tel" placeholder="67 99999-9999" value="' + esc(f.whats) + '" data-acao="forn-campo" data-campo="whats" data-key="' + esc(key) + '"><label for="fo">Observações</label><input id="fo" placeholder="vendedor, dia de entrega..." value="' + esc(f.obs) + '" data-acao="forn-campo" data-campo="obs" data-key="' + esc(key) + '">' + (f.cnpj ? '<p class="mudo" style="margin:10px 0 0">CNPJ ' + esc(f.cnpj) + '</p>' : '') + (num ? '<a class="btn ok" style="margin-top:12px" target="_blank" href="https://wa.me/' + num + '">Abrir conversa no WhatsApp</a>' : '') + '</section>' +
      '<section class="painel"><h3>Entregas</h3>' + (st.recs.length ? st.recs.map((r) => '<a class="item" href="#/e/' + r.id + '"><div><div class="nome">' + dataBR(dataRec(r)) + (r.numero ? ' · Nota ' + esc(r.numero) : '') + '</div></div>' + (r.estado === 'fechado' ? (resumoDe(r).comDivergencia ? chip(brl(resumoDe(r).perdaEvitada), 'bad') : chip('tudo certo', 'ok')) : chip('em andamento', 'warn')) + '</a>').join('') : '<p class="mudo">Nenhuma entrega.</p>') + '</section></div>');
  };

  // ---------- produtos ----------
  function listaProd() {
    const q = N.normalizar(UI.pq || ''), arr = Object.values(S.produtos).filter((p) => !q || N.normalizar(p.nome + ' ' + p.ean).includes(q)).sort((a, b) => b.vezes - a.vezes || a.nome.localeCompare(b.nome));
    return arr.length ? '<div class="card suave">' + arr.map((p) => '<a class="item" href="#/p/' + encodeURIComponent(p.ean) + '"><div><div class="nome">' + esc(p.nome) + '</div><div class="sub">' + esc(p.ean) + ' · recebido ' + p.vezes + 'x' + (p.preco ? ' · último preço ' + brl(p.preco) : '') + (p.ultima ? ' · última validade ' + dataBR(p.ultima) : '') + '</div></div><em class="seta">›</em></a>').join('') + '</div>' : '<div class="aviso">Nenhum produto cadastrado. Eles são aprendidos sozinhos: ao receber uma nota com código de barras ou ao ler um produto em "Conferir sem nota".</div>';
  }
  rotas.produtos = function () {
    pinta(topo('Produtos') + '<input id="pq" type="search" placeholder="Buscar produto ou código" value="' + esc(UI.pq || '') + '" data-acao="pbusca" style="margin-bottom:14px"><div id="plista">' + listaProd() + '</div>' +
      '<details class="sim"><summary>Cadastrar um produto agora</summary><label for="pe">Código de barras</label><input id="pe" inputmode="numeric"><label for="pn">Nome</label><input id="pn"><button class="btn hi" style="margin-top:12px" data-acao="prod-add">Cadastrar</button></details>');
  };
  rotas.prod = function (ean) {
    const p = S.produtos[ean];
    if (!p) return pinta(topo('Produto', '#/produtos') + '<div class="aviso bad">Produto não encontrado.</div>');
    pinta(topo(p.nome, '#/produtos') + '<div class="card"><div class="mudo">Código ' + esc(p.ean) + ' · recebido ' + p.vezes + ' vez(es)' + (p.preco ? ' · último preço ' + brl(p.preco) : '') + '</div><label for="pnome">Nome</label><input id="pnome" value="' + esc(p.nome) + '" data-acao="prod-campo" data-campo="nome" data-ean="' + esc(ean) + '"><label for="pun">Unidade</label><select id="pun" data-acao="prod-campo" data-campo="un" data-ean="' + esc(ean) + '"><option' + (p.un === 'UN' ? ' selected' : '') + '>UN</option><option' + (p.un === 'KG' ? ' selected' : '') + '>KG</option><option' + (p.un === 'CX' ? ' selected' : '') + '>CX</option></select></div><button class="btn sec" data-acao="prod-del" data-ean="' + esc(ean) + '">Apagar do cadastro</button>');
  };

  // ---------- plano de teste (90 dias) ----------
  const FASES = [
    ['Dias 1 a 14: entender o problema', ['f1a', 'Anotar os problemas de recebimento no caderno por 14 dias'], ['f1b', 'Juntar 3 espelhos de pedido e comparar com os XML das mesmas compras'], ['f1c', 'Ver o que o sistema do mercado já faz de conferência'], ['f1d', 'Conversar com 5 mercados, 1 vendedor e 1 motorista']],
    ['Dias 15 a 30: olhar a concorrência', ['f2a', 'Testar 1 ou 2 concorrentes (um de conferência, um de validade)'], ['f2b', 'Anotar onde cada um irrita']],
    ['Dias 31 a 60: versão simples num mercado', ['f3a', 'Usar este app num mercado de verdade, com dados reais'], ['f3b', 'Cronometrar contra o papel (o app mede sozinho no Relatório)']],
    ['Dias 61 a 90: sair do mercado de casa', ['f4a', 'Levar a 2 mercados de fora'], ['f4b', 'Cobrar: 30 dias grátis, depois o valor combinado']],
  ];
  rotas.plano90 = function () {
    const pl = S.plano, hoje = N.hojeISO(), mes = hoje.slice(0, 7), m = N.relatorioMes(S.recebimentos, mes, hoje, cfg().curtaDias);
    const dia = pl.inicio ? Math.max(1, N.diasAte(hoje, pl.inicio) + 1) : null; // dias desde o início
    const mens = Number(cfg().mensalidade) || 0, mult = mens ? m.perdaEvitada / mens : null, papel = Number(cfg().papelMinItem), lento = papel && m.minPorItem != null ? Math.round((m.minPorItem / papel - 1) * 100) : null;
    const crit = [
      ['O celular não pode ser mais de 20% mais lento que o papel', lento == null ? ['pend', 'sem dados: informe o tempo do papel e feche entregas'] : lento > 20 ? ['bad', lento + '% mais lento: parar ou mudar'] : ['ok', lento <= 0 ? 'mais rápido que o papel' : lento + '% mais lento: dentro do limite']],
      ['A perda evitada por mês deve ser pelo menos 3 vezes a mensalidade', mult == null ? ['pend', 'defina a mensalidade no Relatório'] : mult < 3 ? ['bad', (Math.round(mult * 10) / 10).toString().replace('.', ',') + ' vez(es): abaixo do mínimo'] : ['ok', (Math.round(mult * 10) / 10).toString().replace('.', ',') + ' vez(es): acima do mínimo']],
      ['Pelo menos 1 de 5 mercados deve querer testar', pl.contactados >= 5 && !pl.aceitaram ? ['bad', 'nenhum dos 5 quis testar: parar ou mudar'] : pl.aceitaram ? ['ok', pl.aceitaram + ' mercado(s) aceitaram'] : ['pend', 'ainda conversando']],
      ['Um concorrente não pode resolver isso barato', pl.concorrente === 'sim' ? ['bad', 'concorrente resolve por preço baixo: pensar de novo'] : pl.concorrente === 'nao' ? ['ok', 'nenhum resolve bem'] : ['pend', 'ainda não avaliado']],
    ];
    const ruins = crit.filter((c) => c[1][0] === 'bad').length, oks = crit.filter((c) => c[1][0] === 'ok').length;
    const veredito = ruins ? ['ruim', 'Parar ou mudar a ideia', ruins + ' critério(s) de parada atingido(s).'] : oks === crit.length ? ['bom', 'Pode seguir', 'Todos os critérios estão dentro do limite.'] : ['pend', 'Ainda sem veredito', 'Faltam dados em ' + (crit.length - oks) + ' critério(s).'];
    pinta(topo('Plano de teste de 90 dias') + '<div class="grid2"><section class="painel"><h3>Calendário</h3><label for="pi" style="margin-top:0">Data de início do teste</label><input id="pi" type="date" value="' + esc(pl.inicio) + '" data-acao="plano-campo" data-campo="inicio">' + (dia ? '<p style="margin:12px 0 0">Hoje é o <b>dia ' + dia + ' de 90</b>.</p><div class="barra"><i style="width:' + Math.min(100, Math.round(dia / 90 * 100)) + '%"></i></div>' : '<p class="mudo" style="margin-top:10px">Escolha a data em que o teste começou.</p>') + FASES.map((f) => '<h3>' + esc(f[0]) + '</h3>' + f.slice(1).map((t) => '<label class="chk"><input type="checkbox" data-acao="plano-check" data-k="' + t[0] + '"' + (pl.feitos[t[0]] ? ' checked' : '') + '><span>' + esc(t[1]) + '</span></label>').join('')).join('') + '</section>' +
      '<section class="painel"><h3>Quando parar ou mudar</h3><div class="veredito ' + veredito[0] + '"><b>' + veredito[1] + '</b><span>' + veredito[2] + '</span></div>' + crit.map((c) => '<div class="crit"><span class="pt ' + (c[1][0] === 'ok' ? 'ok' : c[1][0] === 'bad' ? 'bad' : 'warn') + '"></span><div><b>' + esc(c[0]) + '</b><small>' + esc(c[1][1]) + '</small></div></div>').join('') +
      '<h3>Suas anotações</h3><div class="linha"><div><label for="pc" style="margin-top:0">Mercados conversados</label><input id="pc" type="number" min="0" max="99" value="' + (pl.contactados || 0) + '" data-acao="plano-campo" data-campo="contactados"></div><div><label for="pa" style="margin-top:0">Quiseram testar</label><input id="pa" type="number" min="0" max="99" value="' + (pl.aceitaram || 0) + '" data-acao="plano-campo" data-campo="aceitaram"></div></div><label for="pk">Algum concorrente resolve barato?</label><select id="pk" data-acao="plano-campo" data-campo="concorrente"><option value="">Ainda não sei</option><option value="nao"' + (pl.concorrente === 'nao' ? ' selected' : '') + '>Não</option><option value="sim"' + (pl.concorrente === 'sim' ? ' selected' : '') + '>Sim</option></select>' +
      '<p class="mudo" style="margin-top:14px"><a href="/plano" target="_blank">Fichas e roteiro de conversa para imprimir</a></p></section></div>');
  };

  // ---------- aviso editável, cobranças, validade e relatório extra ----------
  const COB = { aberta: 'A cobrar', enviada: 'Já cobrei', resolvida: 'Recebi', recusada: 'Perdi' };
  const cobranca = (r) => r.cobranca || (r.cobranca = { estado: 'aberta', recuperado: 0 });
  const cobraveis = () => S.recebimentos.filter((r) => r.estado === 'fechado').map((r) => ({ r, s: resumoDe(r) })).filter((x) => x.s.perdaEvitada > 0);
  rotas.cobrancas = function () {
    const L = cobraveis(), som = (e) => L.filter((x) => cobranca(x.r).estado === e).reduce((t, x) => t + x.s.perdaEvitada, 0);
    const rec = L.reduce((t, x) => t + (cobranca(x.r).estado === 'resolvida' ? Number(cobranca(x.r).recuperado) || 0 : 0), 0);
    const f = UI.cf || 'abertas', lista = L.filter((x) => (f === 'todas') || (f === 'abertas' ? ['aberta', 'enviada'].includes(cobranca(x.r).estado) : !['aberta', 'enviada'].includes(cobranca(x.r).estado)));
    const abas = [['abertas', 'Para resolver'], ['feitas', 'Resolvidas'], ['todas', 'Todas']].map(([k, t]) => '<button class="chip bt' + (f === k ? ' on' : '') + '" data-acao="cfiltro" data-f="' + k + '">' + t + '</button>').join(' ');
    pinta(topo('Cobranças') + '<p class="mudo">Tudo que o fornecedor deve a você por falta, estrago ou preço errado. Acompanhe até receber.</p>' +
      '<div class="kpis">' + kpi('A cobrar', brl(som('aberta')), 'ainda não avisou', som('aberta') ? 'alerta' : '') + kpi('Já cobrei', brl(som('enviada')), 'esperando resposta') + kpi('Recebi', brl(rec), 'crédito ou devolução') + kpi('Perdi', brl(som('recusada')), 'fornecedor recusou') + '</div>' +
      '<div class="chips" style="margin:0 0 12px">' + abas + '</div>' +
      (lista.length ? lista.map((x) => { const c = cobranca(x.r); return '<div class="card suave"><div class="nome" style="font-weight:800">' + esc(x.r.fornecedor) + '</div><div class="sub mudo">' + (x.r.numero ? 'Nota ' + esc(x.r.numero) + ' · ' : '') + dataBR(dataRec(x.r)) + ' · ' + brl(x.s.perdaEvitada) + '</div>' +
        '<div class="linha" style="margin-top:10px"><select data-acao="cob-estado" data-id="' + x.r.id + '">' + Object.keys(COB).map((k) => '<option value="' + k + '"' + (c.estado === k ? ' selected' : '') + '>' + COB[k] + '</option>').join('') + '</select>' +
        (c.estado === 'resolvida' ? '<input type="number" inputmode="decimal" step="any" placeholder="Quanto recebeu (R$)" value="' + (c.recuperado || '') + '" data-acao="cob-valor" data-id="' + x.r.id + '">' : '') + '</div>' +
        '<div class="linha" style="margin-top:8px"><a class="btn sec pq" href="#/aviso/' + x.r.id + '">Mensagem</a><a class="btn sec pq" href="#/e/' + x.r.id + '/fechar">Ver ticket</a></div></div>'; }).join('') : '<div class="aviso ok">Nada aqui.</div>'));
  };
  rotas.aviso = function (id) {
    const rec = achar(id); if (!rec) return irPara('#/');
    if (!UI.msg || UI.msg.id !== id) UI.msg = { id, texto: N.textoComprovante(rec, resumoDe(rec)) };
    const num = zapNumero(rec);
    pinta(topo('Mensagem ao fornecedor', '#/e/' + id + '/fechar') + '<p class="mudo">Confira e mude o que quiser antes de enviar.' + (num ? ' Vai para o WhatsApp salvo do fornecedor.' : ' Este fornecedor ainda não tem WhatsApp salvo: você escolhe o contato ao enviar. Salve o número em Fornecedores.') + '</p>' +
      '<textarea id="msg" style="min-height:300px;font-family:inherit;font-size:1rem" data-acao="msg-edit">' + esc(UI.msg.texto) + '</textarea>' +
      '<button class="btn ok grande" style="margin-top:12px" data-acao="msg-zap">' + ic('check') + 'Enviar pelo WhatsApp</button>' +
      (rec.itens.some((i) => i.foto) ? '<p class="mudo" style="margin:12px 0 6px">' + rec.itens.filter((i) => i.foto).length + ' foto(s) anexada(s) nesta entrega.</p><div class="chips">' + rec.itens.filter((i) => i.foto).map((i) => '<img class="prev" style="width:84px;margin:0" src="' + i.foto + '" alt="">').join('') + '</div>' + (navigator.canShare ? '<button class="btn sec" style="margin-top:10px" data-acao="msg-fotos">Enviar texto com as fotos</button>' : '<p class="mudo">Para mandar as fotos, salve-as pela galeria. Este navegador não envia fotos junto com o texto.</p>') : '') +
      '<div class="linha" style="margin-top:8px"><button class="btn sec pq" data-acao="msg-copiar">Copiar texto</button><button class="btn sec pq" data-acao="msg-email">Por e-mail</button><button class="btn sec pq" data-acao="msg-reset">Refazer texto</button></div>' +
      '<p class="mudo" style="margin-top:12px">Depois de enviar, a cobrança fica marcada como "Já cobrei" em Cobranças.</p>');
  };
  const sugestao = (dias) => (dias <= 3 ? 40 : dias <= 7 ? 30 : dias <= 15 ? 20 : 0);
  rotas.hoje = function () {
    marca('hoje');
    const f = UI.vf || 'urg', k = (x) => x.r.id + ':' + x.i.id, todos = listaValidade(), pend = todos.filter((x) => !S.puxados[k(x)]);
    const venc = pend.filter((x) => x.dias < 0), sete = pend.filter((x) => x.dias >= 0 && x.dias <= 7), promo = todos.filter((x) => S.puxados[k(x)] === 'promo');
    const valor = (a) => a.reduce((t, x) => t + (x.i.contado || 0) * (x.i.preco || 0), 0);
    const filtros = { urg: ['Para agir', pend.filter((x) => x.dias <= cfg().curtaDias)], venc: ['Vencidos', venc], sete: ['7 dias', sete], tudo: ['Tudo', todos.filter((x) => x.dias <= 90 || S.puxados[k(x)])], feitos: ['Já tratados', todos.filter((x) => S.puxados[k(x)])] };
    const lista = (filtros[f] || filtros.urg)[1];
    const abas = Object.keys(filtros).map((id) => '<button class="chip bt' + (f === id ? ' on' : '') + '" data-acao="vfiltro" data-f="' + id + '">' + filtros[id][0] + ' (' + filtros[id][1].length + ')</button>').join(' ');
    const bt = (x, s, t) => '<button class="chip bt' + (S.puxados[k(x)] === s || (s === 'puxado' && S.puxados[k(x)] === true) ? ' on' : '') + '" data-acao="vstatus" data-k="' + k(x) + '" data-s="' + s + '">' + t + '</button>';
    const linha = (x) => {
      const st = S.puxados[k(x)], d = sugestao(x.dias), preco = x.i.preco || 0;
      return '<div class="card suave" style="margin:0 0 10px"><div style="display:flex;justify-content:space-between;gap:10px"><div><div class="nome" style="font-weight:800">' + esc(x.i.desc) + '</div><div class="sub mudo">' + esc(x.r.fornecedor) + ' · ' + qtdTxt(x.i.contado) + ' un · vence ' + dataBR(x.i.validade) + '</div></div>' +
        (x.dias < 0 ? chip('VENCIDO há ' + (-x.dias) + 'd', 'bad') : x.dias === 0 ? chip('vence hoje', 'bad') : chip(x.dias + ' dias', x.dias <= 7 ? 'bad' : x.dias <= 30 ? 'warn' : '')) + '</div>' +
        (!st && x.dias >= 0 && d ? '<p class="mudo" style="margin:8px 0 0">Sugestão: promoção de ' + d + '%' + (preco ? ' (de ' + brl(preco) + ' por ' + brl(preco * (1 - d / 100)) + ' de custo; veja se cobre a margem)' : '') + '.</p>' : '') +
        (!st && x.dias < 0 ? '<p class="mudo" style="margin:8px 0 0">Tire da prateleira hoje' + (preco ? '. Perda de ' + brl((x.i.contado || 0) * preco) : '') + '.</p>' : '') +
        '<div class="chips" style="margin-top:10px">' + bt(x, 'puxado', 'Tirei da prateleira') + bt(x, 'promo', 'Em promoção') + bt(x, 'vendido', 'Já vendi') + (x.est ? '<button class="chip bt" data-acao="est-del" data-id="' + x.est + '">Apagar</button>' : '') + '</div></div>';
    };
    const nomes = Object.values(S.produtos).map((p) => '<option value="' + esc(p.nome) + '">').join('');
    pinta(topo('Validade') + '<div class="kpis">' + kpi('Vencidos', venc.length, valor(venc) ? brl(valor(venc)) + ' parados' : 'nenhum', venc.length ? 'alerta' : '') + kpi('Vencem em 7 dias', sete.length, valor(sete) ? brl(valor(sete)) : '') + kpi('Em promoção', promo.length, 'marcados') + '</div>' +
      '<details class="sim"' + (!todos.length ? ' open' : '') + '><summary>Anotar produto da prateleira (ronda)</summary><p class="mudo" style="margin:8px 0 0">Passou na prateleira e viu uma data curta? Anote aqui, mesmo sem ter vindo numa entrega registrada.</p><datalist id="dl-prod">' + nomes + '</datalist><label for="ep-nome">Produto</label><input id="ep-nome" list="dl-prod" autocomplete="off"><div class="linha"><div><label for="ep-val">Validade</label><input id="ep-val" type="date"></div><div><label for="ep-qtd">Quantidade</label><input id="ep-qtd" type="number" inputmode="decimal" step="any"></div></div><label for="ep-preco">Custo por unidade (opcional)</label><input id="ep-preco" type="number" inputmode="decimal" step="any"><button class="btn hi" style="margin-top:12px" data-acao="est-add">Anotar</button></details>' +
      '<div class="chips" style="margin:0 0 12px">' + abas + '</div>' +
      (lista.length ? lista.map(linha).join('') : '<div class="aviso ok">' + (todos.length ? 'Nada nesta lista.' : 'Nenhuma validade anotada ainda. Digite a validade ao conferir uma entrega ou anote da prateleira acima.') + '</div>') +
      '<div class="sem-imp" style="max-width:520px"><button class="btn sec" data-acao="imprimir">Imprimir esta lista</button></div>');
  };
  function relExtra(recs, mes) {
    const probs = {};
    recs.forEach((r) => { const s = resumoDe(r); [].concat(s.faltas, s.avarias, s.precos).forEach((x) => { probs[x.it.desc] = (probs[x.it.desc] || 0) + x.valor; }); s.pd.forEach((d) => { probs[d.desc] = (probs[d.desc] || 0) + d.valor; }); });
    const rank = Object.keys(probs).filter((d) => probs[d] > 0).sort((a, b) => probs[b] - probs[a]).slice(0, 6), mx = Math.max(1, ...rank.map((d) => probs[d]));
    const cb = recs.map((r) => ({ r, s: resumoDe(r) })).filter((x) => x.s.perdaEvitada > 0), cobr = cb.reduce((t, x) => t + x.s.perdaEvitada, 0), recb = cb.reduce((t, x) => t + (cobranca(x.r).estado === 'resolvida' ? Number(cobranca(x.r).recuperado) || 0 : 0), 0);
    return '<div class="grid2"><section class="painel"><h3>Produtos que mais dão problema</h3>' + (rank.length ? rank.map((d) => '<div class="fbar"><div class="fl"><span>' + esc(d) + '</span><b>' + brl(probs[d]) + '</b></div><div class="trilho"><i style="width:' + (probs[d] / mx * 100) + '%"></i></div></div>').join('') : '<p class="mudo">Nada neste mês.</p>') + '</section>' +
      '<section class="painel"><h3>Cobranças do mês</h3><div class="leg"><div>Para cobrar<b>' + brl(cobr) + '</b></div><div>Já recebido<b>' + brl(recb) + '</b></div><div>Falta resolver<b>' + brl(Math.max(0, cobr - recb)) + '</b></div></div><a class="btn sec" style="margin-top:12px" href="#/cobrancas">Acompanhar cobranças</a></section></div>';
  }

  // ---------- ações (um só ouvinte) ----------
  const lerArquivoTexto = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsText(f); });
  const recAtual = () => achar(UI.recId);
  function abrirItem(rec, id, mult) { UI.recId = rec.id; UI.itemId = id; UI.mult = mult || 1; UI.desconhecido = null; UI.modoLista = false; render(); }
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
      if (a === 'abrir-item' || a === 'abrir-item-fecha') { const rec = recAtual() || achar(location.hash.split('/')[2]); UI.recId = rec.id; UI.itemId = Number(el.dataset.item); UI.mult = 1; UI.desconhecido = null; UI.modoLista = false; return irPara('#/e/' + rec.id + '/conferir'); }
      if (a === 'livre-iniciar') {
        const nome = $('#lf').value.trim(); if (!nome) return aviso('Escreva o nome do fornecedor.');
        const rec = { id: uid(), criadoEm: Date.now(), fornecedor: nome, cnpj: '', numero: '', chave: '', emissao: N.hojeISO(), semNota: true, livre: true, itens: [], soPedido: [], estado: 'aberto', iniciadoEm: Date.now(), fechadoEm: null, fechadoEmISO: '', motorista: { nome: '', assinatura: '', foto: '' }, ignoradas: [], loja: cfg().loja, conferente: cfg().conferente };
        const ex = Object.values(S.fornecedores).find((f) => N.normalizar(f.nome) === N.normalizar(nome)); if (ex) { rec.fornecedor = ex.nome; rec.cnpj = ex.cnpj; }
        S.recebimentos.unshift(rec); registraForn(rec); salvar(); UI.livre = null; marca('livre'); return irPara('#/e/' + rec.id + '/conferir');
      }
      if (a === 'livre-buscar') {
        const rec = achar(location.hash.split('/')[2]), cod = $('#cod').value.trim(); if (!cod) return aviso('Digite ou leia o código do produto.');
        const ex = rec.itens.find((i) => i.ean === cod || i.cod === cod), pr = S.produtos[cod];
        UI.livre = ex ? { id: ex.id, ean: cod } : { ean: cod, nome: pr ? pr.nome : '' }; return render();
      }
      if (a === 'livre-semcodigo') { UI.livre = { ean: '', nome: '' }; return render(); }
      if (a === 'livre-cancelar') { UI.livre = null; return render(); }
      if (a === 'livre-editar') { UI.livre = { id: Number(el.dataset.item) }; return render(); }
      if (a === 'livre-del') { const rec = achar(location.hash.split('/')[2]); rec.itens = rec.itens.filter((i) => i.id !== UI.livre.id); salvar(); UI.livre = null; return render(); }
      if (a === 'livre-salvar') {
        const rec = achar(location.hash.split('/')[2]), cur = UI.livre, q = $('#q').value;
        if (q === '' || isNaN(Number(q)) || Number(q) < 0) return aviso('Conte e digite a quantidade. Pode ser zero.');
        let it = cur.id ? rec.itens.find((i) => i.id === cur.id) : null;
        if (!it) { const nome = ($('#ln') ? $('#ln').value.trim() : cur.nome); if (!nome) return aviso('Escreva o nome do produto.'); it = { id: rec.itens.reduce((m, i) => Math.max(m, i.id), 0) + 1, cod: '', ean: cur.ean, desc: nome.toUpperCase(), un: 'UN', qtd: 0, preco: S.produtos[cur.ean] ? S.produtos[cur.ean].preco || 0 : 0, ped: null, extra: false, contado: null, avaria: 0, validade: '', obs: '' }; rec.itens.push(it); }
        it.contado = Math.round(Number(q) * 1000) / 1000; it.qtd = it.contado; it.avaria = Math.max(0, Number($('#av').value) || 0); it.validade = $('#val').value || '';
        if (it.ean) { aprende([it], true); S.produtos[it.ean].nome = it.desc; }
        salvar(); marca('contar'); UI.livre = null; aviso('✓ ' + it.desc + ': ' + qtdTxt(it.contado)); return render();
      }
      if (a === 'prod-add') {
        const e = $('#pe').value.trim(), n = $('#pn').value.trim(); if (!e || !n) return aviso('Preencha o código e o nome.');
        S.produtos[e] = S.produtos[e] || { ean: e, cod: '', nome: n.toUpperCase(), un: 'UN', preco: 0, vezes: 0, ultima: '' }; salvar(); return render();
      }
      if (a === 'prod-del') { if (!confirm('Apagar este produto do cadastro?')) return; delete S.produtos[el.dataset.ean]; salvar(); return irPara('#/produtos'); }
      if (a === 'lista') { UI.itemId = null; UI.modoLista = true; return render(); }
      if (a === 'sair-lista') { UI.modoLista = false; UI.desconhecido = null; return render(); }
      if (a === 'pular') { (UI.pulou = UI.pulou || []).push(UI.itemId); UI.itemId = null; return render(); }
      if (a === 'mais' || a === 'menos') { const q = $('#q'); q.value = Math.max(0, (Number(q.value) || 0) + (a === 'mais' ? 1 : -1)); return; }
      if (a === 'zap-rapido') { UI.msg = null; marca('zap'); return irPara('#/aviso/' + location.hash.split('/')[2]); }
      if (a === 'msg-reset') { UI.msg = null; return render(); }
      if (a === 'msg-copiar') { try { await navigator.clipboard.writeText(UI.msg.texto); aviso('Texto copiado.'); } catch (e) { $('#msg').select(); aviso('Selecionei o texto: copie com Ctrl+C.'); } return; }
      if (a === 'msg-email') { location.href = 'mailto:?subject=' + encodeURIComponent('Divergência no recebimento') + '&body=' + encodeURIComponent(UI.msg.texto); return; }
      if (a === 'msg-zap') {
        const rec = achar(UI.msg.id), t = UI.msg.texto, n = zapNumero(rec); marca('zap');
        const c = cobranca(rec); if (c.estado === 'aberta') { c.estado = 'enviada'; salvar(); }
        window.open('https://wa.me/' + (n || '') + '?text=' + encodeURIComponent(t), '_blank'); aviso('Marcado como "Já cobrei". Acompanhe em Cobranças.'); return;
      }
      if (a === 'cfiltro') { UI.cf = el.dataset.f; return render(); }
      if (a === 'vfiltro') { UI.vf = el.dataset.f; return render(); }
      if (a === 'vstatus') { marca('puxar'); const kk = el.dataset.k, s = el.dataset.s; if (S.puxados[kk] === s || (s === 'puxado' && S.puxados[kk] === true)) delete S.puxados[kk]; else S.puxados[kk] = s; salvar(); return render(); }
      if (a === 'est-add') {
        const n = $('#ep-nome').value.trim(), v = $('#ep-val').value, q = Number($('#ep-qtd').value);
        if (!n || !v || !(q > 0)) return aviso('Preencha produto, validade e quantidade.');
        S.estoque.push({ id: Date.now(), desc: n.toUpperCase(), validade: v, qtd: q, preco: Number($('#ep-preco').value) || 0 }); salvar(); UI.vf = 'tudo'; aviso('Anotado.'); return render();
      }
      if (a === 'est-del') { S.estoque = S.estoque.filter((e) => e.id !== Number(el.dataset.id)); salvar(); return render(); }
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
        const rec = recAtual(), it = rec.itens.find((i) => i.id === UI.itemId); let mult = Number(el.dataset.mult) || UI.mult || 1; const cxv = $('#cx') ? Number($('#cx').value) : 0; if (a === 'salvar-item') { if (cxv > 1) { mult = cxv; it.porCaixa = cxv; } else { delete it.porCaixa; } }
        if (a === 'nao-chegou') { if (!confirm('Confirma que NADA deste item chegou?')) return; it.contado = 0; it.avaria = 0; marca('naochegou'); }
        else {
          const q = $('#q').value; if (q === '' || isNaN(Number(q)) || Number(q) < 0) return aviso('Conte e digite a quantidade. Pode ser zero.');
          it.contado = Math.round(Number(q) * mult * 1000) / 1000; it.avaria = Math.max(0, Number($('#av').value) || 0); it.validade = $('#val').value || '';
        }
        if (!rec.iniciadoEm) rec.iniciadoEm = Date.now();
        if (a === 'salvar-item') marca('contar');
        salvar(); UI.itemId = null; UI.mult = 1; UI.modoLista = false; UI.qTmp = null;
        const d = it.contado - it.qtd; aviso(d === 0 ? '✓ Bateu: ' + it.desc : d < 0 ? 'Faltou ' + qtdTxt(-d) + ': ' + it.desc : 'Sobrou ' + qtdTxt(d) + ': ' + it.desc);
        return render();
      }
      if (a === 'foto-del') { const it = recAtual().itens.find((i) => i.id === UI.itemId); delete it.foto; salvar(); return render(); }
      if (a === 'msg-fotos') {
        const rec = achar(UI.msg.id), fs = [];
        for (const it of rec.itens.filter((i) => i.foto)) { const b = await (await fetch(it.foto)).blob(); fs.push(new File([b], it.desc.replace(/\W+/g, '-').slice(0, 30) + '.jpg', { type: 'image/jpeg' })); }
        try { await navigator.share({ files: fs, text: UI.msg.texto }); const c = cobranca(rec); if (c.estado === 'aberta') { c.estado = 'enviada'; salvar(); } } catch (e) { if (e.name !== 'AbortError') aviso('Seu aparelho não deixa enviar fotos por aqui. Use o texto e mande as fotos pela galeria.'); }
        return;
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
        const r = criarEntrega(x, p, ''); const rec = r.rec || r.existente; rec.demo = true; salvar(); marca('nova'); return irPara('#/e/' + rec.id + '/comparar');
      }
      if (a === 'apagar') { if (confirm('Apagar TODAS as entregas e anotações deste aparelho? Não dá para desfazer.') && confirm('Tem certeza? Baixe a cópia de segurança antes se quiser guardar.')) { S = vazio(); salvar(); UI = {}; aviso('Dados apagados.'); render(); } return; }
    } catch (e) { aviso('Erro: ' + e.message); }
  });
  document.addEventListener('change', async (ev) => {
    const el = ev.target, a = el.dataset && el.dataset.acao; if (!a) return;
    if (a === 'arquivos') {
      try { const r = await processaArquivos(el.files); marca('nova'); const rec = r.rec || r.existente; if (r.existente) aviso('Esta nota já estava cadastrada. Abri a existente.'); return irPara('#/e/' + rec.id + '/comparar'); }
      catch (e) { const er = $('#erro'); if (er) er.innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div>'; el.value = ''; return; }
    }
    if (a === 'anexar') {
      const rec = achar(location.hash.split('/')[2]), f = el.files[0]; if (!f) return;
      try { anexarNota(rec, await lerArquivoTexto(f)); aviso('Nota anexada e comparada.'); return render(); } catch (e) { aviso('Não deu: ' + e.message); return; }
    }
    if (a === 'foto-item') {
      const f = el.files[0]; if (!f) return; const it = recAtual().itens.find((i) => i.id === UI.itemId);
      try { UI.qTmp = $('#q') ? $('#q').value : null; const cxx = $('#cx') ? Number($('#cx').value) : 0; if (cxx > 1) it.porCaixa = cxx; it.foto = await reduzFoto(f, 900); salvar(); const v = $('#val') ? $('#val').value : ''; const av = $('#av') ? $('#av').value : ''; it.validade = v || it.validade; it.avaria = Number(av) || it.avaria || 0; salvar(); return render(); } catch (e) { return aviso('Não consegui ler a foto.'); }
    }
    if (a === 'hfiltro') { UI.h[el.dataset.k] = el.value; $('#hlista').innerHTML = listaHist(); return; }
    if (a === 'forn-campo') { const f = S.fornecedores[el.dataset.key]; f[el.dataset.campo] = el.value.trim(); salvar(); aviso('Salvo.'); return; }
    if (a === 'prod-campo') { const pr = S.produtos[el.dataset.ean]; pr[el.dataset.campo] = el.dataset.campo === 'nome' ? el.value.trim().toUpperCase() : el.value; salvar(); aviso('Salvo.'); return; }
    if (a === 'plano-check') { if (el.checked) S.plano.feitos[el.dataset.k] = true; else delete S.plano.feitos[el.dataset.k]; salvar(); return; }
    if (a === 'plano-campo') { const c = el.dataset.campo; S.plano[c] = (c === 'contactados' || c === 'aceitaram') ? Math.max(0, Number(el.value) || 0) : el.value; salvar(); return rotas.plano90(); }
    if (a === 'cfg-loja') { S.config.loja = el.value.trim(); salvar(); aviso('Salvo.'); return; }
    if (a === 'cfg-conf') { S.config.conferente = el.value.trim(); salvar(); aviso('Salvo.'); return; }
    if (a === 'cob-estado') { const r = achar(el.dataset.id), c = cobranca(r); c.estado = el.value; if (el.value === 'resolvida' && !c.recuperado) c.recuperado = resumoDe(r).perdaEvitada; salvar(); return render(); }
    if (a === 'cob-valor') { cobranca(achar(el.dataset.id)).recuperado = Math.max(0, Number(el.value) || 0); salvar(); return render(); }
    if (['cond-chk', 'cond-temp', 'cond-obs'].includes(a)) { const r = achar(location.hash.split('/')[2]); r.cond = r.cond || { emb: false, lacre: false, limpo: false, temp: '', obs: '' }; if (a === 'cond-chk') r.cond[el.dataset.k] = el.checked; else if (a === 'cond-temp') r.cond.temp = el.value; else r.cond.obs = el.value.trim(); salvar(); if (a === 'cond-chk') render(); return; }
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
  document.addEventListener('input', (ev) => {
    const el = ev.target, a = el.dataset && el.dataset.acao;
    if (a === 'msg-edit' && UI.msg) UI.msg.texto = el.value;
    if (a === 'hbusca') { UI.h.q = el.value; $('#hlista').innerHTML = listaHist(); }
    if (a === 'pbusca') { UI.pq = el.value; $('#plista').innerHTML = listaProd(); }
  });
  document.addEventListener('dragover', (ev) => { const d = ev.target.closest && ev.target.closest('.drop'); if (d) { ev.preventDefault(); d.classList.add('sobre'); } });
  document.addEventListener('dragleave', (ev) => { const d = ev.target.closest && ev.target.closest('.drop'); if (d) d.classList.remove('sobre'); });
  document.addEventListener('drop', async (ev) => {
    if (!(ev.target.closest && ev.target.closest('.drop'))) return; ev.preventDefault();
    try { const r = await processaArquivos(ev.dataTransfer.files); marca('nova'); irPara('#/e/' + (r.rec || r.existente).id + '/comparar'); } catch (e) { const er = $('#erro'); if (er) er.innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div>'; }
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Enter') return; const id = ev.target.id;
    if (id === 'cod') $('[data-acao="buscar"],[data-acao="livre-buscar"]').click(); else if (id === 'chave') $('[data-acao="abrir-chave"]').click(); else if (id === 'q') { const b = $('[data-acao="salvar-item"],[data-acao="livre-salvar"]'); if (b) b.click(); }
  });

  // ---------- roteador ----------
  function render() {
    const p = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (!p.length) { UI.itemId = null; return rotas.inicio(); }
    if (p[0] === 'nova') return rotas.nova();
    if (p[0] === 'teste') return rotas.teste();
    if (p[0] === 'e') { if (UI.recId !== p[1]) { UI.itemId = null; UI.desconhecido = null; UI.modoLista = false; UI.pulou = []; } UI.recId = p[1]; return rotas.entrega(p[1], p[2]); }
    if (p[0] === 'aviso') return rotas.aviso(p[1]);
    if (p[0] === 'cobrancas') return rotas.cobrancas();
    if (p[0] === 'livre') return rotas.livreInicio();
    if (p[0] === 'historico') return rotas.historico();
    if (p[0] === 'fornecedores') return rotas.fornecedores();
    if (p[0] === 'f') return rotas.forn(decodeURIComponent(p[1] || ''));
    if (p[0] === 'produtos') return rotas.produtos();
    if (p[0] === 'p') return rotas.prod(decodeURIComponent(p[1] || ''));
    if (p[0] === 'plano-teste') return rotas.plano90();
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
