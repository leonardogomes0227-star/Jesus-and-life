"""Testes com dados de exemplo inventados (o relatório real é privado e não vai no projeto)."""
from inteligencia.analise import alertas, analisar, curva_abc, por_produto
from inteligencia.parser_phoenix import conferir, parse_linhas

AMOSTRA = """
Relatório de lucratividade em Dezembro/2026
Produto Data UN Qtde. Vlr.Unitário Total R$ Custos R$ Lucro % Valor NF R$
Grupo: GERAL
SubGrupo: GERAL
000001 ARROZ TIPO 1 5KG
08/12/26 UN 1 20,00 20,00 14,00 6,00 30,00
09/12/26 UN 2 20,00 40,00 28,00 12,00 30,00
Subtotal do produto: 60,00 42,00 18,00 30,00
000002 CARTELA OVO C/12
08/12/26 UN 1 14,00 14,00 20,00 -6,00 -42,86
Subtotal do produto: 14,00 20,00 -6,00 -42,86
000003 TOMATE KG
09/12/26 KG 0,5 10,00 5,00 1,00 4,00 80,00
Subtotal do produto: 5,00 1,00 4,00 80,00
000004 WHISKY 900ML
09/12/26 UN 10 30,00 300,00 210,00 90,00 30,00
Subtotal do produto: 300,00 210,00 90,00 30,00
Total : 379,00 273,00 106,00 27,97
"""


def _ler():
    return parse_linhas(AMOSTRA.splitlines())


def test_le_todas_as_vendas_e_o_periodo():
    leitura = _ler()
    assert leitura.periodo == "Dezembro/2026"
    assert len(leitura.vendas) == 5
    assert leitura.vendas["total"].sum() == 379.00


def test_quantidade_inteira_e_decimal():
    qtdes = sorted(_ler().vendas["qtde"].tolist())
    assert qtdes == [0.5, 1, 1, 2, 10]


def test_conferencia_com_total_do_relatorio():
    assert conferir(_ler()) == []


def test_conferencia_acusa_divergencia():
    leitura = _ler()
    leitura.total_relatorio["total"] = 500.0
    assert any("total" in a for a in conferir(leitura))


def test_margem_por_produto():
    prod = por_produto(_ler().vendas).set_index("produto")
    assert prod.loc["ARROZ TIPO 1 5KG", "margem_pct"] == 30.0
    assert prod.loc["CARTELA OVO C/12", "lucro"] == -6.0


def test_alertas_prejuizo_e_venda_atipica():
    df = _ler().vendas
    tipos = set(alertas(df, por_produto(df))["tipo"])
    assert "PREJUÍZO" in tipos and "VENDA ATÍPICA" in tipos


def test_curva_abc_primeiro_produto_e_A():
    abc = curva_abc(por_produto(_ler().vendas))
    assert abc.iloc[0]["produto"] == "WHISKY 900ML" and abc.iloc[0]["classe"] == "A"
    assert "CARTELA OVO C/12" not in set(abc["produto"])  # prejuízo não entra na curva


def test_resumo():
    r = analisar(_ler().vendas)["resumo"]
    assert r["vendas"] == 379.0 and r["lucro"] == 106.0 and r["dias_com_venda"] == 2
