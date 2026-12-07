/* Tema: CI/CD e deploy seguro — arquivo de conteúdo (o motor não muda). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const EST=['recreate (big bang)','rolling update','blue-green','canary'];
const MIG=['sem mudança de schema','expand-contract (compatível)','destrutiva no mesmo release'];
const REQ=1000; // requisições por minuto simulado (fixo, para contas exatas)
function etapas(e){return e===0?[{f:'down',n:1},{f:1,n:3}]:
 e===1?[{f:.25,n:1,x:1},{f:.5,n:1,x:1},{f:.75,n:1,x:1},{f:1,n:3}]:
 e===2?[{f:0,n:2,x:4,green:true},{f:1,n:3,x:4}]:
 [{f:.05,n:2,x:1},{f:.25,n:2,x:1},{f:.5,n:1,x:2},{f:1,n:3}]}
const durRev=e=>e===1?2:1;

/* ---------- simulação: cada bloco = 1 minuto; tudo determinístico ---------- */
function reverter(P,modo){const c=P.cfg,s=P.s;if(s.fase==='revertendo')return;
 s.fase='revertendo';s.revFrom=s.frac;s.revDelay=modo==='manual'?2:0;s.revLeft=durRev(c.estrategia);s.agindo=true;
 P.count(modo==='auto'?'rbAuto':'rbMan');P.log('rollback',{modo,b:s.b});P.send('an','cd','fail',()=>P.send('cd','lb','fail'))}
function matarFlag(P,modo){const s=P.s;s.flagKill=true;s.flagPct=0;P.count('rbFlag');P.log('kill-switch',{modo,b:s.b});P.send('flag','v2','fail')}
function bloco(P){const c=P.cfg,s=P.s;s.b++;
 if(s.b<4){P.path(['ci','art','cd'],c.artefato?'ok':'mid');P.win('err','ok');return}
 if(s.b===4){s.fase='deploy';s.step=0;s.stepB=0;if(c.migracao===2){s.mig2=true;P.log('migracao',{tipo:'drop column antes do rollout'});P.send('cd','lb','fail')}else if(c.migracao===1)P.log('migracao',{tipo:'expand: add column nullable'})}
 const E=etapas(c.estrategia);let down=false;
 if(s.fase==='deploy'){const st=E[s.step];down=st.f==='down';s.frac=down?0:st.f;s.green=!!st.green;P.count('custo',st.x||0)}
 else if(s.fase==='revertendo'){if(s.revDelay>0)s.revDelay--;else{if(c.estrategia===0&&s.revFrom>0){down=true;s.frac=0}else s.frac=Math.max(0,+(s.frac-s.revFrom/durRev(c.estrategia)).toFixed(4));s.revLeft--}}
 else if(s.fase==='rollforward'){s.rfLeft--;if(s.rfLeft<=0){s.fase='corrigido';s.fixed=true;s.frac=1;P.log('roll-forward',{versao:'v2.1',b:s.b});P.path(['ci','art','cd'],'ok')}}
 if(s.fase==='concluido'&&c.flag&&!s.flagKill){const d=s.b-s.concluidoEm;s.flagPct=d<=5?.1:d<=8?.5:1}
 // erros deste minuto
 let errV2=0,errV1=0,err;
 if(down){err=REQ;P.count('indisp')}
 else{const pctFlag=c.flag?(s.fase==='concluido'?s.flagPct:0):1;
  const defRuim=c.ruim&&!s.fixed,drift=!c.artefato&&!s.fixed;
  errV2=s.frac*REQ*.2*((defRuim?pctFlag:0)+(drift?1:0));
  errV1=s.mig2&&!s.fixed?(1-s.frac)*REQ*.3:0;err=Math.round(errV2+errV1)}
 if(err>0){P.count('erros',err);if(s.firstErr==null)s.firstErr=s.b;s.streak++}else{if(s.firstErr!=null&&s.mttr==null)s.mttr=s.b-s.firstErr;s.streak=0}
 P.win('err',err===0?'ok':err<100?'mid':'fail');
 // tokens: tráfego real dividido pelo roteador
 P.send('usr','lb',down?'fail':'ok',()=>{if(down)return;
  if(s.frac<1)P.send('lb','v1',errV1>0?'fail':'ok',()=>P.send('v1','db',errV1>0?'fail':'ok'));
  if(s.frac>0)P.send('lb','v2',errV2>0?'fail':(c.flag&&s.flagPct<1?'mid':'ok'),()=>P.send('v2','db',errV2>0?'fail':'ok'))});
 if(s.frac>0)P.send('v2','an',errV2>0?'fail':'ok');
 // análise automática (compara a v2 com a linha de base: 0% de erro)
 const taxaV2=s.frac>0?errV2/(s.frac*REQ):0;
 if(c.analise&&taxaV2>.01){if(s.fase==='deploy')reverter(P,'auto');else if(s.fase==='concluido'&&c.flag&&s.flagPct>0&&!s.flagKill&&!( !c.artefato))matarFlag(P,'auto');else if(s.fase==='concluido')reverter(P,'auto')}
 // detecção humana: alerta após 5 minutos seguidos com erro
 if(!c.analise&&s.streak>=5&&!s.agindo&&(s.fase==='deploy'||s.fase==='concluido')){
  if(s.fase==='concluido'&&c.flag&&s.flagPct>0&&c.artefato){matarFlag(P,'manual');s.agindo=true}else reverter(P,'manual')}
 if(s.flagKill)s.agindo=false,s.streak=0;
 // avanço das etapas
 if(s.fase==='deploy'){s.stepB++;if(s.stepB>=E[s.step].n){s.step++;s.stepB=0;if(s.step>=E.length){s.fase='concluido';s.concluidoEm=s.b;P.log('deploy-concluido',{b:s.b})}}}
 else if(s.fase==='revertendo'&&s.revDelay===0&&s.revLeft<=0){s.frac=0;s.agindo=false;s.streak=0;
  if(s.mig2){s.fase='rollforward';s.rfLeft=6;P.count('rbQuebrado');P.log('rollback-incompativel',{b:s.b})}else{s.fase='revertido';P.log('revertido',{b:s.b})}}
 P.set('v2pct',Math.round(s.frac*100))}

