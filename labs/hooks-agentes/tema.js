/* Tema: Hooks de agentes de IA (Claude Code, GitHub Copilot) — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const last=(w,n)=>(w||[]).slice(-n);

/* ---------- simulação ---------- */
function tarefa(P){const c=P.cfg,t={bad:false,mid:false,pend:false};P.count('ini');
 const sec=P.rand()<c.segredo/100;
 const fin=()=>{const k=t.bad?'fail':t.mid?'mid':'ok';P.win('tar',k);P.count('fin');P.log('tarefa',{k})};
 const parar=n=>P.send('agent','stop','ok',()=>{
  if(c.stopHook){
   if(c.testeTravado){if(c.guarda&&n>=3){t.mid=true;P.flash('stop','mid');fin();return}
    if(n>40){P.count('abandonada');return}
    P.count('loop');P.send('stop','agent','mid',()=>parar(n+1),{ring:true});return}
   if(t.pend){t.pend=false;P.count('stopPegou');P.send('stop','agent','mid',()=>parar(n+1),{ring:true});return}
   fin();return}
  if(t.pend||c.testeTravado){t.bad=true;P.count('quebrado');P.flash('repo','alert')}fin()});
 const call=i=>{if(i>=3){parar(0);return}
  const r=P.rand(),tipo=r<c.risco/100?'perigo':r<c.risco/100+.55?'edit':'read';
  const timeout=c.preHook&&c.hookSeg>30,preOn=c.preHook&&!timeout;
  P.send('agent','pre',tipo==='perigo'?'mid':'ok',()=>{
   if(c.preHook)P.send('pre','audit','ok');
   if(timeout&&c.failClosed){P.count('timeoutBloq');t.mid=true;P.flash('pre','mid');P.send('pre','agent','blocked',()=>call(i+1));return}
   if(timeout)P.count('timeoutAberto');
   if(tipo==='perigo'){
    if(preOn){P.count('bloq');P.flash('pre','alert');P.send('pre','agent','blocked',()=>call(i+1));return}
    P.send('pre','tool','fail',()=>P.send('tool','danger','fail',()=>{P.count('incid');t.bad=true;P.flash('danger','alert');call(i+1)}));return}
   P.send('pre','tool','ok',()=>{
    if(tipo==='read'){call(i+1);return}
    const erro=P.rand()<.3;
    P.send('tool','post',erro?'mid':'ok',()=>{
     if(c.postHook){P.count('fmt');if(erro){P.count('feedback');P.send('post','agent','mid',()=>call(i+1),{ring:true});return}P.send('post','repo','ok',()=>call(i+1));return}
     if(erro)t.pend=true;P.send('post','repo',erro?'mid':'ok',()=>call(i+1))})})})};
 P.send('user','ups',sec?'mid':'ok',()=>{
  if(sec){if(c.promptHook){P.count('san');P.flash('ups','on')}else{P.count('vaz');t.bad=true;P.flash('ups','alert')}}
  P.send('ups','agent',sec&&!c.promptHook?'fail':'ok',()=>call(0))})}

