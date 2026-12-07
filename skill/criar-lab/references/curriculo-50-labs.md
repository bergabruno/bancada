# Trilha Enterprise de Engenharia de Software — 50 laboratórios

**Objetivo:** um laboratório por sessão diária, em uma sequência que vai de fundamentos Java até sistemas distribuídos, operação Enterprise e engenharia de IA.

**Composição:** 31 laboratórios já publicados + 19 novos. Os existentes foram reorganizados; não é necessário reescrever os 31 do zero. A marcação `[ATUAL]` preserva o inventário recebido. `[NOVO]` representa um laboratório a criar.

> Limite desta organização: os 31 artifacts foram recebidos como títulos e links. Esta é uma revisão de escopo e sequência, não uma auditoria do conteúdo interno de cada artifact. O conteúdo específico deve ser conferido ao migrar cada lab para o novo padrão pedagógico.

## Grade de 50 labs

| # | Laboratório | Status | Objetivo e escopo |
|---:|---|---|---|
| 01 | Java Moderno | ATUAL · #6 | Records, sealed classes, pattern matching, streams, Optional, APIs modernas, imutabilidade e escolhas entre construções da linguagem. |
| 02 | Threads e Virtual Threads | ATUAL · #2 | Concorrência na JVM, thread pools, virtual threads, sincronização, thread safety, starvation e deadlock em memória. |
| 03 | JVM por Dentro | ATUAL · #5 | Heap, stack, metaspace, GC, alocação, pausas, memory leaks, heap dump e diagnóstico de pressão de memória. |
| 04 | Spring por Dentro | ATUAL · #3 | IoC/DI, lifecycle, proxies, AOP, auto-configuration, scopes, filtros/interceptors e consequências de abstrações do framework. |
| 05 | JPA e Transações | ATUAL · #4 | Persistence Context, dirty checking, flush, entity lifecycle, N+1, transaction boundaries, propagation e armadilhas do ORM. |
| 06 | Testes de Software | ATUAL · #18 | Pirâmide de testes, unitário, integração, Testcontainers, end-to-end, fixtures, isolamento, testes flaky e estratégia por risco. Incluir uma visão introdutória de contract, property-based e mutation testing. |
| 07 | SOLID, Clean Code e Refactoring | ATUAL · #16 | Responsabilidades, coesão/acoplamento, abstrações, code smells e refatoração incremental. Incorporar aqui o conteúdo de Clean Code mencionado, sem contar um lab duplicado. |
| 08 | Design Patterns | ATUAL · #17 | GoF, GRASP quando pertinente, padrões comportamentais/estruturais/criacionais, sinais de uso indevido e custo de abstração. |
| 09 | Arquitetura Hexagonal | ATUAL · #14 | Ports and adapters, dependências, boundaries, testabilidade, adaptadores e quando a arquitetura vira cerimônia desnecessária. |
| 10 | DDD Tático | NOVO | Ubiquitous Language, Bounded Context, Entity, Value Object, Aggregate/Root, Domain Events, Domain Services, Repository e Anti-Corruption Layer. |
| 11 | Design de APIs e Contratos | NOVO | Semântica HTTP, REST, paginação cursor/keyset, filtros, erros padronizados, compatibilidade, versionamento, depreciação, webhooks e critérios para gRPC/GraphQL. |
| 12 | OAuth2 e JWT | ATUAL · #13 | Autenticação, authorization server/resource server, scopes, claims, access/refresh tokens, expiração, validação e revogação. Distinguir autenticação de autorização. |
| 13 | Autorização e Multi-tenancy | NOVO | RBAC, ABAC, BOLA/IDOR, autorização por objeto/campo/função, tenant isolation, ownership e testes negativos de acesso. |
| 14 | AppSec e Threat Modeling | NOVO | STRIDE, OWASP API, SQLi, SSRF, mass assignment, XSS/CSRF quando aplicável, secrets, criptografia, secure logging, PII/LGPD, mascaramento, auditoria e supply-chain básico. |
| 15 | Idempotência Ponta a Ponta | NOVO | Idempotency-Key, escopo e TTL, deduplicação, Inbox, unique constraints, repetição de mensagens, retry seguro, consulta de status no provedor e timeout ambíguo. Ensinar efeito de negócio efetivamente único sem prometer exactly-once mágico. |
| 16 | Concorrência, Locks e Isolation Levels | NOVO | Lost update, race conditions, MVCC, read committed/repeatable read/serializable, lock otimista/pessimista, `SELECT FOR UPDATE`, deadlock, lock distribuído, lease e fencing token. |
| 17 | Dinheiro, Ledger e Conciliação | NOVO | `BigDecimal`/minor units, moeda e escala, arredondamento, partidas dobradas, ledger append-only, saldo disponível/contábil, holds, reversões, estornos, settlement e conciliação com parceiro. |
| 18 | Performance de Banco de Dados | NOVO | Índices B-tree/compostos, seletividade, EXPLAIN/ANALYZE, query plans, N+1, batching, connection pool, saturação e leitura de métricas do banco. |
| 19 | Evolução de Schema, Migrations e CDC | NOVO | Expand-contract, migrations compatíveis, zero-downtime, backfill, schema evolution, replicação, read replicas, CDC e riscos de dual-write. |
| 20 | Cache | ATUAL · #12 | Cache-aside/write-through/write-behind, TTL, invalidação, stampede, stale data, cache distribuído, consistência e isolamento de chaves por tenant. |
| 21 | Resiliência de APIs | ATUAL · #8 | Timeout, retry com backoff/jitter, circuit breaker, fallback, bulkhead, retry budget, backpressure, load shedding e degradação graciosa. Rate limiting aprofundado fica no lab 35. |
| 22 | Fundamentos de Sistemas Distribuídos | NOVO | CAP/PACELC, consistência eventual/forte, replicação síncrona/assíncrona, quorum, sharding, partitioning, service discovery, load balancing, leader election e split brain. |
| 23 | Kafka | ATUAL · #9 | Brokers, topics, partitions, keys, offsets, consumer groups, commits, replication, ordering por partição e rebalanceamento básico. |
| 24 | Mensageria Confiável e DLQ | NOVO | At-least-once, deduplicação do consumidor, retry topics, DLQ, poison messages, replay, ordenação, backoff, schema registry, compatibilidade Avro/Protobuf/JSON Schema e recuperação operacional. |
| 25 | Sagas e Outbox | ATUAL · #10 | Transação distribuída por etapas, coreografia × orquestração, compensações, falha de compensação, estado da Saga, Outbox, duplicidade e reconciliação de processo. Comparar com transação local e 2PC sem sugerir uma escolha universal. |
| 26 | CQRS e Event Sourcing | NOVO | Separação leitura/escrita, comandos e queries, eventos de domínio, event store, projeções, replay, snapshots, evolução de eventos e custo operacional. Ensinar CQRS sem Event Sourcing e vice-versa. |
| 27 | Tempo Real: Polling, SSE e WebSocket | ATUAL · #7 | Semântica e custo de polling, conexões persistentes, comunicação unidirecional/bidirecional, reconexão, autenticação, escalabilidade e backpressure. |
| 28 | Observabilidade | ATUAL · #11 | Logs, métricas e traces, correlação, context propagation, cardinalidade, sampling, golden signals e diagnóstico distribuído. SLO e error budget ficam no lab 29. |
| 29 | SRE, SLO e Disaster Recovery | NOVO | SLI/SLO/SLA, error budget, burn rate, alert fatigue, incident response, runbooks, postmortem, RTO/RPO, backup/restore, failover e testes de recuperação. |
| 30 | Performance Engineering | NOVO | P50/P95/P99, tail latency, throughput, CPU/memory profiling, flame graphs, GC em contexto, thread/connection pools, capacity planning e saturação. |
| 31 | CI/CD e Deploy Seguro | NOVO | Pipeline, artefatos, trunk-based development, feature flags, canary, blue-green, rolling deployment, rollback/roll-forward, aprovações e migração expand-contract. |
| 32 | Cloud Native, Docker e Kubernetes | NOVO | Containers, imagens multi-stage, probes, requests/limits, HPA, config/secrets, services, ingress, networking, service discovery, autoscaling e noções de service mesh. |
| 33 | Jobs e Batch Distribuídos | NOVO | Spring Batch, chunking, checkpoint, restartability, backfill, execução duplicada, ShedLock/leases, particionamento e lotes retomáveis. |
| 34 | Workflows e State Machines | NOVO | Finite State Machine, transições permitidas, persistência de estado, timeouts, long-running workflows, human-in-the-loop, recuperação e engines de workflow. Diferenciar workflow durável de Saga. |
| 35 | Rate Limiting e Proteção de Fluxos | NOVO | Token bucket/leaky bucket, cotas por cliente/tenant, rate limit distribuído, burst, fairness, resource consumption e abuso de fluxos sensíveis de negócio. |
| 36 | LLM Wiki na Prática | ATUAL · #1 | Vault, fontes, síntese, governança, autoria, revisão, rastreabilidade e qualidade do conhecimento persistente. |
| 37 | LLM por Dentro | ATUAL · #20 | Tokens, arquitetura Transformer, contexto, inferência, sampling e limites dos modelos. |
| 38 | Prompt e Contexto | ATUAL · #21 | Instruções, contexto, hierarquia, decomposição, janela, seleção e compressão de contexto. |
| 39 | Embeddings | ATUAL · #22 | Representações vetoriais, similaridade, chunking, indexação, filtros e limites de busca semântica. |
| 40 | RAG Ponta a Ponta | ATUAL · #23 | Ingestão, chunking, retrieval, reranking, grounding, citações, avaliação e falhas de recuperação. |
| 41 | Evals e LLM-as-Judge | ATUAL · #24 | Datasets, métricas, rubricas, avaliação humana, judge bias, regressão e avaliação contínua. |
| 42 | Saída Estruturada | ATUAL · #25 | JSON Schema, constrained output, validação, parsing, retries e tratamento de respostas inválidas. |
| 43 | MCP e Tool Calling | ATUAL · #26 | Tools, recursos, transporte, descoberta, autorização, erros de ferramenta, limites de confiança e contratos. |
| 44 | Agentes e Multiagente | ATUAL · #27 | Loops de agente, planejamento, ferramentas, memória, coordenação, handoffs e quando não usar agente. |
| 45 | Squad Agêntica e Harness | ATUAL · #28 | Papéis, coordenação, contexto compartilhado, execução, avaliação, observabilidade, custo e governança do harness. |
| 46 | SDD com Agentes | ATUAL · #15 | Specification-Driven Development, critérios de aceitação, plano, execução assistida, verificação e prevenção de deriva. |
| 47 | Hooks de Agentes | ATUAL · #19 | Ciclo de vida de hooks, interceptação, validações, permissões, bloqueios e diferenças entre ferramentas. Confirmar formatos específicos na documentação do fornecedor. |
| 48 | Fine-tuning e LoRA | ATUAL · #29 | Dados, preparação, treino, avaliação, overfitting, adaptação de baixo rank e decisão entre prompt/RAG/fine-tuning. |
| 49 | Guardrails e Human-in-the-Loop | ATUAL · #30 | Validação de entrada/saída, políticas, revisão humana, escalonamento, recusa, auditoria e limites de segurança. |
| 50 | LLMOps e Modelos Locais | ATUAL · #31 | Serving, quantização, avaliação, monitoramento, roteamento, cache, custo, deployment e operação de modelos locais. Valores de preço precisam de fonte e data. |