const palco={
 nodes:[
  {id:'ci',label:'CI',x:.1,y:.16},{id:'art',label:'Artefato',x:.36,y:.16},{id:'cd',label:'Deploy',x:.62,y:.16},{id:'an',label:'Análise',x:.88,y:.16},
  {id:'usr',label:'Clientes',x:.1,y:.5},{id:'lb',label:'Roteador',x:.36,y:.5},{id:'v1',label:'v1',x:.62,y:.5},{id:'db',label:'Banco',x:.88,y:.5},
  {id:'flag',label:'Flags',x:.36,y:.84},{id:'v2',label:'v2',x:.62,y:.84}],
 edges:[{from:'ci',to:'art'},{from:'art',to:'cd'},{from:'an',to:'cd',dash:true},{from:'cd',to:'lb'},{from:'usr',to:'lb'},{from:'lb',to:'v1'},{from:'lb',to:'v2'},
  {from:'v1',to:'db'},{from:'v2',to:'db'},{from:'v2',to:'an',dash:true},{from:'flag',to:'v2',dash:true,show:c=>c.flag}],
 defaults:{estrategia:3,analise:true,ruim:false,flag:false,migracao:1,artefato:true},
 controls:[
  {type:'range',key:'estrategia',label:'Estratégia de deploy',min:0,max:3,fmt:v=>EST[v]},
  {type:'range',key:'migracao',label:'Migração de banco',min:0,max:2,fmt:v=>MIG[v]},
  {type:'toggle',key:'ruim',label:'v2',onTxt:'com defeito (20% erro no código novo)',offTxt:'saudável'},
  {type:'toggle',key:'analise',label:'Análise automática + rollback'},
  {type:'toggle',key:'flag',label:'Código novo atrás de feature flag'},
  {type:'toggle',key:'artefato',label:'Artefato',onTxt:'imutável, promovido',offTxt:'rebuild por ambiente'}],
 presets:[
  {label:'Canary saudável',cfg:{}},
  {label:'Big bang com defeito',cfg:{estrategia:0,ruim:true,analise:false}},
  {label:'Canary pega o defeito',cfg:{ruim:true}},
  {label:'Drop column no rolling',cfg:{estrategia:1,migracao:2}},
  {label:'Rollback impossível',cfg:{ruim:true,migracao:2}},
  {label:'Rebuild por ambiente',cfg:{artefato:false}},
  {label:'Kill switch',cfg:{estrategia:1,ruim:true,flag:true,analise:false}}],
 counters:[
  {key:'erros',label:'Req. com erro',tone:'fail'},
  {key:'indisp',label:'Min. fora do ar',tone:'fail'},
  {key:'v2pct',label:'Tráfego na v2',get:P=>Math.round((P.s.frac||0)*100)+'%'+(P.cfg.flag&&P.s.fase==='concluido'?' · flag '+Math.round(P.s.flagPct*100)+'%':''),dep:['erros']},
  {key:'mttrC',label:'Tempo até recuperar',get:P=>P.s.mttr!=null?P.s.mttr+' min':P.s.firstErr!=null?'em curso':'—',dep:['erros','v2pct']},
  {key:'rbC',label:'Rollback auto · manual · flag',get:P=>(P.c.rbAuto||0)+' · '+(P.c.rbMan||0)+' · '+(P.c.rbFlag||0),dep:['rbAuto','rbMan','rbFlag']},
  {key:'custo',label:'Custo extra (pod·min)',tone:'mid'}],
 windows:[{key:'err',label:'Erros por minuto',size:14}],
 legend:[['ok','requisição atendida'],['mid','artefato não testado ou flag parcial'],['fail','erro ou fora do ar'],['mute','sem tráfego']],
 configNome:'pipeline + rollout (simulação)',
 init(){return {b:0,fase:'pipeline',step:0,stepB:0,frac:0,green:false,mig2:false,fixed:false,firstErr:null,mttr:null,streak:0,agindo:false,flagPct:0,flagKill:false,concluidoEm:null,revFrom:0,revDelay:0,revLeft:0,rfLeft:0}},
 tick(P){P.every('blk',.5,()=>bloco(P))},
 paint(P){const c=P.cfg,s=P.s;const f=Math.round(s.frac*100);
  P.node('ci',{st:s.b<2?'mid':'on',sub:s.b<2?'testando':'verde'});
  P.node('art',{st:c.artefato?'on':'mid',sub:c.artefato?'sha256 único':'rebuild/env'});
  P.node('cd',{st:s.fase==='revertendo'||s.fase==='rollforward'?'alert':s.fase==='deploy'?'mid':'on',sub:{pipeline:'aguardando',deploy:EST[c.estrategia].split(' ')[0],concluido:'concluído',revertendo:'rollback',revertido:'revertido',rollforward:'roll-forward',corrigido:'v2.1 no ar'}[s.fase]});
  P.node('an',{st:c.analise?'on':'off',sub:c.analise?'SLI v2 × base':'só humano'});
  P.node('usr',{st:'idle',sub:REQ+' req/min'});
  P.node('lb',{st:s.fase==='deploy'&&c.estrategia===0&&s.step===0?'alert':'on',sub:(100-f)+'% v1 · '+f+'% v2'});
  P.node('v1',{st:s.mig2&&!s.fixed&&s.frac<1?'alert':s.frac>=1?'off':'on',sub:s.mig2&&!s.fixed?'schema quebrado':s.frac>=1?'desligada':'blue'});
  P.node('v2',{st:s.fixed?'on':s.frac===0?(s.green?'mid':'idle'):((c.ruim&&!c.flag)||!c.artefato)?'alert':'on',sub:s.fixed?'v2.1':s.green?'green subindo':f+'% tráfego'});
  P.node('db',{st:s.mig2&&!s.fixed?'alert':'on',sub:c.migracao===2?'coluna removida':c.migracao===1?'coluna nova':'sem mudança'});
  P.node('flag',{st:!c.flag?'off':s.flagKill?'alert':'on',sub:!c.flag?'sem flag':s.flagKill?'desligada (kill)':Math.round(s.flagPct*100)+'% clientes'})},
 configText(c){const E=etapas(c.estrategia);return [
  '# .pipeline.yml + rollout (simulação didática)',
  'ci: [compilar, testes, analise-estatica, scan-dependencias]',
  'artefato: '+(c.artefato?'registry/pix-api@sha256:9f1c…   # construído 1×, promovido dev→hml→prd':'build em cada ambiente          # dependência flutuante muda entre builds'),
  'migracao: '+(c.migracao===0?'nenhuma':c.migracao===1?'V42__add_coluna_nullable.sql      # expand; contract em release futura':'V42__drop_coluna_antiga.sql       # roda ANTES do rollout'),
  'estrategia: '+EST[c.estrategia],
  'etapas:',...E.map(e=>'  - '+(e.f==='down'?'parar v1, subir v2 (indisponível)':e.green?'subir green em paralelo (+4 pods)':'peso v2: '+Math.round(e.f*100)+'%')+'  por '+e.n+' min'),
  'analise: '+(c.analise?'taxa_erro(v2) > 1% → abortar e reverter (automático)':'desligada  # alerta humano após 5 min de erro'),
  'feature_flags:',
  '  pix.novo-calculo-tarifa: '+(c.flag?'off no deploy → 10% (5 min) → 50% (3 min) → 100% (kill switch)':'(código sem flag)'),
  '# v2: '+(c.ruim?'defeito no código novo: 20% de erro onde ele roda':'saudável')].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  const f={pipeline:'O pipeline está construindo e testando',deploy:`Rollout ${EST[c.estrategia]} em andamento: ${Math.round(s.frac*100)}% do tráfego na v2`,concluido:'Deploy concluído: 100% na v2',revertendo:'Revertendo para a v1',revertido:'Revertido: a v1 voltou a atender tudo',rollforward:'Rollback não resolveu: a v1 não funciona com o schema novo; corrigindo para frente (v2.1)',corrigido:'Roll-forward concluído: v2.1 em produção'}[s.fase];
  t.push(`Minuto ${s.b}. ${f}.`);
  if(P.c.erros)t.push(`<b>${P.c.erros}</b> requisições com erro até agora${P.c.indisp?`, ${P.c.indisp} minuto(s) fora do ar`:''}.`);
  if(s.mttr!=null)t.push(`Recuperação em <b>${s.mttr} min</b> desde o primeiro erro.`);
  if(!c.artefato)t.push('O artefato em produção não é o mesmo que passou nos testes.');
  if(s.mig2&&!s.fixed)t.push('A migração destrutiva rodou antes do rollout: toda instância v1 ainda no ar quebra.');
  if(c.flag&&s.flagKill)t.push('A feature foi desligada pelo kill switch sem novo deploy.');
  if(P.c.custo)t.push(`Custo extra da estratégia: ${P.c.custo} pod·min.`);
  return t.join(' ')}
};

