// Lógica pura do diario-watch-action: sem rede, sem disco, sem variáveis de ambiente.
// Tudo aqui é testado com respostas reais salvas em test/fixtures/.

import { createHash } from 'node:crypto';

export const API_BASE = 'https://api.queridodiario.org.br';
export const TAMANHO_PAGINA = 100;
export const MARCA_INICIO = '[[';
export const MARCA_FIM = ']]';

/** "licitação, Caruaru ,," -> ["licitação", "Caruaru"] (sem repetidos). */
export function separarLista(texto) {
  if (!texto) return [];
  const itens = String(texto)
    .split(/[,\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(itens)];
}

/** Valida códigos IBGE de 7 dígitos. Lança erro com a lista dos inválidos. */
export function validarMunicipios(codigos) {
  const invalidos = codigos.filter((c) => !/^\d{7}$/.test(c));
  if (invalidos.length) {
    throw new Error(
      `Código(s) IBGE inválido(s): ${invalidos.join(', ')}. Use o código de 7 dígitos (ex.: 2604106 para Caruaru/PE).`,
    );
  }
  return codigos;
}

/** Data de hoje (AAAA-MM-DD) no fuso de Brasília. */
export function hojeEmBrasilia(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

/** Subtrai dias de uma data AAAA-MM-DD. */
export function subtrairDias(dataISO, dias) {
  const d = new Date(`${dataISO}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - dias);
  return d.toISOString().slice(0, 10);
}

/** Período de busca: de (hoje - dias) até hoje. dias=1 cobre ontem e hoje. */
export function calcularPeriodo(dias, agora = new Date()) {
  const n = Number.parseInt(dias, 10);
  if (!Number.isFinite(n) || n < 0 || n > 365) {
    throw new Error(`Entrada "dias" inválida: "${dias}". Use um número inteiro entre 0 e 365.`);
  }
  const ate = hojeEmBrasilia(agora);
  return { desde: subtrairDias(ate, n), ate };
}

/**
 * Transforma o termo em "simple query string" do OpenSearch.
 * Sempre entre aspas: busca a expressão exata e evita que + - | * ( ) virem operadores.
 */
export function montarConsulta(termo) {
  const limpo = String(termo).replace(/["\\]/g, ' ').replace(/\s+/g, ' ').trim();
  return `"${limpo}"`;
}

/** Monta a URL de GET /gazettes da API do Querido Diário. */
export function montarUrl({ termo, municipios = [], desde, ate, offset = 0, tamanho = TAMANHO_PAGINA, base = API_BASE }) {
  const url = new URL('/gazettes', base);
  const p = url.searchParams;
  for (const m of municipios) p.append('territory_ids', m);
  if (desde) p.set('published_since', desde);
  if (ate) p.set('published_until', ate);
  p.set('querystring', montarConsulta(termo));
  p.set('excerpt_size', '300');
  p.set('number_of_excerpts', '3');
  p.set('pre_tags', MARCA_INICIO);
  p.set('post_tags', MARCA_FIM);
  p.set('size', String(tamanho));
  p.set('offset', String(offset));
  p.set('sort_by', 'descending_date');
  return url.toString();
}

/** Confere se a resposta tem o formato documentado em GazetteSearchResponse. */
export function validarResposta(json) {
  if (!json || typeof json !== 'object' || !Array.isArray(json.gazettes) || typeof json.total_gazettes !== 'number') {
    throw new Error('Resposta inesperada da API do Querido Diário (faltam "gazettes" ou "total_gazettes").');
  }
  return json;
}

/** A API não devolve id do diário; a URL do PDF (que tem o hash do arquivo) serve como id estável. */
export function idDoDiario(gazette) {
  return gazette.url || `${gazette.territory_id}/${gazette.date}/${gazette.edition ?? ''}`;
}

/** Chave de deduplicação: sha256(id do diário + "|" + termo em minúsculas), 16 caracteres. */
export function chaveDeduplicacao(gazette, termo) {
  return createHash('sha256')
    .update(`${idDoDiario(gazette)}|${String(termo).toLowerCase()}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * Transforma as respostas da API em achados: um por (diário, termo).
 * Ignora diários sem trecho e (por segurança) de municípios fora da lista pedida.
 */
export function extrairAchados(termo, gazettes, municipios = []) {
  const permitidos = new Set(municipios);
  return gazettes
    .filter((g) => Array.isArray(g.excerpts) && g.excerpts.length > 0)
    .filter((g) => permitidos.size === 0 || permitidos.has(g.territory_id))
    .map((g) => ({
      chave: chaveDeduplicacao(g, termo),
      termo,
      municipio: g.territory_name,
      uf: g.state_code,
      codigoIbge: g.territory_id,
      data: g.date,
      edicao: g.edition ?? null,
      edicaoExtra: Boolean(g.is_extra_edition),
      url: g.url,
      urlTexto: g.txt_url ?? null,
      trechos: g.excerpts.map(limparTrecho).filter(Boolean),
    }));
}

/** Tira quebras de linha, espaços repetidos e linhas de pontinhos de índice. */
export function limparTrecho(trecho) {
  return String(trecho)
    .replace(/(?:\.\s){3,}\.?/g, '… ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Remove achados já vistos (estado) e repetidos dentro da própria execução. */
export function deduplicar(achados, vistos = {}) {
  const novos = [];
  const nestaExecucao = new Set();
  for (const a of achados) {
    if (vistos[a.chave] || nestaExecucao.has(a.chave)) continue;
    nestaExecucao.add(a.chave);
    novos.push(a);
  }
  return novos;
}

/** Adiciona as chaves novas ao estado e apaga as mais antigas que `reterDias`. */
export function atualizarEstado(estado, novos, hoje, reterDias = 90) {
  const vistos = { ...(estado?.vistos || {}) };
  for (const a of novos) vistos[a.chave] = hoje;
  const limite = subtrairDias(hoje, reterDias);
  for (const [chave, data] of Object.entries(vistos)) {
    if (typeof data !== 'string' || data < limite) delete vistos[chave];
  }
  return { versao: 1, atualizado: hoje, vistos };
}

/** Escapa caracteres que quebrariam o markdown (inclusive HTML). */
export function escaparMarkdown(texto) {
  return String(texto)
    .replace(/[\\`*_{}[\]<>#|~]/g, (c) => `\\${c}`)
    .replace(/^(\s*)([-+]|\d+\.)\s/, '$1\\$2 ');
}

/** Trecho em markdown: escapa o texto e põe em negrito o que a API marcou. */
export function trechoParaMarkdown(trecho) {
  const partes = [];
  let resto = trecho;
  while (resto.length) {
    const i = resto.indexOf(MARCA_INICIO);
    if (i === -1) { partes.push(escaparMarkdown(resto)); break; }
    const f = resto.indexOf(MARCA_FIM, i + MARCA_INICIO.length);
    if (f === -1) { partes.push(escaparMarkdown(resto)); break; }
    partes.push(escaparMarkdown(resto.slice(0, i)));
    const destaque = resto.slice(i + MARCA_INICIO.length, f).trim();
    if (destaque) partes.push(`**${escaparMarkdown(destaque)}**`);
    resto = resto.slice(f + MARCA_FIM.length);
  }
  return partes.join('');
}

/** Tira as marcas de destaque (para JSON e texto puro). */
export function trechoSemMarcas(trecho) {
  return trecho.split(MARCA_INICIO).join('').split(MARCA_FIM).join('');
}

function dataBR(iso) {
  const [a, m, d] = String(iso).split('-');
  return `${d}/${m}/${a}`;
}

/** Relatório em markdown, agrupado por termo. */
export function gerarMarkdown(novos, { termos = [], municipios = [], desde, ate } = {}) {
  const linhas = [];
  linhas.push('## Diário Watch: diários oficiais');
  linhas.push('');
  const onde = municipios.length ? `municípios ${municipios.join(', ')}` : 'todos os municípios cobertos';
  linhas.push(`Período: ${dataBR(desde)} a ${dataBR(ate)} · ${onde} · termos: ${termos.map((t) => `"${escaparMarkdown(t)}"`).join(', ')}`);
  linhas.push('');
  if (!novos.length) {
    linhas.push('Nenhum trecho novo encontrado.');
  } else {
    linhas.push(`**${novos.length}** trecho(s) novo(s) encontrado(s).`);
    for (const termo of termos) {
      const doTermo = novos.filter((a) => a.termo === termo);
      if (!doTermo.length) continue;
      linhas.push('');
      linhas.push(`### "${escaparMarkdown(termo)}" (${doTermo.length})`);
      for (const a of doTermo) {
        const edicao = a.edicao ? ` · edição ${escaparMarkdown(a.edicao)}${a.edicaoExtra ? ' (extra)' : ''}` : '';
        linhas.push('');
        linhas.push(`- **${escaparMarkdown(a.municipio)}/${a.uf}** · ${dataBR(a.data)}${edicao} · [PDF](${a.url})${a.urlTexto ? ` · [texto](${a.urlTexto})` : ''}`);
        for (const t of a.trechos) linhas.push(`  > ${trechoParaMarkdown(t)}`);
      }
    }
  }
  linhas.push('');
  linhas.push('---');
  linhas.push('Dados: [Querido Diário](https://queridodiario.org.br) (Open Knowledge Brasil). Confira sempre no diário oficial original.');
  return linhas.join('\n');
}

/** Relatório em JSON (trechos sem as marcas de destaque). */
export function gerarJson(novos, { termos = [], municipios = [], desde, ate } = {}) {
  return JSON.stringify(
    {
      periodo: { desde, ate },
      termos,
      municipios,
      encontrados: novos.length,
      achados: novos.map((a) => ({ ...a, trechos: a.trechos.map(trechoSemMarcas) })),
      fonte: 'Querido Diário (Open Knowledge Brasil) - https://queridodiario.org.br',
    },
    null,
    2,
  );
}

/** Limita o texto (corpo de issue tem limite de 65.536 caracteres). */
export function limitarTexto(texto, max = 60000) {
  if (texto.length <= max) return texto;
  return `${texto.slice(0, max)}\n\n… (relatório cortado; veja o resumo completo da execução)`;
}

/** Interpreta true/false das entradas da action. */
export function lerBooleano(valor, padrao = false) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return padrao;
  const v = String(valor).trim().toLowerCase();
  if (['true', 'sim', '1', 'yes'].includes(v)) return true;
  if (['false', 'nao', 'não', '0', 'no'].includes(v)) return false;
  throw new Error(`Valor booleano inválido: "${valor}". Use true ou false.`);
}
