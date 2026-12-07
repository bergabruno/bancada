#!/usr/bin/env node
'use strict';

// Validador estrutural do tema.js. Não executa o motor nem substitui as provas manuais.
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const file = process.argv[2] || 'tema.js';
const strictDecision = process.argv.includes('--strict-decision');
const errors = [];
const warnings = [];
const fail = (s) => errors.push(s);
const warn = (s) => warnings.push(s);
const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const arr = (x) => Array.isArray(x) ? x : [];
const hasText = (x) => typeof x === 'string' && x.trim().length > 0;

if (!fs.existsSync(file)) {
  console.error(`ERRO: arquivo não encontrado: ${file}`);
  process.exit(2);
}

let tema;
try {
  const source = fs.readFileSync(file, 'utf8');
  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(source, context, { timeout: 5000, filename: path.basename(file) });
  tema = context.window.TEMA;
} catch (e) {
  console.error(`ERRO ao carregar tema.js: ${e.message}`);
  process.exit(2);
}

if (!isObj(tema)) fail('window.TEMA não foi definido como objeto.');
if (!tema) {
  console.error('ERRO: tema inválido.');
  process.exit(2);
}

for (const key of ['id', 'titulo', 'curto', 'premissa']) {
  if (!hasText(tema[key])) fail(`Campo obrigatório ausente ou vazio: ${key}`);
}
if (hasText(tema.id) && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tema.id)) {
  fail('tema.id deve usar kebab-case.');
}

const palco = tema.palco;
if (!isObj(palco)) {
  fail('palco precisa ser um objeto.');
} else {
  const nodes = arr(palco.nodes);
  if (nodes.length < 6 || nodes.length > 10) fail(`palco.nodes: esperado 6–10 nós; recebido ${nodes.length}.`);
  const ids = new Set();
  for (const [i, n] of nodes.entries()) {
    if (!hasText(n.id)) fail(`Nó ${i + 1} sem id.`);
    if (ids.has(n.id)) fail(`ID de nó duplicado: ${n.id}`);
    ids.add(n.id);
    if (!hasText(n.label)) fail(`Nó ${n.id || i + 1} sem label.`);
    if (hasText(n.label) && n.label.length > 10) warn(`Label do nó "${n.label}" tem mais de 10 caracteres.`);
    for (const k of ['x', 'y']) {
      if (typeof n[k] !== 'number' || n[k] < 0 || n[k] > 1) fail(`Nó ${n.id}: ${k} deve estar entre 0 e 1.`);
    }
  }
  for (const [i, e] of arr(palco.edges).entries()) {
    if (!ids.has(e.from)) fail(`Aresta ${i + 1}: nó de origem desconhecido (${e.from}).`);
    if (!ids.has(e.to)) fail(`Aresta ${i + 1}: nó de destino desconhecido (${e.to}).`);
  }
  if (!isObj(palco.defaults)) fail('palco.defaults precisa ser objeto.');
  const defaultKeys = new Set(Object.keys(palco.defaults || {}));
  const controlKeys = new Set();
  for (const [i, c] of arr(palco.controls).entries()) {
    if (!hasText(c.key)) fail(`Controle ${i + 1} sem key.`);
    if (!defaultKeys.has(c.key)) fail(`Controle "${c.key}" não existe em palco.defaults.`);
    if (controlKeys.has(c.key)) fail(`Controle duplicado: ${c.key}`);
    controlKeys.add(c.key);
    if (!['range', 'toggle'].includes(c.type)) fail(`Controle "${c.key}" tem type não suportado: ${c.type}`);
  }
  if (arr(palco.presets).length < 3) fail('São necessários pelo menos 3 presets.');
  for (const [i, p] of arr(palco.presets).entries()) {
    for (const k of Object.keys(p.cfg || {})) {
      if (!defaultKeys.has(k)) fail(`Preset ${i + 1} usa chave não declarada em defaults: ${k}`);
    }
  }
  if (arr(palco.counters).length > 6) fail(`Há ${palco.counters.length} contadores; o máximo é 6.`);
  for (const c of arr(palco.counters)) {
    if (!hasText(c.key) || !hasText(c.label)) fail('Cada contador precisa de key e label.');
  }
  for (const k of ['init', 'tick', 'paint', 'configText', 'leitura']) {
    if (typeof palco[k] !== 'function') warn(`palco.${k} não está definido como função.`);
  }
}

if (!isObj(tema.inicio) || !hasText(tema.inicio.titulo) || !hasText(tema.inicio.lead)) {
  fail('inicio precisa ter titulo e lead.');
}
if (arr(tema.inicio && tema.inicio.pontos).length < 3 ||
    arr(tema.inicio && tema.inicio.pontos).length > 5) {
  fail('inicio.pontos deve ter de 3 a 5 itens.');
}
if (arr(tema.context).length < 4 || arr(tema.context).length > 6) {
  fail(`context deve ter 4–6 cenas; recebido ${arr(tema.context).length}.`);
}
if (!arr(tema.passos).length) fail('passos precisa ter pelo menos uma trilha.');
if (arr(tema.cenarios).length < 5 || arr(tema.cenarios).length > 8) {
  fail(`cenarios deve ter 5–8 itens; recebido ${arr(tema.cenarios).length}.`);
}