const dossie=(itens,matriz,adr)=>({tipo:'grupo',titulo:'System Design Dossier',blocos:[
 {tipo:'acordeao',intro:'Domínio fictício: API de Pix de um banco fictício, 4 pods. Números são premissas didáticas com conta visível.',itens},
 {tipo:'tabela',titulo:'Trade-off Matrix',head:matriz[0],rows:matriz.slice(1)},
 {tipo:'html',titulo:'Decision Record (ADR curto)',html:adr}]});

window.TEMA={
id:'cicd-deploy',titulo:'CI/CD e deploy seguro: rollout, flags e rollback',curto:'CI/CD e deploy',alvo:4,
premissa:'Nível assumido: intermediário (Git, testes, noções de Kubernetes). Domínio: API de Pix fictícia com 4 pods e 1.000 req/min. Cada bloco do palco é 1 minuto; tempos de detecção e rollback são hipotéticos. Migrations em profundidade (backfill, CDC) ficam no lab Evolução de Schema; SLO e burn rate, no lab SRE e SLO.',
palco,
inicio:{titulo:'Deploy é rotina; release é decisão; rollback precisa ser possível',
 lead:'CI/CD seguro não é “deploy sem erro”: é limitar quantos clientes um erro alcança (raio de impacto), detectar rápido e voltar ao estado bom em minutos. Isso exige artefato imutável, estratégia de rollout gradual com análise automática, feature flags para separar deploy de release e migrações compatíveis com as duas versões.',
 pontos:[['Por que existe','Mudança é a maior causa de incidente. Lotes grandes e raros acumulam risco; lotes pequenos e frequentes são mais fáceis de testar, observar e reverter.'],
  ['Que problema resolve','Big bang derruba todo mundo; rebuild por ambiente põe em produção algo que ninguém testou; migração destrutiva torna o rollback impossível.'],
  ['Onde se usa','Qualquer serviço com deploy frequente, especialmente pagamentos, onde cada minuto de erro tem custo e exige rastreabilidade de mudança.'],
  ['O que você vai treinar','Escolher entre recreate, rolling, blue-green e canary; usar flags como kill switch; decidir rollback × roll-forward; aplicar expand-contract.']]},
labIntro:'O pipeline roda nos minutos 1–3 e o rollout começa no minuto 4. Mude estratégia, migração, flag e análise; use “Reiniciar palco” para disparar um novo deploy.',

context:[
 {titulo:'Big bang na sexta à tarde',cfg:{estrategia:0,ruim:true,analise:false},texto:'Recreate: para a v1, sobe a v2. Um minuto fora do ar na troca (e outro no rollback) e, quando a v2 entra, o defeito atinge 100% dos clientes. Só depois de 5 minutos de erro alguém percebe e começa o rollback manual.',olhe:'minutos fora do ar e a janela de erros toda vermelha.',foco:['lb','v2']},
 {titulo:'Canary com análise automática',cfg:{estrategia:3,ruim:true,analise:true},texto:'5% do tráfego vai para a v2. A análise compara a taxa de erro da v2 com a linha de base e aborta no primeiro minuto ruim. Raio de impacto: 5% por 1 minuto.',olhe:'dez requisições com erro em vez de milhares.',foco:['an','cd']},
 {titulo:'Feature flag separa deploy de release',cfg:{estrategia:1,ruim:true,flag:true,analise:false},texto:'O código novo vai para produção desligado. O deploy conclui sem risco; depois a flag liga para 10% dos clientes. Ao aparecer erro, o kill switch desliga a feature sem novo deploy.',olhe:'o deploy concluir, a flag a 10% e o kill switch.',foco:['flag','v2']},
 {titulo:'Drop column no meio do rolling',cfg:{estrategia:1,migracao:2},texto:'A migração removeu a coluna antes do rollout. Durante o rolling, pods v1 e v2 convivem; a v1 ainda lê a coluna e falha. A v2 está perfeita e mesmo assim há erros.',olhe:'erros vindos da v1 enquanto o tráfego migra.',foco:['v1','db']},
 {titulo:'Quando o rollback não volta',cfg:{ruim:true,migracao:2},texto:'A v2 tem defeito e a análise reverte, mas a v1 não funciona com o schema novo. Rollback vira outro incidente; só um roll-forward (v2.1) resolve. Expand-contract evitaria os dois problemas.',olhe:'o palco entrando em “roll-forward” com a v1 quebrada.',foco:['v1','cd']},
 {titulo:'O artefato que ninguém testou',cfg:{artefato:false},texto:'Cada ambiente refaz o build; uma dependência com versão flutuante mudou entre homologação e produção. O canary detecta a regressão, mas o certo é promover o mesmo artefato (mesmo digest) por todos os ambientes.',olhe:'tokens violeta saindo do pipeline e o rollback automático.',foco:['art','an']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['CI × CD × CD','<p><b>Integração contínua</b>: todo commit integra no tronco e roda build + testes. <b>Entrega contínua</b>: todo commit verde gera um artefato que pode ir para produção. <b>Deploy contínuo</b>: vai automaticamente. Aprovação humana pode existir na entrega contínua.</p>'],
  ['Trunk-based development','<p>Branches de vida curta (horas a 1–2 dias) integrados no tronco. Trabalho incompleto entra desligado por feature flag. Reduz conflito de merge e lotes grandes.</p>'],
  ['Artefato imutável','<p>Construa uma vez (imagem com digest sha256, jar versionado), assine e promova o mesmo artefato por dev → hml → prd. Configuração por ambiente fica fora do artefato. Rebuild por ambiente gera deriva de dependências.</p>'],
  ['Estratégias de rollout','<p><b>Recreate</b>: simples, com indisponibilidade. <b>Rolling</b>: troca pods aos poucos, sem controle fino de tráfego. <b>Blue-green</b>: dois ambientes, troca tudo de uma vez, rollback instantâneo, custo dobrado. <b>Canary</b>: fração pequena de tráfego, análise e aumento gradual.</p>'],
  ['Feature flags','<p>Separam deploy (código no ar) de release (comportamento ligado). Permitem liberar por porcentagem, segmento ou cliente, e servem de kill switch. Custo: dívida de flags velhas, combinações não testadas e a flag virar configuração crítica que precisa de auditoria.</p>'],
  ['Rollback × roll-forward','<p><b>Rollback</b>: volta ao artefato anterior; rápido se a versão anterior ainda for compatível com dados e schema. <b>Roll-forward</b>: corrige e publica nova versão; necessário quando a mudança é irreversível. Decida antes do deploy qual será o caminho.</p>'],
  ['Expand-contract','<p>1) <b>Expand</b>: adicionar sem remover (coluna nullable, nova tabela); 2) código escreve nos dois formatos e lê do novo com fallback; 3) backfill; 4) <b>Contract</b>: remover o antigo numa release posterior, quando nenhuma versão em produção o usa. Cada passo é compatível com a versão anterior do código.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Recreate (big bang)','Ambiente interno, janela de manutenção aceita, versões incompatíveis entre si','Serviço com SLO de disponibilidade; tráfego contínuo','Simples e barato; indisponibilidade e 100% de raio de impacto'],
   ['Rolling update','Padrão do Kubernetes; mudanças de baixo risco, versões compatíveis','Mudança de alto risco sem análise; versões que não podem coexistir','Sem custo extra relevante; pouco controle sobre a fração de tráfego'],
   ['Blue-green','Rollback precisa ser instantâneo; testar o ambiente novo antes de receber tráfego','Custo de duplicar o ambiente proibitivo; estado não compartilhável','Rollback em segundos; custo 2× e corte de 100% de uma vez'],
   ['Canary com análise','Alto volume, métricas confiáveis, mudança arriscada','Tráfego baixo (sem significância estatística); sem SLI por versão','Menor raio de impacto; rollout mais lento e ferramenta (Argo Rollouts, Flagger, service mesh)'],
   ['Feature flag (deploy ≠ release)','Liberar por segmento, desligar rápido sem deploy','Mudanças de schema ou infraestrutura; flags permanentes sem dono','Kill switch em segundos; dívida de flags e combinações não testadas']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Rollback que não volta','<p>Migração destrutiva, mensagem publicada em formato novo, dado gravado que a v1 não entende. Detecção: “teste de rollback” no pipeline (subir v1 contra o schema novo). Recuperação: roll-forward; prevenção: expand-contract e versionamento de eventos.</p>'],
   ['Canary sem sinal','<p>Com 5% de 50 req/min, 1 erro já parece catástrofe ou nada aparece. Mitigação: duração mínima por etapa, número mínimo de requisições, métricas de negócio além de 5xx.</p>'],
   ['Deriva de artefato','<p>Rebuild por ambiente, tag mutável (<code>:latest</code>), dependência sem lock. Mitigação: digest imutável, lockfile, SBOM e assinatura (ex.: Sigstore/cosign), promoção do mesmo artefato.</p>'],
   ['Custo operacional','<p>Blue-green duplica capacidade durante o corte; canary exige roteamento por peso e análise; flags exigem plataforma, auditoria e limpeza. Aprovações manuais longas aumentam o tamanho dos lotes.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Mudança no cálculo de tarifa do Pix (alto risco), 1.000 req/min, migração adiciona coluna, rollback precisa levar < 2 min.',itens:[
   ['Recreate na janela de madrugada','Inadequada','Indisponibilidade e 100% de raio de impacto num serviço 24×7.'],
   ['Canary com análise + código atrás de flag + expand','Adequada','Raio pequeno, aborto automático, kill switch e rollback compatível.'],
   ['Rolling sem análise, drop da coluna antiga no mesmo release','Inadequada','v1 quebra durante a convivência e o rollback deixa de funcionar.'],
   ['Blue-green com smoke test','Depende','Rollback instantâneo, mas o corte é 100% de uma vez e o custo dobra durante a troca.']]}]},
 dossie([
  ['Problem Statement','<p>Publicar mudanças na API de Pix várias vezes por dia sem que um defeito alcance mais de 5% dos clientes por mais de 1 minuto.</p>'],
  ['Requirements','<p><b>Funcionais:</b> pipeline do commit à produção, promoção de artefato, rollout gradual, flags. <b>Não funcionais:</b> rollback < 2 min, zero indisponibilidade planejada, rastreabilidade commit → artefato → deploy.</p>'],
  ['Constraints','<p>Kubernetes, 4 pods em produção; banco relacional único compartilhado pelas versões; auditoria exige registro de quem aprovou.</p>'],
  ['Capacity Estimation','<p>1.000 req/min. Defeito de 20% em big bang: 200 erros/min × ~6 min (5 de detecção + reação) = 1.200 + 2 minutos fora (troca e rollback) × 1.000 = <b>~3.200</b>. Canary a 5% com aborto no 1º minuto: 1.000 × 0,05 × 0,2 = <b>10</b>. Custo do blue-green: +4 pods por ~5 min = 20 pod·min por deploy.</p>'],
  ['Architecture','<p>CI (build, testes, scan) → registry (digest assinado) → CD GitOps → controlador de rollout (pesos no ingress/mesh) → análise por consulta de SLI → abortar/promover. Serviço de flags com SDK no código.</p>'],
  ['Communication','<p>Pipeline assíncrono por eventos (push, tag); decisão de rollout síncrona com consulta de métricas; flags avaliadas localmente no SDK com atualização por streaming.</p>'],
  ['Data Strategy','<p>Migrations versionadas (Flyway) só no modo expand no mesmo release; contract em release seguinte. Eventos com schema versionado.</p>'],
  ['Failure Analysis','<p>Ferramenta de métricas fora → análise inconclusiva → pausa (não promove). Serviço de flags fora → SDK usa último valor ou default seguro.</p>'],
  ['Scalability','<p>Rollout por região/célula reduz o raio de impacto quando o serviço cresce.</p>'],
  ['Security','<p>Assinatura e verificação do artefato, segregação de funções (quem escreve não aprova sozinho em produção), segredos fora do artefato, trilha de auditoria de flags.</p>']],
  [['Estratégia','Raio de impacto','Rollback','Custo extra','Complexidade'],['Recreate','100% + downtime','Minutos','0','Baixa'],['Rolling','Cresce 25% por passo','Minutos','+1 pod','Baixa'],['Blue-green','100% no corte','Segundos','+100%','Média'],['Canary + análise','5%','Segundos','+1–2 pods','Alta']],
  '<p><b>Contexto:</b> incidentes de deploy com impacto total. <b>Decisão:</b> canary com análise automática para o serviço de Pix; código de risco atrás de flag; migrations só expand no mesmo release. <b>Consequências:</b> rollout leva ~10 min; plataforma de flags e regra de limpeza. <b>Rejeitada:</b> blue-green (custo e corte de 100%).</p>'),
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Deploy × release','Deploy põe código no ar; release liga o comportamento para clientes.'],
  ['Canary × blue-green','Canary manda uma fração do tráfego; blue-green troca tudo de uma vez entre dois ambientes.'],
  ['Rollback × compensação','Rollback troca a versão do código; não desfaz dados gravados nem efeitos externos.'],
  ['Pipeline verde × produção segura','Testes cobrem o conhecido; rollout gradual cobre o que só aparece com tráfego real.'],
  ['Tag × digest','Tag pode ser movida; digest identifica exatamente os bytes.']]}],

