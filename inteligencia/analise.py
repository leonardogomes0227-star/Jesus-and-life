"""Cálculos gerenciais em cima da tabela de vendas (margem, curva ABC, alertas)."""
from __future__ import annotations

import pandas as pd

from .formato import brl


def _p(v: float) -> str:
    return f"{v:.1f}".replace(".", ",") + "%"


# Metas de margem SUGERIDAS por grupo de produto (ponto de partida: ajustar com quem conhece o mercado).
METAS_MARGEM = {"Bebidas": 18.0, "Hortifruti": 25.0, "Açougue": 12.0, "Padaria": 30.0,
                "Limpeza": 15.0, "Laticínios e frios": 10.0, "Mercearia": 12.0}
PALAVRAS = {
    "Bebidas": ("CERVEJA", "REFRIGERANTE", "WHISKY", "VINHO", "SUCO", "ÁGUA", "AGUA", "VODKA", "CACHAÇA"),
    "Hortifruti": ("TOMATE", "BANANA", "CEBOLA", "BATATA", "ALFACE", "LARANJA", "MAÇÃ", "MACA", "LIMÃO"),
    "Açougue": ("CARNE", "FRANGO", "LINGUIÇA", "COSTELA", "BOVINO", "SUÍNO"),
    "Padaria": ("PÃO", "PAO ", "BOLO", "BISNAGA"),
    "Limpeza": ("DETERGENTE", "SABÃO", "SABAO", "AMACIANTE", "DESINFETANTE", "PAPEL HIG", "ÁGUA SANIT"),
    "Laticínios e frios": ("LEITE", "QUEIJO", "MARGARINA", "IOGURTE", "PRESUNTO", "MANTEIGA", "REQUEIJÃO"),
}


def categoria(produto: str) -> str:
    nome = produto.upper()
    for cat, palavras in PALAVRAS.items():
        if any(p in nome for p in palavras):
            return cat
    return "Mercearia"


def resumo(df: pd.DataFrame) -> dict:
    vendas, custo, lucro = df["total"].sum(), df["custo"].sum(), df["lucro"].sum()
    dias = df["data"].nunique()
    return {
        "vendas": round(vendas, 2),
        "custo": round(custo, 2),
        "lucro": round(lucro, 2),
        "margem_pct": round(lucro / vendas * 100, 2) if vendas else 0.0,
        "dias_com_venda": int(dias),
        "venda_media_dia": round(vendas / dias, 2) if dias else 0.0,
        "produtos_vendidos": int(df["codigo"].nunique()),
    }


def por_produto(df: pd.DataFrame) -> pd.DataFrame:
    g = df.groupby(["codigo", "produto"], as_index=False).agg(
        qtde=("qtde", "sum"), vendas=("total", "sum"), custo=("custo", "sum"), lucro=("lucro", "sum")
    )
    g["margem_pct"] = (g["lucro"] / g["vendas"] * 100).where(g["vendas"] != 0, 0).round(2)
    return g.sort_values("lucro", ascending=False).reset_index(drop=True).round(2)


def por_dia(df: pd.DataFrame) -> pd.DataFrame:
    g = df.groupby("data", as_index=False).agg(vendas=("total", "sum"), custo=("custo", "sum"), lucro=("lucro", "sum"))
    g["margem_pct"] = (g["lucro"] / g["vendas"] * 100).where(g["vendas"] != 0, 0).round(2)
    return g.round({"vendas": 2, "custo": 2, "lucro": 2, "margem_pct": 2})


def curva_abc(prod: pd.DataFrame, base: str = "lucro", corte_a: float = 80, corte_b: float = 95) -> pd.DataFrame:
    """A = produtos que somam 80% do lucro; B = até 95%; C = o resto."""
    p = prod[prod[base] > 0].sort_values(base, ascending=False).copy()
    total = p[base].sum()
    p["acumulado_pct"] = (p[base].cumsum() / total * 100).round(2) if total else 0
    # classe pelo acumulado ANTES do produto: o primeiro produto sempre é A
    antes = p["acumulado_pct"] - (p[base] / total * 100 if total else 0)
    p["classe"] = antes.apply(lambda x: "A" if x < corte_a else ("B" if x < corte_b else "C"))
    return p.reset_index(drop=True)


def _preco_para_meta(r, meta: float) -> str:
    """Preço médio necessário para chegar na meta de margem (custo e preço por unidade)."""
    if not r["qtde"] or r["qtde"] <= 0:
        return ""
    custo_un, preco_un = r["custo"] / r["qtde"], r["vendas"] / r["qtde"]
    novo = custo_un / (1 - meta / 100)
    return f" Para chegar a {meta:.0f}% o preço médio teria de ir de {brl(preco_un)} para {brl(novo)}."


