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

389 labs planejados em 19 módulos, 111 já prontos. Siga na ordem: cada lab usa o que veio antes.
Uns 30 minutos por dia. A lista completa, com os que estão em breve, fica na [página da trilha](https://bergabruno.github.io/bancada/).

Dentro de um lab, o topo tem **⌂** (volta para a trilha) e **‹ ›** (lab anterior e próximo, na ordem da trilha).
Na tela Progresso aparece o atalho para o próximo lab.

### Java do zero: como a ferramenta funciona

Comece aqui. O que acontece do arquivo .java até o programa rodar: compilação, bytecode, JVM e o básico da linguagem.

- [O que é Java: linguagem, JVM, JDK e JRE](https://bergabruno.github.io/bancada/labs/java-o-que-e/)
- [Versões do Java, LTS e distribuições do JDK](https://bergabruno.github.io/bancada/labs/java-versoes-jdk/)
- [Do código ao programa: o que é compilar](https://bergabruno.github.io/bancada/labs/java-compilar/)
- [javac na prática: de .java para .class](https://bergabruno.github.io/bancada/labs/javac-pratica/)
- [O que é bytecode e por que ele existe](https://bergabruno.github.io/bancada/labs/java-bytecode/)
- [java: como a JVM carrega e executa um programa](https://bergabruno.github.io/bancada/labs/java-executar-jvm/)
- [Rodar um arquivo sem compilar antes (source launcher)](https://bergabruno.github.io/bancada/labs/java-source-launcher/)
- [jshell: experimentar Java sem projeto](https://bergabruno.github.io/bancada/labs/java-jshell/)
- [Método main, argumentos e código de saída](https://bergabruno.github.io/bancada/labs/java-main-args/)
- [Pacotes, imports e classpath](https://bergabruno.github.io/bancada/labs/java-pacotes-classpath/)
- [JAR: empacotar, executar e o MANIFEST](https://bergabruno.github.io/bancada/labs/java-jar-manifest/)
- [Erro de compilação × erro em tempo de execução](https://bergabruno.github.io/bancada/labs/java-erros-compilacao-execucao/)
- [Ler um stack trace](https://bergabruno.github.io/bancada/labs/java-stack-trace/)
- [Interpretação e JIT: por que o Java esquenta](https://bergabruno.github.io/bancada/labs/java-jit/)
- [Variáveis, tipos e memória: stack e heap para iniciantes](https://bergabruno.github.io/bancada/labs/java-stack-heap/)
- [Garbage collector explicado do zero](https://bergabruno.github.io/bancada/labs/java-gc-do-zero/)
- [Controle de fluxo, loops e operadores](https://bergabruno.github.io/bancada/labs/java-controle-fluxo/)
- [Arrays e Strings básicas](https://bergabruno.github.io/bancada/labs/java-arrays-strings/)
- [Classes e objetos do zero](https://bergabruno.github.io/bancada/labs/java-classes-objetos/)
- [Encapsulamento, herança e polimorfismo](https://bergabruno.github.io/bancada/labs/java-oo-pilares/)
- [Interfaces e classes abstratas](https://bergabruno.github.io/bancada/labs/java-interfaces-abstratas/)
- [Entrada e saída no console e em arquivos](https://bergabruno.github.io/bancada/labs/java-entrada-saida/)
- [Do arquivo único ao projeto: Maven e Gradle em 30 minutos](https://bergabruno.github.io/bancada/labs/java-maven-gradle/)
- [Ferramentas do JDK: javadoc, jar, jdeps e jlink](https://bergabruno.github.io/bancada/labs/java-ferramentas-jdk/)

_24 pronto(s) · 0 em breve._

### Java e engenharia de código

Depois dos fundamentos: da linguagem moderna ao design do código; a base para todo o resto.

- [Java moderno](https://bergabruno.github.io/bancada/labs/java-moderno/)
- [Threads e virtual threads](https://bergabruno.github.io/bancada/labs/java-threads/)
- [JVM por dentro: memória e GC](https://bergabruno.github.io/bancada/labs/jvm-memoria-gc/)
- [Spring por dentro](https://bergabruno.github.io/bancada/labs/spring-por-dentro/)
- [JPA e transações](https://bergabruno.github.io/bancada/labs/jpa-transacoes/)
- [SOLID](https://bergabruno.github.io/bancada/labs/solid/)
- [Design patterns](https://bergabruno.github.io/bancada/labs/design-patterns/)
- [Testes](https://bergabruno.github.io/bancada/labs/testes/)
- [Arquitetura hexagonal](https://bergabruno.github.io/bancada/labs/hexagonal/)

_9 pronto(s) · 0 em breve._

### Java: linguagem a fundo

Da sintaxe aos detalhes que mudam o comportamento do programa.

- [Tipos primitivos, wrappers e autoboxing](https://bergabruno.github.io/bancada/labs/java-primitivos-wrappers/)

_1 pronto(s) · 29 em breve._

### Java: coleções, streams e algoritmos

Estruturas de dados no dia a dia e o custo real de cada escolha.

_0 pronto(s) · 20 em breve._

### Java: concorrência a fundo

Depois de threads e virtual threads: memória, sincronização e composição assíncrona.

_0 pronto(s) · 20 em breve._

### JVM: desempenho e diagnóstico

O que a JVM faz com o seu código e como investigar quando algo vai mal.

_0 pronto(s) · 18 em breve._

### Spring a fundo

O ecossistema Spring peça por peça, com o que acontece por baixo.

_0 pronto(s) · 29 em breve._

### Testes e qualidade a fundo

Do teste unitário à análise estática: confiança para mudar o código.

_0 pronto(s) · 17 em breve._

### Build, ferramentas e fluxo

As ferramentas em volta do código: build, versionamento e depuração.

_0 pronto(s) · 11 em breve._

### Fundamentos de computação

A base por trás de tudo: hardware, sistema operacional, rede e criptografia.

_0 pronto(s) · 10 em breve._

### DDD, APIs e segurança

Depois do código: modelar o domínio, expor contratos e proteger quem acessa o quê.

- [DDD tático](https://bergabruno.github.io/bancada/labs/ddd-tatico/)
- [Design de APIs e contratos](https://bergabruno.github.io/bancada/labs/design-apis/)
- [OAuth2 e JWT](https://bergabruno.github.io/bancada/labs/oauth2-jwt/)
- [Autorização e multi-tenancy](https://bergabruno.github.io/bancada/labs/autorizacao-multitenancy/)
- [AppSec e threat modeling](https://bergabruno.github.io/bancada/labs/appsec-threat-modeling/)

_5 pronto(s) · 18 em breve._

### Consistência e dados

Usa JPA e APIs: saldo correto, pagamento sem duplicidade e banco saudável.

- [Concorrência, locks e isolation](https://bergabruno.github.io/bancada/labs/concorrencia-locks/)
- [Idempotência ponta a ponta](https://bergabruno.github.io/bancada/labs/idempotencia/)
- [Dinheiro, ledger e conciliação](https://bergabruno.github.io/bancada/labs/dinheiro-ledger/)
- [Performance de banco](https://bergabruno.github.io/bancada/labs/performance-banco/)
- [Cache na prática](https://bergabruno.github.io/bancada/labs/cache/)
- [Migrations e CDC](https://bergabruno.github.io/bancada/labs/migrations-cdc/)

_6 pronto(s) · 17 em breve._

### Sistemas distribuídos

Quando o fluxo atravessa serviços: falhas parciais, mensagens e consistência.

- [Resiliência de APIs](https://bergabruno.github.io/bancada/labs/resiliencia/)
- [Kafka na prática](https://bergabruno.github.io/bancada/labs/kafka/)
- [Mensageria confiável e DLQ](https://bergabruno.github.io/bancada/labs/mensageria-dlq/)
- [Sagas e outbox](https://bergabruno.github.io/bancada/labs/sagas-outbox/)
- [Workflows e state machines](https://bergabruno.github.io/bancada/labs/workflows-state-machines/)
- [CQRS e Event Sourcing](https://bergabruno.github.io/bancada/labs/cqrs-event-sourcing/)
- [Tempo real: polling, SSE e WebSocket](https://bergabruno.github.io/bancada/labs/tempo-real/)

_7 pronto(s) · 15 em breve._

### Dados e streaming

Quando os dados saem do banco da aplicação: análise, pipelines e streaming.

_0 pronto(s) · 9 em breve._

### Produção e operações

Com o sistema no ar: observar, medir, proteger e publicar com segurança.

- [Observabilidade](https://bergabruno.github.io/bancada/labs/observabilidade/)
- [SRE e SLO](https://bergabruno.github.io/bancada/labs/sre-slo/)
- [Performance engineering](https://bergabruno.github.io/bancada/labs/performance-engineering/)
- [Rate limiting e proteção de fluxos](https://bergabruno.github.io/bancada/labs/rate-limiting/)
- [Jobs e batch distribuídos](https://bergabruno.github.io/bancada/labs/jobs-batch/)
- [CI/CD e deploy seguro](https://bergabruno.github.io/bancada/labs/cicd-deploy/)
- [Cloud native e Kubernetes](https://bergabruno.github.io/bancada/labs/cloud-native-k8s/)

_7 pronto(s) · 17 em breve._

### Arquitetura e design de software

Estilos de arquitetura, migração e como comparar alternativas.

_0 pronto(s) · 14 em breve._

### System Design Engineering

Junta tudo: requisitos, capacidade, consistência, falhas e defesa de decisões.

- [System Design: fundamentos e metodologia](https://bergabruno.github.io/bancada/labs/sd-fundamentos/)
- [Coupling, cohesion e service boundaries](https://bergabruno.github.io/bancada/labs/sd-acoplamento/)
- [Comunicação síncrona e assíncrona](https://bergabruno.github.io/bancada/labs/sd-sync-async/)
- [Escalabilidade e capacity planning](https://bergabruno.github.io/bancada/labs/sd-escalabilidade/)
- [Arquitetura de dados e escala de banco](https://bergabruno.github.io/bancada/labs/sd-dados/)
- [Consistência e dados distribuídos](https://bergabruno.github.io/bancada/labs/sd-consistencia/)
- [Consenso e coordenação distribuída](https://bergabruno.github.io/bancada/labs/sd-consenso/)
- [Tolerância a falhas e alta disponibilidade](https://bergabruno.github.io/bancada/labs/sd-tolerancia-falhas/)
- [Transações distribuídas](https://bergabruno.github.io/bancada/labs/sd-transacoes-distribuidas/)
- [System design na prática: entrevistas](https://bergabruno.github.io/bancada/labs/sd-entrevistas/)

_10 pronto(s) · 24 em breve._

### Engenharia de IA

Do modelo por dentro ao conhecimento (RAG, wiki), depois agentes, operação e treino.

- [LLM por dentro](https://bergabruno.github.io/bancada/labs/llm-por-dentro/)
- [Prompt e contexto](https://bergabruno.github.io/bancada/labs/prompt-contexto/)
- [Saída estruturada](https://bergabruno.github.io/bancada/labs/saida-estruturada/)
- [Embeddings](https://bergabruno.github.io/bancada/labs/embeddings/)
- [RAG ponta a ponta](https://bergabruno.github.io/bancada/labs/rag/)
- [Evals e LLM-as-judge](https://bergabruno.github.io/bancada/labs/evals/)
- [LLM Wiki na prática](https://bergabruno.github.io/bancada/labs/llm-wiki/)
- [MCP e tool calling](https://bergabruno.github.io/bancada/labs/mcp-tools/)
- [Agentes e multiagente](https://bergabruno.github.io/bancada/labs/agentes/)
- [Guardrails e human-in-the-loop](https://bergabruno.github.io/bancada/labs/guardrails/)
- [Hooks de agentes](https://bergabruno.github.io/bancada/labs/hooks-agentes/)
- [SDD com agentes](https://bergabruno.github.io/bancada/labs/sdd/)
- [Squad agêntica e harness](https://bergabruno.github.io/bancada/labs/squad-agentica/)
- [LLMOps e modelos locais](https://bergabruno.github.io/bancada/labs/llmops/)
- [Fine-tuning e LoRA](https://bergabruno.github.io/bancada/labs/fine-tuning/)
- [Tokenização e custo na prática](https://bergabruno.github.io/bancada/labs/ia-tokenizacao-custo/)
- [Prompt caching](https://bergabruno.github.io/bancada/labs/ia-prompt-caching/)
- [Streaming de respostas de LLM](https://bergabruno.github.io/bancada/labs/ia-streaming/)
- [LangChain4j na prática](https://bergabruno.github.io/bancada/labs/ia-langchain4j/)
- [Function calling em Java](https://bergabruno.github.io/bancada/labs/ia-function-calling-java/)
- [Busca híbrida: BM25 + vetores](https://bergabruno.github.io/bancada/labs/ia-busca-hibrida/)
- [Reranking e cross-encoders](https://bergabruno.github.io/bancada/labs/ia-reranking/)
- [GraphRAG e grafos de conhecimento](https://bergabruno.github.io/bancada/labs/ia-graphrag/)
- [Bancos vetoriais: pgvector e alternativas](https://bergabruno.github.io/bancada/labs/ia-bancos-vetoriais/)
- [Chunking avançado](https://bergabruno.github.io/bancada/labs/ia-chunking-avancado/)
- [Memória de agentes](https://bergabruno.github.io/bancada/labs/ia-memoria-agentes/)
- [Planejamento e ReAct](https://bergabruno.github.io/bancada/labs/ia-planejamento-react/)
- [Avaliação de agentes](https://bergabruno.github.io/bancada/labs/ia-avaliacao-agentes/)
- [Observabilidade de LLM](https://bergabruno.github.io/bancada/labs/ia-observabilidade-llm/)
- [Segurança de agentes: permissões e sandbox](https://bergabruno.github.io/bancada/labs/ia-seguranca-agentes/)
- [Prompt injection indireta](https://bergabruno.github.io/bancada/labs/ia-prompt-injection-indireta/)
- [Multimodal: imagens e documentos](https://bergabruno.github.io/bancada/labs/ia-multimodal/)
- [Extração de documentos e OCR](https://bergabruno.github.io/bancada/labs/ia-extracao-ocr/)
- [Agentes de código e revisão automática](https://bergabruno.github.io/bancada/labs/ia-agentes-codigo/)
- [Automação de navegador com agentes](https://bergabruno.github.io/bancada/labs/ia-agentes-navegador/)
- [Roteamento e cascata de modelos](https://bergabruno.github.io/bancada/labs/ia-roteamento-cascata/)
- [Destilação e modelos pequenos](https://bergabruno.github.io/bancada/labs/ia-destilacao/)
- [Quantização na prática](https://bergabruno.github.io/bancada/labs/ia-quantizacao/)
- [Fundamentos de ML: regressão e classificação](https://bergabruno.github.io/bancada/labs/ia-ml-regressao-classificacao/)
- [Redes neurais e backpropagation](https://bergabruno.github.io/bancada/labs/ia-redes-neurais-backprop/)
- [Atenção e Transformers por dentro](https://bergabruno.github.io/bancada/labs/ia-atencao-transformers/)
- [Governança e IA responsável](https://bergabruno.github.io/bancada/labs/ia-governanca/)

_42 pronto(s) · 0 em breve._

### Carreira e prática de engenharia

O lado humano e de processo: decidir, comunicar e liderar.

_0 pronto(s) · 10 em breve._

## Estrutura

```
index.html            página da trilha (home do Pages)
trilha.js             dados da trilha: módulos e labs, na ordem (fonte única)
motor/                motor único: motor.js + motor.css, usado por todos os labs
nav/                  navegação entre labs (⌂, anterior, próximo), lida de trilha.js
labs/<id>/            index.html (casca) + tema.js (conteúdo e simulação do lab)
skill/criar-lab/      skill que gera labs novos
```

Um lab é **só um `tema.js`**: dados, textos e uma simulação pequena. O motor é fixo e compartilhado.

## Criar um lab novo com a skill `criar-lab`

1. Instale a skill de `skill/criar-lab/` no seu agente (por exemplo, como skill do Claude).
2. Peça: "crie um lab sobre X". A skill quebra o tema em subhabilidades, desenha o palco e escreve o
   `tema.js` seguindo o contrato em `skill/criar-lab/references/tema-schema.md`.
3. Para publicar aqui: crie `labs/<id>/` (o `id` é o campo `id` do `window.TEMA`), grave o `tema.js`
   e copie o `index.html` de outro lab, trocando só o `<title>`. Ele já aponta para `../../motor/` e `../../nav/`.
4. Confira com `node --check labs/<id>/tema.js` (o CI faz isso em todo push) e
   `node skill/criar-lab/assets/validar_tema.js labs/<id>/tema.js --strict-decision`,
   e preencha o `id` do lab em `trilha.js` (troca o "em breve" pelo link e entra na navegação).

## Aviso

As simulações são **didáticas**: números, tempos e probabilidades do palco são modelos para ensinar,
não medições. Os domínios são **fictícios** e as regras usadas são **públicas** (normas, RFCs,
documentação oficial). Nada aqui representa regra interna de empresa ou empregador.

## Licença

- Conteúdo dos labs e da trilha: [CC BY 4.0](LICENSE-CONTENT).
- Código do motor e da skill: [MIT](LICENSE).

Autor: Bruno Bergamasco (berga).