passosCfg:{},
passos:[
 {titulo:'Do commit à produção',intro:'O caminho de uma mudança no tronco.',passos:[
  {t:'Commit no tronco',d:'Branch curta, revisão, merge. Código incompleto entra atrás de flag desligada.',foco:['ci']},
  {t:'CI',d:'Build, testes unitários e de integração (Testcontainers), contrato, análise estática, scan de dependências. Falhou, nada segue.',foco:['ci'],code:'jobs:\n  build:  mvn -B verify\n  imagem: docker build -t registry/pix-api:${GIT_SHA} .\n  scan:   trivy image registry/pix-api:${GIT_SHA}\n  sign:   cosign sign registry/pix-api@${DIGEST}'},
  {t:'Artefato imutável',d:'Uma imagem por commit, identificada por digest. A mesma é promovida para hml e prd.',foco:['art'],caminho:['ci','art']},
  {t:'Migração expand',d:'Flyway adiciona coluna nullable. A v1 ignora; a v2 escreve nos dois formatos.',foco:['db'],code:'-- V42__add_tarifa_v2.sql (expand)\nALTER TABLE pix ADD COLUMN tarifa_v2 NUMERIC(12,2) NULL;\n-- V50 (release futura, contract)\n-- ALTER TABLE pix DROP COLUMN tarifa;'},
  {t:'Rollout canary',d:'5% → 25% → 50% → 100%, com pausa e análise em cada etapa.',foco:['cd','lb'],caminho:['art','cd','lb'],tipo:'mid',code:'# Argo Rollouts (trecho)\nstrategy:\n  canary:\n    steps:\n    - setWeight: 5\n    - pause: {duration: 2m}\n    - analysis: {templates: [{templateName: taxa-erro-v2}]}\n    - setWeight: 25\n    - pause: {duration: 2m}\n    - setWeight: 50\n    - pause: {duration: 1m}'},
  {t:'Análise decide',d:'Taxa de erro da v2 > 1% → aborta e volta o peso para 0. Caso contrário, promove.',foco:['an','v2'],caminho:['v2','an'],code:'# AnalysisTemplate (trecho)\nmetrics:\n- name: taxa-erro\n  successCondition: result[0] < 0.01\n  provider:\n    prometheus:\n      query: sum(rate(http_requests_total{version="v2",code=~"5.."}[1m]))\n           / sum(rate(http_requests_total{version="v2"}[1m]))'}]},
 {titulo:'Release com feature flag',passos:[
  {t:'Deploy com flag desligada',d:'O código novo está no ar, mas nenhum cliente o executa.',foco:['flag','v2']},
  {t:'Liberar para 10%',d:'Porcentagem por hash do ID do cliente: o mesmo cliente vê sempre a mesma variante.',foco:['flag'],caminho:['flag','v2'],tipo:'mid',code:'if (flags.isEnabled("pix.novo-calculo-tarifa", ctx.clienteId())) {\n    return tarifaV2.calcular(pix);\n}\nreturn tarifaV1.calcular(pix);'},
  {t:'Kill switch',d:'Erro na variante nova → desligar a flag. Efeito em segundos, sem pipeline.',foco:['flag'],tipo:'fail'},
  {t:'Limpar a flag',d:'Depois de 100% estável, remover o código antigo e a flag. Flag velha é dívida e risco.',foco:['v2']}]}],

