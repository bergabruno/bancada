/* Tema: garbage collector do zero — o que é lixo (alcançabilidade a partir das raízes), marcar e varrer, por que não há free/delete, vazamento de memória mesmo com GC (lista static, cache sem limite, listener esquecido), System.gc() como pedido, pausas e coletores, gerações em uma frase, -Xlog:gc e -Xmx. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const COL=['Serial','Parallel','G1','ZGC'];
const CACHE=['sem cache','com limite','sem limite'];
const CACHE_LIM=10;                       // MB que o cache com limite segura (fixo)
const VAZA={lista:8,cache:6,listener:5};  // MB/s que cada vazamento acumula (didático)
const ms=v=>v<1?v.toFixed(1).replace('.',',')+' ms':(v<10?v.toFixed(1).replace('.',','):Math.round(v))+' ms';
const mb=v=>Math.round(v)+' MB';

/* ---------- simulação ----------
 O programa cria objetos temporários (alloc MB/s) no espaço jovem. Quando ele enche, há uma coleta jovem:
 marca o que é alcançável a partir das raízes, guarda os poucos vivos e reaproveita o resto de uma vez.
 Objetos presos por uma lista static, por um cache sem limite ou por um listener esquecido continuam alcançáveis:
 sobrevivem e vão para a geração velha. Quando a velha não deixa mais espaço para o jovem, há uma coleta da velha
 (mista no G1, completa no Serial/Parallel, concorrente no ZGC). Se, mesmo depois dela, quase nada sobra livre: OutOfMemoryError.
 Pausas em ms são didáticas (fórmulas simples por coletor), não benchmark. Tudo é determinístico. */
const vazado=s=>s.vz.lista+s.vz.cache+s.vz.listener;
const base=c=>c.dados+(c.cache===1?CACHE_LIM:0);
const vivos=(P)=>base(P.cfg)+vazado(P.s);
const edenCap=c=>Math.max(4,.3*c.xmx);
function linha(P,txt){const s=P.s;s.lines.push(`[${P.t.toFixed(3)}s][info][gc] GC(${s.gcn++}) ${txt}`);if(s.lines.length>5)s.lines.shift()}
function pausa(P,v){const s=P.s;s.plast=v;s.pmax=Math.max(s.pmax,v);const t=v<=10?'ok':v<=100?'mid':'fail';P.win('gc',t);P.send('marca','pausa',t);P.log('pausa',{ms:+v.toFixed(1)})}
function ev(P,t,x){const s=P.s;s.ev.push(Object.assign({t},x||{}));if(s.ev.length>40)s.ev.shift()}
function oom(P){const s=P.s;P.count('oom');P.flash('oom','alert');P.send('varre','oom','fail');P.win('gc','fail');
 P.log('OutOfMemoryError',{vivos:Math.round(vivos(P)),xmx:P.cfg.xmx});s.lines.push('Exception in thread "main" java.lang.OutOfMemoryError: Java heap space');if(s.lines.length>5)s.lines.shift();
 ev(P,'oom');s.vz={lista:0,cache:0,listener:0};s.lixoVelho=0;s.old=base(P.cfg);s.eden=0;s.pend=0;s.reinicios++}
function coletaVelha(P,motivo){const c=P.cfg,s=P.s;const antes=s.old+s.eden,vv=vivos(P);
 const livre=c.xmx-vv;if(livre<.05*c.xmx){P.count('old');linha(P,(c.col===3?'Garbage Collection (Allocation Stall)':c.col===2?'Pause Full (G1 Compaction Pause)':'Pause Full (Allocation Failure)')+` ${Math.round(antes)}M->${Math.round(vv)}M(${c.xmx}M)`);oom(P);return}
 const aperto=livre<edenCap(c);let v,txt;
 if(c.col===0){v=5+2.5*vv;txt='Pause Full (Allocation Failure)'}
 else if(c.col===1){v=3+1.2*vv;txt='Pause Full (Ergonomics)'}
 else if(c.col===2){if(aperto){v=4+1.5*vv;txt='Pause Full (G1 Compaction Pause)'}else{v=3+.15*vv;txt='Pause Young (Mixed) (G1 Evacuation Pause)'}}
 else{if(aperto){v=20+.3*vv;txt='Garbage Collection (Allocation Stall)'}else{v=.5;txt='Garbage Collection (Allocation Rate)'}}
 s.liberou=s.lixoVelho;s.lixoVelho=0;s.old=vv;P.count('old');P.flash('marca','mid');P.send('heap','varre','mid');
 linha(P,txt+(c.col===3?` ${Math.round(antes)}M->${Math.round(s.old)}M`:` ${Math.round(antes)}M->${Math.round(s.old)}M(${c.xmx}M) ${v.toFixed(3)}ms`));
 ev(P,'o');pausa(P,v)}
function coletaJovem(P){const c=P.cfg,s=P.s;const Y=edenCap(c),antes=s.old+s.eden;
 const surv=.1*Math.min(s.eden,Y),cop=surv+s.pend;   // ~10% ainda em uso no meio da requisição + o que está preso
 s.old+=s.pend;s.pend=0;s.liberou=Math.max(0,s.eden-cop);s.eden=0;P.count('young');
 P.send('raiz','marca','mid',()=>P.send('marca','heap','ok',()=>P.send('heap','varre','ok')));
 const v=c.col===0?3+1*cop:c.col===1?1.5+.7*cop:c.col===2?1+.3*cop:.3;
 const depois=s.old+surv;s.piso=depois;
 linha(P,(c.col===3?'Garbage Collection (Allocation Rate)':c.col===2?'Pause Young (Normal) (G1 Evacuation Pause)':'Pause Young (Allocation Failure)')+
  (c.col===3?` ${Math.round(antes)}M->${Math.round(depois)}M`:` ${Math.round(antes)}M->${Math.round(depois)}M(${c.xmx}M) ${v.toFixed(3)}ms`));
 ev(P,'y',{piso:depois});pausa(P,v);
 if(s.old+Y>c.xmx)coletaVelha(P)}
function pedidoGC(P){const c=P.cfg,s=P.s;P.count('sysgc');P.send('app','marca','mid');
 const antes=s.old+s.eden,vv=vivos(P);s.old+=s.pend;s.pend=0;
 if(vv>.95*c.xmx){oom(P);return}
 s.liberou=s.lixoVelho+s.eden;s.lixoVelho=0;s.eden=0;s.old=vv;
 let v,txt;if(c.col===3){v=.5;txt='Garbage Collection (System.gc())'}else{v=c.col===0?5+2.5*vv:c.col===1?3+1.2*vv:4+1*vv;txt='Pause Full (System.gc())'}
 linha(P,txt+(c.col===3?` ${Math.round(antes)}M->${Math.round(vv)}M`:` ${Math.round(antes)}M->${Math.round(vv)}M(${c.xmx}M) ${v.toFixed(3)}ms`));
 ev(P,'s');pausa(P,v)}