def alertas(df: pd.DataFrame, prod: pd.DataFrame, margem_minima: float | None = None, venda_atipica_pct: float = 5.0) -> pd.DataFrame:
    """Lista o que merece conferência. Nenhum alerta é prova de erro: é um convite a olhar.

    margem_minima=None usa a meta sugerida de cada grupo (METAS_MARGEM); um número vale para todos.
    """
    itens = []
    total = df["total"].sum()

    for _, r in prod.iterrows():
        cat = categoria(r["produto"])
        meta = METAS_MARGEM[cat] if margem_minima is None else margem_minima
        razao_custo = r["custo"] / r["vendas"] if r["vendas"] else 0
        if razao_custo >= 1.5:
            itens.append((r["codigo"], r["produto"], "CUSTO SUSPEITO",
                          f"O custo é {razao_custo:.1f}x o preço de venda. Parece o preço da caixa cadastrado como se fosse da unidade: confira o cadastro."))
        elif r["lucro"] < 0:
            itens.append((r["codigo"], r["produto"], "PREJUÍZO",
                          f"Margem {_p(r['margem_pct'])}. Se não foi promoção, o custo pode estar cadastrado errado (ex.: preço da caixa como se fosse da unidade)."
                          + _preco_para_meta(r, meta)))
        elif r["margem_pct"] < meta:
            itens.append((r["codigo"], r["produto"], "MARGEM BAIXA",
                          f"Margem de {_p(r['margem_pct'])}, abaixo da meta de {meta:.0f}% para {cat.lower()}." + _preco_para_meta(r, meta)))

    if total:
        grandes = df[df["total"] / total * 100 >= venda_atipica_pct]
        for _, r in grandes.iterrows():
            itens.append((r["codigo"], r["produto"], "VENDA ATÍPICA",
                          f"Venda única de {brl(r['total'])} em {r['data']:%d/%m} ({r['total'] / total * 100:.0f}% do período). Atacado ou erro de digitação?"))

    ordem = {"PREJUÍZO": 0, "CUSTO SUSPEITO": 1, "VENDA ATÍPICA": 2, "MARGEM BAIXA": 3}
    itens.sort(key=lambda i: ordem[i[2]])
    return pd.DataFrame(itens, columns=["codigo", "produto", "tipo", "detalhe"])


def impacto(prod: pd.DataFrame) -> dict:
    """Quanto dinheiro está escapando no período: prejuízo + o que faltou para a meta de margem."""
    prejuizo = abaixo = 0.0
    n_prej = n_baixa = 0
    for _, r in prod.iterrows():
        meta = METAS_MARGEM[categoria(r["produto"])]
        if r["lucro"] < 0:
            n_prej += 1
            prejuizo += -r["lucro"]
            abaixo += meta / 100 * r["vendas"]  # além de zerar o prejuízo, falta chegar na meta
        elif r["margem_pct"] < meta:
            n_baixa += 1
            abaixo += (meta - r["margem_pct"]) / 100 * r["vendas"]
    return {"prejuizo": round(prejuizo, 2), "abaixo_meta": round(abaixo, 2), "total": round(prejuizo + abaixo, 2),
            "n_prejuizo": n_prej, "n_margem_baixa": n_baixa}


def comparar(atual: dict, anterior: dict) -> dict:
    """Compara duas análises (mês atual x mês anterior)."""
    ra, rb = atual["resumo"], anterior["resumo"]

    def delta(chave):
        return {"atual": ra[chave], "anterior": rb[chave], "dif": round(ra[chave] - rb[chave], 2),
                "pct": round((ra[chave] - rb[chave]) / rb[chave] * 100, 1) if rb[chave] else 0.0}

    m = atual["produtos"].merge(anterior["produtos"], on=["codigo", "produto"], suffixes=("", "_ant"), how="outer").fillna(0)
    m["dif_margem"] = (m["margem_pct"] - m["margem_pct_ant"]).round(2)
    m["dif_lucro"] = (m["lucro"] - m["lucro_ant"]).round(2)
    ambos = m[(m["vendas"] > 0) & (m["vendas_ant"] > 0)]
    novos_prejuizos = m[(m["lucro"] < 0) & (m["lucro_ant"] >= 0) & (m["vendas_ant"] > 0)]
    resolvidos = m[(m["lucro"] >= 0) & (m["lucro_ant"] < 0) & (m["vendas"] > 0)]
    return {
        "vendas": delta("vendas"), "lucro": delta("lucro"),
        "margem": {"atual": ra["margem_pct"], "anterior": rb["margem_pct"], "dif": round(ra["margem_pct"] - rb["margem_pct"], 2)},
        "melhoraram": ambos[ambos["dif_margem"] > 0].sort_values("dif_margem", ascending=False).head(5),
        "pioraram": ambos[ambos["dif_margem"] < 0].sort_values("dif_margem").head(5),
        "novos_prejuizos": novos_prejuizos, "resolvidos": resolvidos,
        "maiores_lucro": m[m["dif_lucro"] > 0].sort_values("dif_lucro", ascending=False).head(5),
        "menores_lucro": m[m["dif_lucro"] < 0].sort_values("dif_lucro").head(5),
    }


def analisar(df: pd.DataFrame) -> dict:
    prod = por_produto(df)
    return {
        "resumo": resumo(df),
        "produtos": prod,
        "dias": por_dia(df),
        "abc": curva_abc(prod),
        "alertas": alertas(df, prod),
        "impacto": impacto(prod),
    }
