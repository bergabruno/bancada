---
name: criar-lab
description: Cria, revisa ou migra laboratórios interativos de engenharia (palco ao vivo, 7 telas, tutor socrático e provas práticas), incluindo trade-offs, critérios de escolha e cenários de falha. Use quando Bruno pedir um lab sobre um tema, revisar um lab ou atualizar a trilha de 50 laboratórios.
---

# Criar laboratório de engenharia (skill spec 2.0 · motor v3.0)

Cada tema vira um lab interativo com **7 telas**: Início, Contexto, Passos, Lab, Cenários, Tutor e Progresso. O Início é leitura sem palco; das telas Contexto a Tutor, o palco animado fica no topo e pode ser recolhido. A experiência é mobile-first e pensada para sessões diárias de aproximadamente 30 minutos.

O motor (`assets/motor.js` + `assets/motor.css`) é **fixo**. Um tema novo é apenas `tema.js` com conteúdo e simulação. **Não edite o motor para adaptar um tema.** Se uma capacidade nova realmente exigir mudança no motor, descreva a proposta como evolução global, explique compatibilidade e impacto e peça decisão antes de alterar. Esta revisão da skill não altera o motor v3.0.

## Princípio pedagógico obrigatório

O lab não pode ser apenas uma explicação visual de como um padrão funciona. Ele precisa treinar uma decisão de engenharia.

Para cada mecanismo ou padrão central, ensine:

1. **Problema:** qual falha, custo ou limitação ele resolve?
2. **Funcionamento:** como opera, quais são seus componentes e invariantes?
3. **Quando usar:** quais condições tornam a abordagem adequada?
4. **Quando evitar:** em que situação vira complexidade desnecessária ou escolha ruim?
5. **Alternativas:** quais opções concorrentes resolvem o mesmo problema?
6. **Trade-offs:** o que se ganha e o que se paga em latência, consistência, disponibilidade, custo, complexidade, operação e segurança?
7. **Falhas e recuperação:** o que acontece em falha parcial, duplicidade, atraso, concorrência ou reinício?
8. **Evidência:** como testar e observar se a solução realmente preserva as propriedades necessárias?

Não use frases absolutas como “sempre use X” sem condições e justificativa. Não trate padrões como uma escada evolutiva obrigatória. Mais abstração, mais serviços ou mais infraestrutura não significam automaticamente melhor engenharia.

### Dossiê de decisão obrigatório

Na tela Início (`contextoMais`), inclua um grupo recolhível com o título **“Decisão de engenharia”**. Ele deve usar apenas blocos já suportados pelo motor:

- Uma tabela **“Matriz de decisão”**, com colunas equivalentes a `Abordagem`, `Use quando`, `Evite quando` e `Trade-off principal`.
- Um acordeão **“Falhas, limites e custos”**, explicando pelo menos dois modos de falha ou custos operacionais.
- Uma atividade `classificar` ou `revelar` para o aluno escolher uma abordagem em um cenário e justificar a escolha.

Compare pelo menos duas alternativas reais. Quando o tema só tiver uma abordagem principal, compare-a com a alternativa mais simples, com a solução nativa da plataforma ou com a decisão de não introduzir o padrão.

Exemplos de comparações esperadas:
- Saga: coreografia × orquestração × transação local.
- Concorrência: lock otimista × pessimista × lock distribuído.
- Mensageria: entrega pelo menos uma vez + deduplicação × semântica de processamento × transação distribuída quando aplicável.
- Cache: cache-aside × write-through × ausência de cache.
- Arquitetura: monólito modular × microsserviços.
- Testes: unitário × integração × contrato × ponta a ponta.

**Compatibilidade:** não crie campos novos em `window.TEMA` para esse dossiê. Use `grupo`, `tabela`, `acordeao`, `classificar`, `revelar` e os demais blocos descritos em `references/tema-schema.md`. Assim, os labs continuam compatíveis com o motor v3.0.

## Fluxo de criação

### 0. Posicionar na trilha

Consulte `references/curriculo-50-labs.md` para identificar o lugar do tema, pré-requisitos, sobreposição e labs relacionados.

Antes de criar:
- verifique se o tema já está coberto por um lab existente;
- prefira ampliar um lab existente quando os conceitos compartilham o mesmo problema e a mesma simulação;
- crie um lab separado quando houver um objetivo de aprendizagem, conjunto de decisões e prova prática próprios;
- não duplique conteúdo apenas para aumentar a contagem.

Não alegue ter auditado o conteúdo interno de artifacts externos se só recebeu título ou link. Nesse caso, trate o inventário como evidência de escopo, não como revisão de conteúdo.

### 1. Delimitar o aprendizado

Quebre o tema em **4 a 8 subhabilidades**. Escreva cada uma como uma capacidade observável: “consegue prever o que acontece quando…”, “consegue escolher entre…” ou “consegue recuperar…”.