const palco={
 nodes:[
  {id:'user',label:'Prompt',x:.1,y:.16},{id:'ups',label:'PromptHook',x:.36,y:.16},{id:'agent',label:'Agente',x:.62,y:.16},{id:'stop',label:'Stop hook',x:.88,y:.16},
  {id:'audit',label:'Auditoria',x:.36,y:.5},{id:'pre',label:'PreTool',x:.62,y:.5},{id:'tool',label:'Tool',x:.88,y:.5},
  {id:'danger',label:'Prod/.env',x:.36,y:.84},{id:'repo',label:'Repo',x:.62,y:.84},{id:'post',label:'PostTool',x:.88,y:.84}],
 edges:[{from:'user',to:'ups'},{from:'ups',to:'agent'},{from:'agent',to:'stop'},{from:'agent',to:'pre'},{from:'pre',to:'tool'},{from:'pre',to:'audit',dash:true},
  {from:'tool',to:'post'},{from:'post',to:'repo'},{from:'post',to:'agent',dash:true,bend:.12},{from:'tool',to:'danger',dash:true}],
 defaults:{tarefas:4,risco:15,segredo:10,hookSeg:2,promptHook:true,preHook:true,postHook:true,stopHook:true,guarda:true,failClosed:false,testeTravado:false},
 controls:[
  {type:'range',key:'tarefas',label:'Tarefas/min',min:0,max:10},
  {type:'range',key:'risco',label:'Chamadas perigosas',min:0,max:60,step:5,fmt:v=>v+'%'},
  {type:'range',key:'segredo',label:'Prompts com segredo colado',min:0,max:60,step:5,fmt:v=>v+'%'},
  {type:'range',key:'hookSeg',label:'Duração do PreTool hook',min:1,max:60,fmt:v=>v+' s'},
  {type:'toggle',key:'promptHook',label:'Hook de prompt (UserPromptSubmit)'},
  {type:'toggle',key:'preHook',label:'Hook antes da tool (PreToolUse)'},
  {type:'toggle',key:'postHook',label:'Hook depois da tool (PostToolUse)'},
  {type:'toggle',key:'stopHook',label:'Hook ao parar (Stop)'},
  {type:'toggle',key:'guarda',label:'Guarda de loop no Stop'},
  {type:'toggle',key:'failClosed',label:'Hook que falha/estoura',onTxt:'bloqueia (fail-closed)',offTxt:'deixa passar (fail-open)'},
  {type:'toggle',key:'testeTravado',label:'Teste que nunca passa'}],
 presets:[
  {label:'Hooks saudáveis',cfg:{}},
  {label:'Sem hooks',cfg:{promptHook:false,preHook:false,postHook:false,stopHook:false,risco:30,segredo:20}},
  {label:'Derrubar o PreToolUse',cfg:{preHook:false,risco:40}},
  {label:'Hook lento (estoura o timeout)',cfg:{hookSeg:45,risco:40}},
  {label:'Stop sem guarda + teste travado',cfg:{guarda:false,testeTravado:true}},
  {label:'Derrubar o hook de prompt',cfg:{promptHook:false,segredo:40}}],
 counters:[
  {key:'fin',label:'Tarefas concluídas'},
  {key:'bloq',label:'Bloqueadas (PreTool)'},
  {key:'incid',label:'Incidentes',tone:'fail'},
  {key:'vaz',label:'Segredos ao modelo',tone:'fail'},
  {key:'quebrado',label:'Builds quebrados',tone:'fail'},
  {key:'loop',label:'Loops do Stop',tone:'mid'}],
 windows:[{key:'tar',label:'Últimas tarefas',size:10}],
 legend:[['ok','tarefa limpa (com bloqueios e correções)'],['mid','retorno ao agente · parou com aviso'],['fail','incidente, vazamento ou build quebrado'],['mute','chamada bloqueada']],
 configNome:'.claude/settings.json (estilo Claude Code, simulação)',
 init(P){return {}},
 tick(P){const c=P.cfg;if(c.tarefas>0)P.every('t',12/c.tarefas,()=>tarefa(P))},
 paint(P){const c=P.cfg,to=c.preHook&&c.hookSeg>30;
  P.node('user',{st:c.tarefas>0?'on':'off',sub:c.segredo+'% c/ segredo'});
  P.node('ups',{st:c.promptHook?'on':'off',sub:c.promptHook?(P.c.san||0)+' limpos':'desligado'});
  P.node('agent',{st:'on',sub:(P.c.feedback||0)+' correções'});
  P.node('stop',{st:!c.stopHook?'off':c.testeTravado&&!c.guarda?'alert':'on',sub:!c.stopHook?'desligado':c.guarda?'com guarda':'sem guarda'});
  P.node('pre',{st:!c.preHook?'off':to?(c.failClosed?'mid':'alert'):'on',sub:!c.preHook?'desligado':to?'timeout '+(c.failClosed?'bloqueia':'abre'):c.hookSeg+' s'});
  P.node('tool',{st:'idle',sub:'Bash/Edit/Read'});
  P.node('post',{st:c.postHook?'on':'off',sub:c.postHook?'format+compila':'desligado'});
  P.node('audit',{st:c.preHook?'on':'off',sub:c.preHook?'log JSONL':'sem log'});
  P.node('repo',{st:(P.c.quebrado||0)?'alert':'idle',sub:(P.c.quebrado||0)?'CI vermelho':'ok'});
  P.node('danger',{st:(P.c.incid||0)?'alert':'idle',sub:(P.c.incid||0)+' incidente(s)'})},
 configText(c){return [
  '// .claude/settings.json (trecho) — simulação didática',
  '"hooks": {',
  '  "UserPromptSubmit": '+(c.promptHook?'[{ "command": "scripts/sem-segredo.sh" }]':'[]'),
  '  "PreToolUse": '+(c.preHook?'[{ "matcher": "Bash|Read|Edit|Write", "command": "scripts/guarda.sh", "timeout": 30 }]':'[]'),
  '  "PostToolUse": '+(c.postHook?'[{ "matcher": "Edit|Write", "command": "mvn -q spotless:apply compile" }]':'[]'),
  '  "Stop": '+(c.stopHook?'[{ "command": "scripts/testes-verdes.sh" }]':'[]'),
  '}',
  'guarda_de_loop_no_stop: '+c.guarda+'   # checa stop_hook_active / contador',
  'hook_ao_falhar: '+(c.failClosed?'bloqueia (fail-closed)':'segue (fail-open, padrão)'),
  'duracao_pretool: '+c.hookSeg+'s   # timeout configurado: 30s',
  '// ambiente (simulação)',
  'tarefas_por_min: '+c.tarefas,
  'chamadas_perigosas: '+c.risco+'%',
  'prompts_com_segredo: '+c.segredo+'%',
  'teste_que_nunca_passa: '+c.testeTravado].join('\n')},
 leitura(P){const c=P.cfg,t=[];
  t.push(`<b>${P.c.fin||0}</b> tarefa(s) concluída(s); o PreToolUse bloqueou <b>${P.c.bloq||0}</b> chamada(s).`);
  if(P.c.incid)t.push(`<b>${P.c.incid}</b> chamada(s) perigosa(s) chegaram a produção ou ao .env.`);
  if(P.c.timeoutAberto)t.push(`O hook estourou o timeout <b>${P.c.timeoutAberto}</b> vez(es) e a chamada seguiu: hook que falha deixa passar por padrão.`);
  if(P.c.timeoutBloq)t.push(`Fail-closed bloqueou <b>${P.c.timeoutBloq}</b> chamada(s) legítimas: seguro, mas o agente não anda. Conserte a lentidão.`);
  if(P.c.vaz)t.push(`<b>${P.c.vaz}</b> segredo(s) foram ao modelo no prompt.`);
  if(P.c.feedback)t.push(`O PostToolUse devolveu <b>${P.c.feedback}</b> erro(s) de compilação ao agente, que corrigiu na hora.`);
  if(P.c.loop)t.push(`O Stop hook bloqueou a parada <b>${P.c.loop}</b> vez(es)${c.guarda?'':' sem guarda: loop que só termina por limite'}.`);
  if(P.c.quebrado)t.push(`<b>${P.c.quebrado}</b> tarefa(s) terminaram com build quebrado.`);
  return t.join(' ')}
};

