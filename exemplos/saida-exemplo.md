# Saída de exemplo (execução real em 01/12/2026)

Gerado rodando `node src/index.js` no computador, com variáveis `INPUT_*` simulando a action, contra a API real do Querido Diário (`https://api.queridodiario.org.br`). O texto abaixo é o que vai para o `GITHUB_STEP_SUMMARY` e para a saída `relatorio`.

## 1. Caruaru/PE (2604106), termo "licitação", dias = 7

Comando:

```sh
env INPUT_TERMOS="licitação" INPUT_MUNICIPIOS=2604106 INPUT_DIAS=7 \
  "INPUT_ESTADO-ARQUIVO=.diario-watch/vistos.json" INPUT_FORMATO=markdown \
  GITHUB_OUTPUT=out.txt GITHUB_STEP_SUMMARY=resumo.md node src/index.js
```

Log:

```text
Buscando 1 termo(s) de 2026-11-24 a 2026-12-01 em 2604106.
Tentativa 1 falhou (Falha de rede/timeout: The operation was aborted due to timeout); esperando 2000 ms.
"licitação": 0 diário(s) na API, 0 lido(s).
0 trecho(s) novo(s). Estado salvo em .diario-watch/vistos.json.
```

Resultado: 0. Caruaru está cadastrada na API (`GET /cities/2604106`), mas o Querido Diário ainda não tem nenhum diário dela indexado (`GET /gazettes?territory_ids=2604106` devolve `total_gazettes: 0`). A primeira tentativa estourou o tempo limite de 30 s e a segunda deu certo, então a repetição automática funcionou numa chamada real.

Resumo gerado:

> ## Diário Watch: diários oficiais
> 
> Período: 24/11/2026 a 01/12/2026 · municípios 2604106 · termos: "licitação"
> 
> Nenhum trecho novo encontrado.
> 
> ---
> Dados: [Querido Diário](https://queridodiario.org.br) (Open Knowledge Brasil). Confira sempre no diário oficial original.

## 2. Recife/PE (2611606), termos "licitação, pregão eletrônico", dias = 45

Rodado porque Caruaru não tem diários na base. O último diário de Recife indexado é de 20/10/2026, por isso o período maior.

Log:

```text
Buscando 2 termo(s) de 2026-10-17 a 2026-12-01 em 2611606.
"licitação": 2 diário(s) na API, 2 lido(s).
"pregão eletrônico": 2 diário(s) na API, 2 lido(s).
4 trecho(s) novo(s). Estado salvo em .diario-watch/vistos.json.
```

Resumo gerado:

## Diário Watch: diários oficiais

Período: 17/10/2026 a 01/12/2026 · municípios 2611606 · termos: "licitação", "pregão eletrônico"

**4** trecho(s) novo(s) encontrado(s).

### "licitação" (2)

- **Recife/PE** · 20/10/2026 · edição 124 · [PDF](https://data.queridodiario.ok.org.br/2611606/2026-10-20/b15f266798c6867a3e4649b468d2facaea658f30.pdf) · [texto](https://data.queridodiario.ok.org.br/2611606/2026-10-20/b15f266798c6867a3e4649b468d2facaea658f30.txt)
  > ADMINISTRAÇÃO E LICITAÇÕES GERÊNCIA GERAL DE LICITAÇÕES GRUPO DE CONTRATAÇÃO - SEPLAG-003 DEMANDANTE: SECRETARIA DE SAÚDE AVISO DE **LICITAÇÃO** SÓ PODERÁ PARTICIPAR DESTA **LICITAÇÃO** O LICITANTE QUE POSSUIR PRÉVIO CADASTRO NO SISTEMA DE CREDENCIAMENTO DE FORNECEDORES – SICREF, CONFORME PRESCREVE O ART. 9º DA
  > Contratação. SECRETARIA PLANEJAMENTO E GESTÃO – SEPLAG GERÊNCIA-GERAL DE LICITAÇÕES GRUPO DE CONTRATAÇÃO – SEPLAG – 004 AVISO DE REABERTURA DE **LICITAÇÃO** PROCESSO LICITATÓRIO Nº 019/2026 - PREGÃO ELETRÔNICO Nº 018/2026. ID 110240– GC004 – Objeto: o Registro de Preços com vigência de 12(doze) meses
  > combustível, com quilometragem livre, em lote único, para atender às demandas da Secretaria de Educação da Prefeitura do Recife. Valor estimado da **licitação**: R$ 2.388.023,62 (dois milhões, trezentos e oitenta e oito mil, vinte e três reais e sessenta e dois centavos). Data e local de sessão de abertura:

- **Recife/PE** · 17/10/2026 · edição 123 · [PDF](https://data.queridodiario.ok.org.br/2611606/2026-10-17/7a626bdf0f5f1e4353e2bc7d2cf5dcac1bb7bb55.pdf) · [texto](https://data.queridodiario.ok.org.br/2611606/2026-10-17/7a626bdf0f5f1e4353e2bc7d2cf5dcac1bb7bb55.txt)
  > CONTRATO DE PRESTAÇÃO DE SERVIÇOS Nº 3101.1026/2022, CELEBRADO EM 01 DE SETEMBRO DE 2022. Modalidade de **Licitação**: Pregão eletrônico. Base Legal: Art. 57, II, da Lei Federal n° 8.666/1993. Processo de **Licitação**: Ata de Registro de preços Corporativa – Processo Licitatório nº 0127.2020 CCPLE-VII.OE.0101.SAD
  > Secretária Municipal de Saúde do Recife EXTRATO DO QUARTO TERMO ADITIVO AO CONTRATO Nº 4801.4012/2024, CELEBRADO EM 28 DE FEVEREIRO DE 2024. Processo de **Licitação**: Concorrência nº 008/2023-CPLOSE. Base Legal: Art. 65, §1º, da Lei Federal nº 8.666/1993 Contratantes: O MUNICÍPIO DO RECIFE/SECRETARIA DE SAÚDE
  > nº 1901.1002/2022 que entre si celebram o MUNICÍPIO DO RECIFE e Empresa ADSERV EMPREENDIMENTOS E SERVIÇOS DE MÃO DE OBRA EIRELLI. Modalidade de **Licitação**: Pregão Eletrônico nº 008/2022-CPLCC. Ata de Registro de Preços nº 028/2022, referente ao Processo Licitatório nº 008/2022, na modalidade Pregão Eletrônico

### "pregão eletrônico" (2)

- **Recife/PE** · 20/10/2026 · edição 124 · [PDF](https://data.queridodiario.ok.org.br/2611606/2026-10-20/b15f266798c6867a3e4649b468d2facaea658f30.pdf) · [texto](https://data.queridodiario.ok.org.br/2611606/2026-10-20/b15f266798c6867a3e4649b468d2facaea658f30.txt)
  > CNPJ sob o nº 06.132.785/0001-32, na Ata de Registro de Preços n° 036/2025, oriunda do Processo Licitatório n° 003/2025 - GC - SEPLAG - 009 - **Pregão Eletrônico** n° 003/2025 - GC - SEPLAG - 009, com fundamento na Lei nº 14.133/2021, consoante o art. 13, da Lei Municipal nº 18.663/2019 e Portaria nº 1165
  > CREDENCIAMENTO DE FORNECEDORES – SICREF, CONFORME PRESCREVE O ART. 9º DA LEI MUNICIPAL Nº 17.765/2012. Processo Licitatório nº 029/2026 – **Pregão Eletrônico** nº 029/2026 – ID nº 116294 - PLATAFORMA LICITAR DIGITAL. Processo SEI 33.060360/2026-21. Objeto: Registro de Preços, com validade de 12
  > SEPLAG GERÊNCIA-GERAL DE LICITAÇÕES GRUPO DE CONTRATAÇÃO – SEPLAG – 004 AVISO DE REABERTURA DE LICITAÇÃO PROCESSO LICITATÓRIO Nº 019/2026 - **PREGÃO ELETRÔNICO** Nº 018/2026. ID 110240– GC004 – Objeto: o Registro de Preços com vigência de 12(doze) meses, para contratação de empresa especializada para a

- **Recife/PE** · 17/10/2026 · edição 123 · [PDF](https://data.queridodiario.ok.org.br/2611606/2026-10-17/7a626bdf0f5f1e4353e2bc7d2cf5dcac1bb7bb55.pdf) · [texto](https://data.queridodiario.ok.org.br/2611606/2026-10-17/7a626bdf0f5f1e4353e2bc7d2cf5dcac1bb7bb55.txt)
  > DO SÉTIMO TERMO ADITIVO AO CONTRATO DE PRESTAÇÃO DE SERVIÇOS Nº 3101.1026/2022, CELEBRADO EM 01 DE SETEMBRO DE 2022. Modalidade de Licitação: **Pregão eletrônico**. Base Legal: Art. 57, II, da Lei Federal n° 8.666/1993. Processo de Licitação: Ata de Registro de preços Corporativa – Processo Licitatório nº
  > EMPREENDIMENTOS E SERVIÇOS DE MÃO DE OBRA EIRELLI. Modalidade de Licitação: **Pregão Eletrônico** nº 008/2022-CPLCC. Ata de Registro de Preços nº 028/2022, referente ao Processo Licitatório nº 008/2022, na modalidade **Pregão Eletrônico** nº 008/2022-CPLCC. Base Legal: Leis Federais nº 8.666/1993 e nº 10.520/2002;
  > DE JUNHO DE 2023. Modalidade de Licitação: **Pregão Eletrônico**. Base Legal: Art. 57, II, da Lei Federal nº 8.666/1993 Processo de Licitação: Ata de Registro de Preços nº 040/2022, vinculado ao processo licitatório nº 018/2022, na modalidade de **Pregão Eletrônico** nº 017/2022-CPLCC, na condição de órgão não

---
Dados: [Querido Diário](https://queridodiario.org.br) (Open Knowledge Brasil). Confira sempre no diário oficial original.

## 3. Recife de novo, mesmo estado

```text
Buscando 2 termo(s) de 2026-10-17 a 2026-12-01 em 2611606.
"licitação": 2 diário(s) na API, 2 lido(s).
"pregão eletrônico": 2 diário(s) na API, 2 lido(s).
0 trecho(s) novo(s). Estado salvo em .diario-watch/vistos.json.
```

Saída `encontrados` = 0: os mesmos trechos não são avisados duas vezes.