cenarios:[
 Q('Recreate, v2 com defeito, sem análise. Quantos minutos fora do ar e quanto erro?',['Zero: o Kubernetes cuida','Minutos fora do ar e centenas de erros por minuto até o rollback manual','Só 5% de erro'],1,
  'Recreate para tudo antes de subir a v2; depois o defeito pega 100% e só um humano reverte.',
  {titulo:'Big bang',situacao:'Recreate, defeito de 20%, rollback manual.',skill:'estrategias',setup:{estrategia:0,ruim:true,analise:false},rotulo:'big bang',ate:P=>P.s.fase==='revertido',tempo:10,
   resultado:P=>`${P.c.indisp||0} min fora do ar, ${P.c.erros||0} erros; recuperação em ${P.s.mttr} min.`,erros:['Achar que readiness probe impede bug de lógica.','Fazer deploy grande e raro “para reduzir risco”.']}),
 Q('Canary com análise, mesma v2 com defeito. Quantos erros?',['~10','~200','~2.000'],0,
  '5% × 1.000 × 20% = 10 no primeiro minuto; a análise aborta.',
  {titulo:'Canary pega o defeito',situacao:'Canary 5%, análise ligada.',skill:'rollback',antes:{estrategia:0,ruim:true,analise:false},setup:{ruim:true},rotulo:'canary',ate:P=>P.s.fase==='revertido',tempo:8,
   resultado:P=>`${P.c.erros||0} erros; rollback automático em ${P.s.mttr} min.`,erros:['Canary sem análise automática (alguém precisa olhar).','Canary com tráfego baixo demais para ter sinal.']}),
 Q('Rolling, v2 saudável, migração que remove a coluna antiga antes do rollout. Erros?',['Zero, a v2 está ok','Sim, vindos da v1 enquanto convive com o schema novo','Só se reverter'],1,
  'Durante o rolling, v1 e v2 atendem juntas; a v1 lê a coluna que sumiu.',
  {titulo:'Drop column no rolling',situacao:'v2 boa, migração destrutiva.',skill:'expand',setup:{estrategia:1,migracao:2},rotulo:'drop column',ate:P=>P.s.fase==='concluido',tempo:8,
   resultado:P=>`${P.c.erros||0} erros, todos da v1; v2 sem erro.`,erros:['Testar só a versão nova contra o schema novo.','Achar que rodar a migração depois resolve: aí a v2 quebra.']}),
 Q('Canary aborta uma v2 defeituosa, mas a migração era destrutiva. O que acontece após o rollback?',['Tudo volta ao normal','A v1 falha com o schema novo; só um roll-forward resolve','O banco desfaz a migração sozinho'],1,
  'Rollback de código não desfaz schema. A v1 quebra e o incidente continua até a v2.1.',
  {titulo:'Rollback impossível',situacao:'Canary, defeito, migração destrutiva.',skill:'expand',setup:{ruim:true,migracao:2},rotulo:'rollback quebrado',ate:P=>P.s.fase==='corrigido',tempo:9,
   resultado:P=>`${P.c.erros||0} erros; ${P.c.rbQuebrado?'rollback incompatível, ':''}corrigido por roll-forward.`,erros:['Contar com rollback sem testá-lo contra o schema novo.','Achar que Flyway undo é rotina em produção.']}),
 Q('Build refeito em produção, código igual ao testado. Algo pode dar errado?',['Não, o código é o mesmo','Sim: dependências e base da imagem podem mudar entre builds','Só se mudar a tag'],1,
  'Sem lockfile e digest, o artefato de produção não é o que passou nos testes.',
  {titulo:'Rebuild por ambiente',situacao:'v2 saudável, mas build refeito.',skill:'artefato',setup:{artefato:false},rotulo:'rebuild',ate:P=>P.s.fase==='revertido',tempo:8,
   resultado:P=>`${P.c.erros||0} erros; canary reverteu um artefato não testado.`,erros:['Usar :latest em produção.','Confiar que “mesmo commit” = “mesmo binário”.']}),
 Q('Blue-green com análise e v2 defeituosa. Comparado ao canary…',['Menos erros','Mais erros no corte (100% de uma vez), rollback igualmente rápido, e custo de dobrar pods','Igual'],1,
  'Blue-green corta 100% de uma vez: o primeiro minuto atinge todos; o rollback é rápido.',
  {titulo:'Blue-green com defeito',situacao:'Blue-green, análise ligada.',skill:'estrategias',setup:{estrategia:2,ruim:true},rotulo:'blue-green',ate:P=>P.s.fase==='revertido',tempo:8,
   resultado:P=>`${P.c.erros||0} erros; custo extra ${P.c.custo||0} pod·min.`,erros:['Achar que blue-green reduz raio de impacto.','Esquecer sessões e conexões presas ao ambiente antigo.']}),
 Q('Rolling sem análise, código novo atrás de flag, defeito no código novo. O deploy conclui?',['Não, o rolling reverte','Sim; o defeito só aparece quando a flag liga, e o kill switch desliga','Sim, e o defeito some'],1,
  'Com a flag desligada, o deploy não muda comportamento; o risco vai para a liberação gradual, onde o kill switch atua em segundos.',
  {titulo:'Kill switch',situacao:'Rolling, flag, sem análise automática.',skill:'flags',setup:{estrategia:1,ruim:true,flag:true,analise:false},rotulo:'flag',ate:P=>P.s.flagKill,tempo:14,
   resultado:P=>`${P.c.erros||0} erros; deploy ${P.s.concluidoEm?'concluído':'não concluído'}; flag desligada pelo kill switch.`,erros:['Flag sem dono e sem data de remoção.','Usar flag para esconder mudança de schema.']})],