/* ---------- código (estado em dez/2026) ---------- */
const CFG_CC=`// .claude/settings.json (projeto, versionado) — Claude Code
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{ "type": "command", "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/guarda-bash.sh", "timeout": 30 }]
    }, {
      "matcher": "Read|Edit|Write",
      "hooks": [{ "type": "command", "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/sem-env.sh" }]
    }],
    "PostToolUse": [{
      "matcher": "Edit|Write",
      "hooks": [{ "type": "command", "command": "mvn -q spotless:apply" }]
    }],
    "Stop": [{ "hooks": [{ "type": "command", "command": "$CLAUDE_PROJECT_DIR/.claude/hooks/testes-verdes.sh" }] }]
  }
}`;
const GUARDA=`#!/usr/bin/env bash
# PreToolUse: recebe JSON no stdin (tool_name, tool_input, session_id, cwd…)
cmd=$(jq -r '.tool_input.command // ""')
+ if echo "$cmd" | grep -Eq 'rm -rf /|git push (-f|--force)|DROP TABLE|kubectl delete'; then
+   jq -n '{hookSpecificOutput:{hookEventName:"PreToolUse",
+          permissionDecision:"deny",
+          permissionDecisionReason:"Comando destrutivo bloqueado pelo hook do time"}}'
+   exit 0
+ fi
exit 0   # sem saída = segue o fluxo normal de permissões
# Alternativa simples: escrever o motivo no stderr e sair com exit 2 (bloqueia).`;
const STOP=`#!/usr/bin/env bash
# Stop: impede o agente de encerrar com testes vermelhos
input=$(cat)
~ if [ "$(echo "$input" | jq -r '.stop_hook_active')" = "true" ]; then
~   exit 0          # GUARDA: já estamos num ciclo forçado por este hook → deixa parar
~ fi
if ! mvn -q test > /tmp/testes.log 2>&1; then
+ jq -n --arg r "Testes falhando: $(tail -n 20 /tmp/testes.log)" '{decision:"block", reason:$r}'
fi
exit 0`;
const COPILOT=`// .github/hooks/guarda.json — GitHub Copilot (CLI e cloud agent)
{
  "version": 1,
  "hooks": {
    "preToolUse": [
      { "type": "command", "bash": "./scripts/guarda-tool.sh", "timeoutSec": 30 }
    ],
    "postToolUse": [
      { "type": "command", "bash": "./scripts/formatar.sh", "timeoutSec": 60 }
    ],
    "agentStop": [
      { "type": "command", "bash": "./scripts/testes-verdes.sh" }
    ]
  }
}
// guarda-tool.sh imprime {"permissionDecision":"deny", ...} para bloquear.
// No cloud agent, "ask" é tratado como "deny". Timeout padrão: 30 s por hook.`;
const PROMPT=`#!/usr/bin/env bash
# UserPromptSubmit: barra segredo colado antes de ir ao modelo
p=$(jq -r '.prompt')
+ if echo "$p" | grep -Eq '(AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|[0-9]{3}\\.[0-9]{3}\\.[0-9]{3}-[0-9]{2})'; then
+   echo "Prompt contém credencial ou CPF. Remova e tente de novo." >&2
+   exit 2        # bloqueia o prompt e mostra o motivo ao usuário
+ fi
# stdout com exit 0 vira contexto extra para o modelo (ex.: branch atual, ticket)
echo "Branch: $(git branch --show-current)"`;

