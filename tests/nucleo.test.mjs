// Rodar:  node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const N = createRequire(import.meta.url)('../static/conf/nucleo.js');
const xml = readFileSync(new URL('../static/conf/exemplo-nfe.xml', import.meta.url), 'utf8');
const ped = readFileSync(new URL('../static/conf/exemplo-pedido.txt', import.meta.url), 'utf8');

test('lê a NF-e de exemplo', () => {
  const nf = N.lerNFe(xml);
  assert.equal(nf.itens.length, 6);
  assert.equal(nf.numero, '1234');
  assert.equal(nf.fornecedor, 'DISTRIBUIDORA EXEMPLO LTDA');
  assert.equal(nf.cnpj, '12345678000199');
  assert.equal(nf.emissao, '2026-12-28');
  assert.equal(nf.itens[1].preco, 4.79);
  assert.equal(nf.itens[0].ean, '7890000100011');
  assert.equal(nf.total, 1182.6);
});

test('chave de acesso: valida o dígito e extrai número e CNPJ', () => {
  const nf = N.lerNFe(xml);
  assert.ok(N.validarChave(nf.chave).ok);
  assert.ok(N.validarChave(nf.chave.replace(/\d$/, '0')).ok === false);
  assert.equal(N.validarChave('123').ok, false);
  assert.deepEqual([N.dadosDaChave(nf.chave).numero, N.dadosDaChave(nf.chave).cnpj], ['1234', '12345678000199']);
});

test('XML inválido dá erro claro', () => {
  assert.throws(() => N.lerNFe('<html>oi</html>'), /Não encontrei itens/);
});

test('lê o pedido em texto (com e sem código)', () => {
  const e = N.lerEspelho(ped);
  assert.equal(e.itens.length, 6);
  assert.equal(e.itens[1].preco, 4.5);
  const solto = N.lerEspelho('Iogurte natural 170g 48 R$ 2,10\nlixo qualquer');
  assert.equal(solto.itens.length, 1);
  assert.equal(solto.ignoradas.length, 1);
});

test('compara pedido e nota: preço, corte, quantidade e item que ninguém pediu', () => {
  const nf = N.lerNFe(xml), e = N.lerEspelho(ped);
  const c = N.casar(e.itens, nf.itens, {});
  const d = N.compararPedido(c);
  const por = (t) => d.filter((x) => x.tipo === t);
  assert.equal(por('preco').length, 1);
  assert.equal(por('preco')[0].valor, 17.4); // (4,79-4,50) x 60
  assert.equal(por('qtd-menos')[0].desc, 'QUEIJO MUSSARELA KG');
  assert.equal(por('cortado')[0].desc, 'PRESUNTO FATIADO KG');
  assert.equal(por('extra')[0].desc, 'REQUEIJAO CREMOSO 200G');
  assert.equal(N.riscoPedido(d), N.r2(17.4 + 74.4));
});

test('casamento feito à mão é lembrado', () => {
  const nf = N.lerNFe(xml);
  const ped2 = [{ cod: '', desc: 'Requeijão do tio 200 gramas', qtd: 12, preco: 6.2 }];
  assert.equal(N.casar(ped2, nf.itens, {}).pares.length, 0);
  const mem = { [N.normalizar('Requeijão do tio 200 gramas')]: '7890000100066' };
  assert.equal(N.casar(ped2, nf.itens, mem).pares.length, 1);
});

test('nome parecido casa; nome ambíguo não', () => {
  const nota = [{ cod: 'a', ean: '', desc: 'LEITE INTEGRAL 1L', qtd: 1, preco: 1 }, { cod: 'b', ean: '', desc: 'LEITE DESNATADO 1L', qtd: 1, preco: 1 }];
  assert.equal(N.casar([{ cod: '', desc: 'Leite integral 1 L', qtd: 1, preco: 1 }], nota, {}).pares.length, 0);
  assert.equal(N.casar([{ cod: '', desc: 'LEITE INTEGRAL 1L UN', qtd: 1, preco: 1 }], nota, {}).pares.length, 1);
});

test('validade: vencido, curta e ok', () => {
  assert.equal(N.diasAte('2026-12-31', '2026-12-28'), 3);
  assert.equal(N.classeValidade(-1), 'vencido');
  assert.equal(N.classeValidade(10), 'curta');
  assert.equal(N.classeValidade(31), 'ok');
  assert.equal(N.classeValidade(null), 'sem');
});

