# Como criar ou revisar um laboratório

## 1. Escolha o escopo
- Consulte `curriculo-50-labs.md`.
- Escreva 4 a 8 subhabilidades observáveis.
- Declare pré-requisitos, limites e a propriedade que o aluno deve preservar.
- Decida se o conteúdo pertence a um lab existente ou merece um lab independente.

## 2. Faça a decisão técnica aparecer
- Compare ao menos duas abordagens.
- Defina condições concretas de uso e de mau encaixe.
- Registre custos operacionais e modos de falha.
- Coloque o dossiê `Decisão de engenharia` no `contextoMais`.

## 3. Desenhe o palco
- 6 a 10 nós no grid 3 × 4.
- Cada token representa uma requisição, evento, mensagem, thread, lock ou registro.
- Crie defaults que mostrem o caminho feliz e presets que exponham falhas.
- Faça contadores representarem invariantes ou consequências importantes.

## 4. Construa a experiência
- Contexto: 4 a 6 cenas, problema → mecanismo → limite → recuperação.
- Passos: explique o caminho e destaque nós/arestas.
- Cenários: 5 a 8 apostas com setup, resultado e explicação.
- Tutor: 4 a 8 habilidades, cada uma com pergunta principal, pergunta estreita, advogado do diabo, explicação, reteste e prova prática.
- Final: desafio integrador que exija pelo menos três habilidades.
- Biblioteca: conceitos, comparação, glossário, casos e fontes.

## 5. Teste
```bash
node --check tema.js
node assets/validar_tema.js tema.js --strict-decision
python3 -m http.server 8000
python3 assets/checar.py http://127.0.0.1:8000 ./screenshots
```

Inspecione os 14 screenshots (390px e 1280px × 7 telas). Rode cada prova manualmente: ela precisa falhar na configuração inicial e passar após a correção. Validação estrutural e screenshots não substituem essa prova.

## 6. Publique
Copie `index.html`, `motor.js` e `motor.css` sem alterações; atualize somente o `<title>` e coloque `tema.js` na pasta. Publique e responda com o ponto de entrada, as principais decisões e uma prova para executar.
