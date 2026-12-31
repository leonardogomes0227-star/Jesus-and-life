"""Gera o XML de NF-e INVENTADO de exemplo e o texto do pedido (espelho) de exemplo, em static/conf/.
Nenhum dado é real: fornecedor, CNPJ, códigos e preços são inventados."""
from pathlib import Path

SAIDA = Path(__file__).resolve().parent.parent / "static" / "conf"


def dv(c43: str) -> int:
    soma, peso = 0, 2
    for ch in reversed(c43):
        soma += int(ch) * peso
        peso = 2 if peso == 9 else peso + 1
    r = soma % 11
    return 0 if r in (0, 1) else 11 - r


# código, EAN inventado, descrição, un, qtd, preço (valor na nota)
ITENS = [
    ("1001", "7890000100011", "IOGURTE NATURAL 170G", "UN", 48, 2.10),
    ("1002", "7890000100028", "LEITE INTEGRAL 1L CX12", "UN", 60, 4.79),
    ("1003", "7890000100035", "QUEIJO MUSSARELA KG", "KG", 6, 38.00),
    ("1004", "7890000100042", "MARGARINA 500G", "UN", 24, 7.90),
    ("1005", "7890000100059", "REFRIGERANTE COLA 2L", "UN", 36, 8.40),
    ("1006", "7890000100066", "REQUEIJAO CREMOSO 200G", "UN", 12, 6.20),
]
base = "35" + "2612" + "12345678000199" + "55" + "001" + "000001234" + "1" + "00001234"
chave = base + str(dv(base))
dets = ""
for n, (cod, ean, desc, un, qtd, preco) in enumerate(ITENS, 1):
    dets += f"""  <det nItem="{n}"><prod><cProd>{cod}</cProd><cEAN>{ean}</cEAN><xProd>{desc}</xProd><NCM>04031000</NCM><CFOP>5102</CFOP><uCom>{un}</uCom><qCom>{qtd:.4f}</qCom><vUnCom>{preco:.4f}</vUnCom><vProd>{qtd * preco:.2f}</vProd><cEANTrib>{ean}</cEANTrib><uTrib>{un}</uTrib><qTrib>{qtd:.4f}</qTrib><vUnTrib>{preco:.4f}</vUnTrib></prod></det>\n"""
xml = f"""<?xml version="1.0" encoding="UTF-8"?>
<!-- EXEMPLO INVENTADO: não é uma nota fiscal real -->
<nfeProc xmlns="http://www.portalfiscal.inf.br/nfe" versao="4.00"><NFe><infNFe Id="NFe{chave}" versao="4.00">
  <ide><cUF>35</cUF><mod>55</mod><serie>1</serie><nNF>1234</nNF><dhEmi>2026-12-28T08:15:00-03:00</dhEmi></ide>
  <emit><CNPJ>12345678000199</CNPJ><xNome>DISTRIBUIDORA EXEMPLO LTDA</xNome></emit>
{dets}</infNFe></NFe><protNFe><infProt><chNFe>{chave}</chNFe></infProt></protNFe></nfeProc>
"""
(SAIDA / "exemplo-nfe.xml").write_text(xml, encoding="utf-8")
(SAIDA / "exemplo-pedido.txt").write_text(
    "1001;IOGURTE NATURAL 170G;48;2,10\n"
    "1002;LEITE INTEGRAL 1L CX12;60;4,50\n"
    "1003;QUEIJO MUSSARELA KG;10;38,00\n"
    "1004;MARGARINA 500G;24;7,90\n"
    "1005;REFRIGERANTE COLA 2L;36;8,40\n"
    "1007;PRESUNTO FATIADO KG;5;32,00\n", encoding="utf-8")
print("chave de exemplo:", chave)
