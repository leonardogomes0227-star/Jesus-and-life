"""Painel web local.  Rodar:  python app.py   e abrir  http://127.0.0.1:5000

Importante: roda SÓ no seu computador (127.0.0.1). Os dados do mercado não saem daqui.
"""
import re
import tempfile
import uuid
from pathlib import Path

from flask import Flask, abort, render_template_string, request, send_file

from inteligencia.analise import analisar
from inteligencia.exportar import para_excel
from inteligencia.formato import brl
from inteligencia.parser_phoenix import ler_pdf

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 30 * 1024 * 1024  # 30 MB
PASTA = Path(tempfile.gettempdir()) / "inteligencia_mercado"
PASTA.mkdir(exist_ok=True)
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
 .aviso{background:#fff4e5;border-left:4px solid #f79009;padding:10px 14px;margin:12px 0}
 .barra{background:#d9e4ee;height:10px;border-radius:5px}.barra i{display:block;height:10px;background:#1b8a7a;border-radius:5px}
 button,.botao{background:#1b8a7a;color:#fff;border:0;padding:10px 16px;border-radius:8px;font-size:1em;text-decoration:none;cursor:pointer}
</style>
<header><h2 style="margin:0">Inteligência do Mercado</h2><small>Análise do relatório de lucratividade (Phoenix Commerce)</small></header>
<main>
{% if not r %}
 <p>Envie o PDF do <b>Relatório de lucratividade</b> (com "Ver custos" marcado).</p>
 <form method="post" enctype="multipart/form-data" action="/analisar">
  <input type="file" name="pdf" accept="application/pdf" required> <button>Analisar</button>
 </form>
{% else %}
 <h3>{{ periodo }}</h3>
 {% for a in avisos %}<div class="aviso">⚠ {{ a }}</div>{% endfor %}
 <div class="cards">
  <div class="card"><b>{{ r.resumo.vendas|brl }}</b><span>Vendas</span></div>
  <div class="card"><b>{{ r.resumo.lucro|brl }}</b><span>Lucro</span></div>
  <div class="card"><b>{{ r.resumo.margem_pct|pct }}</b><span>Margem</span></div>
  <div class="card"><b>{{ r.resumo.venda_media_dia|brl }}</b><span>Venda média por dia ({{ r.resumo.dias_com_venda }} dias)</span></div>
 </div>
 <a class="botao" href="/baixar/{{ id }}">Baixar planilha Excel</a> &nbsp; <a href="/">Analisar outro</a>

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


@app.get("/")
def inicio():
    return render_template_string(PAGINA, r=None)


@app.post("/analisar")
def analisar_pdf():
    arq = request.files.get("pdf")
    if not arq or not arq.filename.lower().endswith(".pdf"):
        abort(400, "Envie um arquivo PDF.")
    codigo = uuid.uuid4().hex
    caminho_pdf = PASTA / f"{codigo}.pdf"
    arq.save(caminho_pdf)
    try:
        leitura = ler_pdf(str(caminho_pdf))
    except Exception:
        abort(400, "Não consegui ler esse PDF. Ele é o relatório de lucratividade do Phoenix?")
    finally:
        caminho_pdf.unlink(missing_ok=True)  # não guardamos o PDF original
    if leitura.vendas.empty:
        abort(400, "Não encontrei vendas nesse PDF. Confira se é o relatório de lucratividade.")
    r = analisar(leitura.vendas)
    para_excel(r, str(PASTA / f"{codigo}.xlsx"), leitura.periodo)
    return render_template_string(PAGINA, r=r, periodo=leitura.periodo, avisos=leitura.avisos, id=codigo)


@app.get("/baixar/<codigo>")
def baixar(codigo):
    if not re.fullmatch(r"[0-9a-f]{32}", codigo):
        abort(404)
    arq = PASTA / f"{codigo}.xlsx"
    if not arq.exists():
        abort(404)
    return send_file(arq, as_attachment=True, download_name="analise_mercado.xlsx")


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
