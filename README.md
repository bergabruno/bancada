# bancada

Labs de estudo de engenharia de software: você aprende **mexendo no sistema, não lendo sobre ele**.
Cada lab tem um palco animado ao vivo (requisições, mensagens e falhas andando entre componentes)
com controles para quebrar, ajustar e ver o que acontece.

**Abrir a trilha:** https://bergabruno.github.io/bancada/

## Como é um lab

Cada lab tem 7 telas:

1. **Início**: leitura curta, sem palco: o que é, por que existe, conceitos e biblioteca.
2. **Contexto**: uma história em cenas com o sistema já rodando no palco.
3. **Passos**: o mecanismo por etapas, acendendo os componentes envolvidos.
4. **Lab**: laboratório livre; você mexe nos controles e o palco reage.
5. **Cenários**: "aposte e veja": o palco pausa, você aposta, depois confere.
6. **Tutor**: tutor socrático por subhabilidade.
7. **Progresso**: mapa de nível por habilidade e revisão.

O **tutor socrático** não entrega a resposta de cara: faz uma pergunta ligada ao palco, estreita a
pergunta quando você erra, rebate como advogado do diabo quando você acerta, só explica depois de
dois erros e cobra uma **prova prática** nos controles do palco (que dá para falhar). O nível não sobe
logo depois de o tutor dar a resposta, e há revisões surpresa. O progresso fica salvo no navegador
(localStorage).

## Trilha

Siga na ordem: cada lab usa o que veio antes. Um lab por dia, uns 30 minutos.

### Java e engenharia de código

Comece aqui. Da linguagem ao design do código; a base para todo o resto.

