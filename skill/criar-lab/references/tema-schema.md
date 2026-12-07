# Contrato do tema.js (motor v3.0)

`tema.js` define `window.TEMA` e é carregado antes de `motor.js`. Pode ter funções locais (dentro de uma IIFE) para a simulação.

```js
window.TEMA = {
  id: 'kebab-case',
  titulo: 'Título completo',
  curto: 'Nome curto',
  premissa: 'Nível assumido…',
  alvo: 4,
  palco: {...},
  inicio: {titulo, lead, pontos:[[título, texto]]},
  labIntro: 'texto do Lab livre (opcional)',
  labExtra(el, api) {...},
  context: [ {titulo, texto, cfg, olhe?, foco?:[ids]} ],
  contextoMais: [blocos],
  passosCfg: {cfg},
  passos: [ {titulo, intro?, passos:[{t, d, code?, hl?, gate?, estado?:[antes,depois], foco?:[ids], caminho?:[ids], tipo?, cfg?}], depois?:[blocos]} ],
  cenarios: [Pergunta + {titulo, situacao, skill, erros:[...]}],
  skills: [ {id, nome, curto, main, nar, devil, explica, reteste, tarefa} ],
  diagnostico: [Pergunta + {skill}],
  final: { pergunta: Pergunta, tarefa: Tarefa },
  casos: [blocos],
  mapa: [blocos]
};
```

## Dossiê de decisão obrigatório (sem mudança no motor)

Inclua em `contextoMais` um `grupo` chamado `Decisão de engenharia`. Use somente os blocos já suportados:

```js
{
  tipo: 'grupo',
  titulo: 'Decisão de engenharia',
  blocos: [
    {
      tipo: 'tabela',
      titulo: 'Matriz de decisão',
      head: ['Abordagem', 'Use quando', 'Evite quando', 'Trade-off principal'],
      rows: [
        ['Opção A', 'Condição concreta', 'Condição de mau encaixe', 'Benefício e custo'],
        ['Opção B', 'Condição concreta', 'Condição de mau encaixe', 'Benefício e custo']
      ]
    },
    {
      tipo: 'acordeao',
      titulo: 'Falhas, limites e custos',
      itens: [
        ['Modo de falha', '<p>Como acontece, impacto, detecção e recuperação.</p>'],
        ['Custo operacional', '<p>O que precisa ser monitorado e mantido.</p>']
      ]
    },
    {
      tipo: 'classificar',
      titulo: 'Escolha a abordagem',
      intro: 'Leia a situação e escolha a alternativa que melhor preserva a propriedade exigida.',
      itens: [
        ['Opção A', 'Adequada / inadequada', 'Justificativa técnica.'],
        ['Opção B', 'Adequada / inadequada', 'Justificativa técnica.']
      ]
    }
  ]
}
```

A matriz deve apresentar pelo menos duas abordagens. “Não introduzir o padrão” pode ser uma das opções. O dossiê deve conter trade-offs reais, não adjetivos genéricos (“mais robusto”, “mais escalável”). Prefira custos verificáveis: coordenação extra, latência, consistência eventual, custo de operação, maior superfície de falha, migração, complexidade de teste ou dependência de infraestrutura.

## Pergunta

```js
{
  q: 'html',
  o: ['opção', 'opção', 'opção'],
  a: 0,
  why: 'explicação',
  setup: { /* cfg */ },
  antes: { /* cfg anterior opcional */ },
  rotulo: 'texto do banner',
  pre: 1400,
  ate: P => bool,
  tempo: 9,
  resultado: P => 'o que aconteceu'
}
```

Use 3 ou 4 alternativas plausíveis. Em perguntas diagnósticas, a última opção deve ser `Não sei`. Pergunta de decisão deve exigir comparação ou condição, não apenas decorar definições.

Sem `setup`, a pergunta é conceitual e o palco segue como está. Cenários que prometem resultado visual devem ter `setup`, `resultado(P)` e uma explicação compatível com contadores/estado do palco.