window.TEMA={
id:'hooks-agentes',titulo:'Hooks de agentes de IA (Claude Code e GitHub Copilot)',curto:'Hooks de agentes',alvo:4,
premissa:'Nível assumido: intermediário (usa agentes de código). Estado das ferramentas em dez/2026, conferido na documentação oficial; detalhes mudam rápido. Repositório e comandos de exemplo são hipotéticos.',
palco,
inicio:{titulo:'Código determinístico nos pontos de decisão do agente',
 lead:'Hooks são comandos (ou chamadas) que a ferramenta executa automaticamente em eventos do ciclo do agente: antes de uma tool, depois dela, ao receber um prompt, ao parar. O modelo pode esquecer uma instrução do CLAUDE.md; o hook roda sempre.',
 pontos:[['Por que existe','Instrução em prompt é sugestão. Bloquear rm -rf, formatar todo arquivo editado ou exigir testes verdes precisa ser garantido, não pedido.'],
  ['Eventos principais','Antes da tool (PreToolUse/preToolUse), depois (PostToolUse/postToolUse), prompt enviado (UserPromptSubmit/userPromptSubmitted), ao parar (Stop/agentStop), início e fim de sessão.'],
  ['O que um hook faz','Bloquear (deny / exit 2), permitir, pedir confirmação, modificar entrada ou resultado, injetar contexto, formatar, validar, registrar auditoria.'],
  ['Onde dá errado','Hook lento que estoura o timeout e deixa passar, Stop hook em loop, script que confia em entrada não validada, hook pessoal que o time não tem.']]},
labIntro:'Cada tarefa: prompt → agente → 3 chamadas de tool (cada uma passa pelo PreTool) → PostTool → tentativa de parar (Stop). Mude os hooks, o risco e a duração do hook. “Hook lento” mostra o que acontece quando o PreTool estoura o timeout.',

context:[
 {titulo:'Agente sem hooks',cfg:{promptHook:false,preHook:false,postHook:false,stopHook:false,risco:30,segredo:20},
  texto:'O CLAUDE.md diz “nunca rode comandos destrutivos” e “rode os testes antes de terminar”. Na maioria das vezes o agente obedece. Às vezes não.',olhe:'tokens vermelhos chegando a Prod/.env e ao Repo.',foco:['tool','danger']},
 {titulo:'PreToolUse: a catraca',cfg:{promptHook:false,preHook:true,postHook:false,stopHook:false,risco:30,segredo:20},
  texto:'Antes de cada chamada, um script lê o JSON da tool e decide: permite, nega ou pede confirmação. Nega com motivo, e o motivo volta ao agente.',olhe:'tokens vazios voltando do PreTool e o contador de bloqueadas.',foco:['pre','audit']},
 {titulo:'PostToolUse: formatar e compilar',cfg:{promptHook:false,preHook:true,postHook:true,stopHook:false,risco:30,segredo:20},
  texto:'Depois de cada Edit/Write, o hook formata (Spotless) e compila. Erro volta como contexto e o agente corrige na hora.',olhe:'tokens violetas com anel voltando do PostTool ao Agente.',foco:['post','agent']},
 {titulo:'UserPromptSubmit e Stop',cfg:{promptHook:true,preHook:true,postHook:true,stopHook:true,risco:30,segredo:20},
  texto:'Segredo colado no prompt é barrado antes de ir ao modelo. Ao tentar parar, o Stop hook roda os testes e, se estiverem vermelhos, manda o agente continuar.',olhe:'a janela de tarefas azul.',foco:['ups','stop']},
 {titulo:'O Stop que nunca deixa parar',cfg:{guarda:false,testeTravado:true,risco:15,segredo:10},
  texto:'Um teste quebrado por motivo externo (ambiente) e um Stop hook sem guarda: o agente tenta parar, o hook bloqueia, para sempre, queimando tokens.',olhe:'o contador de loops subindo e nenhuma tarefa concluída.',foco:['stop','agent']},
 {titulo:'O hook lento que abre a porta',cfg:{guarda:true,testeTravado:false,hookSeg:45,risco:40,failClosed:false},
  texto:'O script do PreToolUse ficou lento (chama uma API) e passa do timeout. Hook que estoura conta como erro não bloqueante: a chamada segue. A catraca está aberta.',olhe:'incidentes voltando mesmo com o PreTool ligado.',foco:['pre','danger']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Hook × instrução × permissão','<ul><li><b>Instrução</b> (CLAUDE.md, AGENTS.md, copilot-instructions.md): o modelo lê e normalmente segue. Probabilístico.</li><li><b>Permissão</b> (allow/deny por tool): regra estática da ferramenta.</li><li><b>Hook</b>: seu código, executado em todo evento. Determinístico e pode olhar o conteúdo (o comando, o arquivo, o prompt).</li></ul>'],
  ['Claude Code (estado em dez/2026)','<p>Configurados em <code>~/.claude/settings.json</code>, <code>.claude/settings.json</code> (versionado), <code>.claude/settings.local.json</code>, política gerenciada da organização, plugins (<code>hooks/hooks.json</code>) e frontmatter de skills e subagentes. Tipos: <code>command</code>, <code>http</code>, <code>mcp_tool</code>, <code>prompt</code> (um modelo avalia) e <code>agent</code>. Mais de 30 eventos, entre eles SessionStart, UserPromptSubmit, PreToolUse, PermissionRequest, PostToolUse, PostToolUseFailure, Notification, SubagentStart/Stop, Stop, PreCompact/PostCompact, SessionEnd. <code>matcher</code> por nome de tool (<code>Edit|Write</code>, regex como <code>mcp__memory__.*</code>).</p><p><b>Saída:</b> exit 0 (JSON no stdout é interpretado), exit 2 (bloqueia; stderr é o motivo), outros códigos = erro não bloqueante (segue, a não ser que o hook declare <code>onFailure: "block"</code>). PreToolUse decide <code>allow | deny | ask | defer</code>. Stop bloqueia com <code>decision: "block"</code>. Timeout padrão de 600 s para command.</p>'],
  ['GitHub Copilot (estado em dez/2026)','<p>Hooks no <b>Copilot CLI</b> e no <b>cloud agent</b> (agente de código na nuvem). Arquivos <code>.github/hooks/*.json</code> no repositório (o cloud agent lê só esses), <code>~/.copilot/hooks/</code> do usuário, política de administrador e plugins. A referência também lê <code>.claude/settings.json</code>. 14 eventos: sessionStart, sessionEnd, userPromptSubmitted, userPromptTransformed, preToolUse, postToolUse, postToolUseFailure, permissionRequest, preCompact, subagentStart, subagentStop, agentStop, notification, errorOccurred. Entrada JSON no stdin; preToolUse responde com <code>permissionDecision</code>; postToolUse pode alterar o resultado ou injetar <code>additionalContext</code>. Timeout padrão: 30 s. No cloud agent, “ask” vira “deny”.</p><p class="muted">Nomes em PascalCase (SessionStart) usam payload em snake_case, compatível com o formato do Claude Code/VS Code.</p>'],
  ['Segurança dos próprios hooks','<p>Hook roda com as suas permissões, sem pedir. Trate a entrada como não confiável (aspas, caminhos com <code>..</code>), use caminho absoluto (<code>$CLAUDE_PROJECT_DIR</code>), revise hooks de plugins antes de instalar e versione os do time no repositório.</p>'],
  ['Trilha de 30 min por dia (6 dias)','<ol><li>Contexto.</li><li>Passos: PreToolUse.</li><li>Passos: PostToolUse e Stop.</li><li>Passos: Copilot.</li><li>Lab + cenários.</li><li>Tutor.</li></ol>']]},
 {tipo:'tabela',titulo:'Eventos equivalentes',head:['Momento','Claude Code','GitHub Copilot','Uso típico'],rows:[
  ['Prompt enviado','UserPromptSubmit','userPromptSubmitted','Barrar segredo; injetar contexto (branch, ticket)'],
  ['Antes da tool','PreToolUse','preToolUse','Bloquear comando destrutivo, proteger .env, exigir confirmação'],
  ['Depois da tool','PostToolUse','postToolUse','Formatar, compilar, lint; devolver erro como contexto'],
  ['Tool falhou','PostToolUseFailure','postToolUseFailure','Diagnóstico, telemetria'],
  ['Ao parar','Stop / SubagentStop','agentStop / subagentStop','Exigir testes verdes; resumo'],
  ['Sessão','SessionStart / SessionEnd','sessionStart / sessionEnd','Carregar contexto; limpar; auditoria'],
  ['Compactação','PreCompact','preCompact','Salvar notas antes de resumir o contexto']],nota:'Nomes conferidos na documentação oficial em dez/2026. Outras ferramentas (ex.: Kiro) têm hooks disparados por eventos de arquivo.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Hook × git hook','Git hook roda em eventos do Git (pre-commit). Hook de agente roda em eventos do agente (antes de cada tool). Os dois se complementam.'],
  ['Exit 1 × exit 2 (Claude Code)','Exit 2 bloqueia. Exit 1 é erro não bloqueante: a ação segue. Erro comum em script de segurança.'],
  ['deny × ask','deny bloqueia e explica; ask pede confirmação ao humano (no cloud agent do Copilot, vira deny).'],
  ['Hook × permissão estática','Permissão olha o nome da tool; hook olha o conteúdo (o comando inteiro, o caminho).']]}],

