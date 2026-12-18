"""Painel web.  Local:  python app.py   e abrir  http://127.0.0.1:5000   |   Online: Vercel (app.py na raiz).

Nada é guardado no servidor: o PDF e a planilha existem só durante o pedido.
"""
import base64
import io

from flask import Flask, abort, render_template_string, request

from inteligencia.analise import analisar
from inteligencia.exemplo import vendas_de_exemplo
from inteligencia.exportar import para_excel
from inteligencia.formato import brl
from inteligencia.parser_phoenix import ler_pdf

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024  # 4 MB (limite de envio da Vercel é 4,5 MB)
app.jinja_env.filters["brl"] = brl
app.jinja_env.filters["pct"] = lambda v: f"{v:.2f}".replace(".", ",") + "%"

PAGINA = """
<!doctype html><html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Inteligência do Mercado</title>
<style>
 body{font-family:system-ui,sans-serif;margin:0;background:#f3f6f9;color:#1f2933}
 header{background:#14365c;color:#fff;padding:18px 24px} main{max-width:1000px;margin:auto;padding:20px}
 .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin:14px 0}
 .card{background:#fff;border-radius:10px;padding:14px;box-shadow:0 1px 3px #0002}
 .card b{display:block;font-size:1.35em;color:#14365c} .card span{color:#52606d;font-size:.85em}
 table{border-collapse:collapse;width:100%;background:#fff;font-size:.9em}
 th{background:#14365c;color:#fff;text-align:left;padding:6px 8px} td{padding:5px 8px;border-bottom:1px solid #e4e7eb}
 .PREJUÍZO{color:#b42318;font-weight:600} .MARGEM{color:#b54708;font-weight:600} .VENDA{color:#175cd3;font-weight:600}
 .hero{padding:26px 0 8px} .hero h1{margin:0 0 10px;color:#14365c;font-size:1.9em} .hero p{max-width:720px;line-height:1.5} .hero small{display:block;margin-top:8px;color:#52606d}
 ul{line-height:1.7}
 .aviso{background:#fff4e5;border-left:4px solid #f79009;padding:10px 14px;margin:12px 0}
 .barra{background:#d9e4ee;height:10px;border-radius:5px}.barra i{display:block;height:10px;background:#1b8a7a;border-radius:5px}
 button,.botao{background:#1b8a7a;color:#fff;border:0;padding:10px 16px;border-radius:8px;font-size:1em;text-decoration:none;cursor:pointer}
</style>
<header><h2 style="margin:0">Inteligência do Mercado</h2><small>Análise do relatório de lucratividade (Phoenix Commerce)</small></header>
<main>
{% if not r %}
 <section class="hero">
  <h1>Saber onde o mercado realmente ganha dinheiro</h1>
  <p>Hoje o Phoenix mostra o que foi vendido. Este sistema lê o relatório de lucratividade e responde: <b>quais produtos sustentam o lucro, quais dão prejuízo e o que precisa de atenção</b>, sem ninguém montar planilha na mão.</p>
  <a class="botao" href="/demo">Ver demonstração</a>
  <small>Usa dados inventados, nenhum dado real do mercado.</small>
 </section>

 <h3>Como funciona</h3>
 <div class="cards">
  <div class="card"><b>1. Exportar</b><span>No Phoenix: Relatórios &gt; faturamento, com "Ver custos" marcado. Salvar em PDF.</span></div>
  <div class="card"><b>2. Enviar</b><span>O sistema lê o PDF e confere a soma com o total impresso no relatório.</span></div>
  <div class="card"><b>3. Decidir</b><span>Resumo, produtos, curva ABC e alertas na tela, mais a planilha Excel para baixar.</span></div>
 </div>

 <h3>O que já entrega (versão 0.1)</h3>
 <ul>
  <li><b>Resumo do período:</b> vendas, custo, lucro, margem e venda média por dia.</li>
  <li><b>Lucro e margem por produto</b> e <b>curva ABC</b>: os poucos produtos que sustentam o lucro.</li>
  <li><b>Alertas:</b> prejuízo, margem baixa e venda atípica. Servem para conferir, não são prova de erro.</li>
  <li><b>Planilha Excel</b> com tudo isso.</li>
 </ul>

 <h3>Para onde vai (plano de 6 meses)</h3>
 <table>
  <tr><th>Quando</th><th>Etapa</th></tr>
  <tr><td>Mês 1-2</td><td>Rodar com vários meses de relatório, corrigir custos cadastrados errado e ajustar os alertas.</td></tr>
  <tr><td>Mês 2-3</td><td>Contas a pagar/receber e extrato do banco: <b>fluxo de caixa</b>.</td></tr>
  <tr><td>Mês 3</td><td>Guardar os dados em banco para comparar mês contra mês.</td></tr>
  <tr><td>Mês 4</td><td>Código fiscal (NCM) e simulação de imposto, <b>validada pelo contador</b>.</td></tr>
  <tr><td>Mês 5-6</td><td>Projeção de caixa (30/60/90 dias), alertas automáticos e assistente.</td></tr>
 </table>

 <h3>Testar com um relatório real</h3>
 <p>Envie o PDF do <b>Relatório de lucratividade</b> (com "Ver custos" marcado). Tamanho máximo: 4 MB. Nada fica guardado no servidor.</p>
 <form method="post" enctype="multipart/form-data" action="/analisar">
  <input type="file" name="pdf" accept="application/pdf" required> <button>Analisar</button>
 </form>

 <div class="aviso">Isso é análise gerencial e não substitui o contador. O leitor foi testado com um relatório do Phoenix Commerce 1.2.9.229 (formato "Simplificado"); em outros formatos o sistema avisa quando a soma não bate.</div>
{% else %}
 {% if demo %}<div class="aviso"><b>DEMONSTRAÇÃO:</b> todos os números e produtos abaixo são inventados.</div>{% endif %}
 <h3>{{ periodo }}</h3>
 {% for a in avisos %}<div class="aviso">⚠ {{ a }}</div>{% endfor %}
 <div class="cards">
  <div class="card"><b>{{ r.resumo.vendas|brl }}</b><span>Vendas</span></div>
  <div class="card"><b>{{ r.resumo.lucro|brl }}</b><span>Lucro</span></div>
  <div class="card"><b>{{ r.resumo.margem_pct|pct }}</b><span>Margem</span></div>
  <div class="card"><b>{{ r.resumo.venda_media_dia|brl }}</b><span>Venda média por dia ({{ r.resumo.dias_com_venda }} dias)</span></div>
 </div>
 <a class="botao" download="analise_mercado.xlsx" href="data:application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;base64,{{ xlsx }}">Baixar planilha Excel</a> &nbsp; <a href="/">Voltar ao início</a>

 <h3>Alertas para conferir ({{ r.alertas|length }})</h3>
 <table><tr><th>Produto</th><th>Tipo</th><th>Detalhe</th></tr>
 {% for a in r.alertas.itertuples() %}<tr><td>{{ a.produto }}</td><td class="{{ a.tipo.split()[0] }}">{{ a.tipo }}</td><td>{{ a.detalhe }}</td></tr>{% endfor %}</table>

 <h3>Os 15 produtos que mais deram lucro</h3>
 <table><tr><th>Produto</th><th>Vendas</th><th>Lucro</th><th>Margem</th><th></th></tr>
 {% set maxl = r.produtos.lucro.max() %}
 {% for p in r.produtos.head(15).itertuples() %}<tr><td>{{ p.produto }}</td><td>{{ p.vendas|brl }}</td><td>{{ p.lucro|brl }}</td><td>{{ p.margem_pct|pct }}</td>
  <td style="width:22%"><div class="barra"><i style="width:{{ (p.lucro / maxl * 100)|round|int }}%"></i></div></td></tr>{% endfor %}</table>

 <h3>Por dia</h3>
 <table><tr><th>Data</th><th>Vendas</th><th>Lucro</th><th>Margem</th></tr>
 {% for d in r.dias.itertuples() %}<tr><td>{{ d.data.strftime('%d/%m/%Y') }}</td><td>{{ d.vendas|brl }}</td><td>{{ d.lucro|brl }}</td><td>{{ d.margem_pct|pct }}</td></tr>{% endfor %}</table>
{% endif %}
</main></html>
"""


