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