const palco={
 nodes:[
  {id:'app',label:'Programa',x:.1,y:.16},{id:'heap',label:'Heap',x:.36,y:.16},{id:'varre',label:'Varrer',x:.62,y:.16},{id:'oom',label:'OOM',x:.88,y:.16},
  {id:'raiz',label:'Raízes',x:.1,y:.5},{id:'marca',label:'Marcar',x:.36,y:.5},{id:'pausa',label:'Pausa',x:.62,y:.5},
  {id:'lista',label:'Lista',x:.1,y:.84},{id:'cache',label:'Cache',x:.36,y:.84},{id:'listen',label:'Listener',x:.62,y:.84}],
 edges:[{from:'app',to:'heap'},{from:'heap',to:'varre'},{from:'varre',to:'oom',dash:true},
  {from:'raiz',to:'marca'},{from:'marca',to:'heap'},{from:'marca',to:'pausa'},
  {from:'app',to:'marca',dash:true,show:c=>c.sysgc},
  {from:'raiz',to:'lista',dash:true},{from:'raiz',to:'cache',dash:true},{from:'raiz',to:'listen',dash:true}],
 defaults:{alloc:40,xmx:128,dados:20,lista:false,cache:1,listener:false,sysgc:false,col:2},
 controls:[
  {type:'range',key:'alloc',label:'Objetos criados',min:10,max:200,step:10,fmt:v=>v+' MB/s'},
  {type:'range',key:'xmx',label:'Heap máximo (-Xmx)',min:32,max:1024,step:32,fmt:v=>v+' MB'},
  {type:'range',key:'dados',label:'Dados que o programa usa',min:10,max:200,step:10,fmt:v=>v+' MB'},
  {type:'toggle',key:'lista',label:'Lista static',onTxt:'guarda todo pedido (só cresce)',offTxt:'não guarda'},
  {type:'range',key:'cache',label:'Cache de cotações',min:0,max:2,fmt:v=>CACHE[v]},
  {type:'toggle',key:'listener',label:'Listener da tela',onTxt:'esquecido (nunca removido)',offTxt:'removido ao fechar'},
  {type:'toggle',key:'sysgc',label:'System.gc()',onTxt:'chamado a cada segundo',offTxt:'não chamado'},
  {type:'range',key:'col',label:'Coletor',min:0,max:3,fmt:v=>COL[v]}],
 presets:[
  {label:'Programa saudável',cfg:{}},
  {label:'Lista static que só cresce',cfg:{lista:true}},
  {label:'Cache sem limite',cfg:{cache:2}},
  {label:'Listener esquecido',cfg:{listener:true}},
  {label:'System.gc() para “resolver”',cfg:{lista:true,sysgc:true}},
  {label:'Heap pequeno demais',cfg:{dados:100,xmx:128}},
  {label:'Serial com heap grande',cfg:{col:0,xmx:512,alloc:200}}],
 counters:[
  {key:'young',label:'Coletas jovens'},
  {key:'old',label:'Coletas da velha',tone:'mid'},
  {key:'pisoC',label:'Depois do GC',dep:['young','old','sysgc','oom'],get:P=>P.s.piso?mb(P.s.piso)+' de '+P.cfg.xmx:'—'},
  {key:'pC',label:'Pausa máx',dep:['young','old','sysgc'],tone:'mid',get:P=>P.s.pmax?ms(P.s.pmax):'—'},
  {key:'sysgc',label:'System.gc()',tone:'mid'},
  {key:'oom',label:'OutOfMemory',tone:'fail'}],
 windows:[{key:'gc',label:'Últimas pausas',size:12}],
 legend:[['ok','pausa ≤ 10 ms'],['mid','pausa de 10 a 100 ms, ou System.gc()'],['fail','pausa > 100 ms ou OutOfMemoryError']],
 configNome:'Loja.java + comando (simulação)',
 init(P){const c=P.cfg;return {eden:0,old:base(c),pend:0,lixoVelho:0,vz:{lista:0,cache:0,listener:0},liberou:0,piso:0,pmax:0,plast:0,gcn:0,lines:[],ev:[],reinicios:0,
  ant:{lista:c.lista,cache:c.cache,listener:c.listener}}},
 tick(P,dt){const c=P.cfg,s=P.s;
  // desligar um vazamento = o código para de segurar: o que estava preso vira lixo na velha
  const solta=(k,on)=>{if(!on&&s.vz[k]>0){s.lixoVelho+=s.vz[k];s.vz[k]=0}};
  solta('lista',c.lista);solta('cache',c.cache===2);solta('listener',c.listener);
  if(s.ant.cache!==c.cache){const d=(c.cache===1?CACHE_LIM:0)-(s.ant.cache===1?CACHE_LIM:0);if(d<0)s.lixoVelho+=-d;else s.old+=d}
  s.ant={lista:c.lista,cache:c.cache,listener:c.listener};
  s.eden+=c.alloc*dt;
  const add=(k,on)=>{if(on){const d=VAZA[k]*dt;s.vz[k]+=d;s.pend+=d}};
  add('lista',c.lista);add('cache',c.cache===2);add('listener',c.listener);
  s.old=Math.max(s.old,0);
  P.every('tk',.3,()=>P.send('app','heap','ok'));
  if(c.lista)P.every('vl',.7,()=>P.send('raiz','lista','mid'));
  if(c.cache===2)P.every('vc',.8,()=>P.send('raiz','cache','mid'));
  if(c.listener)P.every('vs',.9,()=>P.send('raiz','listen','mid'));
  if(c.sysgc)P.every('sg',1,()=>pedidoGC(P));
  if(s.eden>=edenCap(c))coletaJovem(P)},
 paint(P){const c=P.cfg,s=P.s,usado=s.old+s.eden,f=usado/c.xmx;
  P.node('app',{st:'on',sub:c.alloc+' MB/s'});
  P.node('heap',{st:f>.9?'alert':f>.7?'mid':'on',sub:Math.round(usado)+'/'+c.xmx+' MB'});
  P.node('varre',{st:'on',sub:'liberou '+mb(s.liberou)});
  P.node('oom',{st:(P.c.oom||0)?'alert':vivos(P)>.8*c.xmx?'mid':'idle',sub:(P.c.oom||0)+' quedas'});
  P.node('raiz',{st:'on',sub:'locais, static'});
  P.node('marca',{st:c.sysgc?'mid':'on',sub:'vivos '+mb(vivos(P))});
  P.node('pausa',{st:s.plast>100?'alert':s.plast>10?'mid':'on',sub:COL[c.col]+' '+(s.pmax?ms(s.plast):'—')});
  P.node('lista',{st:c.lista?'alert':'off',sub:c.lista?mb(s.vz.lista)+' presos':'não guarda'});
  P.node('cache',{st:c.cache===2?'alert':c.cache===1?'on':'off',sub:c.cache===2?mb(s.vz.cache)+' presos':c.cache===1?'limite '+CACHE_LIM+' MB':'sem cache'});
  P.node('listen',{st:c.listener?'alert':'off',sub:c.listener?mb(s.vz.listener)+' presos':'removido'})},
 configText(c){const L=['// Loja.java (trecho; simulação)'];
  if(c.lista)L.push('static final List<Pedido> HISTORICO = new ArrayList<>();');
  if(c.cache===2)L.push('static final Map<String, Cotacao> CACHE = new HashMap<>();  // sem limite');
  if(c.cache===1){L.push('static final Map<String, Cotacao> CACHE = new LinkedHashMap<>(16, 0.75f, true) {');
   L.push('    @Override protected boolean removeEldestEntry(Map.Entry<String, Cotacao> e) {');
   L.push('        return size() > 1_000;   // limite: a mais antiga sai');L.push('    }');L.push('};')}
  L.push('');L.push('void atender(Requisicao r) {');
  L.push('    Pedido p = new Pedido(r);          // temporário: vira lixo quando o método termina');
  if(c.lista)L.push('    HISTORICO.add(p);                  // preso para sempre pela lista static');
  if(c.cache)L.push('    CACHE.put(r.chave(), cotar(r));');
  L.push('    responder(p);');L.push('}');L.push('');
  L.push('void abrirTela(Tela tela) {');L.push('    eventos.addListener(tela);');L.push('}');
  L.push('void fecharTela(Tela tela) {');
  L.push(c.listener?'    // esqueceu eventos.removeListener(tela): a tela fechada segue alcançável':'    eventos.removeListener(tela);');L.push('}');
  if(c.sysgc){L.push('');L.push('// "para ajudar": chamado a cada segundo');L.push('System.gc();')}
  L.push('');L.push('$ java -Xmx'+c.xmx+'m '+['-XX:+UseSerialGC','-XX:+UseParallelGC','-XX:+UseG1GC','-XX:+UseZGC'][c.col]+' -Xlog:gc -cp out Loja');
  L.push('# dados que o programa realmente usa: '+c.dados+' MB; objetos criados: '+c.alloc+' MB/s');
  return L.join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];const Y=edenCap(c);
  t.push(`O espaço jovem (${mb(Y)}) enche a cada <b>${(Y/c.alloc).toFixed(1).replace('.',',')} s</b>; cada coleta jovem reaproveita quase tudo o que nasceu ali.`);
  const vz=vazado(s);
  if(vz>0)t.push(`Há <b>${mb(vz)}</b> presos por referências esquecidas (${[c.lista&&'lista static',c.cache===2&&'cache sem limite',c.listener&&'listener'].filter(Boolean).join(', ')}). Eles ainda são <b>alcançáveis</b> a partir das raízes: o GC não pode liberá-los.`);
  if(c.sysgc)t.push(`<code>System.gc()</code> já pediu ${P.c.sysgc||0} coletas extras${c.col===3?'':' (cada uma é uma pausa completa)'}; elas não liberam nada que ainda esteja alcançável.`);
  if(base(c)+Y>c.xmx&&!vz)t.push('O heap mal cabe os dados vivos mais o espaço jovem: o GC coleta a velha o tempo todo. Isso não é vazamento (o piso não sobe), é <b>-Xmx pequeno</b>.');
  if(P.c.oom)t.push(`<b>${P.c.oom}</b> OutOfMemoryError: depois de coletar, quase nada sobrou livre.`);
  if(s.pmax)t.push(`Pausa máxima até agora: <b>${ms(s.pmax)}</b> com ${COL[c.col]}.`);
  const log=s.lines.length?`<p class="muted" style="margin-top:.5em">Saída simulada de <code>-Xlog:gc</code> (formato do JDK 21):</p><pre style="white-space:pre-wrap;word-break:break-all;font-size:.78em;margin:0">${s.lines.join('\n')}</pre>`:'';
  return t.join(' ')+log}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Objeto e referência','<code>new Pedido()</code> cria um objeto no <b>heap</b> e devolve uma <b>referência</b> (um “endereço”) que você guarda numa variável.','Várias variáveis podem apontar para o mesmo objeto. <code>p = null</code> apaga a referência, não o objeto.','Um balão (objeto) e os barbantes que alguém segura (referências).','<code>Pedido p = new Pedido(); Pedido q = p;</code> são dois barbantes, um balão.'],
 ['Raízes (GC roots)','Pontos de partida que a JVM sabe que estão em uso: variáveis locais e parâmetros dos métodos que estão rodando (na pilha de cada thread), campos <code>static</code> das classes carregadas, as próprias threads vivas e algumas referências internas da JVM.','Um campo <code>static</code> vive enquanto a classe estiver carregada, o que num programa comum é a vida toda do processo.','As mãos de quem está na festa.','<code>static List&lt;Pedido&gt; HISTORICO</code> é uma raiz que dura para sempre.'],
 ['Lixo','Objeto que não pode mais ser alcançado seguindo referências a partir das raízes.','Não importa se ele “ainda tem dados úteis”: se ninguém chega até ele, o programa nunca mais pode usá-lo. Ciclos (A aponta para B e B para A) sem caminho a partir de uma raiz também são lixo.','Balão cujo barbante ninguém segura.','Quando <code>atender()</code> termina, a variável local <code>p</code> some e o Pedido vira lixo.'],
 ['Marcar e varrer','O modelo básico: <b>marcar</b> = partir das raízes e seguir todas as referências, anotando cada objeto encontrado. <b>Varrer</b> = tudo o que não foi marcado é espaço livre.','Os coletores do HotSpot usam variações: em vez de varrer objeto por objeto, muitos <b>copiam</b> os vivos para outra área ou os <b>compactam</b> e reaproveitam a região inteira. A ideia central é a mesma: o trabalho é proporcional ao que está <b>vivo</b>.','Recolher os balões que ninguém segura.','Um young GC de 38 MB com 1 MB vivo copia só 1 MB.'],
 ['Gerações','Em uma frase: a maioria dos objetos morre cedo, então o GC coleta a área dos novos (jovem) com frequência e barato, e a dos sobreviventes antigos (velha) raramente.','No palco, quem sobrevive a uma coleta jovem por estar preso vai para a velha. Detalhes (Eden, Survivor, promoção) ficam para o lab “JVM por dentro: memória e GC”.','Pratos descartáveis vão para o lixo toda hora; a louça boa fica no armário.','Um Pedido temporário quase sempre morre na coleta jovem.'],
 ['Pausa (stop-the-world)','Intervalo em que as threads do seu programa param para o GC fazer uma parte do trabalho com segurança.','Duração depende do coletor e de quanto está vivo. Coletores de baixa latência fazem quase tudo enquanto o programa roda (concorrente) e param só por instantes.','Fechar a cozinha um instante para contar as panelas.','<code>Pause Young … 1.016ms</code> no log.'],
 ['Vazamento de memória em Java','Objetos que o programa não vai mais usar, mas que continuam alcançáveis por uma referência esquecida.','O GC está certo em não liberar: ele não sabe a sua intenção, só segue referências. Sintoma: a memória <b>depois</b> de cada GC sobe sem parar até OutOfMemoryError.','Guardar todo recibo numa gaveta que nunca é esvaziada.','Lista static que só cresce, cache sem limite, listener não removido.'],
 ['OutOfMemoryError','Erro lançado quando a JVM precisa alocar e, mesmo depois de coletar, não há espaço no heap.','“Java heap space” é o mais comum. Causas: vazamento (o vivo cresce sempre) ou -Xmx menor que o que o programa realmente precisa (o vivo é estável, mas não cabe).','O depósito lotado de coisas que ninguém joga fora.','<code>java.lang.OutOfMemoryError: Java heap space</code>']];

