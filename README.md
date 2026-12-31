# Conferência de recebimento e validade

Aplicativo de celular para quem recebe mercadoria num mercado pequeno: o pedido vira lista, e a conferência é item por item, com o produto na mão.

**Sem banco de dados, por enquanto.** Tudo fica no aparelho (`localStorage`), em `static/conf/`. O servidor Flask só entrega as páginas. Há cópia de segurança em JSON na tela "Dados".

- `/` aplicativo (funciona sem internet depois da primeira visita)
- `/plano` plano de teste de 90 dias e fichas para imprimir
- `/mercado` a apresentação anterior, "Inteligência do Mercado"

Fluxo: XML da nota + pedido colado → comparação antes do caminhão sair → contagem às cegas (sem botão "veio certo") → fechamento bloqueado com item pendente → comprovante com foto, nome e assinatura → lista de validade do dia → relatório do mês.

Lógica em `static/conf/nucleo.js` (testes: `node --test tests/nucleo.test.mjs`). Exemplo inventado: `static/conf/exemplo-nfe.xml`, gerado por `scripts/gerar_exemplo_nfe.py`.

**Não testado:** leitura de código de barras pela câmera (precisa de celular Android com Chrome), envio real por WhatsApp, XML de nota real. Dados não vão a lugar nenhum; trocar de celular exige a cópia de segurança.

---

# Inteligência do Mercado (versão 0.2)

Primeira base do **Sistema de Inteligência Financeira**. Ela lê o *Relatório de lucratividade*
do Phoenix Commerce (PDF) e entrega:

- resumo do período (vendas, custo, lucro, margem, venda média por dia);
- lucro e margem **por produto**;
- **curva ABC** (os produtos que sustentam o lucro);
- **alertas**: produto com prejuízo, margem baixa e venda atípica;
- planilha Excel com tudo isso e um painel web simples.

Ainda **não** faz: fluxo de caixa, impostos, projeções nem assistente. Isso vem nas próximas etapas (ver abaixo).

## Como rodar

1. Instale o Python 3.10 ou mais novo (python.org). No Windows, marque "Add Python to PATH".
2. Abra um terminal na pasta do projeto e instale as peças:

       pip install -r requirements.txt

3. Gere o relatório no Phoenix: **Relatórios > faturamento**, marque **Ver custos**, escolha o período e
   marque "Todos" em tipo de documento e tipo de operação. Salve como PDF na pasta `dados/`.
4. Duas formas de usar:

       python -m inteligencia dados/relatorio.pdf      # gera saidas/relatorio_analise.xlsx
       python app.py                                   # painel em http://127.0.0.1:5000

5. Para conferir que está tudo certo: `python -m pytest`

## Como o projeto é organizado

| Arquivo | Para que serve |
|---|---|
| `inteligencia/parser_phoenix.py` | Lê o PDF e transforma em tabela. Confere a soma com o total impresso no relatório. |
| `inteligencia/analise.py` | Cálculos: margem, curva ABC, alertas. É aqui que entram as regras novas. |
| `inteligencia/exportar.py` | Gera a planilha Excel. |
| `app.py` | Painel web local (Flask). |
| `tests/` | Testes automáticos com dados inventados. |

## Cuidados

- **Os dados do mercado são privados.** A pasta `dados/` e os arquivos PDF/Excel estão no `.gitignore`: não os suba para o GitHub.
- O painel pode rodar no seu computador ou na Vercel. Online ele não tem login: qualquer pessoa com o link consegue usar a ferramenta (mas nada fica guardado no servidor, e o envio é limitado a 4 MB). Se for usar com dados reais do mercado, ponha uma senha antes.
- Os alertas são convites para conferir, não prova de erro. Prejuízo pode ser promoção ou custo cadastrado errado.
- Isso é análise gerencial. Não substitui o contador.
- O leitor foi testado com UM relatório (Phoenix Commerce 1.2.9.229, formato "Simplificado"). Outros formatos podem falhar; o programa avisa quando a soma não bate.

## Próximos passos (alinhados ao plano de 6 meses)

1. **Mês 1-2:** rodar com vários meses de relatório, corrigir cadastros de custo e ajustar os alertas.
2. **Mês 2-3:** ler também contas a pagar/receber e extrato do banco (OFX) para o **fluxo de caixa**.
3. **Mês 3:** guardar os dados em banco (SQLite) para comparar mês contra mês.
4. **Mês 4:** código fiscal (NCM) e simulação de imposto, **validada pelo contador**.
5. **Mês 5-6:** projeção de caixa (30/60/90 dias), alertas automáticos e o assistente.


## Novidades da versão 0.2

- **Dinheiro escapando:** soma o prejuízo e o que faltou para cada produto chegar na meta de margem do seu grupo (`METAS_MARGEM` em `inteligencia/analise.py`, metas sugeridas: ajustar com o mercado).
- **Alertas melhores:** meta de margem por grupo, preço sugerido para chegar na meta e **custo suspeito** (custo bem maior que o preço de venda, típico de preço de caixa cadastrado como unidade).
- **Mês contra mês:** `/comparar` recebe dois PDFs (nada fica guardado); `/comparar-teste` usa os arquivos de teste.
- **Senha:** enviar relatório real exige a variável de ambiente `APP_SENHA` (na Vercel: Settings, Environment Variables, e novo deploy). Sem ela, o envio real fica bloqueado. A demonstração e os arquivos de teste são abertos.
- **Leitor:** avisa quando há linhas que parecem vendas mas não foram lidas.
- **Apresentação:** perguntas e riscos, ilustração do fluxo de caixa (não é cálculo real), versão para imprimir (botão "Imprimir / PDF") e `/roteiro` com o roteiro de 5 minutos.
- **Arquivos de teste:** `python scripts/gerar_relatorio_teste.py` (precisa do `reportlab`) gera dezembro e novembro em `static/`.


## Ferramentas do app de conferência (`/`)

Entrega por XML + pedido (PDF, TXT ou CSV) ou conferência sem nota; contagem por unidade ou caixa; foto, validade e condições da entrega; ticket com total a cobrar (inclui divergências do pedido); mensagem editável por WhatsApp/e-mail; cobranças; validade com ronda da prateleira e sugestão de promoção; histórico com busca; fornecedores; produtos; relatório por fornecedor e produto; plano de teste de 90 dias.

Os dados ficam em `localStorage` (sem banco). Para vários aparelhos verem os mesmos dados é preciso um banco online com login: não existe ainda.

Testes: `python -m pytest -q` e `node --test tests/nucleo.test.mjs`.
