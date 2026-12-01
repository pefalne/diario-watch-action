// Ponto de entrada da action (runs.main em action.yml).

import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import {
  separarLista, validarMunicipios, calcularPeriodo, extrairAchados, deduplicar,
  atualizarEstado, gerarMarkdown, gerarJson, limitarTexto, lerBooleano, hojeEmBrasilia,
} from './nucleo.js';
import { criarCliente } from './api.js';
import {
  lerEntrada, definirSaida, escreverResumo, lerEstado, salvarEstado, abrirIssue, aviso, erro,
} from './github.js';

export async function executar({ env = process.env, fetch: f = globalThis.fetch, esperar, agora = new Date() } = {}) {
  const termos = separarLista(lerEntrada('termos', env));
  if (!termos.length) throw new Error('Informe pelo menos um termo na entrada "termos".');
  const municipios = validarMunicipios(separarLista(lerEntrada('municipios', env)));
  const { desde, ate } = calcularPeriodo(lerEntrada('dias', env) || '1', agora);
  const formato = (lerEntrada('formato', env) || 'markdown').toLowerCase();
  if (!['markdown', 'json'].includes(formato)) throw new Error(`Entrada "formato" inválida: "${formato}". Use markdown ou json.`);
  const caminhoEstado = resolve(env.GITHUB_WORKSPACE || process.cwd(), lerEntrada('estado-arquivo', env) || '.diario-watch/vistos.json');
  const querIssue = lerBooleano(lerEntrada('issue', env), false);

  if (!municipios.length) aviso('Nenhum município informado: a busca cobre todos os municípios do Querido Diário.');
  console.log(`Buscando ${termos.length} termo(s) de ${desde} a ${ate}${municipios.length ? ` em ${municipios.join(', ')}` : ''}.`);

  const cliente = criarCliente({ fetch: f, ...(esperar ? { esperar } : {}), log: console.log });
  const estado = lerEstado(caminhoEstado);
  let achados = [];
  for (const termo of termos) {
    const { total, gazettes, truncado } = await cliente.buscarTermo({ termo, municipios, desde, ate });
    console.log(`"${termo}": ${total} diário(s) na API, ${gazettes.length} lido(s).`);
    if (truncado) aviso(`"${termo}" teve ${total} diários; só os ${gazettes.length} mais recentes foram lidos. Reduza "dias" ou seja mais específico.`);
    achados = achados.concat(extrairAchados(termo, gazettes, municipios));
  }

  const novos = deduplicar(achados, estado.vistos);
  const contexto = { termos, municipios, desde, ate };
  const markdown = gerarMarkdown(novos, contexto);
  const relatorio = formato === 'json' ? gerarJson(novos, contexto) : markdown;

  definirSaida('encontrados', String(novos.length), env);
  definirSaida('relatorio', relatorio, env);
  escreverResumo(markdown, env);

  if (querIssue && novos.length) {
    const url = await abrirIssue({
      token: lerEntrada('token', env),
      repositorio: env.GITHUB_REPOSITORY,
      apiUrl: env.GITHUB_API_URL || 'https://api.github.com',
      titulo: `Diário Watch: ${novos.length} trecho(s) novo(s) até ${ate.split('-').reverse().join('/')}`,
      corpo: limitarTexto(markdown),
      fetch: f,
    });
    console.log(`Issue aberta: ${url}`);
    definirSaida('issue-url', url, env);
  }

  // Só grava o estado depois que tudo deu certo (se a issue falhar, avisa de novo na próxima vez).
  salvarEstado(caminhoEstado, atualizarEstado(estado, novos, hojeEmBrasilia(agora)));
  console.log(`${novos.length} trecho(s) novo(s). Estado salvo em ${caminhoEstado}.`);
  return { encontrados: novos.length, relatorio, markdown, novos };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  executar().catch((e) => {
    erro(e.message);
    process.exitCode = 1;
  });
}