skills:[
 {id:'artefato',nome:'Pipeline e artefato imutável',curto:'Artefato',
  main:Q('Rebuild em cada ambiente com dependência flutuante. O que o canary mostra?',['Nada','Erro numa v2 que “passou nos testes”','Lentidão'],1,'O artefato de produção não é o testado.',{setup:{artefato:false},rotulo:'rebuild',ate:P=>P.s.fase==='revertido',tempo:8,resultado:P=>`${P.c.erros||0} erros, revertido.`}),
  nar:Q('O que identifica unicamente uma imagem?',['A tag','O digest sha256','O nome do branch'],1,'Tag é móvel.'),
  devil:Q('Rebuild garante que produção tem os últimos patches de segurança. Não é melhor?',['Sim','Não: atualize dependências por commit, teste e promova; rebuild silencioso põe código não testado no ar','Só para a imagem base'],1,'Patch entra pelo pipeline, não pelo acaso.'),
  explica:'Construa uma vez por commit, com lockfile e base de imagem fixada; assine; promova o mesmo digest; configuração por ambiente fora do artefato.',
  reteste:Q('Onde fica a URL do banco de produção?',['Dentro da imagem','Configuração/secret do ambiente','No código'],1,'Mesmo artefato, configuração diferente.'),
  tarefa:{texto:'Faça o deploy da v2 <b>concluir (100%)</b> com <b>zero erros</b>.',setup:{artefato:false},restricao:c=>!c.ruim,
   check:P=>P.s.fase==='concluido'&&P.s.b>=P.s.concluidoEm+2&&!(P.c.erros),dica:'O código está saudável; o que chegou à produção não é o que foi testado. Reinicie o palco depois.',ok:'Mesmo digest do teste à produção: nada de surpresas de build.'}},
 {id:'estrategias',nome:'Estratégias de rollout',curto:'Rollout',
  main:Q('Recreate com defeito. Raio de impacto?',['5%','100% e indisponibilidade','25%'],1,'Para tudo e sobe tudo.',{setup:{estrategia:0,ruim:true,analise:false},rotulo:'recreate',ate:P=>P.s.fase==='revertido',tempo:10,resultado:P=>`${P.c.indisp||0} min fora, ${P.c.erros||0} erros.`}),
  nar:Q('Qual estratégia manda uma fração pequena do tráfego para a nova versão?',['Recreate','Blue-green','Canary'],2,'Canary.'),
  devil:Q('Canary é sempre a melhor escolha.',['Sim','Não: com tráfego baixo não há sinal; versões incompatíveis não podem coexistir; exige ferramenta e métricas por versão','Sim, se houver Kubernetes'],1,'Depende de volume, compatibilidade e observabilidade.'),
  explica:'Recreate: simples, com downtime. Rolling: gradual por pods. Blue-green: troca total, rollback instantâneo, custo 2×. Canary: fração de tráfego + análise. Escolha por raio de impacto aceitável, compatibilidade e custo.',
  reteste:Q('Rollback em segundos e teste do ambiente novo antes do tráfego, custo não é problema:',['Recreate','Blue-green','Rolling'],1,'Blue-green.'),
  tarefa:{texto:'A v2 tem defeito. Garanta <b>≤ 300 requisições com erro</b>, <b>zero minutos fora do ar</b> e a v1 de volta.',setup:{estrategia:0,ruim:true,analise:false},restricao:c=>c.ruim&&!c.flag,
   check:P=>P.s.fase==='revertido'&&!(P.c.indisp)&&(P.c.erros||0)<=300,dica:'Duas coisas: quanto tráfego a v2 recebe no início e quem decide voltar. Reinicie o palco.',ok:'Raio de impacto pequeno e aborto automático.'}},
 {id:'flags',nome:'Feature flags e kill switch',curto:'Flags',
  main:Q('Com o código novo atrás de flag, o rolling com defeito…',['Reverte','Conclui; o risco passa para a liberação da flag','Falha no CI'],1,'Deploy ≠ release.',{setup:{estrategia:1,ruim:true,flag:true,analise:false},rotulo:'flag',ate:P=>P.s.fase==='concluido',tempo:8,resultado:P=>`Deploy concluído com ${P.c.erros||0} erros.`}),
  nar:Q('Para que serve o kill switch?',['Derrubar o pod','Desligar a feature em segundos sem deploy','Reiniciar o banco'],1,'Mitigação sem pipeline.'),
  devil:Q('Flags resolvem tudo, inclusive migração de schema.',['Sim','Não: schema e infraestrutura não se desligam por flag; e flags velhas viram dívida','Sim, com flag no Flyway'],1,'Flag controla comportamento de código.'),
  explica:'Flag separa deploy de release, permite liberação por porcentagem/segmento e serve de kill switch. Custos: combinações não testadas, dívida, auditoria. Cada flag tem dono e data de remoção.',
  reteste:Q('Cliente vê a variante nova num request e a antiga no seguinte. Causa provável?',['Avaliação por hash estável do cliente','Sorteio a cada request','Cache'],1,'Use bucket estável por ID.'),
  tarefa:{texto:'Sem análise automática e com a v2 defeituosa, faça o <b>deploy concluir</b> e mantenha <b>≤ 200 erros</b> por 10 minutos após a conclusão.',setup:{estrategia:1,ruim:true,analise:false},restricao:c=>c.ruim&&!c.analise,
   check:P=>P.s.fase==='concluido'&&P.s.b>=P.s.concluidoEm+10&&(P.c.erros||0)<=200,dica:'Separe colocar o código no ar de ligar o comportamento. Reinicie o palco.',ok:'Deploy concluído; a feature defeituosa foi contida e desligada sem novo deploy.'}},
 {id:'rollback',nome:'Análise automática, rollback e roll-forward',curto:'Rollback',
  main:Q('Canary com análise e v2 defeituosa. Tempo até recuperar?',['~1 min','~10 min','Indefinido'],0,'Aborta no primeiro minuto ruim.',{setup:{ruim:true},rotulo:'auto',ate:P=>P.s.fase==='revertido',tempo:8,resultado:P=>`Recuperação em ${P.s.mttr} min.`}),
  nar:Q('Quando roll-forward é obrigatório?',['Sempre','Quando a versão anterior não funciona mais com o estado atual (schema, eventos, dados)','Nunca'],1,'Rollback só funciona se a v1 ainda for compatível.'),
  devil:Q('Análise automática pode reverter por ruído. Melhor deixar só humanos decidirem.',['Sim','Não: defina critério, duração mínima e volume; humano demora minutos e erra sob pressão','Sim, à noite'],1,'Automatize a decisão com critérios explícitos; humanos revisam.'),
  explica:'Análise compara SLI da versão nova com a base (erro, latência, métricas de negócio). Aborto automático reduz MTTR. Rollback precisa ser testado; quando a mudança é irreversível, o plano é roll-forward.',
  reteste:Q('Análise inconclusiva (métricas fora do ar). O controlador deve…',['Promover','Pausar','Reverter sempre'],1,'Sem evidência, não avance.'),
  tarefa:{texto:'Canary com v2 defeituosa: recupere em <b>≤ 3 minutos</b> desde o primeiro erro, voltando à v1.',setup:{ruim:true,analise:false},restricao:c=>c.ruim&&!c.flag,
   check:P=>P.s.fase==='revertido'&&P.s.mttr!=null&&P.s.mttr<=3,dica:'Quem detecta e decide é o gargalo do tempo de recuperação. Reinicie o palco.',ok:'Aborto automático: o tempo de detecção humana sai do caminho.'}},
 {id:'expand',nome:'Migração expand-contract',curto:'Expand',
  main:Q('Rolling com drop column antes do rollout: quem falha?',['v2','v1, enquanto convive','Ninguém'],1,'A v1 ainda lê a coluna.',{setup:{estrategia:1,migracao:2},rotulo:'drop',ate:P=>P.s.fase==='concluido',tempo:8,resultado:P=>`${P.c.erros||0} erros da v1.`}),
  nar:Q('Ordem correta?',['Contract → código → expand','Expand → código compatível → backfill → contract em release futura','Tudo no mesmo release'],1,'Cada passo compatível com o anterior.'),
  devil:Q('Expand-contract triplica o número de releases. Não é exagero?',['É','Não: é o que permite rollout gradual e rollback; o custo é planejado e pequeno','Só para bancos grandes'],1,'Sem ele, toda mudança de schema exige downtime ou trava o rollback.'),
  explica:'Expand (adicionar), migrar código para ler/escrever o novo mantendo o antigo, backfill, e só então contract (remover) numa release posterior, quando nenhuma versão em produção usa o antigo.',
  reteste:Q('Renomear coluna com zero downtime:',['ALTER RENAME','Criar nova, escrever nas duas, backfill, ler da nova, remover a antiga','Trocar à noite'],1,'Renomear é expand + contract.'),
  tarefa:{texto:'Rolling com mudança de schema: conclua o deploy com <b>zero erros</b>.',setup:{estrategia:1,migracao:2},restricao:c=>c.migracao>0&&c.estrategia===1,
   check:P=>P.s.fase==='concluido'&&P.s.b>=P.s.concluidoEm+2&&!(P.c.erros),dica:'A migração precisa ser compatível com as duas versões ao mesmo tempo. Reinicie o palco.',ok:'v1 e v2 convivem com o schema expandido; o contract fica para depois.'}}],