function recExemplo() {
  const nf = N.lerNFe(xml), e = N.lerEspelho(ped), c = N.casar(e.itens, nf.itens, {});
  const itens = nf.itens.map((n, i) => ({ id: i, desc: n.desc, qtd: n.qtd, preco: n.preco, contado: null, avaria: 0, validade: '', ped: (c.pares.find((p) => p.nota === n) || {}).ped || null }));
  return { fornecedor: nf.fornecedor, numero: nf.numero, itens, estado: 'aberto' };
}

test('não fecha com item sem conferir', () => {
  const r = recExemplo();
  assert.equal(N.resumo(r, '2026-12-28').podeFechar, false);
  r.itens.forEach((i) => (i.contado = i.qtd));
  assert.equal(N.resumo(r, '2026-12-28').podeFechar, true);
});

test('fechamento: faltas, sobras, avaria, preço e validade curta em reais', () => {
  const r = recExemplo();
  r.itens.forEach((i) => (i.contado = i.qtd));
  r.itens[0].contado = 45;                       // faltaram 3 iogurtes (2,10)
  r.itens[3].contado = 26;                       // sobraram 2 margarinas
  r.itens[4].avaria = 2;                         // 2 refrigerantes com defeito (8,40)
  r.itens[0].validade = '2026-12-31';            // vence em 3 dias
  const s = N.resumo(r, '2026-12-28', 30);
  assert.equal(s.valorFaltas, 6.3);
  assert.equal(s.sobras[0].qtd, 2);
  assert.equal(s.valorAvarias, 16.8);
  assert.equal(s.validades[0].classe, 'curta');
  assert.equal(s.valorPrecos, 17.4);              // leite 0,29 x 60
  assert.equal(s.perdaEvitada, 6.3 + 16.8 + 17.4);
  assert.ok(s.comDivergencia);
});

test('relatório do mês por fornecedor e tempo por item', () => {
  const r = recExemplo();
  r.itens.forEach((i) => (i.contado = i.qtd));
  r.itens[0].contado = 40;
  Object.assign(r, { estado: 'fechado', fechadoEmISO: '2026-12-28', iniciadoEm: 0, fechadoEm: 6 * 60000 });
  const m = N.relatorioMes([r, { ...r, fechadoEmISO: '2027-01-02' }], '2026-12', '2026-12-28');
  assert.equal(m.entregas, 1);
  assert.equal(m.comDivergencia, 1);
  assert.equal(m.fornecedores[0].nome, 'DISTRIBUIDORA EXEMPLO LTDA');
  assert.equal(m.minPorItem, 1);
});

test('texto do comprovante para WhatsApp', () => {
  const r = recExemplo();
  r.itens.forEach((i) => (i.contado = i.qtd));
  r.itens[0].contado = 45; r.motorista = { nome: 'Fulano' };
  const t = N.textoComprovante(r, N.resumo(r, '2026-12-28'));
  assert.match(t, /Faltou: 3 x IOGURTE NATURAL 170G \(R\$ 6,30\)/);
  assert.match(t, /Motorista: Fulano/);
});

test('textoPedidoDiv descreve cada tipo de divergência do pedido', () => {
  assert.match(N.textoPedidoDiv({ tipo: 'cortado', desc: 'PRESUNTO', pedido: 5 }), /Não veio.*5 x PRESUNTO/);
  assert.match(N.textoPedidoDiv({ tipo: 'qtd-menos', desc: 'QUEIJO', pedido: 10, nota: 6 }), /menos.*pedido 10, nota 6/);
  assert.match(N.textoPedidoDiv({ tipo: 'extra', desc: 'REQUEIJAO', nota: 12 }), /sem ter pedido.*12 x REQUEIJAO/);
});

test('textoComprovante inclui condições e esconde total zerado', () => {
  const rec = { fornecedor: 'Forn', numero: '1', emissao: '2026-12-01', loja: 'Loja X', conferente: 'Ana' };
  const s = { faltas: [], sobras: [], avarias: [], precos: [], validades: [], pd: [], condicoes: ['Lacre rompido'], condInfo: ['Temperatura medida: 9 °C'], perdaEvitada: 0 };
  const t = N.textoComprovante(rec, s);
  assert.match(t, /Loja: Loja X/); assert.match(t, /Lacre rompido/); assert.match(t, /Temperatura medida: 9 °C/); assert.match(t, /Conferido por: Ana/);
  assert.doesNotMatch(t, /Total a reclamar/);
});
