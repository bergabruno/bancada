/* Tema: interpretação e JIT no HotSpot — o bytecode começa interpretado, contadores acham o código quente, C1 e C2 compilam em camadas, otimizações (inlining, código morto), desotimização, aquecimento, microbenchmark que mente (JMH) e alternativas de partida (CDS, Native Image). */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});

/* ---------- simulação ----------
 Cada ciclo é um "deploy" de um serviço fictício de orçamento de pintura: a JVM sobe, (opcionalmente) aquece,
 recebe REAL requisições que chamam Orcamento.somar(formas) e, no fim, roda a medição de desempenho escolhida.
 - Interpretado (nível 0): lento. Os contadores sobem a cada chamada.
 - Ao passar de T3 chamadas, o método vai para a fila do C1 (nível 3: compila rápido, código razoável e com perfil).
 - Ao passar de T4 chamadas (só no modo em camadas), vai para o C2 (nível 4: compila mais devagar, código mais rápido).
 - O C2 aposta no perfil visto até ali. Se só viu Quadrado e chega um Circulo, a aposta cai: desotimização,
   volta ao interpretador e recompila com o perfil novo.
 Limiares, tempos e latências são encolhidos e ilustrativos (ms simulados), não medidas do HotSpot.
 Flags de partida (modo, partida, aquecimento) só valem no próximo deploy, como na vida real. Tudo determinístico. */
const T3=4,T4=12,REAL=24,C1T=.5,C2T=1,WARM_RATE=12,LENTA=10;
const LAT={0:20,3:6,4:2,aot:3};
const PART=[1.6,1.1,.2];
const PART_NOME=['JVM padrão','JVM + AppCDS','Native Image'];
const MODO=['-Xint (só interpreta)','só C1 (TieredStopAtLevel=1)','em camadas: C1 → C2 (padrão)'];
const AQ=['não aquece','aquece só com Quadrado','aquece com tráfego realista'];
const MED=['nanoTime numa rodada fria','laço com resultado ignorado','JMH (aquecimento + resultado consumido)'];
const NIVEL={0:'interpretado',3:'C1 (nível 3)',4:'C2 (nível 4)'};
const dif=(P,base,k)=>(P.c[k]||0)-((base&&base.c&&base.c[k])||0);
const virg=x=>x.toFixed(1).replace('.',',');

function novoDeploy(P){const s=P.s,c=P.cfg;
 s.dep++;s.dc={modo:c.modo,partida:c.partida,aquecer:c.aquecer};
 Object.assign(s,{fase:'subindo',falta:PART[c.partida],tDep:0,tier:0,n:0,comp:null,viuCirc:false,c2bi:false,posDeopt:false,nDesde:0,
  warm:0,real:0,lentasDep:0,niveis:{},todosC2:true,prontoEm:null,encerra:null});
 P.count('deploys');P.log('deploy',{n:s.dep,partida:PART_NOME[c.partida],modo:c.modo,aquecer:c.aquecer})}
function iniciaComp(P,alvo){const s=P.s;s.comp={alvo,falta:alvo===3?C1T:C2T,bi:s.viuCirc};
 P.log('compilação pedida',{nivel:alvo});
 if(alvo===3)P.send('cont','c1','mid');else if(s.tier===3)P.send('c1','c2','mid');else P.path(['cont','c1','c2'],'mid')}
function pedir(P){const s=P.s,d=s.dc;if(s.comp||d.modo===0||d.partida===2)return;
 if(s.tier===0&&s.posDeopt){if(s.nDesde>=3)iniciaComp(P,4)}
 else if(s.tier===0&&s.n>=T3)iniciaComp(P,3);
 else if(s.tier===3&&d.modo===2&&s.n>=T4)iniciaComp(P,4)}
function chamar(P,real){const s=P.s,d=s.dc;
 const idx=real?s.real:s.warm;
 const circ=real?(P.cfg.circulo&&idx>=3&&idx%3===0):(d.aquecer===2&&idx%4===3);
 if(circ&&!s.viuCirc){s.viuCirc=true;P.flash('classes','mid');P.log('Circulo carregada',{real})}
 let nivel;
 if(d.partida===2){nivel='aot';P.send('req','nativo',real?'ok':'mid')}
 else{
  if(s.tier===4&&circ&&!s.c2bi){P.count('deopts');s.tier=0;s.posDeopt=true;s.nDesde=0;
   P.send('classes','deopt','fail');P.send('nativo','deopt','fail',()=>P.send('deopt','interp','fail'));
   P.log('desotimização',{motivo:'Circulo em código C2 que só esperava Quadrado'})}
  s.n++;if(s.posDeopt)s.nDesde++;nivel=s.tier;
  if(s.tier===0)P.send('req','interp',real?'fail':'mid',()=>P.send('interp','cont','mid'));
  else P.send('req','nativo',real?(s.tier===4?'ok':'mid'):'mid');
  pedir(P)}
 if(!real)return;
 s.real++;const lat=LAT[nivel];s.lastLat=lat;s.niveis[nivel]=true;if(nivel!==4)s.todosC2=false;
 if(nivel===4)P.count('reqC2');
 if(lat>=LENTA){s.lentasDep++;P.count('lentas');P.win('reqs','fail')}else P.win('reqs',lat===LAT[3]?'mid':'ok')}
function pronto(P){const s=P.s;s.fase='trafego';s.prontoEm=s.tDep;P.flash('part','on');P.send('part','req','ok');
 P.count('prontos');P.log('pronto para tráfego',{em:+s.tDep.toFixed(2)})}
function medir(P){const s=P.s,d=s.dc,m=P.cfg.medicao;
 const regime=d.partida===2?LAT.aot:LAT[[0,3,4][d.modo]];
 let v;if(m===2)v=regime;
 else if(m===0)v=d.partida===2?LAT.aot:LAT[0];
 else v=d.partida===2||d.modo===2?0:d.modo===1?1:LAT[0];
 s.medida=v;s.regime=regime;s.medOk=v===regime;P.count('medicoes');if(s.medOk)P.count('medOk');
 P.send('nativo','bench',s.medOk?'ok':'fail');P.log('medição',{metodo:MED[m],medido:v,regime})}
function fimDeploy(P){const s=P.s;medir(P);
 const limpo=s.lentasDep===0,pico=s.todosC2,camadas=s.niveis[0]&&s.niveis[3]&&s.niveis[4];
 if(limpo)P.count('deployLimpo');if(pico)P.count('deployPico');if(camadas)P.count('deployCamadas');
 if(limpo&&s.prontoEm!=null&&s.prontoEm<1)P.count('deployRapido');
 if(limpo&&pico&&s.medOk)P.count('deployPerfeito');
 P.log('fim do deploy',{lentas:s.lentasDep,pico,camadas,prontoEm:s.prontoEm});
 s.fase='fim';s.pausa=1.2}