window.TEMA={
id:'java-gc-do-zero',titulo:'Garbage collector explicado do zero',curto:'GC do zero',alvo:4,
premissa:'Nível assumido: iniciante. Você já cria objetos com new e roda programas com java, mas nunca pensou em quem libera a memória. Saídas de -Xlog:gc conferidas no OpenJDK 21 (dez/2026). O palco é uma simulação didática: MB, tempos e pausas são ilustrativos, não benchmarks.',
palco,
inicio:{titulo:'Quem joga fora o que você criou com new?',
 lead:'Em Java você cria objetos com <code>new</code> e nunca os apaga: não existe <code>free</code> nem <code>delete</code>. Quem libera a memória é o <b>garbage collector</b> (GC), e a regra que ele segue é simples: <b>lixo é o que ninguém mais alcança</b>. Entender essa regra explica por que Java ainda tem vazamento de memória, por que <code>System.gc()</code> não conserta nada e o que significam as linhas de <code>-Xlog:gc</code>.',
 pontos:[['O que é lixo','Um objeto é lixo quando não há caminho de referências até ele a partir das <b>raízes</b>: variáveis locais dos métodos em execução, campos <code>static</code> e threads vivas.'],
  ['Marcar e varrer','O GC marca tudo o que alcança a partir das raízes e reaproveita o resto. O custo cresce com o que está <b>vivo</b>, não com o lixo.'],
  ['Vazamento mesmo com GC','Uma lista static que só cresce, um cache sem limite ou um listener que nunca é removido seguram objetos inúteis. Para o GC eles estão vivos.'],
  ['Pausas e coletores','Para trabalhar, o GC às vezes para o programa. Coletores diferentes (Serial, Parallel, G1, ZGC) trocam pausa, uso de CPU e memória de formas diferentes. G1 é o padrão na maioria das máquinas de servidor desde o JDK 9.'],
  ['Ver com os próprios olhos','<code>java -Xmx64m -Xlog:gc Lixo</code> mostra cada coleta: tipo, memória antes → depois (total) e duração.']]},
labIntro:'Mexa nos controles. O trecho de Loja.java e o comando mudam junto, e a leitura abaixo mostra as últimas linhas que <code>-Xlog:gc</code> imprimiria. Observe o contador “Depois do GC”: se ele só sobe, há vazamento.',

context:[
 {titulo:'Ninguém chama free',cfg:{},texto:'A Loja cria 40 MB/s de objetos temporários (um Pedido por requisição). Ninguém apaga nada. Quando o espaço jovem enche, o GC parte das raízes, marca os poucos objetos ainda em uso e reaproveita o resto de uma vez.',olhe:'“liberou” em Varrer e pausas azuis de cerca de 1 ms.',foco:['app','heap','varre']},
 {titulo:'Alcançável não é lixo',cfg:{lista:true},texto:'Alguém decidiu guardar todo Pedido numa List static “para consulta”. Cada Pedido agora tem um caminho a partir de uma raiz (o campo static). O GC está certo: não pode liberar. A memória depois de cada GC sobe.',olhe:'Lista vermelha, “Depois do GC” subindo até o OOM.',foco:['raiz','lista','oom']},
 {titulo:'Pedir não resolve',cfg:{lista:true,sysgc:true},texto:'Para “ajudar”, chamaram System.gc() a cada segundo. É só um pedido: a JVM pode atender (no G1, com uma pausa completa) ou ignorar. Mesmo atendido, não libera nada que esteja alcançável. Resultado: pausas extras e o mesmo OOM.',olhe:'pausas violeta do System.gc() e o OOM chegando igual.',foco:['app','marca','pausa']},
 {titulo:'Os outros vazamentos clássicos',cfg:{cache:2,listener:true},texto:'Um Map usado como cache, sem limite nem expiração, e uma tela fechada que continua registrada como listener. Nenhum dos dois parece “guardar lixo”, mas os dois seguram objetos que ninguém vai usar.',olhe:'Cache e Listener vermelhos acumulando MB.',foco:['cache','listen']},
 {titulo:'Heap pequeno não é vazamento',cfg:{dados:100,xmx:128},texto:'Sem nenhum vazamento, o programa realmente usa 110 MB e o -Xmx é 128 MB. O GC precisa coletar a velha a cada ciclo, com pausas longas. O piso não sobe: o remédio aqui é dimensionar o heap, não caçar referência.',olhe:'“Depois do GC” estável e alto; muitas coletas da velha.',foco:['heap','pausa']},
 {titulo:'Coletor certo para a pausa certa',cfg:{col:0,xmx:512,alloc:200},texto:'Mesmo programa, heap maior e mais objetos. O Serial faz tudo com uma thread e para o programa inteiro: pausas acima de 10 ms. Troque para G1 (o padrão) ou ZGC (baixa latência) e compare.',olhe:'a janela de pausas mudando de cor ao trocar o coletor.',foco:['pausa','marca']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>O garbage collector é a parte da JVM que devolve ao heap a memória de objetos que o programa não pode mais usar. Você só cria (<code>new</code>); o GC decide quando e como liberar.</p>'],
  ['Por que não existe free/delete','<p>Em C, esquecer um <code>free</code> vaza memória e chamar <code>free</code> cedo demais deixa um ponteiro para memória já reaproveitada (use-after-free), um dos bugs mais perigosos que existem. Java tira essa decisão do programador: um objeto só é liberado quando <b>nenhuma</b> referência consegue chegar a ele, então não existe referência para objeto liberado. O preço é CPU para o GC, memória de folga e pausas.</p>'],
  ['Pré-requisitos','<p>Saber criar classes e objetos, compilar com <code>javac</code> e rodar com <code>java</code>. Saber o que é um campo <code>static</code> e uma variável local.</p>'],
  ['O que este lab não ensina','<p>Eden, Survivor e promoção em detalhe, tuning fino de G1/ZGC, memória em container, heap dump e JFR: tudo isso está no lab avançado “JVM por dentro: memória e GC”. Também não cobre referências fracas (<code>WeakReference</code>) a fundo.</p>'],
  ['Propriedade a preservar','<p>A memória que sobra <b>depois</b> de cada GC deve ficar estável, sem OutOfMemoryError, com pausas compatíveis com o que o programa precisa.</p>'],
  ['O que o palco simplifica','<p>Raízes, lista, cache e listener aparecem como nós; na JVM são campos e variáveis. Toda coleta da velha é desenhada como “marca a partir das raízes e reaproveita o resto”; G1 e ZGC fazem boa parte desse trabalho em paralelo com o programa. Pausas usam fórmulas simples por coletor. As linhas de log simuladas seguem o formato real do JDK 21, mas os números são do palco.</p>'],
  ['Trilha de 30 minutos','<ol><li>Início e conceitos (8 min).</li><li>Contexto e Passos, rodando <code>-Xlog:gc</code> você mesmo (10 min).</li><li>Cenários (6 min).</li><li>Tutor (6 min).</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Coletores do HotSpot, pelo propósito',head:['Coletor','Como ativar','Para que existe'],rows:[
  ['Serial','-XX:+UseSerialGC','Uma thread de GC, pouca memória extra. Programas pequenos e máquinas com 1 CPU (a JVM o escolhe sozinha nesses casos).'],
  ['Parallel','-XX:+UseParallelGC','Várias threads, foco em throughput (mais trabalho por segundo). Bom para lote, onde pausas maiores não incomodam.'],
  ['G1','-XX:+UseG1GC','Padrão na maioria das máquinas de servidor desde o JDK 9. Divide o heap em regiões e busca uma meta de pausa (200 ms por padrão), equilibrando pausa e throughput.'],
  ['ZGC','-XX:+UseZGC','Baixa latência: faz quase tudo em paralelo com o programa e mira pausas abaixo de 1 ms. Gasta mais CPU e precisa de folga no heap.']],nota:'Conferido no OpenJDK 21: sem flag, a JVM imprimiu “Using G1”; com -XX:ActiveProcessorCount=1, “Using Serial”.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['p = null apaga o objeto','Apaga só aquela referência. O objeto vira lixo quando não sobra nenhuma.'],
  ['GC = não existe vazamento','O GC libera o que é inalcançável. Referência esquecida segura o objeto para sempre.'],
  ['System.gc() libera memória','É uma sugestão. Pode ser ignorada (-XX:+DisableExplicitGC) e nunca libera algo alcançável.'],
  ['Memória alta = vazamento','Olhe o valor depois do GC. Subindo sempre: vazamento. Estável e alto: heap pequeno ou programa que precisa daquilo.'],
  ['finalize() serve para liberar','Foi descontinuado para remoção (JEP 421). Para arquivos e conexões use try-with-resources; o GC cuida só de memória.']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Corrigir a referência (remover da lista, cache com limite, removeListener)','A memória depois do GC sobe sempre: há algo segurando objetos inúteis.','O piso está estável: não há o que corrigir no código.','Resolve a causa; exige achar quem segura (log de GC, heap dump) e mudar código.'],
   ['Aumentar o -Xmx','O piso é estável, mas o heap mal cabe o que o programa usa (muitas coletas da velha, OOM sem crescimento).','O piso sobe sempre: só adia o OOM e deixa as coletas maiores.','Rápido, sem mudar código; custa memória da máquina e pode alongar pausas de coletores sem trabalho concorrente.'],
   ['Trocar o coletor','O piso está estável, mas as pausas não cabem no que o programa precisa (ex.: resposta rápida).','O problema é vazamento ou heap pequeno: coletor nenhum libera objeto alcançável.','Menos pausa (ZGC) custa mais CPU e folga; mais throughput (Parallel) custa pausas maiores.'],
   ['Chamar System.gc()','Raramente: um teste ou ferramenta que quer medir memória num ponto controlado.','Para “consertar” memória em produção.','Pode virar uma pausa completa a cada chamada; pode ser ignorado; não libera nada alcançável.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Vazamento lento','<p>Um cache sem limite cresce alguns MB por hora. O programa roda bem por dias e cai com OutOfMemoryError num fim de semana. <b>Detecção:</b> no <code>-Xlog:gc</code>, o número depois da seta (memória após o GC) sobe ciclo após ciclo. <b>Recuperação:</b> reiniciar só compra tempo; corrija com limite/expiração no cache e confirme que o piso estabiliza.</p>'],
   ['GC o tempo todo','<p>Com o heap quase cheio de dados vivos, cada coleta libera pouco e logo é preciso outra. O programa passa mais tempo coletando do que trabalhando e as pausas crescem. <b>Detecção:</b> muitas linhas <code>Pause Full</code> ou coletas mistas seguidas. <b>Recuperação:</b> -Xmx maior se o uso é legítimo, ou corrigir o vazamento.</p>'],
   ['Pausas acima do aceitável','<p>Um coletor de uma thread num heap grande para o programa por dezenas ou centenas de ms. <b>Detecção:</b> a duração no fim de cada linha <code>Pause</code>. <b>Mitigação:</b> G1 (padrão) ou ZGC, sabendo que menos pausa custa CPU e memória.</p>'],
   ['Custo de memória e CPU','<p>O GC precisa de folga: um heap do tamanho exato dos dados vivos faz coletas sem parar. Coletores concorrentes usam threads de CPU enquanto o programa roda.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'O que você faria primeiro em cada situação?',itens:[
   ['O log mostra 120M->95M, depois 120M->101M, depois 120M->108M…','Corrigir a referência','O número depois da seta sobe: algo está segurando objetos. Mais heap só adia.'],
   ['O log mostra sempre 250M->230M(256M) e muitas Pause Full, sem crescer','Aumentar o -Xmx','O piso é estável: o programa realmente usa ~230 MB e o heap não deixa folga.'],
   ['Piso estável, heap folgado, mas pausas de 40 ms numa API que precisa responder rápido','Trocar o coletor','Não falta memória: falta pausa menor. Teste G1 ajustado ou ZGC e meça.'],
   ['Um colega quer pôr System.gc() depois de cada requisição','Não fazer','Cada chamada pode virar uma pausa completa e nada alcançável é liberado.']]}]}],

