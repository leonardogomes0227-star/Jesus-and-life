"""Gera um PDF de teste no formato do 'Relatório de lucratividade' do Phoenix, com dados INVENTADOS.

Uso (precisa do reportlab, que não faz parte do site):  python scripts/gerar_relatorio_teste.py
Saída: static/relatorio-teste-phoenix.pdf (dezembro) e static/relatorio-teste-mes-anterior.pdf (novembro)
"""
import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))
from inteligencia.exemplo import vendas_de_exemplo  # noqa: E402


def br(v, casas=2):
    return f"{v:,.{casas}f}".replace(",", "X").replace(".", ",").replace("X", ".")


MESES = {12: ("Dezembro/2026", "relatorio-teste-phoenix.pdf"), 11: ("Novembro/2026", "relatorio-teste-mes-anterior.pdf")}


def linhas_do_relatorio(mes):
    df = vendas_de_exemplo(mes).sort_values(["codigo", "data"])
    out = [f"Relatório de lucratividade em {MESES[mes][0]}", "Produto Data UN Qtde. Vlr.Unitário Total R$ Custos R$ Lucro % Valor NF R$",
           "Grupo: GERAL", "SubGrupo: GERAL"]
    for (cod, nome), g in df.groupby(["codigo", "produto"], sort=True):
        out.append(f"{cod} {nome}")
        for r in g.itertuples():
            marg = r.lucro / r.total * 100
            out.append(f"{r.data:%d/%m/%y} UN {br(r.qtde, 0)} {br(r.total / r.qtde)} {br(r.total)} {br(r.custo)} {br(r.lucro)} {br(marg)}")
        out.append(f"Subtotal do produto: {br(g.total.sum())} {br(g.custo.sum())} {br(g.lucro.sum())} {br(g.lucro.sum() / g.total.sum() * 100)}")
    t, c, l = df.total.sum(), df.custo.sum(), df.lucro.sum()
    out.append(f"Total : {br(t)} {br(c)} {br(l)} {br(l / t * 100)}")
    return out


def gerar(mes):
    saida = RAIZ / "static" / MESES[mes][1]
    linhas = linhas_do_relatorio(mes)
    por_pagina = 62
    paginas = [linhas[i:i + por_pagina] for i in range(0, len(linhas), por_pagina)]
    c = canvas.Canvas(str(saida), pagesize=A4)
    c.setTitle("Relatório de lucratividade (EXEMPLO)")
    for n, pg in enumerate(paginas, 1):
        c.setFont("Helvetica-Oblique", 8)
        c.drawString(40, 815, "ARQUIVO DE TESTE · dados inventados · mercado fictício")
        c.setFont("Courier", 9)
        y = 795
        for ln in pg:
            c.drawString(40, y, ln)
            y -= 12
        c.setFont("Helvetica", 8)
        c.drawString(40, 25, f"Página {n} de {len(paginas)}")
        c.showPage()
    c.save()
    print(saida, len(paginas), "páginas")


def main():
    for mes in MESES:
        gerar(mes)


if __name__ == "__main__":
    main()
