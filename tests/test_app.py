import io

from app import app


def test_pagina_inicial():
    assert b"Relat" in app.test_client().get("/").data


def test_rejeita_arquivo_que_nao_e_pdf():
    r = app.test_client().post("/analisar", data={"pdf": (io.BytesIO(b"oi"), "x.txt")}, content_type="multipart/form-data")
    assert r.status_code == 400


def test_demonstracao_abre_e_avisa_que_e_inventada():
    r = app.test_client().get("/demo")
    assert r.status_code == 200
    assert b"DEMONSTRA" in r.data and b"analise_mercado.xlsx" in r.data


def test_arquivo_de_teste_e_lido_sem_avisos():
    r = app.test_client().get("/analisar-teste")
    assert r.status_code == 200 and b"ARQUIVO DE TESTE" in r.data and "⚠".encode() not in r.data


def test_envio_do_pdf_de_teste():
    from pathlib import Path
    pdf = Path(__file__).parent.parent / "static" / "relatorio-teste-phoenix.pdf"
    r = app.test_client().post("/analisar", data={"pdf": (io.BytesIO(pdf.read_bytes()), "r.pdf")}, content_type="multipart/form-data")
    assert r.status_code == 200 and b"126.623" in r.data
