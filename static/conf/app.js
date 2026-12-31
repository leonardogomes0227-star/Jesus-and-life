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
  const vazio = () => ({ versao: 1, recebimentos: [], liga: {}, casam: {}, puxados: {}, problemas: [], config: { mensalidade: 99, curtaDias: 30, papelMinItem: '' } });
  let S = carregar();
  function carregar() {
    try { const t = localStorage.getItem(CHAVE); if (t) return Object.assign(vazio(), JSON.parse(t)); } catch (e) { /* segue vazio */ }
    return vazio();
  }
  function salvar() {
    try { localStorage.setItem(CHAVE, JSON.stringify(S)); return true; }
    catch (e) { aviso('A memória do aparelho encheu. Baixe a cópia de segurança em "Dados" e apague entregas antigas.'); return false; }
  }
  const achar = (id) => S.recebimentos.find((r) => r.id === id);
  const cfg = () => S.config;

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
    const it = (href, ico, txt, ativo) => '<a href="' + href + '" class="' + (ativo ? 'on' : '') + '"><b>' + ico + '</b>' + txt + '</a>';
    return '<nav class="nav">' + it('#/', '▤', 'Início', h === '' || h === 'e' || h === 'nova') + it('#/hoje', '⏱', 'Hoje', h === 'hoje') + it('#/mes', 'R$', 'Mês', h === 'mes') + it('#/caderno', '✎', 'Caderno', h === 'caderno') + it('#/dados', '⚙', 'Dados', h === 'dados') + '</nav>';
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
    const abertas = S.recebimentos.filter((r) => r.estado === 'aberto');
    const fechadas = S.recebimentos.filter((r) => r.estado === 'fechado').slice(0, 5);
    const lista = (arr) => arr.map((r) => {
      const feitos = r.itens.filter((i) => i.contado != null).length;
      return '<a class="item" href="#/e/' + r.id + '"><div><div class="nome">' + esc(r.fornecedor) + '</div><div class="sub">' + (r.numero ? 'Nota ' + esc(r.numero) + ' · ' : '') + feitos + ' de ' + r.itens.length + ' conferidos</div></div>' + (r.estado === 'fechado' ? (resumoDe(r).comDivergencia ? chip('divergência', 'bad') : chip('ok', 'ok')) : chip('em aberto', 'warn')) + '</a>';
    }).join('');
    pinta(topo('Conferência de recebimento') +
      '<div class="card"><label for="chave" style="margin-top:0">Chegou uma nota? Leia o código de barras grande</label><div class="linha"><input id="chave" inputmode="numeric" placeholder="44 números da nota" autocomplete="off">' + botaoCamera('chave') + '</div><button class="btn" data-acao="abrir-chave" style="margin-top:12px">Abrir a lista da nota</button></div>' +
      '<div class="grade2"><a class="tile dest" href="#/nova"><b>Nova entrega</b><span>XML da nota e pedido</span></a><a class="tile" href="#/hoje"><b>Vence logo</b><span>O que puxar da prateleira</span></a></div>' +
      (abertas.length ? '<h2>Em aberto</h2><div class="card suave">' + lista(abertas) + '</div>' : '') +
      (fechadas.length ? '<h2>Últimas conferidas</h2><div class="card suave">' + lista(fechadas) + '</div>' : '') +
      (!S.recebimentos.length ? '<div class="aviso">Ainda não há entregas. Use <b>Nova entrega</b>, ou carregue o exemplo em <a href="#/dados">Dados</a> para ver como funciona.</div>' : '') +
      '<p class="mudo">Tudo fica só neste aparelho. Faça a cópia de segurança em Dados.</p>');
  };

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
    }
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
    const base = N.hojeISO(), lista = [];
    S.recebimentos.forEach((r) => r.itens.forEach((i) => { if (i.contado != null && i.contado > 0 && i.validade) lista.push({ r, i, dias: N.diasAte(i.validade, base) }); }));
    lista.sort((a, b) => a.dias - b.dias);
    const pend = lista.filter((x) => !S.puxados[x.r.id + ':' + x.i.id] && x.dias <= cfg().curtaDias);
    const linha = (x) => { const k = x.r.id + ':' + x.i.id, feito = !!S.puxados[k]; return '<label class="item" style="margin:0;font-weight:400"><div style="flex:1"><div class="nome" ' + (feito ? 'style="text-decoration:line-through"' : '') + '>' + esc(x.i.desc) + '</div><div class="sub">' + esc(x.r.fornecedor) + ' · vence ' + dataBR(x.i.validade) + '</div></div>' + (x.dias < 0 ? chip('VENCIDO', 'bad') : chip(x.dias === 0 ? 'hoje' : x.dias === 1 ? 'amanhã' : x.dias + ' dias', x.dias <= 7 ? 'bad' : 'warn')) + '<input type="checkbox" data-acao="puxar" data-k="' + k + '" ' + (feito ? 'checked' : '') + ' style="width:32px;height:32px;flex:none"></label>'; };
    pinta(topo('Vence logo') + '<p class="mudo">Validades anotadas no recebimento. Marque o que já puxou da prateleira. Novo vai atrás; o que vence primeiro fica na frente.</p>' +
      (pend.length ? '<div class="aviso bad"><b>' + pend.length + ' para puxar</b> (vencidos ou até ' + cfg().curtaDias + ' dias)</div>' : '<div class="aviso ok">Nada pendente para puxar.</div>') +
      (lista.length ? '<div class="card suave">' + lista.filter((x) => x.dias <= 90 || S.puxados[x.r.id + ':' + x.i.id]).map(linha).join('') + '</div>' : '<p class="mudo">Nenhuma validade anotada ainda. Digite a validade na conferência.</p>'));
  };

  // ---------- fim do mês ----------
  rotas.mes = function (mes) {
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
      (avulsos ? '<div class="card suave"><span class="mudo">Problemas anotados no caderno neste mês:</span> <b>' + brl(avulsos) + '</b></div>' : ''));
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
      '<h2>Testar sem dados reais</h2><p class="mudo">Cria uma entrega de exemplo (fornecedor, nota e pedido inventados) com divergências de propósito.</p><button class="btn hi" data-acao="exemplo">Carregar entrega de exemplo</button>' +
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
        if (rec) return irPara('#/e/' + rec.id + (rec.estado === 'fechado' ? '/fechar' : '/conferir'));
        const d = N.dadosDaChave(v.chave);
        return aviso('Não tenho o XML desta nota (nota ' + d.numero + '). Crie a entrega em "Nova entrega" com o XML.');
      }
      if (a === 'criar') {
        let xml = $('#xml').value; const f = $('#xmlf').files[0]; if (f) xml = await lerArquivoTexto(f);
        let r; try { r = criarEntrega(xml, $('#ped').value, $('#forn').value.trim()); } catch (e) { $('#erro').innerHTML = '<div class="aviso bad">' + esc(e.message) + '</div>'; return; }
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
        S.liga[UI.desconhecido] = { chave: N.chaveItem(it), mult }; salvar(); return abrirItem(rec, it.id, mult);
      }
      if (a === 'salvar-item' || a === 'nao-chegou') {
        const rec = recAtual(), it = rec.itens.find((i) => i.id === UI.itemId); const mult = Number(el.dataset.mult) || UI.mult || 1;
        if (a === 'nao-chegou') { if (!confirm('Confirma que NADA deste item chegou?')) return; it.contado = 0; it.avaria = 0; }
        else {
          const q = $('#q').value; if (q === '' || isNaN(Number(q)) || Number(q) < 0) return aviso('Conte e digite a quantidade. Pode ser zero.');
          it.contado = Math.round(Number(q) * mult * 1000) / 1000; it.avaria = Math.max(0, Number($('#av').value) || 0); it.validade = $('#val').value || '';
        }
        if (!rec.iniciadoEm) rec.iniciadoEm = Date.now();
        salvar(); UI.itemId = null; UI.mult = 1;
        const d = it.contado - it.qtd; aviso(d === 0 ? '✓ Bateu: ' + it.desc : d < 0 ? 'Faltou ' + qtdTxt(-d) + ': ' + it.desc : 'Sobrou ' + qtdTxt(d) + ': ' + it.desc);
        return render();
      }
      if (a === 'fechar-entrega') {
        const rec = achar(location.hash.split('/')[2]); const s = resumoDe(rec); if (!s.podeFechar) return;
        if (!rec.iniciadoEm) rec.iniciadoEm = Date.now();
        rec.estado = 'fechado'; rec.fechadoEm = Date.now(); rec.fechadoEmISO = N.hojeISO(); salvar(); return render();
      }
      if (a === 'limpar-ass') { const c = $('#assina'), g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height); UI.assinou = false; const rec = recAtual(); rec.motorista.assinatura = ''; return; }
      if (a === 'gerar-comprovante') {
        const rec = recAtual(), s = resumoDe(rec);
        rec.motorista.nome = $('#mot').value.trim();
        if (UI.assinou) rec.motorista.assinatura = $('#assina').toDataURL('image/png');
        const fi = $('#foto').files[0]; if (fi) rec.motorista.foto = await reduzFoto(fi, 900);
        salvar();
        const cv = await desenharComprovante(rec, s); const url = cv.toDataURL('image/png');
        const texto = N.textoComprovante(rec, s);
        $('#saida').innerHTML = '<img class="prev" src="' + url + '" alt="comprovante"><button class="btn ok" data-acao="enviar-zap">Enviar pelo WhatsApp</button><a class="btn sec" download="comprovante-divergencia.png" href="' + url + '">Baixar a imagem</a>';
        UI.comp = { url, texto }; $('#saida').scrollIntoView({ behavior: 'smooth' });
        return;
      }
      if (a === 'enviar-zap') {
        const { url, texto } = UI.comp; const blob = await (await fetch(url)).blob(); const arq = new File([blob], 'comprovante.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [arq] })) { try { await navigator.share({ files: [arq], text: texto }); return; } catch (e) { if (e.name === 'AbortError') return; } }
        window.open('https://wa.me/?text=' + encodeURIComponent(texto), '_blank'); return aviso('Mandei o texto. Anexe a imagem baixada, se precisar.');
      }
      if (a === 'puxar') { const k = el.dataset.k; if (el.checked) S.puxados[k] = true; else delete S.puxados[k]; salvar(); return render(); }
      if (a === 'add-problema') {
        const o = $('#co').value.trim(); if (!o) return aviso('Escreva o que houve.');
        S.problemas.unshift({ data: N.hojeISO(), fornecedor: $('#cf').value.trim(), o_que: o, valor: Number($('#cv').value) || 0, resolveu: $('#cr').value.trim() }); salvar(); return render();
      }
      if (a === 'del-problema') { if (confirm('Apagar este problema?')) { S.problemas.splice(Number(el.dataset.k), 1); salvar(); render(); } return; }
      if (a === 'exportar') {
        const b = new Blob([JSON.stringify(S)], { type: 'application/json' }), u = URL.createObjectURL(b), l = document.createElement('a');
        l.href = u; l.download = 'conferencia-copia-' + N.hojeISO() + '.json'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 2000); return;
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
      salvar(); return render();
    }
    if (a === 'mudar-mes') return rotas.mes(el.value);
    if (a === 'cfg-mens') { S.config.mensalidade = Number(el.value) || 0; salvar(); return rotas.mes($('#mes').value); }
    if (a === 'cfg-papel') { S.config.papelMinItem = el.value; salvar(); return rotas.mes($('#mes').value); }
    if (a === 'importar') {
      const f = el.files[0]; if (!f) return;
      try { const d = JSON.parse(await lerArquivoTexto(f)); if (!d || !Array.isArray(d.recebimentos)) throw new Error('Este arquivo não é uma cópia da Conferência.'); if (!confirm('Substituir os dados deste aparelho pela cópia? Os dados atuais serão perdidos.')) return; S = Object.assign(vazio(), d); salvar(); aviso('Cópia restaurada.'); render(); }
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