## Tarefa (prova prática)

```js
{
  texto: 'html',
  setup: { /* configuração que falha inicialmente */ },
  restricao: cfg => bool,
  check: (P, base) => bool,
  dica: 'orientação que não entrega a resposta',
  ok: 'explicação do invariante preservado'
}
```

O motor reinicia o palco com `setup`, o aluno mexe nos controles e o motor chama `check` nos eventos. `base` é o snapshot inicial, atualizado quando o aluno reinicia o palco.

A prova deve falhar no setup original e passar após a correção correta. Prefira checar invariantes de negócio e evidências do estado (`P.s`, `P.c`, `P.wins`, `P.logs`) a testar apenas um valor de configuração. Não use sorteio como critério de aprovação.

## Palco

```js
palco: {
  nodes: [ {id, label, x:0..1, y:0..1, w?:fração} ],
  edges: [ {from, to, dash?, bend?, show?: cfg=>bool} ],
  defaults: {...},
  controls: [
    {type:'range', key, label, min, max, step?, fmt?},
    {type:'toggle', key, label, onTxt?, offTxt?}
  ],
  presets: [ {label:'Derrubar X', cfg:{...}} ],
  counters: [ {key, label, tone?:'fail'|'mid', get?:P=>'texto', dep?:[chaves]} ],
  windows: [ {key, label, size} ],
  legend: [ ['ok'|'mid'|'fail'|'mute', 'texto'] ],
  configNome: 'application.yml (simulação)',
  init(P){ return estadoInicial },
  tick(P, dt){ ... },
  paint(P){ ... },
  configText(cfg){ return 'yml/código' },
  leitura(P){ return 'html' }
}
```

## API P

| Chamada | O que faz |
|---|---|
| `P.cfg`, `P.s`, `P.c`, `P.w`, `P.t`, `P.logs` | configuração, estado, contadores, janelas, tempo simulado e logs |
| `P.send(de, para, tipo, done?, {ring?, r?})` | token andando em uma aresta; tipos `ok`, `mid`, `fail`, `blocked` |
| `P.path([ids], tipo, done?)` | sequência de envios |
| `P.every(chave, segundos, fn)` | ritmo que respeita velocidade e pausa |
| `P.node(id, {st, sub})` | estado visual do nó |
| `P.flash(id, st)` | pulso rápido no nó |
| `P.count(chave, d=1)`, `P.set(chave, v)` | contadores; disparam checks |
| `P.win(chave, 'ok'|'mid'|'fail')` | registra resultado em janela |
| `P.log(tipo, dados)` | registra transição |
| `P.rand()` | aleatório; não usar em critérios de aprovação |

Do lado de fora: `palco.reset(cfg, {label, clear})`, `palco.tweak(cfg)`, `palco.pause()`, `palco.resume()`, `palco.when(cond, cb)`, `palco.focus(ids)`, `palco.snapshot()`.

## Blocos da biblioteca

| tipo | campos |
|---|---|
| `html` | `titulo?`, `html` |
| `acordeao` | `titulo?`, `intro?`, `itens:[[resumo, html]]` |
| `tabela` | `titulo?`, `head:[]`, `rows:[[]]`, `nota?` |
| `lista` | `titulo?`, `itens:[html]`, `ordenada?` |
| `percurso` | `titulo?`, `intro?`, `itens:[{nome, resumo?, ex?, passos:[{fase, v?, quem?, d, payload?, gate?}], fim?, risco?}]` |
| `revelar` | `titulo?`, `intro?`, `itens:[{q, partes:[[rótulo, html, 'mid'|'warn'?]]}]` |
| `classificar` | `titulo?`, `intro?`, `itens:[[item, resposta, porquê]]` |
| `grupo` | `titulo`, `blocos:[...]` |

Não invente tipos de bloco. O motor ignora tipos desconhecidos.
