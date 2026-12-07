# Upgrade da skill criar-lab — spec 2.0

- Compatível com o motor v3.0; os arquivos do motor, CSS e index.html foram preservados sem alteração.
- Motor v3.1 (mesmo contrato do tema.js, nenhum tema muda): palco mais alto e legível no celular, nomes dos nós encolhem para caber, banner de cena fora do diagrama no celular, e tutor em formato de chat (opções como respostas rápidas no próprio chat, palco só aparece quando a pergunta usa, contadores atrás de "Controles", comandos no menu "⋯").
- Tornou obrigatório o dossiê "Decisão de engenharia" (quando usar, quando evitar, alternativas, trade-offs, falhas e operação).
- Adicionou o currículo de 50 labs e a regra para ampliar labs existentes sem duplicar temas.
- Melhorou checklist e fluxo de pesquisa/validação.
- Adicionou `validar_tema.js` para checagem estrutural e reforçou `checar.py` para smoke checks em 7 telas × 2 viewports.
- As provas práticas continuam exigindo execução manual em cada tarefa: a ferramenta não infere automaticamente se a configuração inicial falha e a correção escolhida passa.
