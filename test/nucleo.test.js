import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  separarLista, validarMunicipios, calcularPeriodo, hojeEmBrasilia, montarConsulta, montarUrl,
  validarResposta, chaveDeduplicacao, extrairAchados, deduplicar, atualizarEstado, limparTrecho,
  trechoParaMarkdown, trechoSemMarcas, gerarMarkdown, gerarJson, limitarTexto, lerBooleano,
} from '../src/nucleo.js';

const fixture = (nome) => JSON.parse(readFileSync(new URL(`./fixtures/${nome}`, import.meta.url), 'utf8'));
const recife = fixture('recife-licitacao.json');
const pregao = fixture('recife-pregao.json');
const vazio = fixture('caruaru-vazio.json');

test('separarLista: tira espaços, vazios e repetidos', () => {
  assert.deepEqual(separarLista(' licitação, Caruaru ,, licitação '), ['licitação', 'Caruaru']);
  assert.deepEqual(separarLista(''), []);
  assert.deepEqual(separarLista(undefined), []);
});

test('validarMunicipios: aceita 7 dígitos e recusa o resto', () => {
  assert.deepEqual(validarMunicipios(['2604106', '2611606']), ['2604106', '2611606']);
  assert.throws(() => validarMunicipios(['260410', 'Caruaru']), /260410, Caruaru/);
});

test('calcularPeriodo: usa o fuso de Brasília', () => {
  // 01/12/2026 01:00 UTC = 30/11/2026 22:00 em Brasília
  const agora = new Date('2026-12-01T01:00:00Z');
  assert.equal(hojeEmBrasilia(agora), '2026-11-30');
  assert.deepEqual(calcularPeriodo('1', agora), { desde: '2026-11-29', ate: '2026-11-30' });
  assert.deepEqual(calcularPeriodo(7, new Date('2026-03-03T15:00:00Z')), { desde: '2026-02-24', ate: '2026-03-03' });
  assert.throws(() => calcularPeriodo('abc'), /dias/);
  assert.throws(() => calcularPeriodo('-1'), /dias/);
});

test('montarConsulta: sempre entre aspas e sem aspas internas', () => {
  assert.equal(montarConsulta('licitação'), '"licitação"');
  assert.equal(montarConsulta('  pregão   "eletrônico" '), '"pregão eletrônico"');
});

test('montarUrl: gera exatamente a URL usada na captura real', () => {
  const url = montarUrl({ termo: 'licitação', municipios: ['2611606'], desde: '2026-10-14', ate: '2026-10-21', tamanho: 3 });
  assert.equal(url, recife._origem.url);
  const u = new URL(montarUrl({ termo: 'x', municipios: ['2604106', '2611606'], desde: '2026-01-01', ate: '2026-01-02', offset: 200 }));
  assert.deepEqual(u.searchParams.getAll('territory_ids'), ['2604106', '2611606']);
  assert.equal(u.searchParams.get('offset'), '200');
  assert.equal(u.searchParams.get('size'), '100');
  assert.equal(u.pathname, '/gazettes');
});

test('validarResposta: aceita a resposta real e recusa formato estranho', () => {
  assert.equal(validarResposta(recife), recife);
  assert.equal(validarResposta(vazio).gazettes.length, 0);
  assert.throws(() => validarResposta({ detail: [] }), /inesperada/);
});

test('extrairAchados: um achado por diário, com trechos limpos', () => {
  const achados = extrairAchados('licitação', recife.gazettes, ['2611606']);
  assert.equal(achados.length, 3);
  const [a] = achados;
  assert.equal(a.municipio, 'Recife');
  assert.equal(a.uf, 'PE');
  assert.equal(a.data, '2026-10-20');
  assert.equal(a.edicao, '124');
  assert.match(a.url, /^https:\/\/data\.queridodiario\.ok\.org\.br\/2611606\/2026-10-20\/.+\.pdf$/);
  assert.ok(a.trechos.every((t) => !t.includes('\n')));
  assert.ok(a.trechos.some((t) => t.includes('[[LICITAÇÃO]]')));
  assert.equal(a.chave.length, 16);
  assert.deepEqual(extrairAchados('licitação', vazio.gazettes), []);
});

test('extrairAchados: ignora diário sem trecho ou de outro município', () => {
  const g = recife.gazettes[0];
  assert.equal(extrairAchados('x', [{ ...g, excerpts: [] }]).length, 0);
  assert.equal(extrairAchados('x', [g], ['2604106']).length, 0);
  assert.equal(extrairAchados('x', [g], []).length, 1);
});

