"""Site de apresentação + painel.  Local:  python app.py  ->  http://127.0.0.1:5000   |   Online: Vercel.

Nada é guardado no servidor: o PDF e a planilha existem só durante o pedido.
"""
import base64
import io
from pathlib import Path

from flask import Flask, abort, render_template, request

from inteligencia.analise import analisar
from inteligencia.exemplo import vendas_de_exemplo
from inteligencia.exportar import para_excel
from inteligencia.formato import brl
from inteligencia.parser_phoenix import ler_pdf

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 4 * 1024 * 1024  # 4 MB (limite de envio da Vercel é 4,5 MB)


def _pct(v):
    return f"{v:.1f}".replace(".", ",") + "%"


app.jinja_env.filters["brl"] = brl
app.jinja_env.filters["brl0"] = lambda v: brl(round(v)).rsplit(",", 1)[0]
app.jinja_env.filters["pct"] = _pct


def _nome(t):
    """ARROZ TIPO 1 5KG -> Arroz Tipo 1 5kg (sem estragar 'de', unidades e 'C/12')."""
    out = []
    for w in t.split():
        if any(c.isdigit() for c in w):
            out.append(w.upper() if "/" in w or w.isdigit() else w.lower())
        elif w.lower() in {"de", "do", "da", "c", "com", "e"}:
            out.append(w.lower())
        else:
            out.append(w.capitalize() if len(w) > 2 else w.lower())
    return " ".join(out)


app.jinja_env.filters["nome"] = _nome


def _xlsx(r, periodo):
    buf = io.BytesIO()
    para_excel(r, buf, periodo)
    return base64.b64encode(buf.getvalue()).decode()


def painel(r):
    """Prepara os números para as telas (barras, alertas, dias)."""
    abc, prod, dias = r["abc"], r["produtos"], r["dias"]
    maior = abc["lucro"].max() if len(abc) else 1
    top = [dict(produto=x.produto, lucro=x.lucro, margem=x.margem_pct, classe=x.classe, acum=x.acumulado_pct,
                largura=max(2, round(x.lucro / maior * 100))) for x in abc.head(12).itertuples()]
    maior_dia = dias["vendas"].max() if len(dias) else 1
    barras = [dict(rotulo=f"{d.data:%d/%m}", vendas=d.vendas, altura=max(3, round(d.vendas / maior_dia * 100)))
              for d in dias.itertuples()]
    al = [dict(produto=a.produto, tipo=a.tipo, detalhe=a.detalhe, css=a.tipo.split()[0].lower())
          for a in r["alertas"].itertuples()]
    return dict(r=r, top=top, barras=barras, alertas=al, n_a=int((abc["classe"] == "A").sum()),
                n_prod=len(prod), n_prejuizo=sum(1 for a in al if a["tipo"] == "PREJUÍZO"),
                produtos=prod.head(15).itertuples())


@app.get("/")
def inicio():
    r = analisar(vendas_de_exemplo())
    p = painel(r)
    prod = r["produtos"]
    cupom = list(prod.head(3).itertuples()) + list(prod[prod["lucro"] < 0].head(1).itertuples()) \
        + list(prod[(prod["lucro"] > 0)].sort_values("margem_pct").head(1).itertuples())
    return render_template("index.html", p=p, cupom=cupom, xlsx=_xlsx(r, "Exemplo"))


@app.get("/demo")
def demonstracao():
    r = analisar(vendas_de_exemplo())
    return render_template("resultado.html", p=painel(r), demo="DEMONSTRAÇÃO", avisos=[],
                           periodo="Exemplo: dezembro/2026 (dados inventados)", xlsx=_xlsx(r, "Exemplo"))


ARQUIVO_TESTE = Path(__file__).parent / "static" / "relatorio-teste-phoenix.pdf"


@app.get("/analisar-teste")
def analisar_arquivo_de_teste():
    """Analisa o PDF de teste (dados inventados) sem precisar enviar nada."""
    return _responder(ler_pdf(str(ARQUIVO_TESTE)), teste=True)


@app.post("/analisar")
def analisar_pdf():
    arq = request.files.get("pdf")
    if not arq or not arq.filename.lower().endswith(".pdf"):
        abort(400, "Envie um arquivo PDF.")
    try:
        leitura = ler_pdf(io.BytesIO(arq.read()))
    except Exception:
        abort(400, "Não consegui ler esse PDF. Ele é o relatório de lucratividade do Phoenix?")
    return _responder(leitura)


def _responder(leitura, teste=False):
    if leitura.vendas.empty:
        abort(400, "Não encontrei vendas nesse PDF. Confira se é o relatório de lucratividade.")
    r = analisar(leitura.vendas)
    return render_template("resultado.html", p=painel(r), demo="ARQUIVO DE TESTE" if teste else "", avisos=leitura.avisos,
                           periodo=leitura.periodo, xlsx=_xlsx(r, leitura.periodo))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