## Novos laboratórios: sequência e objetivos de aprovação

| Novo lab | O aluno só conclui quando consegue… |
|---|---|
| 10 · DDD Tático | Modelar um agregado, definir sua fronteira de consistência e explicar quando separar um Bounded Context. |
| 11 · Design de APIs e Contratos | Evoluir uma API sem quebrar consumidores e justificar versão, paginação e formato de erro. |
| 13 · Autorização e Multi-tenancy | Demonstrar que um usuário de um tenant não acessa objeto ou campo de outro tenant. |
| 14 · AppSec e Threat Modeling | Identificar ameaças relevantes, priorizar risco e aplicar mitigação verificável. |
| 15 · Idempotência | Repetir uma solicitação após timeout ambíguo sem duplicar o efeito financeiro. |
| 16 · Concorrência e Locks | Resolver gasto duplo e explicar os limites do lock escolhido. |
| 17 · Dinheiro e Ledger | Registrar débito/crédito balanceados e reconciliar divergência sem sobrescrever o histórico. |
| 18 · Performance de Banco | Diagnosticar e corrigir um gargalo com plano de execução e medição. |
| 19 · Migrations e CDC | Evoluir schema com versões antigas e novas coexistindo sem indisponibilidade. |
| 22 · Sistemas Distribuídos | Escolher consistência/replicação de acordo com uma exigência explícita do negócio. |
| 24 · Mensageria Confiável | Recuperar uma fila com mensagens repetidas, inválidas e fora de ordem sem perder o efeito de negócio. |
| 26 · CQRS e Event Sourcing | Decidir se precisa de CQRS, Event Sourcing, ambos ou nenhum e reconstruir uma projeção. |
| 29 · SRE e DR | Definir SLO, reconhecer burn rate e recuperar o serviço dentro de objetivos RTO/RPO simulados. |
| 30 · Performance Engineering | Localizar o gargalo dominante e justificar a otimização com percentis e profiling. |
| 31 · CI/CD | Fazer rollout gradual e recuperar uma release ruim com estratégia definida. |
| 32 · Cloud Native | Diagnosticar um Pod indisponível/saturado e corrigir probes, limites ou escalabilidade. |
| 33 · Batch distribuído | Reiniciar um lote interrompido sem processar efeitos duas vezes. |
| 34 · Workflows e State Machines | Impedir transições ilegais e recuperar um processo longo interrompido. |
| 35 · Rate Limiting | Proteger capacidade e fluxo de negócio sem bloquear indiscriminadamente clientes legítimos. |

