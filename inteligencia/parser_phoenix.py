"""Lê o 'Relatório de lucratividade' do Phoenix Commerce (PDF) e devolve uma tabela.

Cada linha da tabela é uma venda de um produto em um dia.
Colunas: codigo, produto, data, un, qtde, vlr_unit, total, custo, lucro, margem

Obs.: 'custo' e 'lucro' são valores TOTAIS da linha (não por unidade), do jeito
que o relatório do Phoenix mostra.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

import pandas as pd

NUM = r"-?(?:\d{1,3}(?:\.\d{3})+|\d+),\d+"  # 1.234,56  |  12,5  |  -3,40

QTD = r"-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?"  # 1 | 254 | 0,87 | 1.200

RE_PRODUTO = re.compile(r"^(\d{6})\s*(.+)$")
RE_VENDA = re.compile(
    rf"^(\d{{2}}/\d{{2}}/\d{{2}})\s+([A-Za-z]{{1,4}})\s+({QTD})\s+({NUM})\s+({NUM})\s+({NUM})\s+({NUM})\s+({NUM})"
)
RE_TOTAL = re.compile(rf"^Total\s*:\s*({NUM})\s+({NUM})\s+({NUM})\s+({NUM})")
RE_PERIODO = re.compile(r"Relat[oó]rio de lucratividade em\s+(.+)", re.IGNORECASE)

COLUNAS = ["codigo", "produto", "data", "un", "qtde", "vlr_unit", "total", "custo", "lucro", "margem"]


def _num(txt: str) -> float:
    return float(txt.replace(".", "").replace(",", "."))


@dataclass
class Leitura:
    vendas: pd.DataFrame
    periodo: str = ""
    total_relatorio: dict = field(default_factory=dict)  # totais impressos no fim do relatório
    avisos: list = field(default_factory=list)


def parse_linhas(linhas: list[str]) -> Leitura:
    """Transforma as linhas de texto do relatório em uma tabela (DataFrame)."""
    registros, avisos, nao_lidas = [], [], []
    codigo = produto = None
    periodo = ""
    total_rel: dict = {}

    for bruto in linhas:
        linha = bruto.strip()
        if not linha:
            continue

        m = RE_PERIODO.search(linha)
        if m and not periodo:
            periodo = m.group(1).strip()
            continue

        m = RE_TOTAL.match(linha)
        if m:
            total_rel = dict(zip(["total", "custo", "lucro", "margem"], map(_num, m.groups())))
            continue

        m = RE_VENDA.match(linha)
        if m:
            if codigo is None:
                avisos.append(f"Venda sem produto identificado: {linha[:60]}")
                continue
            data, un, qtde, vlr, total, custo, lucro, margem = m.groups()
            registros.append(
                [codigo, produto, pd.to_datetime(data, format="%d/%m/%y"), un.upper(),
                 _num(qtde), _num(vlr), _num(total), _num(custo), _num(lucro), _num(margem)]
            )
            continue

        if re.match(r"^\d{2}/\d{2}/\d{2}\s", linha):
            nao_lidas.append(linha)  # parece uma venda, mas o formato não bateu
            continue

        # Linhas de cabeçalho, subtotais e rodapé são ignoradas
        if linha.startswith(("Subtotal", "Grupo:", "SubGrupo:", "Produto Data", "Página", "Impress", "CNPJ")):
            continue

        m = RE_PRODUTO.match(linha)
        if m:
            codigo, produto = m.group(1), m.group(2).strip()

    if nao_lidas:
        avisos.append(f"{len(nao_lidas)} linha(s) parecem vendas mas não foram lidas (formato diferente do esperado). "
                      f"Exemplo: {nao_lidas[0][:70]}")
    df = pd.DataFrame(registros, columns=COLUNAS)
    return Leitura(vendas=df, periodo=periodo, total_relatorio=total_rel, avisos=avisos)


def ler_pdf(caminho) -> Leitura:
    """Abre o PDF do Phoenix e lê todas as páginas."""
    import pdfplumber

    linhas: list[str] = []
    with pdfplumber.open(caminho) as pdf:
        for pagina in pdf.pages:
            linhas.extend((pagina.extract_text() or "").splitlines())
    leitura = parse_linhas(linhas)
    leitura.avisos.extend(conferir(leitura))
    return leitura


def conferir(leitura: Leitura, tolerancia: float = 1.0) -> list[str]:
    """Compara a soma das linhas lidas com o 'Total' impresso no relatório."""
    avisos = []
    tr, df = leitura.total_relatorio, leitura.vendas
    if not tr:
        return ["Não encontrei a linha 'Total' no fim do relatório; não foi possível conferir."]
    for chave in ("total", "custo", "lucro"):
        lido = round(df[chave].sum(), 2)
        if abs(lido - tr[chave]) > tolerancia:
            avisos.append(f"Divergência em '{chave}': lido {lido:,.2f} x relatório {tr[chave]:,.2f}")
    return avisos
