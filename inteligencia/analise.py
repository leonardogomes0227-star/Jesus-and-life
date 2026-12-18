"""Cálculos gerenciais em cima da tabela de vendas (margem, curva ABC, alertas)."""
from __future__ import annotations

import pandas as pd

from .formato import brl


def _p(v: float) -> str:
    return f"{v:.1f}".replace(".", ",") + "%"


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


def alertas(df: pd.DataFrame, prod: pd.DataFrame, margem_minima: float = 10.0, venda_atipica_pct: float = 5.0) -> pd.DataFrame:
    """Lista o que merece conferência. Nenhum alerta é prova de erro: é um convite a olhar."""
    itens = []
    total = df["total"].sum()

    for _, r in prod.iterrows():
        if r["lucro"] < 0:
            itens.append((r["codigo"], r["produto"], "PREJUÍZO",
                          f"Margem {_p(r['margem_pct'])}. Se não foi promoção, o custo pode estar cadastrado errado (ex.: preço da caixa como se fosse da unidade)."))
        elif r["margem_pct"] < margem_minima:
            itens.append((r["codigo"], r["produto"], "MARGEM BAIXA", f"Margem de {_p(r['margem_pct'])} (mínimo desejado: {margem_minima:.0f}%)."))

    if total:
        grandes = df[df["total"] / total * 100 >= venda_atipica_pct]
        for _, r in grandes.iterrows():
            itens.append((r["codigo"], r["produto"], "VENDA ATÍPICA",
                          f"Venda única de {brl(r['total'])} em {r['data']:%d/%m} ({r['total'] / total * 100:.0f}% do período). Atacado ou erro de digitação?"))

    return pd.DataFrame(itens, columns=["codigo", "produto", "tipo", "detalhe"])


def analisar(df: pd.DataFrame) -> dict:
    prod = por_produto(df)
    return {
        "resumo": resumo(df),
        "produtos": prod,
        "dias": por_dia(df),
        "abc": curva_abc(prod),
        "alertas": alertas(df, prod),
    }