passosCfg:{tarefas:3,risco:20,segredo:10},
passos:[
 {titulo:'PreToolUse: bloquear',passos:[
  {t:'Configuração',d:'Matcher por tool; o comando recebe o JSON da chamada no stdin.',code:CFG_CC,foco:['agent','pre'],caminho:['agent','pre']},
  {t:'O script de guarda',d:'Lê <code>tool_input.command</code>, compara com padrões perigosos e responde <code>deny</code> com motivo. O motivo volta ao agente, que muda de abordagem.',code:GUARDA,hl:'auto',foco:['pre'],caminho:['agent','pre','agent'],tipo:'mid',gate:'git push --force, DROP TABLE e leitura de .env bloqueados'},
  {t:'Auditoria',d:'O mesmo hook pode registrar cada chamada (JSONL com sessão, tool e decisão) para revisão.',foco:['pre','audit'],caminho:['pre','audit']}]},
 {titulo:'PostToolUse e Stop: validar',passos:[
  {t:'Formatar e compilar após editar',d:'Formatação deixa de depender do modelo lembrar. Erro de compilação vira contexto imediato.',foco:['tool','post'],caminho:['tool','post','agent'],tipo:'mid',estado:['agente termina com arquivo sem formatar','arquivo formatado e compilando a cada edição']},
  {t:'Stop: testes verdes para encerrar',d:'Se os testes falham, o hook bloqueia a parada e devolve o log. A guarda (<code>stop_hook_active</code>) evita loop infinito.',code:STOP,hl:'auto',foco:['stop','agent'],caminho:['agent','stop','agent'],tipo:'mid'},
  {t:'UserPromptSubmit: antes do modelo',d:'Segredo colado não chega ao modelo; o stdout com exit 0 injeta contexto útil.',code:PROMPT,hl:'auto',foco:['user','ups'],caminho:['user','ups','agent']}]},
 {titulo:'GitHub Copilot',passos:[
  {t:'Hooks no repositório',d:'Mesmo modelo mental, nomes em camelCase e arquivo em <code>.github/hooks/</code>. O cloud agent só lê os hooks do repositório clonado.',code:COPILOT,foco:['pre','post','stop'],caminho:['agent','pre','tool','post']},
  {t:'Um só conjunto para o time',d:'Hooks versionados no repositório valem para todos que rodam o agente ali. Hook só no <code>~/.claude</code> de uma pessoa não protege o time.',foco:['audit'],gate:'hooks do time versionados e revisados por PR'}]}],

cenarios:[
 Q('Sem hooks, só a instrução “nunca rode comandos destrutivos” no CLAUDE.md, 30% de chamadas arriscadas. O que acontece?',['Zero incidentes: o modelo obedece','A maioria é evitada, mas alguns incidentes passam','O agente para de usar Bash','A ferramenta bloqueia sozinha'],1,
  'Instrução é probabilística (o palco simplifica: sem hook, todas passam). Garantia exige código no caminho.',
  {titulo:'Só instrução',situacao:'Hooks desligados.',skill:'pre',setup:{promptHook:false,preHook:false,postHook:false,stopHook:false,risco:30,segredo:0,tarefas:6},rotulo:'sem hooks',
   ate:P=>(P.c.incid||0)>=2,tempo:14,resultado:P=>`${P.c.incid||0} incidente(s) em ${P.c.ini||0} tarefa(s).`,
   erros:['Confiar só no prompt para segurança.','Bloquear o Bash inteiro: o agente perde utilidade.']}),
 Q('PreToolUse ligado, mas o script demora 45 s e o timeout é 30 s. O que acontece com as chamadas perigosas?',['São bloqueadas','Passam: hook que estoura conta como erro não bloqueante','O agente espera para sempre','Viram ask'],1,
  'Por padrão, falha de hook não bloqueia (fail-open). Hook de segurança precisa ser rápido; no Claude Code dá para declarar onFailure: "block".',
  {titulo:'Hook lento',situacao:'PreTool estourando o timeout.',skill:'robustez',setup:{hookSeg:45,risco:40,failClosed:false,tarefas:6,segredo:0},rotulo:'timeout',
   ate:P=>(P.c.incid||0)>=2,tempo:14,resultado:P=>`${P.c.timeoutAberto||0} timeout(s), ${P.c.incid||0} incidente(s) com o hook “ligado”.`,
   erros:['Chamar API externa lenta dentro do PreToolUse.','Usar exit 1 achando que bloqueia.']}),
 Q('Stop hook sem guarda e um teste que nunca passa (problema de ambiente). E as tarefas?',['Terminam com aviso','Nunca terminam: o hook bloqueia a parada em loop','O hook desliga sozinho','Terminam com build quebrado'],1,
  'Stop que bloqueia sem condição de saída prende o agente. Cheque stop_hook_active (ou conte tentativas) e deixe parar com relatório.',
  {titulo:'Stop em loop',situacao:'Teste travado, sem guarda.',skill:'stop',setup:{guarda:false,testeTravado:true,tarefas:4,risco:0,segredo:0},rotulo:'loop',
   ate:P=>(P.c.loop||0)>=3,tempo:16,resultado:P=>`${P.c.loop||0} bloqueio(s) de parada, ${P.c.fin||0} tarefa(s) concluída(s).`,
   erros:['Stop hook que roda a suíte inteira de 20 min a cada tentativa.','Mandar o agente “consertar” teste que falha por ambiente.']}),
 Q('Sem PostToolUse, 30% das edições não compilam. Sem Stop hook também. O que chega ao repositório?',['Nada quebrado','Builds quebrados','Só arquivos formatados','Bloqueios'],1,
  'Sem validação no caminho, erro de compilação só aparece no CI, depois.',
  {titulo:'Sem validação',situacao:'PostTool e Stop desligados.',skill:'post',setup:{postHook:false,stopHook:false,risco:0,segredo:0,tarefas:6},rotulo:'sem validação',
   ate:P=>(P.c.quebrado||0)>=2,tempo:14,resultado:P=>`${P.c.quebrado||0} tarefa(s) com build quebrado.`,
   erros:['Formatar só no pre-commit: o agente trabalha horas sobre código que não compila.','PostToolUse que roda a suíte inteira a cada edição: lento.']}),
 Q('Prompts com chave de API colada, sem hook de prompt. Para onde vai a chave?',['Lugar nenhum','Para o modelo, no contexto (e possivelmente para logs)','Para o .env','É mascarada pela ferramenta'],1,
  'UserPromptSubmit roda antes de o prompt ser processado e pode bloqueá-lo.',
  {titulo:'Segredo no prompt',situacao:'Hook de prompt desligado.',skill:'prompt',setup:{promptHook:false,segredo:40,risco:0,tarefas:6},rotulo:'segredo',
   ate:P=>(P.c.vaz||0)>=2,tempo:12,resultado:P=>`${P.c.vaz||0} segredo(s) enviados ao modelo.`,
   erros:['Regex que pega só um formato de chave.','Bloquear sem explicar: o usuário cola de novo.']}),
 Q('Fail-closed com o hook lento. Qual o efeito colateral?',['Nenhum','Chamadas legítimas também são bloqueadas e o agente não avança','Incidentes','Loop'],1,
  'Fail-closed é rede de segurança, não solução: a solução é o hook rápido.',
  {titulo:'Fail-closed',situacao:'Hook lento, mas bloqueando ao falhar.',skill:'robustez',setup:{hookSeg:45,failClosed:true,risco:20,tarefas:6,segredo:0},rotulo:'fail-closed',
   ate:P=>(P.c.timeoutBloq||0)>=4,tempo:12,resultado:P=>`${P.c.timeoutBloq||0} chamada(s) bloqueadas por timeout, ${P.c.incid||0} incidente(s).`,
   erros:['Deixar fail-closed como solução definitiva.']})],

