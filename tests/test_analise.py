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


def test_custo_suspeito_quando_custo_e_muito_maior_que_o_preco():
    import pandas as pd
    df = pd.DataFrame([{"data": pd.Timestamp("2026-12-01"), "codigo": "000001", "produto": "AZEITE 500ML", "qtde": 2,
                        "total": 80.0, "custo": 176.0, "lucro": -96.0}])
    tipos = set(alertas(df, por_produto(df))["tipo"])
    assert "CUSTO SUSPEITO" in tipos and "PREJUÍZO" not in tipos


def test_meta_de_margem_por_grupo_e_preco_sugerido():
    import pandas as pd
    df = pd.DataFrame([{"data": pd.Timestamp("2026-12-01"), "codigo": "000002", "produto": "LEITE INTEGRAL 1L", "qtde": 10,
                        "total": 100.0, "custo": 92.0, "lucro": 8.0}])
    a = alertas(df, por_produto(df))
    baixa = a[a["tipo"] == "MARGEM BAIXA"].iloc[0]["detalhe"]
    assert "meta de 10%" in baixa and "R$ 10,22" in baixa


def test_impacto_soma_prejuizo_e_falta_para_a_meta():
    from inteligencia.analise import impacto
    imp = impacto(por_produto(_ler().vendas))
    assert imp["n_prejuizo"] == 1 and imp["prejuizo"] == 6.0 and imp["total"] > 6.0


def test_comparar_meses():
    from inteligencia.analise import comparar
    a = analisar(_ler().vendas)
    c = comparar(a, a)
    assert c["lucro"]["dif"] == 0 and c["novos_prejuizos"].empty


def test_parser_avisa_linha_de_venda_que_nao_foi_lida():
    l = parse_linhas(["Relatório de lucratividade em Dezembro/2026", "000001 ARROZ", "08/12/26 UN 1 20,00 20,00 14,00"])
    assert any("não foram lidas" in a for a in l.avisos)
