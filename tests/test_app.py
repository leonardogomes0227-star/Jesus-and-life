import io

from app import app


def test_pagina_inicial_e_o_app_de_conferencia():
    r = app.test_client().get("/")
    assert r.status_code == 200 and b"/static/conf/app.js" in r.data and b"manifest" in r.data


def test_pagina_do_mercado():
    assert b"Relat" in app.test_client().get("/mercado").data


def test_service_worker_e_manifesto():
    c = app.test_client()
    r = c.get("/sw.js")
    assert r.status_code == 200 and r.headers["Service-Worker-Allowed"] == "/" and b"caches" in r.data
    assert c.get("/manifest.webmanifest").status_code == 200
    assert c.get("/plano").status_code == 200
    assert c.get("/estilos").status_code == 200
    for arq in ("app.js", "nucleo.js", "style.css", "exemplo-nfe.xml", "exemplo-pedido.txt", "exemplo-espelho.pdf", "pdf.min.js", "pdf.worker.min.js"):
        assert c.get("/static/conf/" + arq).status_code == 200


def test_rejeita_arquivo_que_nao_e_pdf(monkeypatch):
    r = _cliente_logado(monkeypatch).post("/analisar", data={"pdf": (io.BytesIO(b"oi"), "x.txt")}, content_type="multipart/form-data")
    assert r.status_code == 400


def test_demonstracao_abre_e_avisa_que_e_inventada():
    r = app.test_client().get("/demo")
    assert r.status_code == 200
    assert b"DEMONSTRA" in r.data and b"analise_mercado.xlsx" in r.data


def test_arquivo_de_teste_e_lido_sem_avisos():
    r = app.test_client().get("/analisar-teste")
    assert r.status_code == 200 and b"ARQUIVO DE TESTE" in r.data and "⚠".encode() not in r.data


PDF = None


def _pdf(nome="relatorio-teste-phoenix.pdf"):
    from pathlib import Path
    return (Path(__file__).parent.parent / "static" / nome).read_bytes()


def _cliente_logado(monkeypatch):
    import app as modulo
    monkeypatch.setattr(modulo, "SENHA", "segredo-de-teste")
    modulo.app.config["SESSION_COOKIE_SECURE"] = False
    c = modulo.app.test_client()
    assert c.post("/entrar", data={"senha": "segredo-de-teste"}).status_code == 302
    return c


def test_envio_real_exige_senha():
    r = app.test_client().post("/analisar", data={"pdf": (io.BytesIO(_pdf()), "r.pdf")}, content_type="multipart/form-data")
    assert r.status_code == 302 and "/entrar" in r.headers["Location"]


def test_senha_errada_nao_entra(monkeypatch):
    import app as modulo
    monkeypatch.setattr(modulo, "SENHA", "certa")
    monkeypatch.setattr(modulo.time, "sleep", lambda s: None)
    r = app.test_client().post("/entrar", data={"senha": "errada"})
    assert r.status_code == 200 and b"Senha incorreta" in r.data


def test_envio_do_pdf_logado(monkeypatch):
    c = _cliente_logado(monkeypatch)
    r = c.post("/analisar", data={"pdf": (io.BytesIO(_pdf()), "r.pdf")}, content_type="multipart/form-data")
    assert r.status_code == 200 and "escapando".encode() in r.data


def test_comparacao_de_arquivos_de_teste():
    r = app.test_client().get("/comparar-teste")
    assert r.status_code == 200 and b"Problemas novos" in r.data and "⚠".encode() not in r.data


def test_comparar_envio_logado(monkeypatch):
    c = _cliente_logado(monkeypatch)
    r = c.post("/comparar", data={"atual": (io.BytesIO(_pdf()), "a.pdf"), "anterior": (io.BytesIO(_pdf("relatorio-teste-mes-anterior.pdf")), "b.pdf")},
               content_type="multipart/form-data")
    assert r.status_code == 200 and b"Margem que mais subiu" in r.data


def test_demais_paginas_abrem():
    for u in ("/", "/mercado", "/roteiro", "/comparar", "/entrar"):
        assert app.test_client().get(u).status_code == 200