passosCfg:{},
passos:[
 {titulo:'Vida e morte de um objeto',passos:[
  {t:'new cria, a variável aponta',d:'O objeto nasce no heap; a variável local guarda a referência. Enquanto o método roda, a variável é uma raiz.',foco:['app','heap'],caminho:['app','heap'],code:'void atender(Requisicao r) {\n    Pedido p = new Pedido(r);   // objeto no heap, referência em p\n    responder(p);\n}                               // aqui p deixa de existir'},
  {t:'O método termina',d:'A variável p some da pilha. Se ninguém mais guardou o Pedido, não há caminho até ele: virou lixo. Nada acontece na hora; ele só ocupa espaço até a próxima coleta.',foco:['raiz','heap']},
  {t:'Marcar',d:'Quando o espaço jovem enche, o GC parte das raízes (locais, static, threads) e segue as referências, marcando cada objeto que alcança.',foco:['raiz','marca'],caminho:['raiz','marca','heap'],tipo:'mid'},
  {t:'Varrer (ou copiar)',d:'Tudo o que não foi marcado é reaproveitado de uma vez. Os coletores do HotSpot costumam copiar os poucos vivos para outra área em vez de varrer um por um, mas o efeito é o mesmo.',foco:['heap','varre'],caminho:['heap','varre']},
  {t:'Pausa',d:'Parte desse trabalho exige parar as threads do programa por um instante. Com poucos vivos, a pausa é curta.',foco:['pausa'],caminho:['marca','pausa']}]},
 {titulo:'Ver o GC trabalhando (JDK 21 real)',intro:'Rode no seu terminal. Os tempos variam de máquina para máquina.',passos:[
  {t:'Um programa que só cria lixo',d:'Cada volta cria um array de ~100 KB e o descarta. Com o argumento “vazar”, guarda todos numa lista static.',code:'import java.util.ArrayList;\nimport java.util.List;\n\npublic class Lixo {\n    static List<byte[]> guardados = new ArrayList<>();\n\n    public static void main(String[] args) {\n        boolean vazar = args.length > 0 && args[0].equals("vazar");\n        for (int i = 0; i < 2_000; i++) {\n            byte[] bloco = new byte[100_000];   // ~100 KB por volta\n            if (vazar) guardados.add(bloco);     // referência static: nunca vira lixo\n        }\n        System.out.println("fim, guardados = " + guardados.size());\n    }\n}'},
  {t:'Heap de 64 MB, sem vazar',d:'-Xmx64m limita o heap; -Xlog:gc imprime uma linha por coleta. Leia: <b>38M->1M(64M)</b> = antes, depois, tamanho atual do heap. O “depois” fica em 1M: tudo era lixo.',foco:['heap','varre'],code:'$ javac Lixo.java\n$ java -Xmx64m -Xlog:gc Lixo\n[0.005s][info][gc] Using G1\n[0.045s][info][gc] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 14M->1M(64M) 1.763ms\n[0.062s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 38M->1M(64M) 1.016ms\n[0.070s][info][gc] GC(2) Pause Young (Normal) (G1 Evacuation Pause) 38M->1M(64M) 0.821ms\n…\nfim, guardados = 0'},
  {t:'Agora vazando',d:'O mesmo heap, mas cada array fica preso na lista static. O “depois” acompanha o “antes”: nada é liberado. Surgem Pause Full e, por fim, OutOfMemoryError. Os 2.000 arrays somam ~200 MB; não cabem em 64 MB.',foco:['lista','oom'],cfg:{lista:true},code:'$ java -Xmx64m -Xlog:gc Lixo vazar\n[0.057s][info][gc] GC(0) Pause Young (Normal) (G1 Evacuation Pause) 14M->13M(64M) 6.998ms\n[0.063s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 20M->20M(64M) 3.940ms\n[0.071s][info][gc] GC(2) Pause Young (Normal) (G1 Evacuation Pause) 32M->32M(64M) 6.272ms\n…\n[0.096s][info][gc] GC(10) Pause Full (G1 Compaction Pause) 62M->61M(64M) 4.636ms\n…\nException in thread "main" java.lang.OutOfMemoryError: Java heap space',tipo:'fail'},
  {t:'Mais heap só adia',d:'Com -Xmx256m os ~200 MB cabem e o programa termina. Num servidor que roda para sempre, a lista continuaria crescendo: o OOM só demora mais.',code:'$ java -Xmx256m -Xlog:gc Lixo vazar\n…\nfim, guardados = 2000'},
  {t:'System.gc() é um pedido',d:'No G1, o pedido virou uma pausa completa (Pause Full). Com -XX:+DisableExplicitGC, a mesma chamada é ignorada: nenhuma linha de GC.',foco:['app','marca'],cfg:{lista:false,sysgc:true},code:'public class Pedido {\n    public static void main(String[] args) {\n        byte[] grande = new byte[20_000_000];\n        grande = null;          // agora ninguém aponta para o array\n        System.gc();            // só um pedido\n        System.out.println("pedi um GC");\n    }\n}\n\n$ java -Xlog:gc Pedido\n[0.005s][info][gc] Using G1\n[0.045s][info][gc] GC(0) Pause Full (System.gc()) 22M->1M(14M) 5.080ms\npedi um GC\n\n$ java -XX:+DisableExplicitGC -Xlog:gc Pedido\n[0.005s][info][gc] Using G1\npedi um GC'}]},
 {titulo:'Escolhendo o coletor',passos:[
  {t:'Qual está em uso?',d:'A primeira linha do -Xlog:gc diz. Sem flag, numa máquina de servidor, é G1. Com 1 CPU, a JVM escolhe Serial.',code:'$ java -Xlog:gc -version\n[0.005s][info][gc] Using G1\n…\n$ java -XX:ActiveProcessorCount=1 -Xlog:gc -version\n[0.004s][info][gc] Using Serial',cfg:{sysgc:false}},
  {t:'Serial: uma thread, pausas maiores',d:'Simples e econômico, mas para tudo e trabalha sozinho. Em heap grande, as pausas crescem.',cfg:{col:0,xmx:512,alloc:200},foco:['pausa'],code:'$ java -XX:+UseSerialGC -Xmx512m -Xlog:gc -cp out Loja'},
  {t:'G1: o padrão equilibrado',d:'Várias threads, heap em regiões, meta de pausa. Na maioria dos programas, não troque sem medir.',cfg:{col:2,xmx:512,alloc:200},foco:['pausa'],code:'$ java -XX:+UseG1GC -Xmx512m -Xlog:gc -cp out Loja'},
  {t:'ZGC: pausas mínimas, mais CPU',d:'Faz marcação e compactação enquanto o programa roda. Bom quando cada milissegundo de pausa importa e há CPU e memória de folga. Se o programa aloca mais rápido do que ele coleta, as threads esperam (Allocation Stall).',cfg:{col:3,xmx:512,alloc:200},foco:['pausa','marca'],code:'$ java -XX:+UseZGC -Xmx512m -Xlog:gc -cp out Loja'}]}],