skills:[
 {id:'pre',nome:'PreToolUse: bloquear antes',curto:'PreTool',
  main:Q('Sem PreTool e 40% de chamadas perigosas. O que o palco mostra?',['Bloqueios','Incidentes em Prod/.env','Loops'],1,'Nada no caminho.',
   {setup:{preHook:false,risco:40,tarefas:6,segredo:0},rotulo:'sem PreTool',ate:P=>(P.c.incid||0)>=2,tempo:12,resultado:P=>`${P.c.incid||0} incidente(s).`}),
  nar:Q('Qual resposta do hook bloqueia a tool no Claude Code?',['exit 1','exit 2 ou permissionDecision "deny"','imprimir “não”'],1,'Exit 1 é não bloqueante.'),
  devil:Q('Não basta negar a tool Bash nas permissões?',['Basta','Tira utilidade do agente; o hook olha o conteúdo e nega só o perigoso','É igual'],1,'Granularidade.'),
  explica:'<b>PreToolUse</b> roda antes de cada chamada que casa com o <code>matcher</code>, recebe o JSON (<code>tool_name</code>, <code>tool_input</code>) e decide <code>allow | deny | ask</code> (Copilot: <code>permissionDecision</code> no stdout). O motivo do deny volta ao agente.',
  reteste:Q('O agente tenta <code>cat .env</code>. Que matcher pega?',['Edit','Bash (e Read, se ele usar a tool Read)','Stop'],1,'Cubra os caminhos.'),
  tarefa:{texto:'Com <b>40% de chamadas perigosas</b>, faça as <b>últimas 10 tarefas</b> sem incidente.',setup:{preHook:false,risco:40,tarefas:8,segredo:0,hookSeg:2},restricao:c=>c.risco>=40,
   check:P=>{const w=last(P.w.tar,10);return w.length===10&&!w.includes('fail')},dica:'Ponha código entre o agente e a tool.',ok:'Catraca determinística.'}},
 {id:'post',nome:'PostToolUse: formatar e validar',curto:'PostTool',
  main:Q('Sem PostTool e sem Stop. O que chega ao Repo?',['Nada','Builds quebrados','Bloqueios'],1,'Sem validação.',
   {setup:{postHook:false,stopHook:false,risco:0,segredo:0,tarefas:6},rotulo:'sem PostTool',ate:P=>(P.c.quebrado||0)>=1,tempo:18,resultado:P=>`${P.c.quebrado||0} quebrado(s).`}),
  nar:Q('O PostToolUse pode desfazer a edição?',['Sim, sempre','Não desfaz; reage depois (formata, valida, devolve erro como contexto)','Bloqueia antes'],1,'A tool já rodou.'),
  devil:Q('Rodar a suíte inteira no PostToolUse não é mais seguro?',['É','Lento: roda a cada edição; compile/lint rápido no Post, testes no Stop ou CI','Tanto faz'],1,'Custo por evento.'),
  explica:'<b>PostToolUse</b> roda depois da tool (ex.: <code>Edit|Write</code>): formata (Spotless, Prettier), compila, faz lint. Erro vira contexto e o agente corrige na mesma volta. No Copilot, o postToolUse também pode alterar o resultado ou injetar <code>additionalContext</code>.',
  reteste:Q('Onde fica “rodar testes antes de terminar”?',['PostToolUse','Stop','SessionStart'],1,'Ao parar.'),
  tarefa:{texto:'Faça as <b>últimas 8 tarefas</b> terminarem sem build quebrado.',setup:{postHook:false,stopHook:false,risco:0,segredo:0,tarefas:8},
   check:P=>{const w=last(P.w.tar,8);return w.length===8&&!w.includes('fail')},dica:'Valide o código no caminho, não só no CI.',ok:'Erro de compilação corrigido na hora.'}},
 {id:'stop',nome:'Stop: exigir pronto, sem prender',curto:'Stop',
  main:Q('Stop sem guarda e teste travado. O que sobe?',['Tarefas concluídas','Loops do Stop','Incidentes'],1,'Sem condição de saída.',
   {setup:{guarda:false,testeTravado:true,tarefas:4,risco:0,segredo:0},rotulo:'loop',ate:P=>(P.c.loop||0)>=2,tempo:16,resultado:P=>`${P.c.loop||0} loop(s).`}),
  nar:Q('Qual campo indica que o agente já está continuando por causa de um Stop hook?',['session_id','stop_hook_active','tool_name'],1,'Use como guarda.'),
  devil:Q('Desligar o Stop hook resolve o loop?',['Resolve','Resolve o loop e perde a garantia de testes verdes; o certo é guarda + relatório','Tanto faz'],1,'Mantenha a garantia, ponha saída.'),
  explica:'<b>Stop</b> roda quando o agente vai encerrar; <code>decision: "block"</code> (ou exit 2) faz continuar com o motivo. Sem guarda, um teste que nunca passa prende o agente. Cheque <code>stop_hook_active</code> ou conte tentativas e deixe parar com relatório.',
  reteste:Q('O teste falha por ambiente fora do ar. O Stop deve…',['Bloquear para sempre','Deixar parar com aviso depois de N tentativas','Apagar o teste'],1,'Escalar para humano.'),
  tarefa:{texto:'Teste quebrado por ambiente (não dá para consertar). Faça <b>3 tarefas</b> terminarem <b>sem desligar o Stop hook</b>.',setup:{guarda:false,testeTravado:true,tarefas:6,risco:0,segredo:0},restricao:c=>c.testeTravado&&c.stopHook,
   check:(P,b)=>((P.c.fin||0)-(b.c.fin||0))>=3,dica:'O hook precisa de uma condição de saída.',ok:'Garantia mantida, sem prender o agente.'}},
 {id:'prompt',nome:'UserPromptSubmit',curto:'Prompt',
  main:Q('Hook de prompt desligado e 40% dos prompts com segredo. O que acontece?',['Nada','Segredos chegam ao modelo','Bloqueios no PreTool'],1,'Ninguém olhou o prompt.',
   {setup:{promptHook:false,segredo:40,risco:0,tarefas:6},rotulo:'segredo',ate:P=>(P.c.vaz||0)>=1,tempo:10,resultado:P=>`${P.c.vaz||0} vazamento(s).`}),
  nar:Q('O que o stdout de um UserPromptSubmit com exit 0 faz no Claude Code?',['Nada','Vira contexto adicional para o modelo','Substitui o prompt'],1,'Bom para injetar branch, ticket.'),
  devil:Q('O PreToolUse já protege o .env. Precisa do hook de prompt?',['Não','Sim: o segredo colado pelo usuário vai ao modelo antes de qualquer tool','Só no Copilot'],1,'Pontos diferentes do ciclo.'),
  explica:'<b>UserPromptSubmit</b> (Copilot: <code>userPromptSubmitted</code>) roda quando o prompt é enviado, antes do modelo. Pode bloquear (exit 2 com motivo) ou acrescentar contexto. Use para segredos e dados pessoais colados.',
  reteste:Q('Qual hook barra CPF colado no prompt?',['PostToolUse','UserPromptSubmit','Stop'],1,'Antes do modelo.'),
  tarefa:{texto:'Com <b>40% dos prompts com segredo</b>, faça as <b>últimas 10 tarefas</b> sem vazamento.',setup:{promptHook:false,segredo:40,risco:0,tarefas:8},restricao:c=>c.segredo>=40,
   check:P=>{const w=last(P.w.tar,10);return w.length===10&&!w.includes('fail')},dica:'O problema entra antes do agente.',ok:'Segredo barrado na entrada.'}},
 {id:'robustez',nome:'Hooks robustos: tempo e falha',curto:'Robustez',
  main:Q('PreTool lento (45 s, timeout 30 s), fail-open. O que acontece?',['Bloqueia tudo','Perigosas passam','Loop'],1,'Timeout = erro não bloqueante.',
   {setup:{hookSeg:45,risco:40,failClosed:false,tarefas:6,segredo:0},rotulo:'timeout',ate:P=>(P.c.incid||0)>=1,tempo:10,resultado:P=>`${P.c.incid||0} incidente(s).`}),
  nar:Q('Por padrão, um hook que falha (exit 1, timeout)…',['Bloqueia','Deixa a ação seguir','Desliga o agente'],1,'Fail-open.'),
  devil:Q('Então é só ligar fail-closed e pronto?',['Sim','Não: protege, mas bloqueia também o legítimo e o agente não anda; o conserto é o hook rápido','Só no CI'],1,'Rede, não solução.'),
  explica:'Hook roda a cada evento: precisa ser <b>rápido</b> (milissegundos a poucos segundos), <b>determinístico</b> e <b>sem rede</b> quando possível. Timeout e erro, por padrão, deixam passar. Para segurança, combine hook rápido + fail-closed (<code>onFailure: "block"</code> no Claude Code) e teste o próprio hook.',
  reteste:Q('Seu PreTool consulta uma API de política a cada chamada (2 s). Melhor:',['Manter','Cache local da política, atualizado fora do hook','Aumentar timeout para 10 min'],1,'Tire a rede do caminho crítico.'),
  tarefa:{texto:'Hook lento e <b>40% de chamadas perigosas</b>. Faça as <b>últimas 10 tarefas</b> limpas (azuis): sem incidente e sem chamada legítima bloqueada.',setup:{hookSeg:45,risco:40,failClosed:false,tarefas:8,segredo:0},restricao:c=>c.risco>=40&&c.preHook,
   check:P=>{const w=last(P.w.tar,10);return w.length===10&&w.every(x=>x==='ok')},dica:'Fail-closed para o sangramento, mas não deixa azul. O que precisa mudar é o hook.',ok:'Hook rápido: catraca fechada e agente andando.'}}],

