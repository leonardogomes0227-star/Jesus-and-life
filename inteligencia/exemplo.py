"""Vendas INVENTADAS de um mercado fictício, só para a demonstração. Nada aqui é dado real."""
from __future__ import annotations

import random
from datetime import date

import pandas as pd

# (produto, preço de venda, margem típica em %, vendas por dia em média)
PRODUTOS = [
    ("ARROZ TIPO 1 5KG", 24.90, 14, 9), ("FEIJÃO CARIOCA 1KG", 8.50, 16, 12), ("ÓLEO DE SOJA 900ML", 7.20, 9, 14),
    ("AÇÚCAR REFINADO 1KG", 4.80, 12, 13), ("CAFÉ TORRADO 500G", 18.90, 18, 8), ("LEITE INTEGRAL 1L", 5.10, 8, 30),
    ("CERVEJA LATA 350ML", 3.99, 22, 40), ("REFRIGERANTE 2L", 9.50, 20, 22), ("WHISKY 900ML", 119.90, 28, 2),
    ("CARNE MOÍDA KG", 36.90, 17, 10), ("FRANGO INTEIRO KG", 14.50, 11, 12), ("PÃO FRANCÊS KG", 16.90, 35, 20),
    ("TOMATE KG", 7.90, 30, 9), ("BANANA PRATA KG", 6.50, 28, 8), ("DETERGENTE 500ML", 2.99, 25, 18),
    ("PAPEL HIGIÊNICO 12UN", 21.90, 15, 7), ("SABÃO EM PÓ 1KG", 15.90, 13, 6), ("MACARRÃO 500G", 4.20, 15, 16),
    ("CARTELA OVO C/12", 14.00, -8, 15), ("CARVÃO 3KG", 19.90, 6, 5), ("QUEIJO MUSSARELA KG", 49.90, 19, 4),
    ("BISCOITO RECHEADO", 3.50, 24, 17), ("MARGARINA 500G", 8.90, 4, 9), ("SORVETE 2L", 22.90, 21, 3),
    ("AZEITE EXTRA VIRGEM 500ML", 39.90, -120, 1.2),  # custo cadastrado como caixa: "custo suspeito"
]

# Como o mês anterior (novembro) era diferente: margens um pouco menores, dois problemas que depois foram corrigidos.
NOVEMBRO = {"ajuste": -1.5, "margens": {"MARGARINA 500G": -3, "AZEITE EXTRA VIRGEM 500ML": 12}}


def vendas_de_exemplo(mes: int = 12, dias: int = 30, semente: int | None = None) -> pd.DataFrame:
    """mes=12 é o período principal da demonstração; mes=11 é o mês anterior, para a comparação."""
    anterior = mes == 11
    rng = random.Random(semente if semente is not None else (3 if anterior else 7))
    linhas = []
    for dia in range(1, dias + 1):
        data = pd.Timestamp(date(2026, mes, dia))
        fim_de_semana = data.weekday() >= 4
        for i, (nome, preco, margem, media) in enumerate(PRODUTOS, start=1):
            if anterior:
                margem = NOVEMBRO["margens"].get(nome, margem + NOVEMBRO["ajuste"])
            qtde = max(0, round(rng.gauss(media * (1.3 if fim_de_semana else 1), media * 0.3)))
            if qtde == 0:
                continue
            total = round(qtde * preco, 2)
            custo = round(total * (1 - margem / 100), 2)
            linhas.append({"data": data, "codigo": f"{i:06d}", "produto": nome, "qtde": qtde,
                           "total": total, "custo": custo, "lucro": round(total - custo, 2)})
    if not anterior:  # uma venda grande de atacado, para mostrar o alerta de venda atípica
        linhas.append({"data": pd.Timestamp(date(2026, 12, 12)), "codigo": f"{9:06d}", "produto": "WHISKY 900ML", "qtde": 75,
                       "total": 8992.5, "custo": 6474.6, "lucro": 2517.9})
    return pd.DataFrame(linhas)