const palco={
 nodes:[
  {id:'part',label:'Partida',x:.1,y:.16},{id:'req',label:'Chamadas',x:.36,y:.16},{id:'interp',label:'Interpreta',x:.62,y:.16},{id:'cont',label:'Contadores',x:.88,y:.16},
  {id:'deopt',label:'Desotimiza',x:.1,y:.5},{id:'nativo',label:'Nativo',x:.36,y:.5},{id:'c2',label:'C2',x:.62,y:.5},{id:'c1',label:'C1',x:.88,y:.5},
  {id:'classes',label:'Classes',x:.1,y:.84},{id:'bench',label:'Medição',x:.36,y:.84}],
 edges:[{from:'part',to:'req'},{from:'req',to:'interp'},{from:'interp',to:'cont'},{from:'cont',to:'c1'},
  {from:'c1',to:'c2'},{from:'c2',to:'nativo'},{from:'c1',to:'nativo',bend:-.55,dash:true},{from:'req',to:'nativo'},
  {from:'nativo',to:'deopt'},{from:'deopt',to:'interp'},{from:'classes',to:'deopt',dash:true},{from:'nativo',to:'bench'}],
 defaults:{modo:2,carga:2,aquecer:0,circulo:false,partida:0,medicao:2},
 controls:[
  {type:'range',key:'modo',label:'JIT',min:0,max:2,fmt:v=>MODO[v]},
  {type:'range',key:'aquecer',label:'Aquecimento',min:0,max:2,fmt:v=>AQ[v]},
  {type:'toggle',key:'circulo',label:'Tráfego real',onTxt:'Quadrado e Circulo',offTxt:'só Quadrado'},
  {type:'range',key:'carga',label:'Carga',min:1,max:4,fmt:v=>2*v+' req/s (simulados)'},
  {type:'range',key:'partida',label:'Partida',min:0,max:2,fmt:v=>PART_NOME[v]},
  {type:'range',key:'medicao',label:'Medição',min:0,max:2,fmt:v=>MED[v]}],
 presets:[
  {label:'Partida a frio',cfg:{}},
  {label:'-Xint esquecido',cfg:{modo:0}},
  {label:'Só C1',cfg:{modo:1,aquecer:2}},
  {label:'Aquecido',cfg:{aquecer:1}},
  {label:'Aposta cai',cfg:{aquecer:1,circulo:true}},
  {label:'Benchmark ingênuo',cfg:{medicao:1}},
  {label:'Native Image',cfg:{partida:2}}],
 counters:[
  {key:'nivel',label:'somar()',tone:'mid',dep:['reqC2','deopts','prontos','deploys'],get:P=>{const s=P.s;if(!s.dc)return '—';
   if(s.dc.partida===2)return 'nativo (AOT)';return NIVEL[s.tier]+(s.comp?' → C'+(s.comp.alvo===3?1:2)+'…':'')}},
  {key:'lentas',label:'Requests lentos',tone:'fail'},
  {key:'deopts',label:'Desotimizações',tone:'mid'},
  {key:'pronto',label:'Pronto em (sim.)',dep:['prontos'],get:P=>{const s=P.s;if(!s.dc)return '—';return s.prontoEm==null?(s.fase==='aquecendo'?'aquecendo…':'subindo…'):virg(s.prontoEm)+' s'}},
  {key:'deployLimpo',label:'Deploys sem lentidão'},
  {key:'med',label:'Medição (sim.)',dep:['medicoes'],get:P=>{const s=P.s;return s.medida==null?'—':s.medida+' ms: '+(s.medOk?'confere':'mente')}}],
 windows:[{key:'reqs',label:'Últimos requests reais (latência)',size:16}],
 legend:[['ok','request rápido: código C2 ou nativo AOT'],['mid','C1, aquecimento ou compilação pedida'],['fail','request interpretado (lento) ou desotimização']],
 configNome:'Orcamento.java + terminal (simulação)',
 init(P){return {dep:0,fase:'idle',pausa:.3,tier:0,n:0,comp:null,medida:null,prontoEm:null,lastLat:null}},
 tick(P,dt){const s=P.s;
  if(s.fase==='idle'||s.fase==='fim'){s.pausa-=dt;if(s.pausa<=0)novoDeploy(P);return}
  s.tDep+=dt;
  if(s.comp){s.comp.falta-=dt;if(s.comp.falta<=0){const a=s.comp.alvo;s.tier=a;if(a===4){s.c2bi=s.comp.bi;s.posDeopt=false}
   s.comp=null;P.send(a===3?'c1':'c2','nativo',a===4?'ok':'mid');P.count('compilacoes');
   P.log('código instalado',{nivel:a,bimorfico:a===4?s.c2bi:undefined});pedir(P)}}
  if(s.fase==='subindo'){s.falta-=dt;if(s.falta<=0){if(s.dc.aquecer>0&&s.dc.partida!==2){s.fase='aquecendo';P.log('aquecimento começou')}else pronto(P)}}
  else if(s.fase==='aquecendo'){P.every('warm',1/WARM_RATE,()=>{chamar(P,false);s.warm++});
   const alvo=[0,3,4][s.dc.modo];if((s.warm>=8&&s.tier===alvo&&!s.comp)||s.warm>=80)pronto(P)}
  else if(s.fase==='trafego'){
   if(s.real<REAL)P.every('real',1/(2*P.cfg.carga),()=>chamar(P,true));
   else{if(s.encerra==null)s.encerra=.4;s.encerra-=dt;if(s.encerra<=0)fimDeploy(P)}}},
 paint(P){const c=P.cfg,s=P.s,d=s.dc||c,aot=d.partida===2;
  const fase=s.fase==='subindo'?'subindo':s.fase==='aquecendo'?'aquecendo':PART_NOME[c.partida];
  P.node('part',{st:s.fase==='subindo'||s.fase==='aquecendo'?'mid':'on',sub:fase});
  P.node('req',{st:s.fase==='trafego'?'on':'idle',sub:2*c.carga+' req/s'});
  const ativo=s.fase==='aquecendo'||s.fase==='trafego';
  P.node('interp',{st:aot?'off':s.tier===0&&ativo?'alert':'idle',sub:aot?'fora (AOT)':s.tier===0?'nível 0: lento':'nível 0'});
  P.node('cont',{st:aot||d.modo===0?'off':s.comp?'mid':'on',sub:aot?'fora (AOT)':d.modo===0?'sem JIT':'n = '+(s.n||0)});
  P.node('c1',{st:aot||d.modo===0?'off':s.comp&&s.comp.alvo===3?'mid':s.tier===3?'on':'idle',sub:aot?'fora (AOT)':d.modo===0?'desligado':s.comp&&s.comp.alvo===3?'compilando':'nível 3'});
  P.node('c2',{st:aot||d.modo!==2?'off':s.comp&&s.comp.alvo===4?'mid':s.tier===4?'on':'idle',sub:aot?'fora (AOT)':d.modo!==2?'desligado':s.comp&&s.comp.alvo===4?'compilando':s.tier===4?(s.c2bi?'Quad.+Circulo':'aposta: Quad.'):'nível 4'});
  P.node('nativo',{st:aot||s.tier===4?'on':s.tier===3?'mid':'idle',sub:aot?'AOT (build)':s.tier===4?'código C2':s.tier===3?'código C1':'vazio'});
  P.node('deopt',{st:(P.c.deopts||0)>0?'mid':'idle',sub:(P.c.deopts||0)+' vez(es)'});
  P.node('classes',{st:s.viuCirc?'mid':'idle',sub:!c.circulo&&!s.viuCirc?'só Quadrado':s.viuCirc?'Circulo chegou':'Circulo virá'});
  P.node('bench',{st:s.medida==null?'idle':s.medOk?'on':'alert',sub:['nanoTime 1x','laço ignorado','JMH'][c.medicao]})},
 configText(c){const L=[];
  L.push('// Orcamento.java (serviço fictício de orçamento de pintura)');
  L.push('interface Forma { double area(); }');
  L.push('record Quadrado(double lado) implements Forma { public double area() { return lado * lado; } }');
  L.push('record Circulo(double raio) implements Forma { public double area() { return Math.PI * raio * raio; } }');
  L.push('');
  L.push('static double somar(Forma[] formas) {      // o método “quente” do palco');
  L.push('    double total = 0;');
  L.push('    for (Forma f : formas) total += f.area();');
  L.push('    return total;');
  L.push('}');
  L.push('// tráfego real: '+(c.circulo?'Quadrado e, de vez em quando, Circulo':'só Quadrado'));
  if(c.aquecer)L.push('// antes de abrir a porta: chamadas sintéticas '+(c.aquecer===2?'com Quadrado e Circulo (amostra do tráfego real)':'só com Quadrado'));
  L.push('');
  if(c.partida===2){L.push('$ native-image -jar orcamento.jar orcamento   # compila tudo antes (AOT), no build');L.push('$ ./orcamento                                # sem JIT em tempo de execução')}
  else{const fl=[];if(c.modo===0)fl.push('-Xint');if(c.modo===1)fl.push('-XX:TieredStopAtLevel=1');
   if(c.partida===1){L.push('$ java -XX:ArchiveClassesAtExit=app.jsa -jar orcamento.jar   # treino, uma vez');fl.push('-XX:SharedArchiveFile=app.jsa')}
   L.push('$ java '+(fl.length?fl.join(' ')+' ':'')+'-XX:+PrintCompilation -jar orcamento.jar');
   if(c.modo===0)L.push('   (nada aparece para somar: com -Xint não há JIT)');
   else{L.push('   …  14       3       Orcamento::somar (42 bytes)');
    if(c.modo===2){L.push('   …  17       4       Orcamento::somar (42 bytes)');L.push('   …  14       3       Orcamento::somar (42 bytes)   made not entrant');
     if(c.circulo&&c.aquecer===1)L.push('   …  17       4       Orcamento::somar (42 bytes)   made not entrant   ← chegou Circulo');}}
   L.push('   (saída ilustrativa no formato real; ids e tempos variam)')}
  L.push('');
  L.push('// medição');
  if(c.medicao===0){L.push('long t0 = System.nanoTime();');L.push('somar(formas);                       // uma chamada, JVM fria');L.push('long dt = System.nanoTime() - t0;')}
  else if(c.medicao===1){L.push('long t0 = System.nanoTime();');L.push('for (int i = 0; i < 1_000_000; i++) somar(formas);   // resultado ignorado');L.push('long dt = (System.nanoTime() - t0) / 1_000_000;')}
  else{L.push('@State(Scope.Thread)');L.push('@Warmup(iterations = 5) @Measurement(iterations = 5) @Fork(2)');L.push('public class SomarBench {');
   L.push('    Forma[] formas = /* amostra do tráfego real */;');L.push('    @Benchmark');L.push('    public double somar() { return Orcamento.somar(formas); }   // retorno é consumido pelo JMH');L.push('}')}
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];if(!s.dc)return 'Subindo o primeiro deploy…';const d=s.dc;
  if(d.partida===2)t.push('<b>Native Image:</b> o código foi compilado para nativo no build (AOT). Não há interpretador nem JIT rodando: o primeiro request já é rápido, sem aquecimento e sem desotimização. O preço fica no build e nas restrições (mundo fechado).');
  else if(d.modo===0)t.push('<b>-Xint:</b> só o interpretador. Os contadores não levam a lugar nenhum: todo request é lento, para sempre.');
  else{
   if(s.fase==='subindo')t.push('A JVM está subindo.');
   if(s.fase==='aquecendo')t.push('Aquecendo: chamadas sintéticas fazem os contadores subirem e o JIT compilar <b>antes</b> do tráfego real.');
   t.push(`Agora <code>somar</code> roda como <b>${NIVEL[s.tier]}</b>${s.comp?`, com o C${s.comp.alvo===3?1:2} compilando em segundo plano (o programa segue no código antigo enquanto isso)`:''}.`);
   if(d.modo===1)t.push('Com <code>TieredStopAtLevel=1</code> o C2 nunca entra: aquece rápido, mas o pico fica no nível do C1.');
   if(s.tier===4&&!s.c2bi&&c.circulo)t.push('O C2 compilou apostando que só existe Quadrado. Quando um Circulo chegar, a aposta cai.');
   if((P.c.deopts||0)>0)t.push(`Houve <b>${P.c.deopts} desotimização(ões)</b>: código C2 jogado fora, volta ao interpretador e recompila com o perfil novo.`)}
  if(s.prontoEm!=null)t.push(`Pronto para tráfego em ${virg(s.prontoEm)} s (relógio do palco).`);
  if(s.medida!=null)t.push(s.medOk?`Medição: ${s.medida} ms, igual ao regime real. Confere.`:`Medição: ${s.medida} ms, mas o regime real é ${s.regime} ms. <b>A medição mente.</b>`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Interpretador','Parte da JVM que executa o bytecode instrução por instrução, sem gerar código de máquina antes.','Começa a rodar na hora, sem esperar compilação, mas cada instrução custa várias operações de máquina. No HotSpot ele é o <b>nível 0</b>. É também quem coleta as primeiras estatísticas (contadores e perfil).','Ler uma receita em língua estrangeira com o dicionário do lado: funciona já, mas devagar.','<code>java -Xint …</code> força só interpretação.'],
 ['Código quente','Trecho executado muitas vezes: método chamado sem parar ou laço que gira milhões de vezes.','A JVM mantém <b>contadores</b> de chamadas e de voltas de laço por método. Quando passam de limiares, o método vai para a fila de compilação. A política real combina os dois contadores e a carga dos compiladores; não é um número fixo.','A receita que você faz todo dia acaba decorada.','No JDK 21, <code>java -XX:+PrintFlagsFinal -version | grep Tier3InvocationThreshold</code> mostra 200 (um dos limiares).'],
 ['JIT (just-in-time)','Compilador que roda <b>durante</b> a execução e transforma bytecode quente em código de máquina.','Compila em threads separadas (C1 CompilerThread, C2 CompilerThread): o programa segue no interpretador enquanto isso. O código pronto fica no <b>code cache</b>.','Traduzir de vez só as receitas que você mais usa.','<code>-XX:+PrintCompilation</code> imprime cada compilação.'],
 ['Compilação em camadas','O HotSpot tem dois compiladores JIT: <b>C1</b> (compila rápido, otimiza pouco) e <b>C2</b> (demora mais, otimiza muito). Em camadas, o método passa pelos dois.','Níveis: 0 interpretador; 1, 2 e 3 são C1 (o 3 coleta perfil completo); 4 é C2. O caminho comum é 0 → 3 → 4. É o padrão da JVM de servidor desde o JDK 8.','Primeiro uma tradução rápida, depois uma revisada com calma.','A coluna de nível do PrintCompilation mostra 3 e depois 4.'],
 ['Perfil e especulação','Enquanto roda no nível 0 e no 3, a JVM anota fatos: quais tipos chegam em cada chamada, que lado do if é tomado, quais classes existem.','O C2 usa esse perfil para <b>apostar</b>: “aqui só chega Quadrado”, “este if nunca é verdadeiro”. Apostas permitem código bem mais rápido, desde que haja um jeito de voltar atrás.','Pegar o atalho de sempre porque a rua nunca está fechada.','Uma chamada <code>f.area()</code> que só viu Quadrado vira uma conta direta, sem procurar o método.'],
 ['Inlining','Copiar o corpo de um método pequeno para dentro de quem o chama.','Elimina o custo da chamada e, principalmente, abre caminho para outras otimizações no trecho combinado. É a otimização mais importante do JIT. Métodos pequenos e quentes são candidatos.','Em vez de ir até a sala do lado perguntar, ter a resposta colada na sua mesa.','<code>quadrado(i)</code> vira <code>(long) i * i</code> dentro do laço.'],
 ['Código morto e escape analysis','<b>Remoção de código morto:</b> apagar contas cujo resultado ninguém usa. <b>Escape analysis:</b> descobrir objetos que não “escapam” do método e evitar alocá-los no heap.','Por isso um benchmark que ignora o resultado pode medir zero: o C2 apagou o trabalho. Escape analysis está ligada por padrão no C2 (<code>DoEscapeAnalysis</code>); detalhes ficam para o lab avançado de JIT.','Não cozinhar o prato que ninguém pediu.','No teste com JDK 21: laço com resultado ignorado caiu para 0 µs.'],
 ['Desotimização','Jogar fora um código compilado cuja aposta deixou de valer e voltar ao interpretador.','Acontece quando chega um tipo novo, uma classe nova é carregada ou um caminho “impossível” acontece. O método recompila depois, com o perfil atualizado. No PrintCompilation aparece como <code>made not entrant</code>. Isolada é normal; em loop (desotimiza, recompila, desotimiza) vira problema.','A rua do atalho fechou: volta pelo caminho longo e, depois, aprende o novo atalho.','<code>Orcamento::somar … made not entrant</code> logo depois de chegar um Circulo.'],
 ['Aquecimento (warm-up)','O período em que o programa ainda está interpretando e compilando, antes de chegar ao regime.','Por isso o primeiro request depois de um deploy é mais lento. Mitigações: aquecer com tráfego sintético antes de liberar o serviço, CDS, ou compilar antes (AOT). Aquecer com dados que não parecem o tráfego real ensina apostas erradas ao JIT.','Motor frio: anda, mas não com toda a força.','Readiness só fica verde depois do aquecimento.'],
 ['Microbenchmark e JMH','Medir um trecho pequeno de código. Feito à mão, costuma mentir: mede o interpretador, a compilação, código apagado ou ruído.','JMH (Java Microbenchmark Harness, projeto do OpenJDK) cuida de aquecimento, repetições, forks de JVM e de consumir resultados para impedir remoção de código morto.','Cronometrar um carro só no primeiro metro, ou com o motor desligado.','<code>@Benchmark</code>, <code>@Warmup</code>, <code>@Fork</code>, <code>Blackhole</code>.']];

window.TEMA={
id:'java-jit',titulo:'Interpretação e JIT: por que o Java esquenta',curto:'Interpretação e JIT',alvo:4,
premissa:'Nível assumido: iniciante. Você já compilou e rodou um programa com javac e java e sabe que o .class contém bytecode. Saídas de -XX:+PrintCompilation e tempos citados foram obtidos rodando de verdade no OpenJDK 21 (HotSpot), em dez/2026; tempos variam de máquina para máquina. O palco é uma simulação didática: limiares, latências e tempos de compilação são encolhidos e ilustrativos (ms simulados).',
palco,
inicio:{titulo:'Por que o Java começa devagar e depois acelera',
 lead:'A JVM não traduz seu programa inteiro para código de máquina antes de rodar. Ela começa <b>interpretando</b> o bytecode, conta o que é executado muitas vezes e só então compila esses trechos <b>quentes</b> com o JIT, primeiro rápido (C1) e depois caprichado (C2). Isso explica o primeiro request lento, o benchmark que mente e a palavra “aquecimento”.',
 pontos:[['Interpreta primeiro','Começar interpretando permite rodar na hora e observar o programa de verdade antes de gastar tempo compilando.'],
  ['Contadores acham o código quente','Chamadas e voltas de laço são contadas por método. Passou do limiar, o método vai para a fila do compilador.'],
  ['C1 rápido, C2 caprichado','Compilação em camadas: o C1 entrega código razoável logo; o C2 usa o perfil coletado para apostar e gerar código bem mais rápido.'],
  ['Aposta errada desfaz','Se a realidade muda (chega um tipo novo), o código C2 é descartado: desotimização. Normal de vez em quando; problema se vira rotina.'],
  ['Medir exige cuidado','Cronometrar com nanoTime numa JVM fria mede o interpretador; ignorar o resultado deixa o JIT apagar o trabalho. Use JMH.']]},
labIntro:'Mexa no JIT, no aquecimento, no tráfego real, na partida e no jeito de medir. Cada deploy sobe uma JVM nova: flags de partida valem a partir do próximo deploy. A janela mostra a latência dos últimos requests reais.',

context:[
 {titulo:'Partida a frio',cfg:{},texto:'A JVM sobe e o tráfego chega direto. somar() começa interpretado: requests vermelhos. Os contadores passam do limiar, o C1 compila (violeta) e depois o C2 (azul). Nada mudou no código; só a forma como ele é executado.',olhe:'a janela indo de vermelho para violeta e azul dentro do mesmo deploy.',foco:['interp','cont','c1','c2']},
 {titulo:'Sem JIT',cfg:{modo:0},texto:'Alguém deixou -Xint nas flags depois de depurar. Os contadores contam, mas ninguém compila: todo request é lento, para sempre. Mostra quanto do desempenho do Java vem do JIT.',olhe:'C1 e C2 desligados; janela só vermelha.',foco:['interp','c1','c2']},
 {titulo:'Aquecer antes de abrir',cfg:{aquecer:1},texto:'Chamadas sintéticas antes de liberar o serviço fazem o JIT compilar antes do usuário chegar. O primeiro request real já é rápido. Custo: o serviço demora mais para ficar pronto.',olhe:'“Pronto em” maior e janela toda azul.',foco:['part','req']},
 {titulo:'A aposta cai',cfg:{aquecer:1,circulo:true},texto:'O aquecimento só usou Quadrado. O C2 apostou nisso. No tráfego real chega um Circulo: o código C2 é descartado (desotimização), somar() volta a ser interpretado e recompila com o perfil novo.',olhe:'Desotimiza piscando e alguns requests vermelhos no meio do tráfego.',foco:['classes','deopt','nativo']},
 {titulo:'Aquecer com tráfego realista',cfg:{aquecer:2,circulo:true},texto:'O aquecimento agora usa uma amostra parecida com o tráfego real, com Circulo. O C2 já compila sabendo dos dois tipos: nenhuma desotimização quando o cliente chega.',olhe:'C2 com “Quad.+Circulo” e zero vermelhos.',foco:['c2','classes']},
 {titulo:'A medição que mente',cfg:{medicao:1},texto:'Um laço chama somar() um milhão de vezes e ignora o resultado. O C2 percebe que ninguém usa a conta e apaga o trabalho: a medição dá quase zero. O serviço não ficou mais rápido; a medição é que mente.',olhe:'Medição em vermelho com 0 ms.',foco:['bench']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Como a JVM HotSpot executa bytecode: interpretador, contadores de código quente, JIT em camadas (C1 e C2), otimizações especulativas, desotimização, aquecimento e como medir sem se enganar. No fim, as alternativas para partir mais rápido: CDS e compilação antecipada (AOT) com GraalVM Native Image.</p>'],
  ['Pré-requisitos','<p>Saber compilar e rodar com <code>javac</code> e <code>java</code> e saber que o .class guarda bytecode (labs anteriores do módulo).</p>'],
  ['O que este lab não ensina','<p>Detalhes internos do C2 (grafo de nós, ordem das fases), escape analysis a fundo, ajuste fino de flags de JIT, code cache segmentado, GC. O lab avançado de JIT (C1, C2, inlining e escape analysis) aprofunda.</p>'],
  ['Propriedade a preservar','<p>O usuário real não paga o aquecimento, e a medição de desempenho diz a verdade sobre o regime.</p>'],
  ['O que o palco simplifica','<p>No HotSpot real, os limiares são da ordem de centenas e milhares de chamadas (no palco, poucas), a compilação leva milissegundos e o perfil é coletado por chamada e por desvio. O palco mostra um só método quente, ignora os níveis 1 e 2 do C1, trata o C1 como se nunca desotimizasse e não modela o code cache. As latências (20, 6, 3 e 2 ms) são ilustrativas, não medidas.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (7 min).</li><li>Contexto e Passos, rodando os exemplos no seu terminal se puder (10 min).</li><li>Cenários (6 min).</li><li>Tutor (7 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'percurso',titulo:'A vida de um método quente',intro:'Escolha um caminho e acompanhe as fases.',itens:[
  {nome:'Caminho comum',resumo:'0 → 3 → 4.',passos:[
   {fase:'Nível 0',quem:'interpretador',d:'Executa o bytecode e conta chamadas e voltas de laço.'},
   {fase:'Fila do C1',quem:'política de compilação',d:'Passou do limiar: pede compilação. O programa continua interpretando enquanto espera.'},
   {fase:'Nível 3',quem:'C1',d:'Código de máquina simples, com instrumentação para coletar perfil completo (tipos, desvios).'},
   {fase:'Fila do C2',quem:'política de compilação',d:'Continua quente: pede a compilação caprichada.'},
   {fase:'Nível 4',quem:'C2',d:'Inlining, remoção de código morto, especulação com base no perfil. A versão do nível 3 vira “made not entrant”: não recebe mais chamadas novas.'}],fim:'Regime: o método roda no código mais rápido.'},
  {nome:'Aposta derrubada',resumo:'Desotimização e recompilação.',passos:[
   {fase:'Nível 4',quem:'C2',d:'Compilou supondo que só chega Quadrado.'},
   {fase:'Surpresa',quem:'tráfego',d:'Chega um Circulo: a suposição não vale.',gate:true},
   {fase:'Desotimização',quem:'JVM',d:'Aquela execução continua no interpretador; o código C2 é marcado “made not entrant”.'},
   {fase:'Recompilação',quem:'C2',d:'Com o perfil novo (Quadrado e Circulo), gera outro código.'}],fim:'Algumas chamadas lentas no meio do caminho.',risco:'Se o padrão muda sem parar, o método pode desotimizar e recompilar várias vezes (no pior caso, a JVM desiste de compilá-lo).'}]},
 {tipo:'tabela',titulo:'Como ler uma linha de -XX:+PrintCompilation',head:['Coluna','Exemplo','Significado'],rows:[
  ['1','36','Milissegundos desde que a JVM subiu'],
  ['2','10','Id da compilação (cresce; se repete quando a mesma compilação recebe outra mensagem)'],
  ['3','%','Atributos: <b>%</b> compilação OSR (troca o laço em andamento), <b>n</b> método nativo, <b>s</b> synchronized, <b>!</b> tem tratador de exceção, <b>b</b> bloqueante'],
  ['4','3','Nível: 0 interpretador, 1–3 C1, 4 C2'],
  ['5','Quente::main @ 4 (31 bytes)','Método; em OSR, <code>@ 4</code> é a posição no bytecode onde o laço começa; tamanho do bytecode'],
  ['fim','made not entrant','Essa versão não recebe mais chamadas novas: foi trocada por outra melhor ou uma suposição dela caiu']],nota:'Formato observado no OpenJDK 21. A ordem e os tempos mudam de uma execução para outra: a compilação acontece em segundo plano.'},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['JVM padrão (camadas C1 → C2), sem aquecimento','Serviço longo em que alguns segundos lentos depois do deploy são aceitáveis.','O primeiro request tem prazo apertado (SLO de latência desde o início).','Zero esforço e melhor pico; os primeiros requests pagam interpretação e compilação.'],
   ['Aquecer antes de liberar (readiness depois do warm-up)','Serviço longo, deploy frequente, latência importa desde o primeiro cliente.','Não há tráfego representativo para reproduzir, ou o aquecimento tem efeitos colaterais (grava, cobra, envia).','Primeiro request rápido; deploy fica pronto mais tarde e o script de aquecimento precisa ser mantido igual ao tráfego real.'],
   ['Só C1 (<code>-XX:TieredStopAtLevel=1</code>)','Programa de vida curta (ferramenta de linha de comando, build, teste rápido) que termina antes do C2 compensar.','Serviço que roda por horas: perde o pico do C2.','Aquece mais rápido e gasta menos CPU compilando; código final mais lento.'],
   ['CDS / AppCDS','Partida pesada em carregar e ligar classes; quer ganhar sem mudar o modelo de execução.','O gargalo é o aquecimento do JIT, não o carregamento de classes.','Partida mais rápida com JVM normal; arquivo .jsa precisa ser gerado de novo quando o classpath ou a JVM mudam.'],
   ['GraalVM Native Image (AOT)','Partida e memória mínimas: funções sob demanda, CLIs, escala para zero.','Muita reflexão, carga dinâmica de classes, ou o pico de longo prazo é o que importa.','Rápido desde o primeiro request e sem desotimização; build lento, mundo fechado (reflexão precisa de configuração) e sem JIT para reotimizar em produção.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Primeiro request lento depois do deploy','<p>A JVM nova interpreta tudo; os primeiros clientes pagam. Com balanceador e readiness imediata, cada deploy gera um pico de latência. <b>Detecção:</b> p99 alto logo após deploy, voltando ao normal sozinho. <b>Mitigação:</b> aquecer antes de ficar pronto, liberar tráfego aos poucos, CDS ou AOT.</p>'],
   ['Aquecimento que ensina errado','<p>Aquecer com uma única entrada fixa faz o C2 apostar em tipos e caminhos que o tráfego real não segue. Quando o tráfego real chega, desotimiza. <b>Mitigação:</b> aquecer com amostra representativa (anonimizada) do tráfego. <b>Detecção:</b> <code>made not entrant</code> no PrintCompilation logo depois de abrir o tráfego.</p>'],
   ['Desotimização em loop','<p>Um ponto do código que vê tipos ou caminhos muito variáveis pode desotimizar e recompilar várias vezes. Custa CPU de compilação e latência. <b>Detecção:</b> PrintCompilation ou <code>-Xlog:jit+compilation=debug</code> mostrando o mesmo método recompilado muitas vezes.</p>'],
   ['Code cache cheio','<p>O código compilado mora no code cache, que tem tamanho máximo. Se enche, a JVM avisa (“CodeCache is full”) e para de compilar: o resto fica interpretado. Raro em programa pequeno; aparece em aplicações enormes.</p>'],
   ['Benchmark que mente','<p>Medir com <code>nanoTime</code> numa JVM fria mede o interpretador e a compilação; ignorar o resultado deixa o JIT apagar o trabalho. Decisões tomadas assim (“a versão B é 100× mais rápida”) são falsas. <b>Mitigação:</b> JMH, ou teste de carga do serviço inteiro em regime.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual caminho de execução e partida faz mais sentido?',itens:[
   ['Ferramenta de terminal que valida um arquivo e termina em menos de um segundo.','Só C1, ou AOT','O programa acaba antes do C2 compensar; o pico não importa.'],
   ['API de pagamentos fictícia com deploy várias vezes ao dia e SLO de latência desde o primeiro request.','Aquecer com tráfego representativo antes da readiness','Mantém JIT e pico, sem que o cliente pague o aquecimento.'],
   ['Função que sobe a cada evento e precisa responder em milissegundos desde a partida.','GraalVM Native Image','Sem interpretador nem JIT para aquecer; aceite o build e o mundo fechado.'],
   ['Serviço interno de relatórios que roda o dia todo; alguns segundos lentos após o deploy não incomodam ninguém.','JVM padrão, sem aquecimento','Simples e com melhor pico; o custo do warm-up é aceitável.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Ver o JIT acontecer',intro:'Um programa real, rodado no OpenJDK 21. Copie e rode no seu terminal.',passos:[
  {t:'Um método quente',d:'quadrado() é chamado 2 milhões de vezes dentro de um laço.',code:'public class Quente {\n    static long quadrado(int x) {\n        return (long) x * x;\n    }\n\n    public static void main(String[] args) {\n        long soma = 0;\n        for (int i = 0; i < 2_000_000; i++) {\n            soma += quadrado(i);\n        }\n        System.out.println(soma);\n    }\n}',foco:['req']},
  {t:'Rode com PrintCompilation',d:'Cada linha é uma compilação. Filtramos as do nosso código (as primeiras são de classes do JDK, como String). Saída real de uma execução:',code:'$ javac -d out Quente.java\n$ java -XX:+PrintCompilation -cp out Quente | grep Quente\n35    8       3       Quente::quadrado (6 bytes)\n35    9       4       Quente::quadrado (6 bytes)\n36    8       3       Quente::quadrado (6 bytes)   made not entrant\n36   10 %     3       Quente::main @ 4 (31 bytes)\n36   11       3       Quente::main (31 bytes)\n36   12 %     4       Quente::main @ 4 (31 bytes)\n38   10 %     3       Quente::main @ 4 (31 bytes)   made not entrant\n39   12 %     4       Quente::main @ 4 (31 bytes)   made not entrant',caminho:['req','interp','cont'],foco:['interp','cont']},
  {t:'Nível 3: o C1 entra',d:'quadrado foi compilado no nível 3 (C1 com perfil) em poucos milissegundos de vida da JVM.',caminho:['cont','c1','nativo'],foco:['c1']},
  {t:'Nível 4: o C2 substitui',d:'Logo depois, o nível 4 (C2). A versão do nível 3 vira “made not entrant”: chamadas novas vão para o código C2.',caminho:['c1','c2','nativo'],foco:['c2','nativo']},
  {t:'OSR: trocar o laço em andamento',d:'main só é chamado uma vez, mas o laço dentro dele gira 2 milhões de vezes. O “%” é OSR (on-stack replacement): a JVM troca o laço que já está rodando por código compilado, a partir da posição 4 do bytecode.',foco:['cont']},
  {t:'Rode duas vezes',d:'A ordem e os tempos mudam: a compilação acontece em threads de fundo, em paralelo com o programa. Em outra execução, quadrado chegou a ser compilado no nível 2 (C1 com perfil limitado), que a JVM usa quando a fila do C2 está ocupada.',code:'$ java -Xlog:jit+compilation=debug -cp out Quente | grep Quente\n[0.037s][debug][jit,compilation]    8       2       Quente::quadrado (6 bytes)\n…'},
  {t:'Compare com -Xint',d:'Mesmo programa, só interpretador. Aqui o programa é tão curto que a partida da JVM pesa muito no total; mesmo assim, nesta máquina o -Xint levou cerca do dobro do tempo. Na trilha “Medir sem se enganar”, com mais trabalho por rodada, a diferença passa de 10×. Seus números vão ser outros.',code:'$ time java -Xint -cp out Quente\nreal	0m0.093s\n$ time java -cp out Quente\nreal	0m0.046s',cfg:{modo:0},tipo:'fail',foco:['interp']},
  {t:'Volte ao padrão',d:'Em camadas, sem flags: o jeito normal de rodar.',cfg:{modo:2}}]},
 {titulo:'Desotimização de verdade',intro:'O C2 aposta no que viu. Aqui a aposta cai de propósito.',passos:[
  {t:'Um ponto que só vê Quadrado',d:'somar() chama f.area() em um array só com Quadrado, 20 mil vezes.',code:'interface Forma { double area(); }\nrecord Quadrado(double lado) implements Forma { public double area() { return lado * lado; } }\nrecord Circulo(double raio) implements Forma { public double area() { return Math.PI * raio * raio; } }\n\npublic class Desotimiza {\n    static double somar(Forma[] formas) {\n        double total = 0;\n        for (Forma f : formas) total += f.area();\n        return total;\n    }\n\n    public static void main(String[] args) {\n        Forma[] so = new Forma[1_000];\n        for (int i = 0; i < so.length; i++) so[i] = new Quadrado(i);\n        double t = 0;\n        for (int r = 0; r < 20_000; r++) t += somar(so);   // só Quadrado: o JIT aposta nisso\n        System.out.println("fase 1 pronta");\n        so[500] = new Circulo(1);                              // a aposta cai\n        for (int r = 0; r < 20_000; r++) t += somar(so);\n        System.out.println(t > 0);\n    }\n}',cfg:{aquecer:1,circulo:false},foco:['classes']},
  {t:'Fase 1: C2 aposta em Quadrado',d:'Saída real (OpenJDK 21), filtrada. Até “fase 1 pronta”, somar chega ao nível 4.',code:'$ java -XX:+PrintCompilation -cp out Desotimiza | grep -E "somar|Quadrado|fase|true"\n30   12       3       Quadrado::area (10 bytes)\n31   15       3       Desotimiza::somar (42 bytes)\n37   13       4       Quadrado::area (10 bytes)\n37   17       4       Desotimiza::somar (42 bytes)\n39   15       3       Desotimiza::somar (42 bytes)   made not entrant\nfase 1 pronta',caminho:['cont','c1','c2','nativo'],foco:['c2']},
  {t:'Fase 2: chega um Circulo',d:'O código C2 de somar (id 17) é descartado: “made not entrant” logo depois de “fase 1 pronta”. Em seguida, nova compilação de nível 4 (id 19), já sabendo que existem os dois tipos.',code:'53   17       4       Desotimiza::somar (42 bytes)   made not entrant\n53   16 %     4       Desotimiza::somar @ 11 (42 bytes)   made not entrant\n53   19       4       Desotimiza::somar (42 bytes)\n55   20 %     4       Desotimiza::somar @ 11 (42 bytes)\ntrue',cfg:{circulo:true},caminho:['classes','deopt','interp'],tipo:'fail',foco:['deopt','classes']},
  {t:'Aquecer com amostra realista',d:'Se o aquecimento já mostra Circulo ao JIT, o C2 compila para os dois tipos e não há surpresa no tráfego real.',cfg:{aquecer:2},foco:['c2']},
  {t:'Volte ao padrão',d:'',cfg:{aquecer:0,circulo:false}}]},
 {titulo:'Medir sem se enganar',intro:'Dois jeitos comuns de errar e o jeito certo.',passos:[
  {t:'Cronômetro numa JVM fria',d:'Seis rodadas do mesmo trabalho. A primeira inclui interpretação e compilação. Saída real de uma execução (OpenJDK 21):',code:'public class Ingenuo {\n    static long trabalho() {\n        long soma = 0;\n        for (int i = 0; i < 1_000_000; i++) soma += i % 7;\n        return soma;\n    }\n\n    public static void main(String[] args) {\n        for (int rodada = 1; rodada <= 6; rodada++) {\n            long ini = System.nanoTime();\n            trabalho();                       // resultado ignorado\n            long us = (System.nanoTime() - ini) / 1_000;\n            System.out.println("rodada " + rodada + ": " + us + " us");\n        }\n    }\n}\n$ java -cp out Ingenuo\nrodada 1: 3681 us\nrodada 2: 1365 us\nrodada 3: 1085 us\nrodada 4: 921 us\nrodada 5: 898 us\nrodada 6: 873 us',cfg:{medicao:0},tipo:'fail',foco:['bench']},
  {t:'Resultado ignorado: o JIT apaga',d:'Mesma conta em dois laços; um ignora o resultado, o outro acumula. Depois do aquecimento, o laço ignorado cai para 0 µs: o C2 removeu o trabalho morto. Saída real (trechos):',code:'public class Morto {\n    static double trabalho(int i) {\n        return Math.sqrt(i) * 1.5 + i;\n    }\n\n    public static void main(String[] args) {\n        double guardado = 0;\n        for (int rodada = 1; rodada <= 8; rodada++) {\n            long t0 = System.nanoTime();\n            for (int i = 0; i < 1_000_000; i++) trabalho(i);            // resultado ignorado\n            long ignorado = System.nanoTime() - t0;\n\n            t0 = System.nanoTime();\n            for (int i = 0; i < 1_000_000; i++) guardado += trabalho(i); // resultado usado\n            long usado = System.nanoTime() - t0;\n\n            System.out.println("rodada " + rodada + ": ignorado " + ignorado / 1_000 + " us, usado " + usado / 1_000 + " us");\n        }\n        System.out.println(guardado > 0);\n    }\n}\n$ java -cp out Morto\nrodada 1: ignorado 4470 us, usado 6211 us\n…\nrodada 7: ignorado 0 us, usado 2636 us\nrodada 8: ignorado 0 us, usado 2618 us\ntrue\n$ java -Xint -cp out Morto | head -1\nrodada 1: ignorado 23264 us, usado 25896 us',cfg:{medicao:1},tipo:'fail',foco:['bench']},
  {t:'JMH',d:'O JMH aquece, mede em várias iterações, roda em JVMs separadas (fork) e consome o valor retornado, o que impede a remoção do código. Projeto novo a partir do arquétipo oficial:',code:'$ mvn archetype:generate -DinteractiveMode=false \\\n    -DarchetypeGroupId=org.openjdk.jmh \\\n    -DarchetypeArtifactId=jmh-java-benchmark-archetype \\\n    -DgroupId=exemplo -DartifactId=bench -Dversion=1.0\n\n@State(Scope.Thread)\n@Warmup(iterations = 5)\n@Measurement(iterations = 5)\n@Fork(2)\npublic class TrabalhoBench {\n    int i = 12345;\n\n    @Benchmark\n    public double usado() {\n        return Math.sqrt(i) * 1.5 + i;   // retornar = consumir\n    }\n\n    @Benchmark\n    public void comBlackhole(Blackhole bh) {\n        bh.consume(Math.sqrt(i) * 1.5 + i);\n    }\n}',cfg:{medicao:2},foco:['bench']},
  {t:'Meça o que importa',d:'Microbenchmark responde “qual destes dois trechos é mais rápido, em regime?”. Para “o serviço aguenta?”, o que vale é teste de carga do serviço inteiro, também depois de aquecer.'}]},
 {titulo:'Partir mais rápido',intro:'Alternativas ao aquecimento, com seus custos.',passos:[
  {t:'CDS já vem ligado',d:'O JDK traz um arquivo CDS padrão com classes do próprio JDK pré-processadas; a JVM o mapeia na partida. “sharing” no java -version indica que está em uso.',code:'$ java -Xshare:auto -Xlog:cds -version 2>&1 | grep Opened\n[0.008s][info][cds] Opened archive /usr/lib/jvm/java-21-openjdk-amd64/lib/server/classes.jsa.',foco:['part']},
  {t:'AppCDS para as suas classes',d:'Uma execução de treino grava as classes usadas num arquivo; as próximas partidas o reaproveitam. Exige classpath de jars (pastas com classes não servem). Testado no JDK 21:',code:'$ java -XX:ArchiveClassesAtExit=app.jsa -jar quente.jar        # treino\n$ java -XX:SharedArchiveFile=app.jsa -Xlog:cds -jar quente.jar | grep Opened\n[0.006s][info][cds] Opened archive app.jsa.',cfg:{partida:1},foco:['part']},
  {t:'CDS não esquenta o JIT',d:'CDS economiza carregar e ligar classes. O código continua começando interpretado: o aquecimento do JIT segue lá.',cfg:{partida:1},caminho:['req','interp'],tipo:'fail',foco:['interp']},
  {t:'Native Image (AOT)',d:'A GraalVM compila o programa inteiro para um executável nativo no build. Na execução não há interpretador nem JIT. Custos: build demorado, “mundo fechado” (reflexão e carga dinâmica precisam ser declaradas) e nenhuma reotimização com base no tráfego real.',code:'$ native-image -jar orcamento.jar orcamento\n$ ./orcamento',cfg:{partida:2},caminho:['req','nativo'],foco:['nativo']},
  {t:'Volte ao padrão',d:'',cfg:{partida:0}}]}],

cenarios:[
 Q('Partida a frio, sem aquecimento. Como são os <b>primeiros</b> requests reais depois do deploy?',['Rápidos: o javac já gerou código de máquina','Lentos: somar() ainda está sendo interpretado','Rápidos, porque o C2 compila tudo na partida'],1,'O javac gera bytecode, não código de máquina. A JVM começa interpretando e só compila o que ficar quente.',{titulo:'Primeiro request',situacao:'Deploy novo, tráfego chega direto.',skill:'quente',setup:{},rotulo:'partida a frio',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`${P.c.lentas||0} request(s) lento(s) neste deploy, todos no começo; depois o C1 e o C2 assumiram.`,erros:['Achar que javac gera código nativo.','Achar que a JVM compila tudo antes de começar.']}),
 Q('Alguém deixou <code>-Xint</code> nas flags. O que acontece com o tempo?',['Fica rápido depois de alguns segundos, como sempre','Continua lento para sempre: sem JIT, os contadores não levam a compilação','O C1 compila, mas o C2 não'],1,'-Xint desliga o JIT inteiro: só o interpretador roda.',{titulo:'-Xint esquecido',situacao:'Flag de depuração esquecida em produção.',skill:'quente',setup:{modo:0},rotulo:'-Xint',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`${P.c.lentas||0} request(s) lento(s), ${P.c.reqC2||0} servido(s) por código C2.`,erros:['Achar que “interpretado” é só a partida.']}),
 Q('Com <code>-XX:TieredStopAtLevel=1</code> e aquecimento, o que muda no regime?',['Nada: C1 e C2 geram o mesmo código','Aquece rápido, mas o regime fica no nível do C1, mais lento que o C2','Fica mais rápido que o padrão, porque o C1 é mais rápido'],1,'O C1 compila rápido; quem gera o código mais rápido é o C2.',{titulo:'Só C1',situacao:'Flag copiada de uma dica de “partida rápida”, num serviço que roda o dia todo.',skill:'camadas',setup:{modo:1,aquecer:2},rotulo:'só C1',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`Regime em C1 (6 ms simulados contra 2 no C2); ${P.c.reqC2||0} request(s) em C2.`,erros:['Confundir “compila rápido” com “gera código rápido”.']}),
 Q('Aquecimento só com Quadrado; o tráfego real tem Circulo. O que acontece quando o primeiro Circulo chega?',['Nada: o código C2 serve para qualquer Forma','Desotimização: o código C2 é descartado, somar() volta ao interpretador e recompila','O programa lança ClassCastException'],1,'O C2 especulou com base no perfil. Suposição falsa = código descartado e volta ao interpretador.',{titulo:'Aposta derrubada',situacao:'Aquecimento com entrada fixa e tráfego real variado.',skill:'deopt',setup:{aquecer:1,circulo:true},rotulo:'aposta cai',ate:P=>(P.c.deopts||0)>=1,pre:800,tempo:16,resultado:P=>`${P.c.deopts||0} desotimização(ões) e ${P.c.lentas||0} request(s) lento(s) no meio do tráfego.`,erros:['Achar que desotimização é erro do programa.','Achar que o JIT compila para todo tipo possível.']}),
 Q('Mesmo tráfego, mas o aquecimento usa uma amostra realista (com Circulo). Quantas desotimizações aparecem?',['Igual ao anterior','Nenhuma: o C2 já compila sabendo dos dois tipos','Mais, porque Circulo é mais lento'],1,'Perfil representativo = apostas certas.',{titulo:'Aquecimento realista',situacao:'Amostra anonimizada do tráfego no aquecimento.',skill:'aquecer',setup:{aquecer:2,circulo:true},rotulo:'realista',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:16,resultado:P=>`${P.c.deopts||0} desotimização(ões); ${P.c.deployLimpo||0} deploy(s) sem request lento.`,erros:['Achar que qualquer aquecimento serve.']}),
 Q('O benchmark chama somar() num laço e ignora o resultado. O que a medição mostra?',['O tempo real de somar()','Quase zero: o JIT remove o trabalho cujo resultado ninguém usa','O tempo do interpretador'],1,'Remoção de código morto. Medido de verdade no JDK 21: 0 µs por rodada depois do aquecimento.',{titulo:'Benchmark ingênuo',situacao:'Laço de um milhão de chamadas, cronometrado com nanoTime.',skill:'medir',setup:{medicao:1},rotulo:'resultado ignorado',ate:P=>(P.c.medicoes||0)>=1,tempo:14,resultado:P=>`Medição: ${P.s.medida} ms; regime real: ${P.s.regime} ms.`,erros:['Concluir que o código ficou “infinitamente rápido”.']}),
 Q('Uma função sobe a cada evento e precisa estar pronta e rápida em menos de 1 s (relógio do palco). Qual partida atende?',['JVM padrão com aquecimento','JVM com AppCDS','Native Image: sem interpretador nem JIT para aquecer'],2,'CDS encurta a partida, mas o código continua começando interpretado; aquecer atrasa a prontidão. AOT entrega código nativo desde o início.',{titulo:'Escala para zero',situacao:'Função sob demanda, muitas partidas por dia.',skill:'partida',setup:{partida:2},rotulo:'Native Image',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:10,resultado:P=>`Pronto em ${P.s.prontoEm!=null?virg(P.s.prontoEm):'—'} s; ${P.c.lentas||0} request(s) lento(s).`,erros:['Achar que CDS elimina o aquecimento do JIT.','Achar que AOT não tem custo.']})],

skills:[
 {id:'quente',nome:'Interpretador, contadores e código quente',curto:'Código quente',
  main:Q('Sem aquecimento e com o JIT padrão, em que ordem somar() é executado durante um deploy?',['C2 desde o início','Interpretado, depois C1 (nível 3), depois C2 (nível 4)','C1 o tempo todo'],1,'Começa interpretado; os contadores levam ao C1 e, se continuar quente, ao C2.',{setup:{},rotulo:'partida a frio',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`Níveis vistos neste deploy: ${Object.keys(P.s.niveis||{}).map(k=>NIVEL[k]||k).join(', ')}.`}),
  nar:Q('O que o <code>javac</code> produz?',['Código de máquina do processador','Bytecode, que a JVM interpreta ou compila depois','Um executável nativo'],1,'A compilação para código de máquina acontece na JVM, em tempo de execução.'),
  devil:Q('“Se interpretar é lento, a JVM deveria compilar todos os métodos logo na partida.” Certo?',['Certo','Não: a maioria dos métodos roda poucas vezes; compilar tudo atrasaria a partida, e sem perfil o C2 não teria em que apostar','Certo, é o que o -Xint faz'],1,'Compilar custa tempo e CPU; só compensa no que é quente.'),
  explica:'O <code>javac</code> gera bytecode. A JVM começa <b>interpretando</b> (nível 0) e conta chamadas e voltas de laço de cada método. Quando um método fica <b>quente</b>, vai para a fila do JIT; o programa segue no interpretador enquanto a compilação acontece em threads de fundo. <code>-Xint</code> desliga o JIT e tudo fica interpretado.',
  reteste:Q('Na saída de PrintCompilation, o que indica o <code>%</code>?',['Método nativo','Compilação OSR: o laço que já está rodando é trocado por código compilado','Erro de compilação'],1,'OSR = on-stack replacement.'),
  tarefa:{texto:'Alguém deixou <code>-Xint</code> nas flags. Sem aquecimento e na JVM padrão, faça um deploy em que somar() passe pelos <b>três estágios</b>: interpretado, C1 e C2.',setup:{modo:0},restricao:c=>c.aquecer===0&&c.partida===0,check:(P,base)=>dif(P,base,'deployCamadas')>=1,dica:'Os contadores estão contando. Quem deveria receber o método quando passa do limiar?',ok:'Sem -Xint, os contadores levam somar() ao C1 e depois ao C2, dentro do mesmo deploy.'}},
 {id:'camadas',nome:'Compilação em camadas: C1 rápido, C2 caprichado',curto:'C1 × C2',
  main:Q('Serviço que roda o dia todo, com <code>-XX:TieredStopAtLevel=1</code>. Qual o efeito no regime?',['Igual ao padrão','Regime mais lento: o C2 nunca compila','Regime mais rápido'],1,'TieredStopAtLevel=1 para no C1.',{setup:{modo:1,aquecer:2},rotulo:'só C1',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`${P.c.reqC2||0} request(s) em código C2.`}),
  nar:Q('Qual compilador gera código mais rápido, e qual compila mais rápido?',['C1 gera mais rápido; C2 compila mais rápido','C2 gera código mais rápido; C1 compila mais rápido','Os dois são iguais'],1,'C1: compilação barata. C2: código otimizado, compilação cara.'),
  devil:Q('“Então TieredStopAtLevel=1 é sempre ruim.” Certo?',['Certo','Não: em programa de vida curta (CLI, teste rápido), o C2 não teria tempo de compensar; só C1 pode terminar antes','Certo, a flag foi removida'],1,'A escolha depende de quanto tempo o programa vive.'),
  explica:'Na compilação em camadas (padrão desde o JDK 8), o método quente vai primeiro para o <b>C1</b> (nível 3), que compila rápido e coleta perfil. Se continuar quente, vai para o <b>C2</b> (nível 4), que demora mais mas gera código bem mais rápido usando o perfil. <code>TieredStopAtLevel=1</code> para no C1: bom para vida curta, ruim para serviço longo.',
  reteste:Q('Na linha <code>36  9  4  Quente::quadrado (6 bytes)</code>, o “4” quer dizer…',['4 ms','nível 4: compilado pelo C2','4ª tentativa'],1,'A coluna depois dos atributos é o nível.'),
  tarefa:{texto:'O serviço aquece com tráfego realista, mas alguém pôs <code>TieredStopAtLevel=1</code>. Mantendo o aquecimento na JVM padrão, faça um deploy em que <b>todos os requests reais</b> sejam servidos por código C2.',setup:{modo:1,aquecer:2},restricao:c=>c.aquecer>0&&c.partida===0,check:(P,base)=>dif(P,base,'deployPico')>=1,dica:'O aquecimento funciona. Qual compilador está faltando para chegar ao pico?',ok:'Em camadas, o aquecimento leva somar() até o C2 antes do tráfego: todo request real roda no código mais otimizado.'}},
 {id:'deopt',nome:'Otimização especulativa e desotimização',curto:'Desotimização',
  main:Q('O C2 compilou somar() vendo só Quadrado. Chega um Circulo. O que acontece?',['ClassCastException','O código C2 é descartado, a execução volta ao interpretador e o método recompila depois','O Circulo é ignorado'],1,'Desotimização: a aposta caiu.',{setup:{aquecer:1,circulo:true},rotulo:'aposta cai',pre:800,ate:P=>(P.c.deopts||0)>=1,tempo:16,resultado:P=>`${P.c.deopts||0} desotimização(ões).`}),
  nar:Q('O que é <b>inlining</b>?',['Compilar em linha de comando','Copiar o corpo de um método pequeno para dentro de quem chama','Apagar métodos não usados'],1,'Inlining elimina a chamada e abre espaço para outras otimizações.'),
  devil:Q('“Desotimização é bug da JVM; o ideal é desligar a especulação.” Certo?',['Certo','Não: especular é o que deixa o C2 rápido; desotimizar é a rede de segurança. Problema é só quando acontece em loop','Certo, e o -Xint resolve'],1,'Uma desotimização isolada é barata comparada ao ganho.'),
  explica:'O C2 usa o perfil para <b>especular</b>: se em <code>f.area()</code> só chegou Quadrado, ele faz inlining de <code>Quadrado.area</code> e protege com uma checagem barata. Se chega Circulo, a checagem falha: <b>desotimização</b>. O código vira “made not entrant”, a execução segue no interpretador e o método é recompilado com o perfil novo. Outras otimizações do C2: remoção de código morto e escape analysis.',
  reteste:Q('Como enxergar uma desotimização no terminal?',['Exceção no log','“made not entrant” no -XX:+PrintCompilation logo depois da mudança de comportamento','Não dá para ver'],1,'Foi o que apareceu no exemplo Desotimiza.java.'),
  tarefa:{texto:'O aquecimento usa só Quadrado e o tráfego real tem Circulo: cada deploy desotimiza no meio do tráfego. Mantendo aquecimento, tráfego com Circulo e o JIT em camadas, faça um deploy <b>sem nenhum request lento</b>.',setup:{aquecer:1,circulo:true},restricao:c=>c.circulo&&c.aquecer>0&&c.modo===2&&c.partida===0,check:(P,base)=>dif(P,base,'deployLimpo')>=1,dica:'O C2 apostou no que viu durante o aquecimento. O que ele precisava ter visto?',ok:'Com aquecimento representativo, o C2 compila já sabendo dos dois tipos: a aposta não cai quando o tráfego real chega.'}},
 {id:'aquecer',nome:'Aquecimento e o primeiro request lento',curto:'Aquecimento',
  main:Q('Por que o primeiro request depois do deploy costuma ser o mais lento?',['Porque a rede está fria','Porque o código ainda está interpretado e o JIT está compilando','Porque o GC roda na partida'],1,'JVM nova = interpretador + compilação em andamento.',{setup:{},rotulo:'partida a frio',ate:P=>(P.c.lentas||0)>=3,tempo:12,resultado:P=>`${P.c.lentas||0} request(s) lento(s) logo no início.`}),
  nar:Q('Qual o custo de aquecer antes de liberar o tráfego?',['Nenhum','O serviço demora mais para ficar pronto, e o script de aquecimento precisa ser mantido','O pico fica mais baixo'],1,'Troca prontidão por latência do primeiro cliente.'),
  devil:Q('“Para aquecer, basta repetir a mesma requisição mil vezes.” Boa ideia?',['Sim','Não: o JIT aprende apostas que o tráfego real não segue, e a desotimização aparece com cliente real','Sim, desde que seja um GET'],1,'Aquecimento precisa parecer o tráfego real (e não ter efeitos colaterais).'),
  explica:'Numa JVM nova tudo começa interpretado; o JIT ainda está compilando. Quem chega primeiro paga. <b>Aquecer</b> é rodar chamadas sintéticas antes de a readiness ficar verde, para os métodos quentes já estarem compilados. Custos: o deploy fica pronto mais tarde, o aquecimento precisa ser representativo e não pode ter efeito colateral (gravar, cobrar, enviar).',
  reteste:Q('Readiness fica verde assim que a JVM sobe; o aquecimento roda em paralelo ao tráfego real. O cliente fica protegido?',['Sim','Não: o tráfego real chega antes do código estar compilado','Sim, se o aquecimento for rápido'],1,'O aquecimento tem de terminar antes de liberar o tráfego.'),
  tarefa:{texto:'Cada deploy deixa os primeiros clientes lentos. Mantendo a JVM padrão com JIT em camadas, faça um deploy <b>sem nenhum request lento</b>.',setup:{},restricao:c=>c.modo===2&&c.partida===0,check:(P,base)=>dif(P,base,'deployLimpo')>=1,dica:'Quem está pagando a interpretação e a compilação? Dá para isso acontecer antes de alguém chegar?',ok:'O aquecimento roda antes do tráfego: quando a readiness fica verde, somar() já está compilado. O custo foi o “Pronto em” maior.'}},
 {id:'medir',nome:'Microbenchmark que mente e JMH',curto:'Medir',
  main:Q('Um laço chama somar() um milhão de vezes, ignora o resultado e dá ~0 ms. Conclusão correta?',['somar() é instantâneo','O JIT removeu o trabalho morto; a medição não vale','O relógio está quebrado'],1,'Resultado não usado = código morto para o C2.',{setup:{medicao:1},rotulo:'resultado ignorado',ate:P=>(P.c.medicoes||0)>=1,tempo:14,resultado:P=>`Medição ${P.s.medida} ms; regime ${P.s.regime} ms.`}),
  nar:Q('O que uma medição com <code>nanoTime</code> numa única chamada, logo na partida, está medindo?',['O regime do método','Principalmente o interpretador (e talvez a compilação)','Só o GC'],1,'JVM fria = código ainda não compilado.'),
  devil:Q('“Se eu rodar o laço mais vezes, o benchmark caseiro fica confiável.” Certo?',['Certo','Não: repetir resolve parte do aquecimento, mas não impede a remoção de código morto, nem a variação entre execuções da JVM','Certo, se usar currentTimeMillis'],1,'O JMH trata aquecimento, forks e consumo de resultado.'),
  explica:'Benchmark caseiro erra de três jeitos: mede a JVM <b>fria</b> (interpretador e compilação), deixa o JIT <b>apagar</b> o trabalho cujo resultado ninguém usa, e roda uma vez só numa JVM (perfil e decisões do JIT variam entre execuções). O <b>JMH</b> aquece, mede em iterações, roda em forks separados e consome o resultado (retorno do método ou <code>Blackhole</code>).',
  reteste:Q('No JMH, por que o método <code>@Benchmark</code> deve retornar o valor calculado (ou passá-lo a um Blackhole)?',['Por estilo','Para o JIT não tratar a conta como código morto','Para economizar memória'],1,'Valor consumido não pode ser removido.'),
  tarefa:{texto:'O time decide desempenho com uma medição de uma chamada só, com <code>nanoTime</code>, numa JVM fria. Na JVM padrão com JIT em camadas, faça uma medição que <b>confira com o regime real</b>.',setup:{medicao:0},restricao:c=>c.modo===2&&c.partida===0,check:(P,base)=>dif(P,base,'medOk')>=1,dica:'Duas armadilhas: medir antes de esquentar e deixar o JIT apagar a conta. Qual ferramenta resolve as duas?',ok:'Com aquecimento, várias iterações e resultado consumido, a medição bate com o regime real.'}},
 {id:'partida',nome:'Partida rápida: CDS e Native Image',curto:'Partida',
  main:Q('Ligar AppCDS elimina o aquecimento do JIT?',['Sim','Não: CDS acelera carregar e ligar classes; o código ainda começa interpretado','Sim, porque o .jsa guarda código compilado'],1,'No JDK 21, o arquivo CDS guarda metadados de classes, não código do JIT.',{setup:{partida:1},rotulo:'AppCDS',ate:P=>(P.c.deploys||0)>=1&&P.s.fase==='fim',tempo:14,resultado:P=>`Pronto em ${P.s.prontoEm!=null?virg(P.s.prontoEm):'—'} s; ${P.c.lentas||0} request(s) lento(s).`}),
  nar:Q('O que a GraalVM Native Image faz?',['Acelera o C2','Compila o programa para um executável nativo no build (AOT); não há JIT na execução','Comprime o jar'],1,'AOT = ahead-of-time.'),
  devil:Q('“Native Image é sempre melhor: parte rápido e não tem aquecimento.” Certo?',['Certo','Não: build mais lento, mundo fechado (reflexão e carga dinâmica precisam de configuração) e sem reotimização com o tráfego real; em serviço longo o JIT pode chegar a um pico melhor','Certo, e usa a mesma JVM'],1,'Troca flexibilidade e pico por partida.'),
  explica:'<b>CDS</b> (Class Data Sharing) guarda classes já processadas num arquivo .jsa reaproveitado na partida; o JDK vem com um arquivo padrão e <b>AppCDS</b> inclui as suas classes. Acelera a partida, mas o código continua interpretado no começo. <b>GraalVM Native Image</b> compila tudo antes (AOT): parte pronto, sem JIT, sem desotimização; paga com build lento, mundo fechado e sem reotimização em produção.',
  reteste:Q('Para um serviço que roda por semanas e quer o maior pico possível, qual combinação faz mais sentido?',['Native Image sem nada','JVM com JIT em camadas, aquecimento e, se a partida pesar, CDS','-Xint'],1,'Pico vem do C2; partida pode ser ajudada por CDS.'),
  tarefa:{texto:'Uma função fictícia sobe a cada evento e precisa ficar <b>pronta em menos de 1 s</b> (relógio do palco) <b>sem nenhum request lento</b>. Faça um deploy que atenda os dois.',setup:{},check:(P,base)=>dif(P,base,'deployRapido')>=1,dica:'Compare o “Pronto em” e os requests lentos de cada partida. Qual delas não precisa esquentar nada?',ok:'Native Image chega pronto: sem interpretador nem JIT, o primeiro request já é rápido. O preço ficou no build e nas restrições de mundo fechado.'}}],

diagnostico:[
 Q('Quando você roda <code>java Ola</code>, o bytecode de Ola…',['já é código de máquina','começa interpretado; partes quentes são compiladas pelo JIT','é todo compilado antes do main','Não sei'],1,'',{skill:'quente'}),
 Q('No HotSpot, quem gera o código mais otimizado?',['C1','C2','javac','Não sei'],1,'',{skill:'camadas'}),
 Q('O que significa “made not entrant” no PrintCompilation?',['Erro de compilação','Aquela versão compilada não recebe mais chamadas novas (foi substituída ou desotimizada)','O método nunca rodou','Não sei'],1,'',{skill:'deopt'}),
 Q('Por que o primeiro request após um deploy costuma ser mais lento?',['DNS','Código ainda interpretado e JIT compilando','O jar está compactado','Não sei'],1,'',{skill:'aquecer'}),
 Q('Ferramenta indicada para microbenchmark em Java?',['System.currentTimeMillis num laço','JMH','-Xint','Não sei'],1,'',{skill:'medir'})],

final:{pergunta:Q('Palco: só C1, aquecimento só com Quadrado, tráfego com Circulo e benchmark que ignora o resultado. Quantos problemas independentes há aqui?',['Um: o JIT','Três: pico limitado (sem C2), aquecimento que ensina errado e medição que mente','Nenhum: o C1 é suficiente'],1,'Cada um tem causa e conserto próprios.',{setup:{modo:1,aquecer:1,circulo:true,medicao:1},rotulo:'tudo torto',tempo:8}),
 tarefa:{texto:'Serviço longo na JVM, com tráfego real que tem Circulo. Hoje: só C1, aquecimento só com Quadrado e benchmark que ignora o resultado. Faça um deploy com <b>zero requests lentos</b>, <b>todo request real em C2</b> e <b>medição que confere</b> com o regime.',setup:{modo:1,aquecer:1,circulo:true,medicao:1},restricao:c=>c.partida===0&&c.circulo,
  check:(P,base)=>dif(P,base,'deployPerfeito')>=1,dica:'Três ajustes: qual compilador dá o pico, o que o aquecimento precisa mostrar ao JIT e como medir sem o JIT apagar o trabalho.',ok:'JIT em camadas até o C2, aquecimento representativo (sem desotimização com cliente real) e medição com JMH: rápido desde o primeiro request e com números que dizem a verdade.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Caso 1 · Pico de latência a cada deploy',partes:[['Cenário.','Um serviço fictício de cotações faz deploy dez vezes ao dia. O p99 sobe por alguns segundos logo depois de cada um e volta ao normal sozinho.'],['Causa.','A JVM nova recebe tráfego imediatamente: interpretador e compilação no caminho do cliente.'],['Solução.','Aquecer com amostra representativa antes da readiness, ou liberar o tráfego aos poucos. Confirmar com PrintCompilation que os métodos quentes chegaram ao nível 4 antes de abrir.','mid']]},
  {q:'Caso 2 · “A versão nova é 50× mais rápida”',partes:[['Cenário.','Um estudante compara dois algoritmos com nanoTime num laço que descarta o resultado. A versão B dá quase zero.'],['Causa.','O C2 removeu o trabalho da versão B, cujo resultado não era usado.'],['Solução.','Refazer com JMH, retornando o valor do @Benchmark. A diferença real foi pequena.','mid']]},
  {q:'Caso 3 · CLI lenta para começar',partes:[['Cenário.','Uma ferramenta de terminal fictícia leva mais tempo subindo do que trabalhando.'],['Causa.','Partida da JVM e interpretação dominam um programa que vive menos de um segundo.'],['Solução.','Testar AppCDS e TieredStopAtLevel=1; se ainda não bastar e o código permitir (pouca reflexão), Native Image.','mid']]}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['“Java é interpretado, por isso é lento”','<p>O HotSpot interpreta no começo e compila o que é quente. Em regime, o código quente roda como código de máquina otimizado.</p>'],
  ['Achar que o javac otimiza','<p>O <code>javac</code> faz pouca otimização; quase todo o trabalho pesado fica com o JIT, em tempo de execução, usando o perfil real.</p>'],
  ['Medir na primeira chamada','<p>Mede o interpretador e a compilação, não o regime.</p>'],
  ['Copiar flags de JIT sem medir','<p>Flags como <code>-Xint</code>, <code>TieredStopAtLevel</code> ou limiares mudados mudam o comportamento inteiro. Meça antes e depois, com o serviço em regime.</p>']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Execução','bytecode · interpretador (nível 0) · -Xint'],['Código quente','contadores de chamadas e laços · limiares · OSR (%)'],['JIT em camadas','C1 (níveis 1–3) · C2 (nível 4) · perfil · code cache · TieredStopAtLevel'],['Otimizações','inlining · código morto · escape analysis · especulação'],['Desotimização','aposta derrubada · made not entrant · recompilação'],['Aquecimento','primeiro request lento · readiness · tráfego representativo'],['Medição','nanoTime ingênuo · JMH · @Warmup · @Fork · Blackhole'],['Partida','CDS · AppCDS · GraalVM Native Image (AOT)']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['JVM por dentro: memória e GC','JIT: C1, C2, inlining e escape analysis','Engenharia de performance']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Comando java (manual do JDK 21): -Xint, -XX:TieredStopAtLevel, -XX:+PrintCompilation, CDS</a>','<a href="https://docs.oracle.com/en/java/javase/21/vm/java-virtual-machine-technology-overview.html">Java Virtual Machine Guide (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/vm/class-data-sharing.html">Class Data Sharing (JDK 21)</a>','<a href="https://openjdk.org/jeps/310">JEP 310 · Application Class-Data Sharing</a>','<a href="https://openjdk.org/jeps/350">JEP 350 · Dynamic CDS Archives</a>','<a href="https://openjdk.org/jeps/341">JEP 341 · Default CDS Archives</a>','<a href="https://openjdk.org/projects/code-tools/jmh/">JMH (OpenJDK Code Tools)</a>','<a href="https://www.graalvm.org/latest/reference-manual/native-image/">GraalVM Native Image</a>','Testes práticos deste lab: OpenJDK 21.0.13 (HotSpot), Linux x86-64.']}]
};
})();
