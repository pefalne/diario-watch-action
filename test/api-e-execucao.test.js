// Testes do cliente HTTP e da execução completa, com fetch falso (sem internet).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarCliente, USER_AGENT, TENTATIVAS } from '../src/api.js';
import { executar } from '../src/index.js';

const fixture = (nome) => JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), 'utf8'));
const recife = fixture('recife-licitacao.json');
const pregao = fixture('recife-pregao.json');
const vazio = fixture('caruaru-vazio.json');

function resposta(status, corpo, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    json: async () => corpo,
    text: async () => JSON.stringify(corpo),
  };
}

function relogioFalso() {
  let t = 0;
  const esperas = [];
  return { agora: () => t, esperar: async (ms) => { esperas.push(ms); t += ms; }, esperas, avancar: (ms) => { t += ms; } };
}

test('cliente: manda User-Agent e espera 1 s entre requisições', async () => {
  const r = relogioFalso();
  const chamadas = [];
  const fetch = async (url, opts) => { chamadas.push({ url, opts }); return resposta(200, vazio); };
  const c = criarCliente({ fetch, esperar: r.esperar, agora: r.agora });
  await c.getJson('https://x/1');
  await c.getJson('https://x/2');
  assert.equal(chamadas.length, 2);
  assert.equal(chamadas[0].opts.headers['User-Agent'], USER_AGENT);
  assert.ok(chamadas[0].opts.signal instanceof AbortSignal);
  assert.deepEqual(r.esperas, [1000]);
});

test('cliente: tenta de novo em 5xx e 429 (respeita Retry-After)', async () => {
  const r = relogioFalso();
  const fila = [resposta(503, {}), resposta(429, {}, { 'retry-after': '5' }), resposta(200, recife)];
  const c = criarCliente({ fetch: async () => fila.shift(), esperar: r.esperar, agora: r.agora });
  const json = await c.getJson('https://x');
  assert.equal(json.total_gazettes, 3);
  assert.ok(r.esperas.includes(2000));
  assert.ok(r.esperas.includes(5000));
});

test('cliente: desiste após 3 tentativas e não repete erro 4xx', async () => {
  const r = relogioFalso();
  let n = 0;
  const c = criarCliente({ fetch: async () => { n++; return resposta(500, { erro: 1 }); }, esperar: r.esperar, agora: r.agora });
  await assert.rejects(c.getJson('https://x'), /500/);
  assert.equal(n, TENTATIVAS);

  let m = 0;
  const c2 = criarCliente({ fetch: async () => { m++; return resposta(422, { detail: 'x' }); }, esperar: r.esperar, agora: r.agora });
  await assert.rejects(c2.getJson('https://x'), /422/);
  assert.equal(m, 1);
});

test('cliente: timeout/erro de rede também conta como tentativa', async () => {
  const r = relogioFalso();
  let n = 0;
  const c = criarCliente({
    fetch: async () => { n++; if (n < 3) throw new Error('The operation was aborted due to timeout'); return resposta(200, vazio); },
    esperar: r.esperar, agora: r.agora,
  });
  const json = await c.getJson('https://x');
  assert.equal(json.total_gazettes, 0);
  assert.equal(n, 3);
});

test('cliente: pagina com offset até acabar', async () => {
  const r = relogioFalso();
  const g = recife.gazettes[0];
  const pagina1 = { total_gazettes: 150, gazettes: Array.from({ length: 100 }, (_, i) => ({ ...g, url: `${g.url}?${i}` })) };
  const pagina2 = { total_gazettes: 150, gazettes: Array.from({ length: 50 }, (_, i) => ({ ...g, url: `${g.url}?b${i}` })) };
  const offsets = [];
  const fetch = async (url) => { const o = new URL(url).searchParams.get('offset'); offsets.push(o); return resposta(200, o === '0' ? pagina1 : pagina2); };
  const c = criarCliente({ fetch, esperar: r.esperar, agora: r.agora });
  const res = await c.buscarTermo({ termo: 'x', municipios: [], desde: '2026-01-01', ate: '2026-01-02' });
  assert.deepEqual(offsets, ['0', '100']);
  assert.equal(res.gazettes.length, 150);
  assert.equal(res.truncado, false);
});