def _xlsx(r, periodo):
    buf = io.BytesIO()
    para_excel(r, buf, periodo)
    return base64.b64encode(buf.getvalue()).decode()


@app.get("/")
def inicio():
    return render_template_string(PAGINA, r=None)


@app.get("/demo")
def demonstracao():
    r = analisar(vendas_de_exemplo())
    return render_template_string(PAGINA, r=r, periodo="Exemplo: dezembro/2026 (dados inventados)", avisos=[],
                                  xlsx=_xlsx(r, "Exemplo"), demo=True)


@app.post("/analisar")
def analisar_pdf():
    arq = request.files.get("pdf")
    if not arq or not arq.filename.lower().endswith(".pdf"):
        abort(400, "Envie um arquivo PDF.")
    try:
        leitura = ler_pdf(io.BytesIO(arq.read()))
    except Exception:
        abort(400, "Não consegui ler esse PDF. Ele é o relatório de lucratividade do Phoenix?")
    if leitura.vendas.empty:
        abort(400, "Não encontrei vendas nesse PDF. Confira se é o relatório de lucratividade.")
    r = analisar(leitura.vendas)
    return render_template_string(PAGINA, r=r, periodo=leitura.periodo, avisos=leitura.avisos, xlsx=_xlsx(r, leitura.periodo))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
