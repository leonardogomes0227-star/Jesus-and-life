"""Gera a planilha Excel com o resultado da análise."""
from __future__ import annotations

import pandas as pd


def para_excel(resultado: dict, caminho: str, periodo: str = "") -> str:
    resumo = pd.DataFrame(
        [("Período", periodo)] + [(k.replace("_", " ").capitalize(), v) for k, v in resultado["resumo"].items()],
        columns=["Indicador", "Valor"],
    )
    abas = {"Resumo": resumo, "Produtos": resultado["produtos"], "Curva ABC": resultado["abc"],
            "Por dia": resultado["dias"], "Alertas": resultado["alertas"]}
    with pd.ExcelWriter(caminho, engine="openpyxl") as xl:
        for nome, tabela in abas.items():
            tabela.to_excel(xl, sheet_name=nome, index=False)
            ws = xl.sheets[nome]
            ws.freeze_panes = "A2"
            for col in ws.columns:
                largura = max(len(str(c.value)) if c.value is not None else 0 for c in col)
                ws.column_dimensions[col[0].column_letter].width = min(max(12, largura + 2), 70)
    return caminho