## Reorganizações dentro dos labs existentes

| Lab atual | Conteúdo que deve ser reforçado | O que fica em outro lab |
|---|---|---|
| Java Moderno | Imutabilidade, records e type safety nos exemplos. | Performance de produção no lab 30. |
| Threads e Virtual Threads | Thread safety, starvation, sincronização e deadlock local. | Locks de banco/distribuídos no lab 16. |
| Spring por Dentro | Proxies, lifecycle, DI, AOP e auto-configuration. | Transações JPA no lab 5. |
| JPA e Transações | Flush, dirty checking, propagation e fronteiras transacionais. | MVCC e locks avançados no lab 16. |
| SOLID | Incorporar o material de Clean Code e refactoring informado pelo autor. | Não criar outro lab duplicado sem confirmar um artifact independente. |
| Testes | Expandir para contract testing, property-based, mutation, testes concorrentes e Testcontainers. | Chaos e testes de carga podem ser ligados a 21/29/30. |
| Resiliência de APIs | Bulkhead, backpressure, retry budget, jitter e load shedding. | Rate limit e abuso de negócio no lab 35. |
| Kafka | Conceitos base, partições, offsets, grupos e rebalance. | DLQ, retry topics, replay e schema evolution no lab 24. |
| Saga e Outbox | Coreografia × orquestração; compensação e falha de compensação; relação com idempotência. | Implementação profunda de deduplicação no lab 15. |
| Observabilidade | Correlação, sampling, cardinalidade e tracing distribuído. | SLI/SLO e error budget no lab 29. |
| Cache | Invalidação, stampede, stale data e isolamento de chave. | Consistência distribuída no lab 22. |
| OAuth2 e JWT | Autenticação, tokens, scopes e validação. | Autorização por objeto/campo/tenant no lab 13. |
| Arquitetura Hexagonal | Fronteiras, ports/adapters e custo de abstração. | Modelagem do domínio no lab 10. |
| Design Patterns | Padrões de código e alertas de overengineering. | Padrões distribuídos em 22/24/25/26. |

