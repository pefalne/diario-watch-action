// Integração com o GitHub Actions sem @actions/core: entradas, saídas, resumo e issue.

import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomUUID } from 'node:crypto';

/** Lê uma entrada da action (o runner cria INPUT_<NOME EM MAIÚSCULAS>, mantendo o hífen). */
export function lerEntrada(nome, env = process.env) {
  const chave = `INPUT_${nome.replace(/ /g, '_').toUpperCase()}`;
  return (env[chave] ?? '').trim();
}

/** Escreve uma saída em GITHUB_OUTPUT (formato com delimitador, aceita várias linhas). */
export function definirSaida(nome, valor, env = process.env) {
  const arquivo = env.GITHUB_OUTPUT;
  if (!arquivo) return false;
  const delimitador = `ghadelimiter_${randomUUID()}`;
  appendFileSync(arquivo, `${nome}<<${delimitador}\n${valor}\n${delimitador}\n`);
  return true;
}

/** Acrescenta markdown ao resumo da execução (GITHUB_STEP_SUMMARY). */
export function escreverResumo(markdown, env = process.env) {
  const arquivo = env.GITHUB_STEP_SUMMARY;
  if (!arquivo) return false;
  appendFileSync(arquivo, `${markdown}\n`);
  return true;
}

export function aviso(msg) { console.log(`::warning::${msg}`); }
export function erro(msg) { console.log(`::error::${msg}`); }

/** Lê o arquivo de estado; se não existir ou estiver corrompido, começa vazio. */
export function lerEstado(caminho) {
  if (!existsSync(caminho)) return { versao: 1, vistos: {} };
  try {
    const json = JSON.parse(readFileSync(caminho, 'utf8'));
    return json && typeof json.vistos === 'object' ? json : { versao: 1, vistos: {} };
  } catch {
    aviso(`Arquivo de estado ${caminho} ilegível; começando do zero.`);
    return { versao: 1, vistos: {} };
  }
}

export function salvarEstado(caminho, estado) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, `${JSON.stringify(estado, null, 2)}\n`);
}

/** Abre uma issue via REST (POST /repos/{owner}/{repo}/issues). Precisa de permissions: issues: write. */
export async function abrirIssue({ token, repositorio, titulo, corpo, apiUrl = 'https://api.github.com', fetch: f = globalThis.fetch }) {
  if (!token) throw new Error('issue: true precisa de um token (entrada "token", padrão github.token).');
  if (!repositorio || !repositorio.includes('/')) throw new Error('GITHUB_REPOSITORY ausente; não dá para abrir a issue.');
  const resposta = await f(`${apiUrl}/repos/${repositorio}/issues`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'diario-watch-action',
    },
    body: JSON.stringify({ title: titulo, body: corpo }),
    signal: AbortSignal.timeout(30000),
  });
  if (!resposta.ok) {
    const texto = await resposta.text().catch(() => '');
    const dica = resposta.status === 403 || resposta.status === 404 ? ' Confira "permissions: issues: write" no workflow.' : '';
    throw new Error(`GitHub respondeu ${resposta.status} ao abrir a issue.${dica} ${texto.slice(0, 200)}`);
  }
  const json = await resposta.json();
  return json.html_url;
}
