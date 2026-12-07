# Checklist de qualidade do laboratório (spec 2.0)

## Escopo e decisão
- [ ] O tema está posicionado na trilha e não duplica outro laboratório.
- [ ] Há 4 a 8 subhabilidades observáveis.
- [ ] Pré-requisitos, limites e propriedade/invariante estão explícitos.
- [ ] Existe um grupo `Decisão de engenharia` em `contextoMais`.
- [ ] A matriz compara ao menos duas abordagens.
- [ ] Cada abordagem possui condições de uso, condições de mau encaixe e trade-offs concretos.
- [ ] Há ao menos dois modos de falha/custos operacionais documentados.
- [ ] Há uma atividade de escolha/justificativa (classificar ou revelar).
- [ ] O conteúdo explica quando NÃO usar o padrão.

## Palco
- [ ] 6 a 10 nós, IDs únicos, labels curtos e posições dentro de 0..1.
- [ ] Nenhuma aresta passa sobre nó em 390px.
- [ ] Cada token representa um evento do sistema.
- [ ] Cada controle muda algo visível no palco e no `configText`.
- [ ] Há pelo menos 3 presets úteis de falha/degradação.
- [ ] Contadores ≤ 6 e todos são usados.
- [ ] Janelas representam histórico relevante.
- [ ] `mid` representa um estado intermediário real.
- [ ] A simulação declara o que simplifica em relação à produção.

## Telas e conteúdo
- [ ] Início é leitura confortável; inclui a premissa e 3 a 5 pontos.
- [ ] Contexto tem 4 a 6 cenas com causa e efeito.
- [ ] Passos tornam visível o fluxo e incluem código quando aplicável.
- [ ] Lab livre interpreta o estado atual em linguagem legível.
- [ ] Cenários têm 5 a 8 apostas, setup, resultado, why e erros.
- [ ] Os cenários cobrem falhas distintas, não apenas variações numéricas.
- [ ] Tutor tem 4 a 8 habilidades completas.
- [ ] Diagnóstico tem 3 a 5 perguntas; última opção “Não sei”.
- [ ] Final integra pelo menos 3 habilidades.
- [ ] A biblioteca possui conceitos, comparação, glossário/casos e fontes adequadas.

## Tutor e provas práticas
- [ ] Cada habilidade tem `main`, `nar`, `devil`, `explica`, `reteste` e `tarefa`.
- [ ] Cada tarefa falha na configuração inicial.
- [ ] Cada tarefa passa após uma correção específica.
- [ ] O check verifica invariante/resultado, não somente um toggle.
- [ ] O check é determinístico e reproduzível.
- [ ] Dica orienta sem revelar a resposta.
- [ ] A prova final também começa falhando e integra três ou mais habilidades.
- [ ] Nenhuma resposta do tutor provoca subida imediata indevida de nível.

## Correção técnica e segurança
- [ ] Fatos dependentes de versão foram pesquisados e datados.
- [ ] Preferência por documentação oficial, RFCs e fontes primárias.
- [ ] Números hipotéticos estão rotulados como simulação.
- [ ] Dados pessoais são fictícios; nenhum segredo real aparece no tema.
- [ ] Sem regras internas de bancos/clientes/empregadores.
- [ ] Não há afirmação mágica de “exactly once” ponta a ponta.
- [ ] Locks distribuídos incluem expiração/lease e limites de exclusão.
- [ ] Compensação de negócio não é descrita como rollback automático.

## Validação e publicação
- [ ] `node --check tema.js` sem erro.
- [ ] `node assets/validar_tema.js tema.js` sem erro.
- [ ] `checar.py`: 7 telas em 390px e 1280px, sem overflow horizontal ou erro JS.
- [ ] Inspecionados manualmente os 14 screenshots.
- [ ] Requisições de `tema.js`, `motor.js` e `motor.css` carregam corretamente.
- [ ] Todos os cenários foram testados.
- [ ] Cada prova foi executada: falha inicial e sucesso após correção.
- [ ] Dock, botões, controles e presets foram conferidos no celular.
- [ ] Motor, CSS e casca foram copiados sem alteração.
- [ ] O mesmo artifact foi atualizado, não duplicado desnecessariamente.

## Melhoria contínua
- [ ] `Salvar estado` inclui “onde errei”.
- [ ] Erros anteriores viraram pergunta, cenário ou prova melhor.
- [ ] Mudanças preservam conteúdo já publicado e o progresso compatível.