Assuma nível intermediário e declare a premissa em `premissa`. Não entreviste antes de começar; use premissas explícitas e siga.

Defina também:
- pré-requisitos;
- o que o lab **não** pretende ensinar;
- duas ou mais alternativas que serão comparadas;
- a principal propriedade que o aluno deve preservar (ex.: nenhuma cobrança duplicada, nenhum saldo criado, nenhuma leitura entre tenants).

### 2. Pesquisar e fixar fatos

Para versões, APIs de bibliotecas, padrões em evolução, protocolos, leis, números de mercado e funcionalidades de ferramentas:
- pesquise antes de escrever;
- prefira documentação oficial, especificações, RFCs e fontes primárias;
- registre versão e data de consulta no lab;
- separe fatos confirmados, simplificações didáticas e hipóteses;
- não apresente números fictícios como benchmark ou dado real.

Se a simulação usa banco, pagamentos ou regras regulatórias, use domínio fictício e fontes públicas. Não invente regras internas de instituições.

### 3. Desenhar o palco

Escolha 6 a 10 nós que representem componentes reais do mecanismo. Posicione-os em grid de 3 × 4 (x em `.1/.36/.62/.88`, y em `.16/.5/.84`). Evite arestas que cruzem nós.

Defina:
- o que se move (requisição, mensagem, evento, thread, lock, job, registro);
- quais estados são possíveis;
- quais invariantes devem permanecer verdadeiros;
- o que pode falhar;
- `defaults`, `controls`, pelo menos 3 `presets`, até 6 `counters` e `windows` quando fizer sentido;
- uma legenda cujo significado corresponda ao estado real.

Cada controle precisa mudar algo visível no palco e em `configText`. Cada contador precisa ser usado em uma cena, cenário, leitura ou prova.

**Causalidade:** o token animado deve representar um evento real do modelo, não uma decoração. Explique quando a animação é simplificada em relação ao sistema real.

**Determinismo:** provas práticas e checks devem ser determinísticos. Evite depender de `Math.random`, temporização frágil ou resultados probabilísticos para aprovar uma prova. Se a natureza do tema exigir aleatoriedade, use volume suficiente, limites explícitos e margem de tolerância; mantenha a prova principal determinística.

Leia `references/tema-schema.md` para a API do palco (`P.send`, `P.every`, `P.node`, `P.count`, `P.win`, `P.log`).

### 4. Escrever o conteúdo

Use `assets/exemplo-tema-llm-wiki.js` como modelo de tom, densidade e estrutura. Um tema novo é um único `tema.js`.

Estrutura mínima:
- `inicio`: título, lead e 3 a 5 pontos;
- `contextoMais`: leitura complementar, incluindo o dossiê de decisão obrigatório;
- `context`: 4 a 6 cenas curtas;
- `passos`: trilhas de execução, com foco/caminho no palco e trechos de código;
- `cenarios`: 5 a 8 situações “aposte e veja”;
- `skills`: 4 a 8 subhabilidades completas;
- `diagnostico`: 3 a 5 perguntas;
- `final`: pergunta integradora e prova prática;
- `casos` e `mapa`: biblioteca e mapa de conhecimento.

Texto longo fica no Início ou na biblioteca, nunca como parágrafo extenso embaixo do palco.

Para cada padrão central, use exemplos concretos e inclua:
- alternativa simples;
- condição de escolha;
- custo operacional;
- falha parcial;
- mitigação/recuperação;
- como testar;
- sinais observáveis em produção.

### 5. Construir o enredo do palco

O Contexto deve contar uma história: **sem mecanismo → falha aparece → alternativa é introduzida → custo/limite aparece → recuperação**.

Os cenários precisam cobrir modos de falha diferentes, não apenas trocar números:
- caminho feliz;
- falha parcial;
- duplicidade ou concorrência;
- indisponibilidade/atraso;
- configuração inadequada;
- escolha entre alternativas;
- recuperação ou degradação.

Todo cenário com palco deve pausar para a aposta antes de revelar o resultado (`setup` e, quando ensina uma transição, `antes`). Inclua `resultado(P)` e `why` que expliquem os sinais exibidos.

### 6. Tutor socrático e provas

Cada subhabilidade entrega:
- `main`: pergunta principal ligada ao palco, com `setup`;
- `nar`: pergunta mais estreita para quando erra;
- `devil`: advogado do diabo para quando acerta;
- `explica`: explicação que só aparece após duas tentativas;
- `reteste`: pergunta de outro ângulo;
- `tarefa`: prova prática verificável pelo palco.

Toda prova prática deve:
- começar em uma configuração que **falha**;
- passar depois de uma mudança específica e justificada;
- validar a propriedade de negócio, não apenas o valor de um toggle;
- não passar por acidente na configuração inicial;
- ser reproduzível e tolerante a temporização;
- ter dica que orienta sem entregar a solução;
- ter mensagem `ok` que explica o que foi preservado.