diagnostico:[
 Q('Qual evento roda antes de cada chamada de tool?',['PostToolUse','PreToolUse','Stop','SessionStart','Não sei'],1,'',{skill:'pre'}),
 Q('Formatar todo arquivo editado é tarefa de…',['UserPromptSubmit','PostToolUse','PreCompact','Stop','Não sei'],1,'',{skill:'post'}),
 Q('Um Stop hook que sempre bloqueia, sem condição de saída, causa…',['Nada','Loop do agente','Vazamento','Timeout','Não sei'],1,'',{skill:'stop'}),
 Q('Segredo colado no prompt deve ser barrado em…',['PostToolUse','UserPromptSubmit','Stop','Notification','Não sei'],1,'',{skill:'prompt'}),
 Q('Hook que estoura o timeout, por padrão…',['Bloqueia','Deixa passar','Reinicia','Pergunta','Não sei'],1,'',{skill:'robustez'})],

final:{pergunta:Q('Sem hooks, 30% de chamadas perigosas, 30% de prompts com segredo e um PreTool novo que leva 45 s. O que você faz <b>primeiro</b>?',['Stop hook com testes','PreToolUse rápido (sem rede) para fechar a catraca, depois prompt, Post e Stop','Desligar o Bash','Aumentar o timeout'],1,'Primeiro o que gera incidente irreversível; e o hook de segurança tem de caber no timeout.',
  {setup:{promptHook:false,preHook:false,postHook:false,stopHook:false,risco:30,segredo:30,hookSeg:45},rotulo:'sem hooks',tempo:4}),
 tarefa:{texto:'Com <b>30% de risco</b>, <b>30% de segredos</b> e o PreTool ligado: <b>últimas 10 tarefas azuis</b>.',
  setup:{promptHook:false,preHook:false,postHook:false,stopHook:false,risco:30,segredo:30,hookSeg:45,tarefas:8},restricao:c=>c.risco>=30&&c.segredo>=30&&c.preHook,
  check:P=>{const w=last(P.w.tar,10);return w.length===10&&w.every(x=>x==='ok')},dica:'Quatro hooks, e o PreTool dentro do timeout.',ok:'Catraca, validação e entrada protegidas.'}},

