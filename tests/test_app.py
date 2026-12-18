import io

from app import app


def test_pagina_inicial():
    assert b"Relat" in app.test_client().get("/").data


def test_rejeita_arquivo_que_nao_e_pdf():
    r = app.test_client().post("/analisar", data={"pdf": (io.BytesIO(b"oi"), "x.txt")}, content_type="multipart/form-data")
    assert r.status_code == 400


def test_baixar_codigo_invalido():
    assert app.test_client().get("/baixar/../../etc/passwd").status_code == 404