## Conteúdo deliberadamente agrupado

Para manter 50 labs com profundidade, alguns assuntos são módulos internos, não laboratórios separados:

- **Conciliação, settlement, reversão e auditoria financeira:** lab 17.
- **LGPD, dados pessoais, mascaramento, logs seguros e trilha de auditoria:** lab 14.
- **RTO, RPO, backup, restore e failover:** lab 29.
- **Bulkhead, backpressure e load shedding:** lab 21.
- **Contract testing e property-based testing:** lab 6 e lab 11.
- **Leader election e split brain:** lab 22; locks com fencing token ficam no lab 16.
- **State machine:** lab 34; Saga continua no lab 25.
- **Idempotência de consumidor:** lab 24; idempotência ponta a ponta de pagamento fica no lab 15.

## Cadência sugerida

Um lab por dia, sem obrigação de terminar todo o Tutor na mesma sessão:

1. **Sessão de 30–40 min:** Início, Contexto, Passos, Lab e 2 Cenários.
2. **Revisão curta no dia seguinte:** Tutor, provas práticas e perguntas erradas.
3. **Revisão cumulativa:** a cada cinco labs, retomar um cenário de um lab anterior.
4. **Projeto integrador depois do lab 35:** fluxo de transferência/pagamento com API, ledger, idempotência, mensageria, Saga, segurança, observabilidade, deploy e recuperação.
5. **Projeto integrador de IA depois do lab 50:** agente com RAG, tools, guardrails, evals, observabilidade e operação.

A conclusão de um lab significa demonstrar decisão, implementação, falha e recuperação — não apenas visitar as sete telas.