function ambiente(extra = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'diario-watch-'));
  const env = {
    GITHUB_WORKSPACE: dir,
    GITHUB_OUTPUT: join(dir, 'output.txt'),
    GITHUB_STEP_SUMMARY: join(dir, 'summary.md'),
    GITHUB_REPOSITORY: 'exemplo/repo',
    'INPUT_TERMOS': 'licitação, pregão eletrônico',
    'INPUT_MUNICIPIOS': '2611606',
    'INPUT_DIAS': '7',
    'INPUT_ESTADO-ARQUIVO': '.diario-watch/vistos.json',
    'INPUT_FORMATO': 'markdown',
    'INPUT_ISSUE': 'false',
    ...extra,
  };
  writeFileSync(env.GITHUB_OUTPUT, '');
  return { dir, env };
}

const fetchFixtures = (registro = []) => async (url, opts = {}) => {
  registro.push({ url, opts });
  if (url.includes('api.github.com')) return resposta(201, { html_url: 'https://github.com/exemplo/repo/issues/1' });
  const q = new URL(url).searchParams.get('querystring');
  return resposta(200, q === '"licitação"' ? recife : pregao);
};

test('execução: gera saídas, resumo e estado; segunda execução não repete', async () => {
  const { dir, env } = ambiente();
  const agora = new Date('2026-10-21T15:00:00Z');
  const esperar = async () => {};
  const r1 = await executar({ env, fetch: fetchFixtures(), esperar, agora });
  assert.equal(r1.encontrados, 6); // 3 diários x 2 termos
  const output = readFileSync(env.GITHUB_OUTPUT, 'utf8');
  assert.match(output, /^encontrados<<ghadelimiter_.+\n6\n/m);
  assert.match(output, /relatorio<<ghadelimiter_/);
  assert.match(readFileSync(env.GITHUB_STEP_SUMMARY, 'utf8'), /### "pregão eletrônico" \(3\)/);
  const estado = JSON.parse(readFileSync(join(dir, '.diario-watch/vistos.json'), 'utf8'));
  assert.equal(Object.keys(estado.vistos).length, 6);

  const r2 = await executar({ env, fetch: fetchFixtures(), esperar, agora });
  assert.equal(r2.encontrados, 0);
  assert.match(r2.markdown, /Nenhum trecho novo/);
});

test('execução: formato json e issue com token', async () => {
  const { env } = ambiente({ INPUT_FORMATO: 'json', INPUT_ISSUE: 'true', INPUT_TOKEN: 'token-falso', INPUT_TERMOS: 'licitação' });
  const registro = [];
  const r = await executar({ env, fetch: fetchFixtures(registro), esperar: async () => {}, agora: new Date('2026-10-21T15:00:00Z') });
  assert.equal(JSON.parse(r.relatorio).encontrados, 3);
  const issue = registro.find((c) => c.url.includes('api.github.com'));
  assert.equal(issue.url, 'https://api.github.com/repos/exemplo/repo/issues');
  assert.equal(issue.opts.method, 'POST');
  assert.equal(issue.opts.headers.Authorization, 'Bearer token-falso');
  assert.match(JSON.parse(issue.opts.body).title, /3 trecho\(s\) novo\(s\) até 21\/10\/2026/);
  assert.match(readFileSync(env.GITHUB_OUTPUT, 'utf8'), /issue-url<<ghadelimiter_.+\nhttps:\/\/github.com\/exemplo\/repo\/issues\/1/);
});

test('execução: erros de entrada claros', async () => {
  await assert.rejects(executar({ env: ambiente({ INPUT_TERMOS: '' }).env, fetch: fetchFixtures() }), /pelo menos um termo/);
  await assert.rejects(executar({ env: ambiente({ INPUT_MUNICIPIOS: 'Caruaru' }).env, fetch: fetchFixtures() }), /IBGE/);
  await assert.rejects(executar({ env: ambiente({ INPUT_FORMATO: 'xml' }).env, fetch: fetchFixtures() }), /formato/);
});

test('execução: se a issue falhar, não grava o estado', async () => {
  const { dir, env } = ambiente({ INPUT_ISSUE: 'true', INPUT_TOKEN: 't' });
  const fetch = async (url) => (url.includes('api.github.com') ? resposta(403, { message: 'Resource not accessible' }) : resposta(200, recife));
  await assert.rejects(executar({ env, fetch, esperar: async () => {}, agora: new Date('2026-10-21T15:00:00Z') }), /issues: write/);
  assert.throws(() => readFileSync(join(dir, '.diario-watch/vistos.json')));
});
