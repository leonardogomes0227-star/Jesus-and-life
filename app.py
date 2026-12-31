"""Site de apresentação + painel.  Local:  python app.py  ->  http://127.0.0.1:5000   |   Online: Vercel.

Nada é guardado no servidor: o PDF e a planilha existem só durante o pedido.
Enviar relatório REAL exige senha (variável de ambiente APP_SENHA). Sem a variável, o envio real fica bloqueado.
A demonstração e os arquivos de teste (dados inventados) são abertos.
"""
import base64
import hashlib
import hmac
import io
import os
import time
from datetime import timedelta
from pathlib import Path

from flask import Flask, abort, redirect, render_template, request, send_from_directory, session, url_for

from inteligencia.analise import analisar, comparar, METAS_MARGEM
from inteligencia.exemplo import vendas_de_exemplo
from inteligencia.exportar import para_excel
from inteligencia.formato import brl
from inteligencia.parser_phoenix import ler_pdf

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024  # 2 PDFs de até ~4 MB (limite de envio da Vercel é 4,5 MB por pedido)
SENHA = os.environ.get("APP_SENHA", "")
app.secret_key = hashlib.sha256(("im|" + SENHA).encode()).digest() if SENHA else os.urandom(32)
app.config.update(SESSION_COOKIE_HTTPONLY=True, SESSION_COOKIE_SAMESITE="Lax", SESSION_COOKIE_SECURE=not app.debug,
                  PERMANENT_SESSION_LIFETIME=timedelta(hours=8))
STATIC = Path(__file__).parent / "static"


def _pct(v):
    return f"{v:.1f}".replace(".", ",") + "%"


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


def _sinal(v, casas=1):
    t = f"{abs(v):,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")
    return ("+" if v > 0 else "−" if v < 0 else "") + t


app.jinja_env.filters["brl"] = brl
app.jinja_env.filters["brl0"] = lambda v: brl(round(v)).rsplit(",", 1)[0]
app.jinja_env.filters["pct"] = _pct
app.jinja_env.filters["nome"] = _nome
app.jinja_env.filters["sinal"] = _sinal


@app.context_processor
def _contexto():
    return {"liberado": bool(session.get("ok")), "senha_configurada": bool(SENHA)}


def _xlsx(r, periodo):
    buf = io.BytesIO()
    para_excel(r, buf, periodo)
    return base64.b64encode(buf.getvalue()).decode()


def _exigir_senha():
    if not session.get("ok"):
        return redirect(url_for("entrar", volta=request.path))
    return None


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
                produtos=prod.head(15).itertuples(), imp=r["impacto"])


def _ler_arquivo(arq):
    if not arq or not arq.filename.lower().endswith(".pdf"):
        abort(400, "Envie um arquivo PDF.")
    try:
        leitura = ler_pdf(io.BytesIO(arq.read()))
    except Exception:
        abort(400, "Não consegui ler esse PDF. Ele é o relatório de lucratividade do Phoenix?")
    if leitura.vendas.empty:
        abort(400, "Não encontrei vendas nesse PDF. Confira se é o relatório de lucratividade.")
    return leitura


def _resumo_comparacao(c):
    return {k: c[k] for k in ("vendas", "lucro", "margem")}


@app.get("/")
def inicio():
    return render_template("conferencia.html")


@app.get("/sw.js")
def service_worker():
    resp = send_from_directory(STATIC / "conf", "sw.js", mimetype="text/javascript")
    resp.headers["Service-Worker-Allowed"] = "/"
    resp.headers["Cache-Control"] = "no-cache"
    return resp


@app.get("/manifest.webmanifest")
def manifesto():
    return send_from_directory(STATIC / "conf", "manifest.webmanifest", mimetype="application/manifest+json")


@app.get("/estilos")
def estilos():
    return render_template("estilos.html")


@app.get("/plano")
def plano():
    return render_template("plano.html")


@app.get("/mercado")
def mercado():
    r = analisar(vendas_de_exemplo(12))
    ant = analisar(vendas_de_exemplo(11))
    prod = r["produtos"]
    cupom = list(prod.head(3).itertuples()) + list(prod[prod["lucro"] < 0].head(1).itertuples()) \
        + list(prod[(prod["lucro"] > 0)].sort_values("margem_pct").head(1).itertuples())
    return render_template("mercado.html", p=painel(r), cupom=cupom, xlsx=_xlsx(r, "Exemplo"),
                           comp=comparar(r, ant), metas=METAS_MARGEM, n_linhas=len(vendas_de_exemplo(12)))


@app.get("/demo")
def demonstracao():
    r = analisar(vendas_de_exemplo(12))
    return render_template("resultado.html", p=painel(r), demo="DEMONSTRAÇÃO", avisos=[],
                           periodo="Exemplo: dezembro/2026 (dados inventados)", xlsx=_xlsx(r, "Exemplo"))


@app.get("/roteiro")
def roteiro():
    return render_template("roteiro.html")


# ---------- acesso (senha) ----------
@app.route("/entrar", methods=["GET", "POST"])
def entrar():
    erro = ""
    if request.method == "POST" and SENHA:
        if hmac.compare_digest(request.form.get("senha", "").encode(), SENHA.encode()):
            session.permanent = True
            session["ok"] = True
            volta = request.args.get("volta", "/")
            return redirect(volta if volta.startswith("/") and not volta.startswith("//") else "/")
        time.sleep(1.5)  # freia tentativa em série
        erro = "Senha incorreta."
    return render_template("entrar.html", erro=erro)


@app.get("/sair")
def sair():
    session.clear()
    return redirect("/")


# ---------- análise de um relatório ----------
def _responder(leitura, teste=False):
    r = analisar(leitura.vendas)
    return render_template("resultado.html", p=painel(r), demo="ARQUIVO DE TESTE" if teste else "", avisos=leitura.avisos,
                           periodo=leitura.periodo, xlsx=_xlsx(r, leitura.periodo))


@app.get("/analisar-teste")
def analisar_arquivo_de_teste():
    """Analisa o PDF de teste (dados inventados) sem precisar enviar nada."""
    return _responder(ler_pdf(str(STATIC / "relatorio-teste-phoenix.pdf")), teste=True)


@app.post("/analisar")
def analisar_pdf():
    if (negado := _exigir_senha()):
        return negado
    return _responder(_ler_arquivo(request.files.get("pdf")))


# ---------- mês contra mês ----------
def _responder_comparacao(la, lb, teste=False):
    ra, rb = analisar(la.vendas), analisar(lb.vendas)
    return render_template("comparacao.html", c=comparar(ra, rb), pa=la.periodo, pb=lb.periodo, avisos=la.avisos + lb.avisos,
                           demo="ARQUIVOS DE TESTE" if teste else "", ia=ra["impacto"], ib=rb["impacto"])


@app.get("/comparar")
def comparar_pagina():
    return render_template("comparar.html")


@app.get("/comparar-teste")
def comparar_teste():
    return _responder_comparacao(ler_pdf(str(STATIC / "relatorio-teste-phoenix.pdf")),
                                 ler_pdf(str(STATIC / "relatorio-teste-mes-anterior.pdf")), teste=True)


@app.post("/comparar")
def comparar_pdfs():
    if (negado := _exigir_senha()):
        return negado
    return _responder_comparacao(_ler_arquivo(request.files.get("atual")), _ler_arquivo(request.files.get("anterior")))


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
