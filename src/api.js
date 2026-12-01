// Cliente HTTP da API do Querido Diário: 1 requisição por segundo, timeout e até 3 tentativas.
// `fetch` e `esperar` podem ser trocados nos testes (sem internet).

import { montarUrl, validarResposta, TAMANHO_PAGINA } from './nucleo.js';

export const USER_AGENT = 'diario-watch-action/1.0 (+https://github.com/pefalne/diario-watch-action)';
export const INTERVALO_MS = 1000;
export const TIMEOUT_MS = 30000;
export const TENTATIVAS = 3;
export const MAX_PAGINAS = 3;

const esperarPadrao = (ms) => new Promise((r) => setTimeout(r, ms));

export function criarCliente({ fetch: f = globalThis.fetch, esperar = esperarPadrao, agora = () => Date.now(), log = () => {} } = {}) {
  let ultima = Number.NEGATIVE_INFINITY;

  async function respeitarIntervalo() {
    const falta = ultima + INTERVALO_MS - agora();
    if (falta > 0) await esperar(falta);
    ultima = agora();
  }

  async function getJson(url) {
    let ultimoErro;
    for (let tentativa = 1; tentativa <= TENTATIVAS; tentativa++) {
      await respeitarIntervalo();
      let resposta;
      try {
        resposta = await f(url, {
          headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch (erro) {
        ultimoErro = new Error(`Falha de rede/timeout: ${erro.message}`);
      }
      if (resposta) {
        if (resposta.ok) return validarResposta(await resposta.json());
        const corpo = await resposta.text().catch(() => '');
        ultimoErro = new Error(`API respondeu ${resposta.status}: ${corpo.slice(0, 300)}`);
        const repetivel = resposta.status === 429 || resposta.status >= 500;
        if (!repetivel) throw ultimoErro;
        const retryAfter = Number.parseInt(resposta.headers?.get?.('retry-after') ?? '', 10);
        if (tentativa < TENTATIVAS) {
          const ms = Number.isFinite(retryAfter) ? Math.min(retryAfter, 60) * 1000 : 2000 * 2 ** (tentativa - 1);
          log(`Tentativa ${tentativa} falhou (${resposta.status}); esperando ${ms} ms.`);
          await esperar(ms);
        }
        continue;
      }
      if (tentativa < TENTATIVAS) {
        const ms = 2000 * 2 ** (tentativa - 1);
        log(`Tentativa ${tentativa} falhou (${ultimoErro.message}); esperando ${ms} ms.`);
        await esperar(ms);
      }
    }
    throw ultimoErro;
  }

  /** Busca um termo, paginando até MAX_PAGINAS páginas de TAMANHO_PAGINA. */
  async function buscarTermo({ termo, municipios, desde, ate }) {
    const gazettes = [];
    let total = 0;
    for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
      const url = montarUrl({ termo, municipios, desde, ate, offset: pagina * TAMANHO_PAGINA });
      const json = await getJson(url);
      total = json.total_gazettes;
      gazettes.push(...json.gazettes);
      if (json.gazettes.length < TAMANHO_PAGINA || gazettes.length >= total) break;
    }
    return { total, gazettes, truncado: gazettes.length < total };
  }

  return { getJson, buscarTermo };
}
