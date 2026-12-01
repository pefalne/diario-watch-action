# diario-watch-action

[![CI](https://img.shields.io/github/actions/workflow/status/pefalne/diario-watch-action/ci.yml?branch=main&label=CI)](https://github.com/pefalne/diario-watch-action/actions/workflows/ci.yml) [![CodeQL](https://img.shields.io/github/actions/workflow/status/pefalne/diario-watch-action/codeql.yml?branch=main&label=CodeQL)](https://github.com/pefalne/diario-watch-action/actions/workflows/codeql.yml)

GitHub Action que consulta a API pública do [Querido Diário](https://queridodiario.org.br) (Open Knowledge Brasil) e avisa quando palavras-chave aparecem nos diários oficiais de municípios brasileiros.

Serve para acompanhar licitações, nomeações, concursos, o nome de uma empresa ou de uma rua, sem abrir o diário de cada prefeitura todo dia.

- Escrita em JavaScript puro para `node20`, sem nenhuma dependência: usa o `fetch` nativo do Node.
- Não avisa duas vezes o mesmo trecho: guarda um arquivo de estado com o que já foi visto.
- Escreve o resultado no resumo da execução e, se você quiser, abre uma issue no seu repositório.

## Uso

```yaml
name: Diários oficiais

on:
  schedule:
    - cron: '0 11 * * *' # todo dia às 8h de Brasília (11:00 UTC)
  workflow_dispatch: {}

permissions:
  contents: write # para commitar o arquivo de estado
  issues: write   # só se usar issue: true

jobs:
  vigiar:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v4

      - id: diario
        uses: pefalne/diario-watch-action@v1
        with:
          termos: 'licitação, pregão eletrônico'
          municipios: '2604106, 2611606' # Caruaru/PE e Recife/PE
          dias: '2'
          issue: 'true'

      - name: Guardar o estado
        run: |
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git add .diario-watch/vistos.json
          git diff --cached --quiet || git commit -m "chore: atualiza estado do diario-watch"
          git push
```

O exemplo completo, com a alternativa via cache, está em [`exemplos/diario.yml`](exemplos/diario.yml). Uma saída real está em [`exemplos/saida-exemplo.md`](exemplos/saida-exemplo.md).

Para achar o código IBGE de um município, use a própria API: `https://api.queridodiario.org.br/cities?city_name=Caruaru`.

## Entradas

| Nome | Obrigatória | Padrão | O que é |
|---|---|---|---|
| `termos` | sim | | Termos separados por vírgula. Cada termo é buscado como expressão exata (vai entre aspas para a API). Ex.: `licitação, pregão eletrônico`. |
| `municipios` | não | vazio | Códigos IBGE de 7 dígitos separados por vírgula. Vazio busca em todos os municípios cobertos pelo Querido Diário. |
| `dias` | não | `1` | Quantos dias para trás buscar, a partir de hoje no fuso de Brasília. `1` cobre ontem e hoje. Máximo 365. |
| `estado-arquivo` | não | `.diario-watch/vistos.json` | Arquivo JSON que guarda o que já foi avisado, relativo ao workspace. |
| `formato` | não | `markdown` | Formato da saída `relatorio`: `markdown` ou `json`. O resumo da execução é sempre em markdown. |
| `issue` | não | `false` | `true` abre uma issue (uma só por execução) quando há trechos novos. |
| `token` | não | `github.token` | Token usado para abrir a issue. |

## Saídas

| Nome | O que é |
|---|---|
| `encontrados` | Quantidade de trechos novos, ainda não avisados. |
| `relatorio` | Relatório dos trechos novos, em markdown ou JSON. |
| `issue-url` | Endereço da issue aberta (só quando `issue: true` e houve trechos novos). |

Além disso, o relatório em markdown vai para o resumo da execução (`GITHUB_STEP_SUMMARY`), visível na página do workflow.

## Permissões

| Situação | Permissão no workflow |
|---|---|
| Só ler a API e escrever o resumo | nenhuma além de `contents: read` |
| `issue: true` | `issues: write` |
| Guardar o estado com commit (opção A) | `contents: write` |
| Guardar o estado com cache (opção B) | nenhuma extra |

A action só fala com dois endereços: `https://api.queridodiario.org.br` (leitura, sem chave) e a API REST do GitHub, apenas para abrir a issue.

## Como evita aviso repetido

Cada achado vira uma chave: `sha256(id do diário + "|" + termo)`, com 16 caracteres. A API não devolve um id do diário, então a action usa a URL do PDF, que já contém o hash do arquivo. As chaves ficam no arquivo de estado com a data em que foram vistas e são apagadas depois de 90 dias.

O estado só é gravado quando tudo dá certo. Se a issue falhar, o trecho continua "novo" e será avisado na próxima execução.

Para o arquivo sobreviver entre execuções, escolha uma opção:

- **A. Commit no repositório** (exemplo acima). Simples e fica com histórico. Precisa de `contents: write` e gera um commit por dia com novidade. Use `concurrency` para evitar duas execuções ao mesmo tempo.
- **B. `actions/cache`**. Não suja o histórico. O cache é imutável, então cada execução salva com uma chave nova (`diario-watch-${{ github.run_id }}`) e a próxima restaura a mais recente pelo prefixo (`restore-keys: diario-watch-`). Atenção: o GitHub apaga caches sem uso há 7 dias. Se o workflow ficar parado, o histórico se perde e os trechos do período voltam a ser avisados.

## Limites e cuidados

- **Cobertura do Querido Diário.** Nem todo município tem diários indexados. Caruaru/PE, por exemplo, está cadastrada na API mas tinha zero diários em 01/12/2026, e o último diário de Recife/PE indexado era de 20/10/2026. Antes de confiar no silêncio, consulte `https://api.queridodiario.org.br/gazettes?territory_ids=<código>&size=1&sort_by=descending_date`.
- **Atraso.** O diário só aparece depois de coletado e processado pelo Querido Diário. Por isso `dias: 2` costuma ser mais seguro que `1`.
- **Respeito à API.** No máximo 1 requisição por segundo, tempo limite de 30 s, até 3 tentativas com espera crescente (2 s, 4 s) em erro 5xx, 429 ou falha de rede, respeitando o cabeçalho `Retry-After`. O `User-Agent` identifica o projeto.
- **Quantidade.** Até 3 páginas de 100 diários por termo (300 no total), dos mais recentes para os mais antigos. Se passar disso, a action avisa no log. Até 3 trechos de 300 caracteres por diário.
- **Busca.** A API usa a "simple query string" do OpenSearch. A action põe cada termo entre aspas para buscar a expressão exata. Acentos e maiúsculas seguem o comportamento da API.
- **Confira sempre no original.** O texto vem de extração automática de PDF e pode ter erros.

## Desenvolvimento

```sh
npm test   # node --test, sem internet: usa respostas reais salvas em test/fixtures/
```

Para rodar de verdade no seu computador, simulando a action:

```sh
env INPUT_TERMOS="licitação" INPUT_MUNICIPIOS=2611606 INPUT_DIAS=45 \
  GITHUB_OUTPUT=out.txt GITHUB_STEP_SUMMARY=resumo.md node src/index.js
```

Estrutura:

- `src/nucleo.js`: lógica pura (URL, período, filtro, deduplicação, markdown e JSON).
- `src/api.js`: cliente HTTP com intervalo, timeout e novas tentativas.
- `src/github.js`: entradas, saídas, resumo, estado e issue.
- `src/index.js`: junta tudo.

## Créditos e dados

Os dados vêm do [Querido Diário](https://queridodiario.org.br), projeto da [Open Knowledge Brasil](https://ok.org.br) que coleta e liberta os diários oficiais dos municípios. API: `https://api.queridodiario.org.br` (documentação em `https://api.queridodiario.org.br/docs`). Este projeto não é afiliado à Open Knowledge Brasil.

Diários oficiais são atos públicos. O código do Querido Diário é publicado sob licença MIT; para o uso dos dados, consulte os [termos de uso](https://queridodiario.org.br/termos-de-uso) do projeto e cite a fonte ao republicar.

## Licença

[MIT](LICENSE) © 2026 Pedro Francisco Alves Neto