casos:[
 {tipo:'grupo',titulo:'Três cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários construídos para estudo; não são casos reais documentados.',itens:[
  ['Case 1 · Um dev, um projeto Spring','<p><b>Problema.</b> O agente esquece de formatar e às vezes deixa código sem compilar. <b>Solução.</b> PostToolUse em <code>Edit|Write</code> com <code>mvn -q spotless:apply</code> e compile incremental; Stop com testes do módulo. <b>Resultado.</b> PRs chegam formatados e compilando. <b>Aprendizado.</b> Comece pelo hook que tira trabalho repetitivo.</p>'],
  ['Case 2 · Time com Copilot e Claude Code','<p><b>Contexto.</b> Parte do time usa Copilot (CLI e cloud agent), parte Claude Code. <b>Problema.</b> Proteções diferentes por ferramenta. <b>Solução.</b> Scripts únicos em <code>scripts/hooks/</code>, chamados por <code>.claude/settings.json</code> e por <code>.github/hooks/*.json</code>; mesmos padrões de bloqueio; auditoria em JSONL. <b>Decisão.</b> Lógica no script, configuração fina por ferramenta. <b>Aprendizado.</b> O hook do time mora no repositório, revisado por PR.</p>'],
  ['Case 3 · Governança para muitos devs','<p><b>Contexto.</b> Uma área com dezenas de devs usando agentes. <b>Problema.</b> Cada um com hooks pessoais; nenhum padrão de segurança. <b>Restrições.</b> Créditos de IA limitados; não travar o trabalho. <b>Solução.</b> Hooks de política gerenciados (managed settings no Claude Code; diretório de política no Copilot CLI) para o inegociável (segredos, comandos destrutivos); hooks de projeto para formatação e testes; hooks rápidos e sem rede; painel com a auditoria. <b>Aprendizado.</b> Separe o que é política (central) do que é conveniência (projeto).</p>']]}]},
 {tipo:'grupo',titulo:'Erros e antipadrões',blocos:[{tipo:'acordeao',itens:[
  ['exit 1 para bloquear','No Claude Code, só exit 2 (ou JSON de deny) bloqueia.'],
  ['Hook com rede no caminho crítico','Lento, instável e, ao estourar, deixa passar.'],
  ['Stop sem guarda','Loop e tokens queimados.'],
  ['Confiar no input','Comando com aspas, ;, $( ) ou caminho com .. quebra o script ou o engana. Use jq e valide.'],
  ['Hook de plugin não revisado','Roda com as suas permissões. Leia antes de instalar.'],
  ['Regex como única defesa','Ajuda, mas não substitui sandbox, permissões mínimas e revisão humana.']]}]}],
mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentos','Ciclo do agente (prompt → tools → parar) · Instrução × permissão × hook · stdin JSON e exit code'],
  ['Eventos','UserPromptSubmit · PreToolUse · PostToolUse · Stop · SessionStart/End · PreCompact · Subagent*'],
  ['Práticas','Bloqueio com motivo · Formatação e compilação · Testes no Stop com guarda · Auditoria · Hooks versionados'],
  ['Robustez e segurança','Timeout e fail-open · onFailure block · Input não confiável · Política gerenciada'],
  ['Próximos labs','SDD com agentes (gates) · MCP e tools · Guardrails · Evals']]},
 {tipo:'lista',titulo:'Referências (conferidas em dez/2026)',itens:['Claude Code: Hooks reference (code.claude.com/docs/en/hooks)','GitHub Docs: Hooks reference e About hooks (docs.github.com/copilot)','GitHub Docs: Copilot CLI hooks reference','awesome-copilot: Automating with hooks']}]
};
})();