O `final.tarefa` deve integrar pelo menos três subhabilidades. Não use o teste final para medir apenas uma configuração isolada.

Regras do motor: não suba o nível logo depois de dar a resposta; respeite os níveis e as revisões implementados no motor. Não contorne o sistema do tutor.

### 7. Verificar antes de publicar

Execute, nesta ordem:

1. `node --check tema.js`
2. `node assets/validar_tema.js tema.js --strict-decision`
3. Sirva a pasta com `python3 -m http.server`.
4. Execute `python3 assets/checar.py <url> <pasta-de-saida>`.
5. Abra e inspecione os 14 screenshots: 7 telas em 390px e 1280px.
6. Rode **cada** prova prática: confirme falha no setup inicial e aprovação após a correção correta.
7. Rode os cenários e confirme que o resultado narrado coincide com `P.c`, `P.s` e `P.wins`.
8. Verifique controles, presets, botões, dock e ausência de overflow no celular.
9. Revise fontes, datas, links, versões e todos os números.
10. Passe por `references/checklist.md`.

O validador estrutural não substitui a execução das provas práticas. Se houver warning, resolva ou documente a exceção.

### 8. Publicar e responder

Monte a pasta copiando `assets/index.html`, `assets/motor.js` e `assets/motor.css` sem alterações; altere apenas o `<title>` no `index.html` e coloque `tema.js` ao lado. Publique como artifact com título `"<Tema> · lab"`.

Ao revisar, republique o mesmo artifact. Na resposta, informe:
- por onde começar;
- quais decisões/trade-offs o lab cobre;
- qual cenário e prova testar;
- qualquer fato não verificado ou simplificação importante.

## Tutor socrático

Segue a skill `socratic-tutor`. O tema fornece os campos de cada habilidade; o motor controla a progressão.

Diagnóstico: 3 a 5 perguntas, cada uma com `skill` e “Não sei” como última opção. O diagnóstico mede o ponto de partida; não ensina.

Níveis: respeite as regras do motor para níveis 3, 4 e 5, incluindo duas provas independentes, prova prática, advogado do diabo e revisão surpresa. A revisão surpresa deve reforçar conhecimento anterior, não testar detalhes aleatórios sem relação com a habilidade.

Comandos preservados: Mostrar progresso, Mais difícil, Mais fácil, Só me diga e Salvar estado.

## Animação com propósito

Cada evento é um token que anda (azul = certo, violeta = intermediário/ressalva, vermelho = falha, vazio = barrado; `ring:true` para retry). A aresta acende quando o token passa; o nó muda de estado. Contadores e janelas precisam representar resultados do modelo.

Use violeta (`mid`) só quando houver um estado intermediário real, como pendente, draft, retry ou compensação em andamento. `prefers-reduced-motion` já é respeitado pelo motor.

## Conteúdo e precisão

- Contexto antes de detalhe; analogia + exemplo concreto + limite da analogia.
- Marque o que é simulação, hipotético ou fictício.
- Não invente cases como reais.
- Não copie regras internas de banco, cliente ou empregador.
- Separe autenticação de autorização, consistência de entrega de consistência de efeito e rollback técnico de compensação de negócio.
- Nunca ensine “exactly once” como garantia mágica ponta a ponta. Explique as fronteiras reais e como alcançar efeito de negócio efetivamente único com deduplicação, transações locais e reconciliação quando aplicável.
- Não confunda lock distribuído com garantia universal de exclusão; explique validade, lease, fencing token e autoridade do armazenamento.
- Não trate cache, microsserviços, Event Sourcing, CQRS, Kubernetes ou IA como obrigação.
- Não misture dado pessoal real em fixtures, logs ou exemplos.
- Números de custo, throughput e latência precisam ser rotulados como hipotéticos ou comprovados com fonte.

## Melhoria contínua

O “Salvar estado” produz `resume from:` com mapa, provas, cenários e “onde errei”. Quando o Bruno colar esse bloco:
- use os erros para criar/ajustar pelo menos um cenário ou pergunta;
- melhore a `nar` ou a prova prática que revelou o equívoco;
- preserve o restante do conteúdo;
- republique o mesmo lab;
- não aumente a dificuldade por aumentar texto: aumente a precisão do diagnóstico.

## Arquivos

- `assets/motor.js`, `assets/motor.css`, `assets/index.html`: motor e casca (copiar sem mudar).
- `assets/exemplo-tema-llm-wiki.js`: tema completo de referência.
- `assets/validar_tema.js`: validação estrutural do tema e do dossiê de decisão.
- `assets/checar.py`: verificação visual e smoke checks em 390px e 1280px.
- `references/tema-schema.md`: contrato do `tema.js` e API do palco.
- `references/guia-tema-novo.md`: sequência de criação.
- `references/checklist.md`: checklist de qualidade.
- `references/curriculo-50-labs.md`: trilha proposta de 50 laboratórios.