test('chaveDeduplicacao: mesmo diário + mesmo termo = mesma chave; termo diferente = outra', () => {
  const g = recife.gazettes[0];
  const g2 = pregao.gazettes[0];
  assert.equal(g.url, g2.url);
  assert.equal(chaveDeduplicacao(g, 'licitação'), chaveDeduplicacao(g2, 'LICITAÇÃO'));
  assert.notEqual(chaveDeduplicacao(g, 'licitação'), chaveDeduplicacao(g2, 'pregão eletrônico'));
});

test('deduplicar: tira o que já foi visto e o repetido na mesma execução', () => {
  const achados = extrairAchados('licitação', recife.gazettes);
  const vistos = { [achados[0].chave]: '2026-10-21' };
  const novos = deduplicar([...achados, ...achados], vistos);
  assert.equal(novos.length, 2);
  assert.ok(!novos.some((a) => a.chave === achados[0].chave));
});

test('atualizarEstado: grava as chaves novas e apaga as antigas', () => {
  const achados = extrairAchados('licitação', recife.gazettes);
  const estado = atualizarEstado({ vistos: { velha: '2026-01-01', recente: '2026-11-01' } }, achados, '2026-12-01', 90);
  assert.equal(estado.versao, 1);
  assert.equal(estado.vistos.velha, undefined);
  assert.equal(estado.vistos.recente, '2026-11-01');
  for (const a of achados) assert.equal(estado.vistos[a.chave], '2026-12-01');
});

test('limparTrecho: junta linhas e encurta pontilhado de índice', () => {
  assert.equal(limparTrecho('LICITAÇÃO\n\nEXTRATO . . . . . . . . 3'), 'LICITAÇÃO EXTRATO … 3');
});

test('trechoParaMarkdown: negrito no destaque e escapa caracteres perigosos', () => {
  assert.equal(trechoParaMarkdown('aviso de [[licitação]] nº 1'), 'aviso de **licitação** nº 1');
  assert.equal(trechoParaMarkdown('<script>*x*</script> [[a]]'), '\\<script\\>\\*x\\*\\</script\\> **a**');
  assert.equal(trechoParaMarkdown('sem fim [[aberto'), 'sem fim \\[\\[aberto');
  assert.equal(trechoSemMarcas('a [[b]] c'), 'a b c');
});

test('gerarMarkdown: relatório com achados reais e relatório vazio', () => {
  const novos = extrairAchados('licitação', recife.gazettes);
  const md = gerarMarkdown(novos, { termos: ['licitação'], municipios: ['2611606'], desde: '2026-10-14', ate: '2026-10-21' });
  assert.match(md, /Período: 14\/10\/2026 a 21\/10\/2026/);
  assert.match(md, /\*\*3\*\* trecho\(s\) novo\(s\)/);
  assert.match(md, /### "licitação" \(3\)/);
  assert.match(md, /\*\*Recife\/PE\*\* · 20\/10\/2026 · edição 124 · \[PDF\]\(https:/);
  assert.match(md, /> .*\*\*LICITAÇÃO\*\*/);
  assert.match(md, /Querido Diário/);
  const mdVazio = gerarMarkdown([], { termos: ['licitação'], municipios: [], desde: '2026-11-24', ate: '2026-12-01' });
  assert.match(mdVazio, /Nenhum trecho novo encontrado/);
  assert.match(mdVazio, /todos os municípios cobertos/);
});

test('gerarJson: válido e sem marcas de destaque', () => {
  const novos = extrairAchados('licitação', recife.gazettes);
  const json = JSON.parse(gerarJson(novos, { termos: ['licitação'], municipios: ['2611606'], desde: 'a', ate: 'b' }));
  assert.equal(json.encontrados, 3);
  assert.ok(json.achados.every((a) => a.trechos.every((t) => !t.includes('[['))));
});

test('limitarTexto e lerBooleano', () => {
  assert.equal(limitarTexto('abc', 10), 'abc');
  assert.match(limitarTexto('x'.repeat(20), 10), /cortado/);
  assert.equal(lerBooleano('', false), false);
  assert.equal(lerBooleano('true'), true);
  assert.equal(lerBooleano('FALSE', true), false);
  assert.throws(() => lerBooleano('talvez'), /booleano/);
});