function checkQuestion(q, label, requireWhy = true) {
  if (!isObj(q)) { fail(`${label}: pergunta ausente ou inválida.`); return; }
  if (!hasText(q.q)) fail(`${label}: q ausente.`);
  const opts = arr(q.o);
  if (opts.length < 3 || opts.length > 5) fail(`${label}: esperado 3–5 opções.`);
  if (!Number.isInteger(q.a) || q.a < 0 || q.a >= opts.length) fail(`${label}: índice da resposta correta inválido.`);
  if (requireWhy && !hasText(q.why)) fail(`${label}: why ausente.`);
}

for (const [i, q] of arr(tema.cenarios).entries()) {
  checkQuestion(q, `Cenário ${i + 1}`);
  if (!isObj(q.setup)) fail(`Cenário ${i + 1}: setup é obrigatório para apostar no palco.`);
  if (typeof q.resultado !== 'function') fail(`Cenário ${i + 1}: resultado(P) é obrigatório.`);
  if (!hasText(q.titulo) || !hasText(q.situacao)) fail(`Cenário ${i + 1}: titulo e situacao são obrigatórios.`);
  if (!arr(q.erros).length) warn(`Cenário ${i + 1}: adicione os equívocos comuns em erros[].`);
}

const skills = arr(tema.skills);
if (skills.length < 4 || skills.length > 8) fail(`skills deve ter 4–8 subhabilidades; recebido ${skills.length}.`);
const skillIds = new Set();
for (const [i, s] of skills.entries()) {
  if (!hasText(s.id) || !hasText(s.nome)) fail(`Habilidade ${i + 1}: id e nome são obrigatórios.`);
  if (skillIds.has(s.id)) fail(`ID de habilidade duplicado: ${s.id}`);
  skillIds.add(s.id);
  for (const k of ['main', 'nar', 'devil', 'reteste']) checkQuestion(s[k], `Habilidade ${s.id || i + 1} · ${k}`);
  if (!hasText(s.explica)) fail(`Habilidade ${s.id || i + 1}: explica ausente.`);
  const t = s.tarefa;
  if (!isObj(t) || !hasText(t.texto) || !isObj(t.setup) || typeof t.check !== 'function') {
    fail(`Habilidade ${s.id || i + 1}: tarefa precisa de texto, setup e check(P, base).`);
  }
}
if (arr(tema.diagnostico).length < 3 || arr(tema.diagnostico).length > 5) {
  fail(`diagnostico deve ter 3–5 perguntas; recebido ${arr(tema.diagnostico).length}.`);
}
for (const [i, q] of arr(tema.diagnostico).entries()) {
  checkQuestion(q, `Diagnóstico ${i + 1}`, false);
  if (!hasText(q.skill)) fail(`Diagnóstico ${i + 1}: skill ausente.`);
}
const lastDiag = arr(tema.diagnostico).at(-1);
if (lastDiag && !/não\s*sei/i.test(String(arr(lastDiag.o).at(-1) || ''))) {
  fail('A última opção do último diagnóstico deve ser "Não sei".');
}
checkQuestion(tema.final && tema.final.pergunta, 'Pergunta final');
if (!isObj(tema.final && tema.final.tarefa) || typeof tema.final.tarefa.check !== 'function') {
  fail('final.tarefa precisa conter check(P, base).');
}

// Dossiê obrigatório é warning para temas legados; novos temas podem usar --strict-decision.
const blocks = arr(tema.contextoMais);
const decisionGroup = blocks.find(b => b && b.tipo === 'grupo' && /decisão de engenharia/i.test(b.titulo || ''));
let hasDecisionMatrix = false;
if (decisionGroup) {
  const child = arr(decisionGroup.blocos);
  const table = child.find(b => b && b.tipo === 'tabela' && /matriz de decisão/i.test(b.titulo || ''));
  if (table) {
    const head = arr(table.head).join(' ').toLowerCase();
    hasDecisionMatrix = head.includes('use quando') && head.includes('evite quando') && head.includes('trade-off');
    if (arr(table.rows).length < 2) fail('Matriz de decisão deve comparar pelo menos duas abordagens.');
    if (!hasDecisionMatrix) fail('Matriz de decisão precisa incluir Use quando, Evite quando e Trade-off principal.');
  }
}
if (!hasDecisionMatrix) {
  const msg = 'Dossiê "Decisão de engenharia" ausente ou incompleto em contextoMais.';
  if (strictDecision) fail(msg); else warn(msg + ' (use --strict-decision para exigir em novos labs).');
}

warn('As provas práticas ainda exigem execução manual: confirme setup que falha e correção que passa.');
if (errors.length) {
  console.error(`\nFALHOU: ${errors.length} erro(s), ${warnings.length} aviso(s)`);
  errors.forEach(x => console.error(`  ERRO: ${x}`));
  warnings.forEach(x => console.warn(`  AVISO: ${x}`));
  process.exit(1);
}
console.log(`OK: estrutura básica válida (${tema.id || 'sem id'}). ${warnings.length} aviso(s).`);
warnings.forEach(x => console.warn(`  AVISO: ${x}`));