cenarios:[
 Q('A Loja cria 40 MB/s de objetos e o heap tem 128 MB. Ninguém chama free. O que acontece com a memória?',['Enche em ~3 s e dá OutOfMemoryError','Cada coleta jovem reaproveita quase tudo; a memória depois do GC fica estável','Só é liberada quando o programa termina'],1,'Os Pedidos viram lixo quando atender() termina. O GC reaproveita esse espaço a cada coleta.',{titulo:'Programa saudável',situacao:'Sem vazamentos, G1, -Xmx128m.',skill:'alcance',setup:{},rotulo:'saudável',ate:P=>(P.c.young||0)>=6,tempo:9,resultado:P=>`${P.c.young||0} coletas jovens, memória depois do GC em ${mb(P.s.piso)}, pausa máxima ${ms(P.s.pmax)}, ${P.c.oom||0} OOM.`,erros:['Achar que sem free a memória só cresce.','Confundir “heap usado antes do GC” com memória presa.']}),
 Q('Cada Pedido agora também vai para uma <code>static List</code>. O GC libera esses Pedidos?',['Sim, porque já foram respondidos','Não: a lista static é alcançável a partir de uma raiz, então os Pedidos também são','Sim, mas só no ZGC'],1,'O GC segue referências, não intenções. Campo static é raiz.',{titulo:'Lista static que só cresce',situacao:'HISTORICO.add(p) a cada requisição.',skill:'vazamento',setup:{lista:true},rotulo:'lista static',ate:P=>(P.c.oom||0)>=1,tempo:16,resultado:P=>`Memória depois do GC chegou a ${mb(P.s.piso)} de ${P.cfg.xmx}; ${P.c.old||0} coletas da velha e ${P.c.oom||0} OutOfMemoryError.`,erros:['Achar que objeto “velho” ou “já usado” é lixo.','Culpar o GC por não liberar.']}),
 Q('Com o vazamento da lista, alguém põe <code>System.gc()</code> a cada segundo. E agora?',['Resolve: a memória volta a cair','Não resolve: são pausas extras e o OOM chega igual','Piora porque o System.gc() aloca memória'],1,'System.gc() é um pedido de coleta; a coleta não libera nada alcançável.',{titulo:'System.gc() para “resolver”',situacao:'Lista static + System.gc() a cada segundo, G1.',skill:'sysgc',setup:{lista:true,sysgc:true},rotulo:'System.gc()',ate:P=>(P.c.oom||0)>=1,tempo:16,resultado:P=>`${P.c.sysgc||0} pedidos de GC, pausa máxima ${ms(P.s.pmax)}, ${P.c.oom||0} OutOfMemoryError.`,erros:['Tratar System.gc() como “liberar memória agora”.','Esquecer que no G1 cada chamada pode virar uma Pause Full.']}),
 Q('Uma tela fechada continua registrada como listener e o cache de cotações não tem limite. O que o contador “Depois do GC” mostra?',['Estável, porque o cache é útil','Subindo, porque os dois seguram objetos que ninguém mais usa','Caindo, porque o listener libera a tela'],1,'Listener esquecido e cache sem limite são as outras duas formas clássicas de vazamento.',{titulo:'Listener e cache',situacao:'cache sem limite + listener esquecido.',skill:'vazamento',setup:{cache:2,listener:true},rotulo:'listener + cache',ate:P=>(P.c.old||0)>=2||(P.c.oom||0)>=1,tempo:14,resultado:P=>`Presos: cache ${mb(P.s.vz.cache)}, listener ${mb(P.s.vz.listener)}. Memória depois do GC: ${mb(P.s.piso)}.`,erros:['Achar que só “lista static” vaza.','Remover o cache inteiro quando bastava um limite.']}),
 Q('Sem vazamento, o programa usa 110 MB de dados e o -Xmx é 128 MB. É vazamento?',['Sim: o heap vive cheio','Não: o piso é estável; o heap é que não deixa folga, por isso coleta a velha o tempo todo','Não: e o programa não sente nada'],1,'Vazamento é piso subindo. Piso estável e alto pede -Xmx maior.',{titulo:'Heap pequeno demais',situacao:'dados 100 MB + cache 10 MB, -Xmx128m.',skill:'xlog',setup:{dados:100,xmx:128},rotulo:'heap apertado',ate:P=>(P.c.old||0)>=4,tempo:10,resultado:P=>`${P.c.old||0} coletas da velha, memória depois do GC em ${mb(P.s.piso)} (estável), ${P.c.oom||0} OOM.`,erros:['Caçar vazamento quando o piso não sobe.','Olhar só a memória antes do GC.']}),
 Q('Heap de 512 MB, 200 MB/s, coletor Serial. As pausas ficam até 10 ms?',['Sim, heap grande sempre ajuda','Não: o Serial trabalha com uma thread e para tudo; as pausas passam de 10 ms','Não há pausa no Serial'],1,'Pausa depende do coletor e do que precisa ser copiado. Troque para G1 ou ZGC e compare.',{titulo:'Serial com heap grande',situacao:'-XX:+UseSerialGC -Xmx512m.',skill:'coletores',setup:{col:0,xmx:512,alloc:200},rotulo:'Serial',ate:P=>(P.c.young||0)>=6,tempo:9,resultado:P=>`Pausa máxima ${ms(P.s.pmax)} com ${COL[P.cfg.col]} em ${P.c.young||0} coletas.`,erros:['Achar que heap maior reduz pausa.','Trocar de coletor para “consertar” vazamento.']})],