diagnostico:[
 Q('O que deve ser promovido entre ambientes?',['O código-fonte','O mesmo artefato (digest)','O branch','Não sei'],1,'',{skill:'artefato'}),
 Q('Qual estratégia tem o menor raio de impacto inicial?',['Recreate','Blue-green','Canary','Não sei'],2,'',{skill:'estrategias'}),
 Q('Feature flag separa…',['Build de teste','Deploy de release','Dev de ops','Não sei'],1,'',{skill:'flags'}),
 Q('Quando rollback não funciona?',['Quando a v1 é incompatível com o estado atual','Nunca','Quando há canary','Não sei'],0,'',{skill:'rollback'}),
 Q('Remover coluna com zero downtime exige…',['Expand-contract em releases separadas','Janela de manutenção','Flag','Não sei'],0,'',{skill:'expand'})],

final:{pergunta:Q('Big bang, sem análise, drop column, rebuild por ambiente e código novo sem flag. O que torna o rollback impossível?',['O big bang','A migração destrutiva','O rebuild','A falta de flag'],1,'Rollback de código não desfaz schema: a v1 deixa de funcionar.',
  {setup:{estrategia:0,ruim:true,analise:false,migracao:2,artefato:false},rotulo:'release de alto risco',tempo:4}),
 tarefa:{texto:'Com a v2 ainda defeituosa: faça o <b>deploy concluir</b>, <b>zero minutos fora do ar</b>, <b>≤ 100 erros</b> nos 10 minutos após a conclusão e <b>nenhum rollback de versão</b>. Ajuste e reinicie o palco.',
  setup:{estrategia:0,ruim:true,analise:false,migracao:2,artefato:false},restricao:c=>c.ruim,
  check:P=>P.s.fase==='concluido'&&P.s.b>=P.s.concluidoEm+10&&!(P.c.indisp)&&(P.c.erros||0)<=100&&!(P.c.rbAuto)&&!(P.c.rbMan),
  dica:'Artefato, schema, estratégia, quem decide e como desligar sem deploy.',ok:'Artefato testado, schema compatível, rollout gradual, análise e flag: o defeito virou um incidente de 1 minuto em 10% dos clientes.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos, domínio fictício)',blocos:[{tipo:'percurso',itens:[
  {nome:'Case 1 — Primeiro pipeline confiável',passos:[{fase:'Antes',d:'Build manual na máquina de um dev; jar copiado por SCP.'},{fase:'Mudança',d:'CI por commit, imagem com digest, promoção dev→hml→prd do mesmo artefato.'},{fase:'Ganho',d:'Rastreabilidade commit → artefato → deploy, exigida em auditoria.'}],fim:'Fim do “funciona na minha máquina”.',risco:'Pipeline lento (40 min) incentiva lotes grandes: paralelize e mantenha < 15 min.'},
  {nome:'Case 2 — Nova regra de tarifa',passos:[{fase:'Risco',d:'Cálculo de tarifa novo; erro tem impacto financeiro.'},{fase:'Plano',d:'Expand da coluna; código atrás de flag; canary com métrica de negócio (diferença entre tarifa v1 e v2 em modo sombra).'},{fase:'Liberação',d:'Flag 1% → 10% → 50% → 100% em dias, com kill switch.'}],fim:'Release por decisão de negócio, não por deploy.',risco:'Modo sombra duplicando efeitos externos: o cálculo sombra não pode cobrar.'},
  {nome:'Case 3 — Incidente com rollback impossível',passos:[{fase:'O que houve',d:'Release removeu coluna e mudou evento; defeito exigiu voltar.'},{fase:'Problema',d:'v1 não lia o schema novo nem o evento v2; consumidores quebraram.'},{fase:'Ação',d:'Roll-forward com v2.1; postmortem gerou regra: contract só em release posterior e teste de rollback no pipeline.'}],fim:'Regra de compatibilidade N−1 virou check automático.',risco:'Regra sem automação é esquecida na próxima pressa.'}]}]},
 {tipo:'html',titulo:'Fontes (consultadas em dez/2026)',html:'<ul><li>J. Humble e D. Farley, <i>Continuous Delivery</i> (2010).</li><li>DORA, relatórios State of DevOps (métricas: frequência de deploy, lead time, taxa de falha de mudança, tempo de recuperação).</li><li>trunkbaseddevelopment.com.</li><li>M. Fowler, “Feature Toggles” (martinfowler.com) e “ParallelChange” (expand-contract).</li><li>Kubernetes: Deployment strategy RollingUpdate/Recreate; Argo Rollouts e Flagger (canary e blue-green com análise).</li><li>Sigstore/cosign para assinatura de artefatos; SLSA para proveniência.</li></ul><p class="muted">Tempos do palco (5 min para detecção humana, 2 min de reação, duração das etapas) e o defeito de 20% são hipotéticos. Sintaxe de Argo Rollouts resumida; confira a versão que você usa.</p>'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> Testes (lab 6) e Evolução de Schema (lab 19).','<b>Pipeline:</b> trunk-based → CI → artefato imutável e assinado → promoção.','<b>Rollout:</b> recreate, rolling, blue-green, canary → análise por SLI (lab SRE e SLO).','<b>Release:</b> feature flags → liberação gradual → kill switch → limpeza.','<b>Recuperação:</b> rollback (se compatível) ou roll-forward; expand-contract mantém a compatibilidade N−1.','<b>Próximo:</b> Cloud Native e Kubernetes (Deployments, probes e HPA que executam o rollout).']}]
};
})();
