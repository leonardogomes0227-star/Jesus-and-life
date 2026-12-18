"""Uso:  python -m inteligencia dados/relatorio.pdf  [saida.xlsx]"""
import sys
from pathlib import Path

from .analise import analisar
from .exportar import para_excel
from .formato import brl
from .parser_phoenix import ler_pdf


def main() -> None:
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    pdf = Path(sys.argv[1])
    saida = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("saidas") / f"{pdf.stem}_analise.xlsx"
    saida.parent.mkdir(parents=True, exist_ok=True)

    leitura = ler_pdf(str(pdf))
    resultado = analisar(leitura.vendas)
    para_excel(resultado, str(saida), leitura.periodo)

    r = resultado["resumo"]
    print(f"Período: {leitura.periodo}")
    print(f"Vendas {brl(r['vendas'])} | Lucro {brl(r['lucro'])} | Margem {r['margem_pct']}%")
    print(f"Alertas: {len(resultado['alertas'])}")
    for a in leitura.avisos:
        print("ATENÇÃO:", a)
    print("Planilha gerada em:", saida)


main()