skills:[
 {id:'alcance',nome:'O que é lixo (alcançável ou não)',curto:'Lixo',
  main:Q('A Loja guarda cada Pedido numa List static. Quando atender() termina, o Pedido é lixo?',['Sim: a variável local p sumiu','Não: há um caminho da raiz (campo static) até ele','Depende do tamanho do Pedido'],1,'Basta um caminho a partir de uma raiz para o objeto continuar vivo.',{setup:{lista:true},rotulo:'lista static',ate:P=>(P.c.young||0)>=4,tempo:7,resultado:P=>`Memória depois do GC: ${mb(P.s.piso)} e subindo; a lista segura ${mb(P.s.vz.lista)}.`}),
  nar:Q('Qual destes é uma raiz do GC?',['Um campo static de uma classe carregada','Um objeto grande no heap','Um objeto criado há muito tempo'],0,'Raízes: locais dos métodos em execução, campos static, threads vivas.'),
  devil:Q('Se A aponta para B e B aponta para A, e nenhuma variável chega a eles, o GC do Java não consegue liberar. Certo?',['Certo: um segura o outro','Errado: o GC parte das raízes; se nenhuma chega ao par, os dois são lixo','Só libera se você anular os dois campos à mão'],1,'Contagem de referências sofre com ciclos; marcar a partir das raízes não.'),
  explica:'Lixo é todo objeto que <b>não pode ser alcançado</b> seguindo referências a partir das raízes: variáveis locais dos métodos que estão rodando, campos <code>static</code> e threads vivas. A variável local <code>p</code> some quando o método termina, mas se o Pedido também foi colocado numa lista static, existe outro caminho até ele: continua vivo.',
  reteste:Q('<code>Pedido p = new Pedido(); Pedido q = p; p = null;</code> O Pedido virou lixo?',['Sim, p é null','Não, q ainda aponta para ele','Sim, mas só na próxima Pause Full'],1,'p = null apaga uma referência; q ainda alcança o objeto.'),
  tarefa:{texto:'O programa guarda todo Pedido numa List static. Mantendo <b>-Xmx até 128 MB</b> e <b>pelo menos 40 MB/s</b>, faça <b>10 coletas seguidas</b> sem OutOfMemoryError e com a memória depois do GC <b>estável</b> (variação até 2 MB).',
   setup:{lista:true},restricao:c=>c.xmx<=128&&c.alloc>=40,
   check:P=>{const e=P.s.ev.slice(-10);return e.length>=10&&e.every(x=>x.t==='y')&&Math.max(...e.map(x=>x.piso))-Math.min(...e.map(x=>x.piso))<=2},
   dica:'Pergunte-se: por que caminho o GC chega até cada Pedido antigo? Corte esse caminho.',ok:'Sem a referência static, cada Pedido fica inalcançável quando atender() termina, e a coleta jovem o reaproveita. O piso parou de subir.'}},
 {id:'vazamento',nome:'Vazamento de memória com GC',curto:'Vazamento',
  main:Q('Cache sem limite e listener esquecido. A memória depois de cada GC…',['fica estável, o GC dá conta','sobe a cada ciclo até OutOfMemoryError','cai, porque o cache expira sozinho'],1,'Os dois seguram objetos alcançáveis que ninguém usará.',{setup:{cache:2,listener:true},rotulo:'cache + listener',ate:P=>(P.c.old||0)>=2||(P.c.oom||0)>=1,tempo:12,resultado:P=>`Presos: ${mb(vazado(P.s))}. Depois do GC: ${mb(P.s.piso)}; ${P.c.oom||0} OOM.`}),
  nar:Q('Qual sinal no -Xlog:gc indica vazamento?',['A memória antes da seta é alta','A memória depois da seta sobe ciclo após ciclo','A pausa tem mais de 1 ms'],1,'O “depois” é o que continua vivo; se só sobe, algo segura objetos.'),
  devil:Q('Dobrar o -Xmx resolve o vazamento, certo?',['Certo','Errado: só adia o OOM e deixa as coletas mais longas','Certo, desde que o coletor seja ZGC'],1,'A referência continua lá; o heap só demora mais para encher.'),
  explica:'Em Java, vazamento é <b>referência esquecida</b>: o objeto não serve mais, mas algo alcançável ainda aponta para ele. Clássicos: coleção static que só cresce, cache sem limite nem expiração, listener/callback registrado e nunca removido. Conserto: tirar a referência (remover da coleção, limitar o cache, chamar <code>removeListener</code>).',
  reteste:Q('Uma tela é fechada mas continua em <code>eventos.addListener(tela)</code>. O GC libera a tela?',['Sim, ela foi fechada','Não, o objeto de eventos ainda aponta para ela','Sim, porque listener é referência fraca por padrão'],1,'Fechar na interface não remove a referência.'),
  tarefa:{texto:'Cache sem limite e listener esquecido. <b>Mantendo um cache</b> e -Xmx até 128 MB, faça <b>12 coletas seguidas</b> sem OOM e com a memória depois do GC <b>estável</b> (variação até 2 MB).',
   setup:{cache:2,listener:true},restricao:c=>c.cache!==0&&c.xmx<=128,
   check:P=>{const e=P.s.ev.slice(-12);return e.length>=12&&e.every(x=>x.t==='y')&&Math.max(...e.map(x=>x.piso))-Math.min(...e.map(x=>x.piso))<=2},
   dica:'São dois vazamentos diferentes. Um cache pode ficar, desde que não cresça para sempre.',ok:'Cache com limite segura um volume fixo; o listener removido solta a tela. O piso ficou estável: nada inútil continua alcançável.'}},
 {id:'sysgc',nome:'System.gc() é só um pedido',curto:'System.gc()',
  main:Q('Lista static vazando e System.gc() a cada segundo. O OOM é evitado?',['Sim, o GC roda mais vezes','Não: o pedido não libera nada alcançável e ainda acrescenta pausas','Sim, se a chamada for feita antes de cada new'],1,'Coletar mais vezes não muda o que está vivo.',{setup:{lista:true,sysgc:true},rotulo:'System.gc()',ate:P=>(P.c.oom||0)>=1,tempo:15,resultado:P=>`${P.c.sysgc||0} pedidos, pausa máxima ${ms(P.s.pmax)}, ${P.c.oom||0} OOM.`}),
  nar:Q('O que a documentação diz sobre System.gc()?',['Que libera toda a memória livre na hora','Que sugere à JVM fazer um esforço de coleta, sem garantia','Que roda uma coleta jovem em outra thread'],1,'É uma sugestão; a JVM pode até ignorar (-XX:+DisableExplicitGC).'),
  devil:Q('Então System.gc() nunca faz nada. Certo?',['Certo','Errado: no G1 padrão ele costuma disparar uma Pause Full, que custa uma pausa completa','Certo, a partir do JDK 9'],1,'Ele faz algo, e geralmente é caro; só não resolve vazamento.'),
  explica:'<code>System.gc()</code> <b>pede</b> uma coleta. A JVM decide: no G1 o pedido vira uma Pause Full; com <code>-XX:+DisableExplicitGC</code> é ignorado; no ZGC vira um ciclo concorrente. Em nenhum caso libera objetos alcançáveis. O GC já coleta quando precisa; chamar à mão costuma só acrescentar pausas.',
  reteste:Q('Com <code>-XX:+DisableExplicitGC</code>, o que acontece quando o código chama System.gc()?',['Lança exceção','A chamada é ignorada','Roda uma coleta concorrente'],1,'Conferido no JDK 21: nenhuma linha de GC aparece.'),
  tarefa:{texto:'Com <b>G1</b> e -Xmx até 128 MB, faça as <b>12 últimas pausas ficarem até 10 ms</b> com <b>10 coletas jovens seguidas</b>, memória depois do GC <b>estável</b> (até 2 MB) e nenhum OOM.',
   setup:{lista:true,sysgc:true},restricao:c=>c.col===2&&c.xmx<=128,
   check:P=>{const w=P.w.gc||[],e=P.s.ev.slice(-10);return w.length>=12&&w.every(x=>x==='ok')&&e.length>=10&&e.every(x=>x.t==='y')&&Math.max(...e.map(x=>x.piso))-Math.min(...e.map(x=>x.piso))<=2},
   dica:'Há dois problemas: um que gera pausas que ninguém precisava e outro que faz a memória crescer.',ok:'Sem pedidos manuais, só restam as coletas jovens curtas; sem a lista static, nada cresce. O GC coleta sozinho quando precisa.'}},
 {id:'coletores',nome:'Pausas e por que existem vários coletores',curto:'Coletores',
  main:Q('Heap de 512 MB, 200 MB/s, Serial. As pausas ficam azuis (até 10 ms)?',['Sim','Não: uma thread copiando sozinha, com o programa parado','Sim, porque o Serial não pausa o programa'],1,'Pausa cresce com o trabalho feito enquanto o programa está parado.',{setup:{col:0,xmx:512,alloc:200},rotulo:'Serial',ate:P=>(P.c.young||0)>=5,tempo:8,resultado:P=>`Pausa máxima ${ms(P.s.pmax)}.`}),
  nar:Q('Qual é o coletor padrão na maioria das máquinas de servidor desde o JDK 9?',['Serial','G1','ZGC'],1,'G1 (JEP 248). Em máquinas muito pequenas a JVM ainda escolhe Serial.'),
  devil:Q('ZGC tem as menores pausas, então é sempre a melhor escolha. Certo?',['Certo','Errado: gasta mais CPU e precisa de folga; para lote, Parallel pode render mais','Certo, desde que o heap seja pequeno'],1,'Cada coletor existe para um objetivo diferente.'),
  explica:'Existem vários coletores porque não dá para ter tudo ao mesmo tempo: pausa mínima, máximo trabalho por segundo e pouca memória. <b>Serial</b>: simples, uma thread. <b>Parallel</b>: throughput. <b>G1</b>: padrão equilibrado, meta de pausa. <b>ZGC</b>: pausas mínimas com trabalho concorrente, mais CPU e folga.',
  reteste:Q('Um job noturno de lote quer terminar o mais rápido possível e ninguém espera resposta durante ele. Qual coletor faz mais sentido testar?',['ZGC','Parallel','Tanto faz: o coletor não afeta jobs de lote'],1,'Sem exigência de pausa, o foco é throughput.'),
  tarefa:{texto:'Mantendo <b>-Xmx de 512 MB ou mais</b> e <b>200 MB/s</b>, sem System.gc(), deixe as <b>12 últimas pausas até 10 ms</b>.',
   setup:{col:0,xmx:512,alloc:200},restricao:c=>c.xmx>=512&&c.alloc>=200&&!c.sysgc,
   check:P=>{const w=P.w.gc||[];return w.length>=12&&w.every(x=>x==='ok')&&!P.s.ev.slice(-12).some(x=>x.t==='oom')},
   dica:'A memória não é o problema aqui. O que muda o jeito de fazer o trabalho enquanto o programa está parado?',ok:'G1 ou ZGC dividem o trabalho entre threads (e o ZGC faz quase tudo com o programa rodando). Pausa é escolha de coletor.'}},
 {id:'xlog',nome:'Ler -Xlog:gc e dimensionar -Xmx',curto:'-Xlog e -Xmx',
  main:Q('O log mostra sempre <code>…->110M(128M)</code>, com várias coletas da velha seguidas. O que isso indica?',['Vazamento','Heap pequeno para o que o programa usa','Coletor quebrado'],1,'O “depois” é estável e alto: não cresce, mas quase não sobra folga.',{setup:{dados:100,xmx:128},rotulo:'heap apertado',ate:P=>(P.c.old||0)>=3,tempo:8,resultado:P=>`${P.c.old||0} coletas da velha, depois do GC ${mb(P.s.piso)} estável.`}),
  nar:Q('Em <code>Pause Young … 38M->1M(64M) 1.016ms</code>, o que é 1M?',['O tamanho do heap','A memória ocupada depois da coleta','A memória liberada'],1,'Antes → depois (tamanho atual do heap) duração.'),
  devil:Q('Então é só pôr -Xmx bem grande em todo programa. Certo?',['Certo','Errado: a memória é da máquina, e um heap enorme esconde vazamento e pode alongar coletas','Certo, o GC fica mais rápido com heap maior'],1,'Dimensione pelo que o programa usa depois do GC, com folga.'),
  explica:'Cada linha de <code>-Xlog:gc</code>: <code>GC(n) tipo antes->depois(heap) duração</code>. O número <b>depois da seta</b> é o que continua vivo. Subindo sempre: vazamento. Estável mas perto do total: <code>-Xmx</code> pequeno; dê folga (o espaço jovem precisa caber ao lado dos dados vivos).',
  reteste:Q('Qual flag limita o tamanho máximo do heap?',['-Xlog:gc','-Xmx','-Xss'],1,'-Xmx64m = no máximo 64 MB de heap.'),
  tarefa:{texto:'O programa usa <b>pelo menos 100 MB</b> de dados de verdade e cai com OutOfMemoryError. Sem diminuir os dados, faça <b>10 coletas seguidas</b> só jovens: sem OOM e <b>sem coleta da velha</b>.',
   setup:{dados:100,xmx:96},restricao:c=>c.dados>=100,
   check:P=>{const e=P.s.ev.slice(-10);return e.length>=10&&e.every(x=>x.t==='y')},
   dica:'Leia o número depois da seta: o que é vivo precisa caber, e ainda sobrar espaço para os objetos novos.',ok:'O heap agora comporta os dados vivos e ainda deixa o espaço jovem livre: as coletas voltam a ser só as baratas.'}}],