01. [Java moderno](https://bergabruno.github.io/bancada/labs/java-moderno/)
02. [Threads e virtual threads](https://bergabruno.github.io/bancada/labs/java-threads/)
03. [JVM por dentro: memória e GC](https://bergabruno.github.io/bancada/labs/jvm-memoria-gc/)
04. [Spring por dentro](https://bergabruno.github.io/bancada/labs/spring-por-dentro/)
05. [JPA e transações](https://bergabruno.github.io/bancada/labs/jpa-transacoes/)
06. [SOLID](https://bergabruno.github.io/bancada/labs/solid/)
07. [Design patterns](https://bergabruno.github.io/bancada/labs/design-patterns/)
08. [Testes](https://bergabruno.github.io/bancada/labs/testes/)
09. [Arquitetura hexagonal](https://bergabruno.github.io/bancada/labs/hexagonal/)

### DDD, APIs e segurança

Depois do código: modelar o domínio, expor contratos e proteger quem acessa o quê.

10. [DDD tático](https://bergabruno.github.io/bancada/labs/ddd-tatico/)
11. [Design de APIs e contratos](https://bergabruno.github.io/bancada/labs/design-apis/)
12. [OAuth2 e JWT](https://bergabruno.github.io/bancada/labs/oauth2-jwt/)
13. [Autorização e multi-tenancy](https://bergabruno.github.io/bancada/labs/autorizacao-multitenancy/)
14. AppSec e threat modeling · _em breve_

### Consistência e dados

Usa JPA e APIs: saldo correto, pagamento sem duplicidade e banco saudável.

15. [Concorrência, locks e isolation](https://bergabruno.github.io/bancada/labs/concorrencia-locks/)
16. [Idempotência ponta a ponta](https://bergabruno.github.io/bancada/labs/idempotencia/)
17. Dinheiro, ledger e conciliação · _em breve_
18. Performance de banco · _em breve_
19. [Cache na prática](https://bergabruno.github.io/bancada/labs/cache/)
20. Migrations e CDC · _em breve_

### Sistemas distribuídos

Quando o fluxo atravessa serviços: falhas parciais, mensagens e consistência.

21. [Resiliência de APIs](https://bergabruno.github.io/bancada/labs/resiliencia/)
22. [Kafka na prática](https://bergabruno.github.io/bancada/labs/kafka/)
23. [Mensageria confiável e DLQ](https://bergabruno.github.io/bancada/labs/mensageria-dlq/)
24. [Sagas e outbox](https://bergabruno.github.io/bancada/labs/sagas-outbox/)
25. Workflows e state machines · _em breve_
26. [CQRS e Event Sourcing](https://bergabruno.github.io/bancada/labs/cqrs-event-sourcing/)
27. [Tempo real: polling, SSE e WebSocket](https://bergabruno.github.io/bancada/labs/tempo-real/)

### Produção e operações

Com o sistema no ar: observar, medir, proteger e publicar com segurança.

28. [Observabilidade](https://bergabruno.github.io/bancada/labs/observabilidade/)
29. [SRE e SLO](https://bergabruno.github.io/bancada/labs/sre-slo/)
30. [Performance engineering](https://bergabruno.github.io/bancada/labs/performance-engineering/)
31. Rate limiting e proteção de fluxos · _em breve_
32. Jobs e batch distribuídos · _em breve_
33. [CI/CD e deploy seguro](https://bergabruno.github.io/bancada/labs/cicd-deploy/)
34. Cloud native e Kubernetes · _em breve_

### System Design Engineering

Junta tudo: requisitos, capacidade, consistência, falhas e defesa de decisões.

35. [System Design: fundamentos e metodologia](https://bergabruno.github.io/bancada/labs/sd-fundamentos/)
36. [Coupling, cohesion e service boundaries](https://bergabruno.github.io/bancada/labs/sd-acoplamento/)
37. [Comunicação síncrona e assíncrona](https://bergabruno.github.io/bancada/labs/sd-sync-async/)
38. [Escalabilidade e capacity planning](https://bergabruno.github.io/bancada/labs/sd-escalabilidade/)
39. Arquitetura de dados e escala de banco · _em breve_
40. [Consistência e dados distribuídos](https://bergabruno.github.io/bancada/labs/sd-consistencia/)
41. [Consenso e coordenação distribuída](https://bergabruno.github.io/bancada/labs/sd-consenso/)
42. Tolerância a falhas e alta disponibilidade · _em breve_
43. Transações distribuídas · _em breve_
44. System design na prática: entrevistas · _em breve_

### Engenharia de IA

Do modelo por dentro ao conhecimento (RAG, wiki), depois agentes, operação e treino.

45. [LLM por dentro](https://bergabruno.github.io/bancada/labs/llm-por-dentro/)
46. [Prompt e contexto](https://bergabruno.github.io/bancada/labs/prompt-contexto/)
47. [Saída estruturada](https://bergabruno.github.io/bancada/labs/saida-estruturada/)
48. [Embeddings](https://bergabruno.github.io/bancada/labs/embeddings/)
49. [RAG ponta a ponta](https://bergabruno.github.io/bancada/labs/rag/)
50. [Evals e LLM-as-judge](https://bergabruno.github.io/bancada/labs/evals/)
51. [LLM Wiki na prática](https://bergabruno.github.io/bancada/labs/llm-wiki/)
52. [MCP e tool calling](https://bergabruno.github.io/bancada/labs/mcp-tools/)
53. [Agentes e multiagente](https://bergabruno.github.io/bancada/labs/agentes/)
54. [Guardrails e human-in-the-loop](https://bergabruno.github.io/bancada/labs/guardrails/)
55. [Hooks de agentes](https://bergabruno.github.io/bancada/labs/hooks-agentes/)
56. [SDD com agentes](https://bergabruno.github.io/bancada/labs/sdd/)
57. [Squad agêntica e harness](https://bergabruno.github.io/bancada/labs/squad-agentica/)
58. [LLMOps e modelos locais](https://bergabruno.github.io/bancada/labs/llmops/)
59. [Fine-tuning e LoRA](https://bergabruno.github.io/bancada/labs/fine-tuning/)

## Estrutura

```
index.html            página da trilha (home do Pages)
motor/                motor único: motor.js + motor.css, usado por todos os labs
labs/<id>/            index.html (casca) + tema.js (conteúdo e simulação do lab)
skill/criar-lab/      skill que gera labs novos
```

Um lab é **só um `tema.js`**: dados, textos e uma simulação pequena. O motor é fixo e compartilhado.

## Criar um lab novo com a skill `criar-lab`

1. Instale a skill de `skill/criar-lab/` no seu agente (por exemplo, como skill do Claude).
2. Peça: "crie um lab sobre X". A skill quebra o tema em subhabilidades, desenha o palco e escreve o
   `tema.js` seguindo o contrato em `skill/criar-lab/references/tema-schema.md`.
3. Para publicar aqui: crie `labs/<id>/` (o `id` é o campo `id` do `window.TEMA`), grave o `tema.js`
   e copie o `index.html` de outro lab, trocando só o `<title>`. Ele já aponta para `../../motor/`.
4. Confira com `node --check labs/<id>/tema.js` (o CI faz isso em todo push) e
   `node skill/criar-lab/assets/validar_tema.js labs/<id>/tema.js --strict-decision`,
   e acrescente o lab em `index.html`.

## Aviso

As simulações são **didáticas**: números, tempos e probabilidades do palco são modelos para ensinar,
não medições. Os domínios são **fictícios** e as regras usadas são **públicas** (normas, RFCs,
documentação oficial). Nada aqui representa regra interna de empresa ou empregador.

## Licença

- Conteúdo dos labs e da trilha: [CC BY 4.0](LICENSE-CONTENT).
- Código do motor e da skill: [MIT](LICENSE).

Autor: Bruno Bergamasco (berga).