diagnostico:[
 Q('Quando um objeto Java vira lixo?',['Quando o método que o criou termina','Quando nenhuma referência a partir das raízes chega até ele','Quando passa 1 minuto sem uso','Não sei'],1,'',{skill:'alcance'}),
 Q('Java tem GC. Ainda pode haver vazamento de memória?',['Não','Sim, se algo alcançável segura objetos inúteis','Só com threads','Não sei'],1,'',{skill:'vazamento'}),
 Q('O que System.gc() garante?',['Que a memória livre aumenta','Nada: é um pedido que a JVM pode atender ou ignorar','Que não haverá OOM','Não sei'],1,'',{skill:'sysgc'}),
 Q('Por que existe mais de um coletor?',['Por compatibilidade apenas','Porque pausa, throughput e memória competem entre si','Porque o padrão é lento','Não sei'],1,'',{skill:'coletores'}),
 Q('Em 38M->1M(64M), qual número mostra o que sobreviveu?',['38M','1M','64M','Não sei'],1,'',{skill:'xlog'})],

final:{pergunta:Q('Palco: lista static, cache sem limite, System.gc() a cada segundo, Serial, -Xmx96m, 60 MB de dados. Por onde começar?',['Trocar para ZGC','Tirar as referências que vazam e o System.gc(); depois dimensionar o heap e escolher o coletor pela pausa','Aumentar o -Xmx para 1 GB e pronto'],1,'Causa primeiro (vazamento), depois tamanho, depois pausa.',{setup:{dados:60,xmx:96,lista:true,cache:2,sysgc:true,col:0,alloc:150},rotulo:'pane',tempo:4}),
 tarefa:{texto:'Mantendo <b>150 MB/s</b>, <b>60 MB de dados</b> e <b>algum cache</b>: <b>12 coletas seguidas só jovens</b>, memória depois do GC <b>estável</b> (até 2 MB) e as <b>12 últimas pausas até 10 ms</b>.',
  setup:{dados:60,xmx:96,lista:true,cache:2,sysgc:true,col:0,alloc:150},restricao:c=>c.alloc>=150&&c.dados>=60&&c.cache!==0,
  check:P=>{const e=P.s.ev.slice(-12),w=P.w.gc||[];return e.length>=12&&e.every(x=>x.t==='y')&&Math.max(...e.map(x=>x.piso))-Math.min(...e.map(x=>x.piso))<=2&&w.length>=12&&w.every(x=>x==='ok')},
  dica:'Quatro perguntas, nesta ordem: o que segura objetos inúteis? Quem está pedindo coletas? O que é vivo cabe com folga? As pausas cabem no limite?',ok:'Referências esquecidas removidas, nenhum pedido manual, heap com folga para os dados vivos e um coletor com pausas curtas. O GC faz o resto sozinho.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (fictícios)',blocos:[{tipo:'revelar',intro:'Pense antes de abrir.',itens:[
  {q:'Case 1 · A agenda que cai toda segunda',partes:[['Cenário.','Um serviço de agendamento roda a semana toda e cai com OutOfMemoryError na segunda de manhã. Reiniciar resolve por mais uma semana.'],['Diagnóstico.','No -Xlog:gc, o número depois da seta sobe alguns MB por hora. Um <code>static Map</code> guarda cada agendamento consultado “para acelerar”.'],['Solução.','Cache com limite de tamanho (ou expiração). Depois do deploy, o piso estabiliza.','mid']]},
  {q:'Case 2 · O relatório que “precisa” de System.gc()',partes:[['Cenário.','Um gerador de relatórios chama System.gc() após cada página “para não estourar”. Ficou lento.'],['Diagnóstico.','Cada chamada vira Pause Full no G1. O log mostra centenas delas. O piso já era estável.'],['Solução.','Remover as chamadas. O GC coleta sozinho quando o espaço jovem enche, com pausas curtas.','mid']]},
  {q:'Case 3 · Telas fantasmas',partes:[['Cenário.','Um app de desktop fica mais pesado a cada janela aberta e fechada.'],['Diagnóstico.','As janelas se registram num barramento de eventos e nunca se removem. Cada janela fechada segue alcançável, com tudo o que referencia.'],['Solução.','Chamar removeListener ao fechar (ou registrar com ciclo de vida). O piso volta ao normal.','mid']]}]}]},
 {tipo:'grupo',titulo:'Percursos',blocos:[{tipo:'percurso',itens:[
  {nome:'Lendo uma linha de -Xlog:gc',passos:[
   {fase:'Linha',d:'[0.062s][info][gc] GC(1) Pause Young (Normal) (G1 Evacuation Pause) 38M->1M(64M) 1.016ms'},
   {fase:'[0.062s]',d:'Tempo desde que a JVM subiu.'},
   {fase:'GC(1)',d:'Número da coleta.'},
   {fase:'Pause Young',d:'Coleta do espaço jovem, com pausa. “Pause Full” é coleta do heap inteiro.'},
   {fase:'38M->1M(64M)',d:'Ocupado antes → ocupado depois (tamanho atual do heap).'},
   {fase:'1.016ms',d:'Duração da pausa.'}],fim:'O número depois da seta é o que importa para vazamento.'},
  {nome:'Investigando “a memória só sobe”',passos:[
   {fase:'1',d:'Rode com -Xlog:gc e observe o número depois da seta por um tempo.'},
   {fase:'2',d:'Subindo sempre: procure coleções static, caches e listeners.',gate:true},
   {fase:'3',d:'Estável e alto: aumente -Xmx com folga e meça de novo.'}],risco:'Aumentar o heap antes de olhar o piso esconde vazamento.'}]}]},
 {tipo:'grupo',titulo:'Erros comuns',blocos:[{tipo:'acordeao',itens:[
  ['Pôr p = null em todo lugar','Variável local já some quando o método termina. Anular só ajuda em referências de vida longa (campos, coleções).'],
  ['Chamar System.gc()','Pedido caro e inútil para vazamento.'],
  ['Cache como Map static sem limite','Use limite de tamanho ou expiração.'],
  ['Esquecer removeListener','Quem registra precisa desregistrar.'],
  ['Achar que GC fecha arquivos','GC cuida de memória. Arquivos, sockets e conexões: try-with-resources.']]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentos','Objeto e referência · Raízes · Lixo = inalcançável'],['Mecanismo','Marcar e varrer (copiar) · Pausas · Gerações em uma frase'],['Prática','Vazamento com GC · System.gc() · -Xlog:gc · -Xmx · Escolha de coletor']]},
 {tipo:'lista',titulo:'Próximos labs',itens:['JVM por dentro: memória e GC (Eden, Survivor, G1 × ZGC em detalhe, heap dump, container)','Threads e virtual threads','Interpretação e JIT']},
 {tipo:'lista',titulo:'Referências (consultadas em dez/2026)',itens:['<a href="https://docs.oracle.com/en/java/javase/21/gctuning/">Oracle · HotSpot GC Tuning Guide (JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/System.html#gc()">System.gc() (javadoc JDK 21)</a>','<a href="https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html">Comando java: -Xmx, -Xlog, -XX:+DisableExplicitGC</a>','<a href="https://openjdk.org/jeps/248">JEP 248 · G1 como coletor padrão (JDK 9)</a>','<a href="https://openjdk.org/jeps/271">JEP 271 · Unified GC Logging</a>','<a href="https://openjdk.org/jeps/377">JEP 377 · ZGC pronto para produção (JDK 15)</a>','<a href="https://openjdk.org/jeps/421">JEP 421 · finalize descontinuado para remoção</a>']}]
};
})();
