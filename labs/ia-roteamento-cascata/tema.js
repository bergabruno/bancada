/* Tema: Roteamento e cascata de modelos. Simulação didática e determinística: modelos P/M/G, custos em créditos ilustrativos e latências ilustrativas; não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const pct=v=>Math.round(v*100);
const f1=v=>v.toFixed(1).replace('.',',');
const f2=v=>v.toFixed(2).replace('.',',');
const fr=x=>x-Math.floor(x);

/* ---------- parâmetros ilustrativos ---------- */
const TIER=[{id:'p',nome:'P',c:1,l:.4},{id:'m',nome:'M',c:4,l:1.2},{id:'g',nome:'G',c:15,l:3}];
const CLS=['simples','média','difícil'];
const ROT=[{n:'regras',c:0,l:0},{n:'classificador',c:0,l:.05},{n:'LLM pequeno',c:.3,l:.3}];
const SIG=[{n:'autoconfiança',c:0,l:0},{n:'validador',c:.2,l:.2},{n:'validador + confiança',c:.2,l:.2}];
const MODO=['Tudo no G','Tudo no P','Roteador','Cascata','Híbrido'];
const FORA=['nenhum','P fora','M fora','G fora'];
const TIMEOUT=2,JAN=40,MEDIAS=.3;

/* atributos determinísticos do pedido i (sequência de baixa discrepância: sem sorteio) */
function attrs(c,i){const u1=fr(i*.6180339887+.11),u2=fr(i*.4142135623+.37),u3=fr(i*.7320508075+.53),u4=fr(i*.2360679775+.71);
 const pD=c.dificeis/100;let cls=u1<pD?2:u1<pD+MEDIAS?1:0;
 const novo=!!c.deriva&&u4<.3;if(novo)cls=2;
 return {cls,novo,disf:!novo&&cls>0&&u2<.3,over:cls===0&&u3<.25}}
/* o que o roteador acha que o pedido é */
function estima(c,a){if(c.rot===0)return (a.disf||a.novo)?0:a.cls;
 if(c.rot===1)return a.novo&&!c.recal?0:a.cls;
 return a.over?1:a.cls}
/* sinais de confiança por degrau: corretos tendem a ter confiança alta, mas errados também podem (falso confiante) */
function sinais(i,t,certo){const h=fr(i*.5772156649+t*.318+.2),h2=fr(i*.1415926535+t*.271+.4);
 return {conf:certo?.6+.4*h:.3+.65*h,passaVal:certo||h2<.15}}
function aceita(c,s){if(c.sinal===0)return s.conf>=c.limiar/100;if(c.sinal===1)return s.passaVal;return s.passaVal&&s.conf>=c.limiar/100}

/* disjuntor por degrau: abre após 2 falhas seguidas; meia-abertura a cada 8 pedidos pulados */
function tenta(P,t){const c=P.cfg,b=P.s.brk[t],fora=c.fora===t+1;
 if(c.disjuntor&&b.open){b.skip++;if(b.skip%8!==0)return 'pulou'}
 if(fora){b.fails++;if(c.disjuntor&&b.fails>=2)b.open=true;return 'falhou'}
 b.fails=0;b.open=false;b.skip=0;return 'ok'}
const ordemFallback=t=>t===0?[1,2]:t===1?[2,0]:[1,0];

/* resolve um pedido inteiro (determinístico) e devolve os passos para animar */
function resolve(P,i){const c=P.cfg,a=attrs(c,i),steps=[['pedidos','roteador','ok']];
 const r={i,cls:a.cls,novo:a.novo,disf:a.disf,custo:0,lat:0,esc:0,fb:0,to:0,certo:false,servido:false,falsoConf:false,degr:false,rota:null,fim:null,trilha:[]};
 const casc=c.modo===3||c.modo===4;let t0;
 if(c.modo===0)t0=2;else if(c.modo===1||c.modo===3)t0=0;else{t0=estima(c,a);r.custo+=ROT[c.rot].c;r.lat+=ROT[c.rot].l}
 r.rota=t0;const usados=[];let from='roteador',alvo=t0;
 while(true){
  /* chama o degrau alvo; se indisponível, fallback (se ligado) */
  let fila=[alvo].concat(ordemFallback(alvo)).filter((t,k,arr)=>arr.indexOf(t)===k&&!usados.includes(t)),got=-1;
  for(let k=0;k<fila.length;k++){const t=fila[k];if(k>0){if(!c.fallback)break;r.fb++}
   const st=tenta(P,t);
   if(st==='ok'){steps.push([from,TIER[t].id,from==='sinal'?'mid':'ok']);r.custo+=TIER[t].c;r.lat+=TIER[t].l;got=t;break}
   if(st==='falhou'){steps.push([from,TIER[t].id,'ok']);steps.push([TIER[t].id,from,'fail']);r.lat+=TIMEOUT;r.to++;r.trilha.push(TIER[t].nome+' indisponível (timeout)')}
   else r.trilha.push(TIER[t].nome+' pulado (disjuntor aberto)');
   if(!c.fallback)break}
  if(got<0){if(usados.length){r.degr=true;break}r.trilha.push('sem resposta');return {r,steps}}
  usados.push(got);const certo=got>=a.cls;r.fim=got;r.certo=certo;
  steps.push([TIER[got].id,'sinal',certo?'ok':'fail']);r.trilha.push(TIER[got].nome+(certo?' acertou':' errou'));
  if(!casc||got===2)break;
  const s=sinais(i,got,certo);r.custo+=SIG[c.sinal].c;r.lat+=SIG[c.sinal].l;r.ultConf=s.conf;
  const ok=aceita(c,s);
  if(ok){if(!certo)r.falsoConf=true;r.trilha.push('sinal aceitou'+(c.sinal!==1?' (confiança '+f2(s.conf)+')':''));break}
  r.trilha.push('sinal escalou'+(c.sinal!==1?' (confiança '+f2(s.conf)+')':''));r.esc++;from='sinal';alvo=got+1;
  if(usados.includes(alvo)||alvo>2){r.degr=true;break}}
 r.servido=true;steps.push(['sinal','resposta',r.certo?'ok':'fail']);
 if(i%4===0)steps.push(['sinal','eval','ok']);
 return {r,steps}}

function pedido(P){const s=P.s;s.n++;const {r,steps}=resolve(P,s.n);
 const fim=()=>{s.ult=r;s.hist.push(r);if(s.hist.length>200)s.hist.shift();
  const k=r.servido?r.fim:-1;const lin=s.mat[r.cls];lin[c3(P.cfg,r)]++;
  P.count('ped');if(!r.certo)P.count('falhas');if(r.esc)P.count('esc',r.esc);
  P.win('ped',!r.certo?'fail':(r.esc||r.fb)?'mid':'ok');
  P.log('pedido',{i:r.i,cls:r.cls,rota:r.rota,fim:k,certo:r.certo,esc:r.esc,fb:r.fb,custo:+r.custo.toFixed(2),lat:+r.lat.toFixed(2),falsoConf:r.falsoConf})};
 const go=k=>{if(k>=steps.length){fim();return}const [a,b,t]=steps[k];P.send(a,b,t,()=>go(k+1))};go(0)}
/* coluna da matriz: degrau escolhido pelo roteador (roteador/híbrido) ou degrau final (demais) */
const c3=(c,r)=>!r.servido?3:(c.modo===2||c.modo===4)?r.rota:r.fim;

const ult=(P,n)=>(P.s.hist||[]).slice(-(n||JAN));
const media=(h,f)=>h.length?h.reduce((a,r)=>a+f(r),0)/h.length:0;
const acerto=h=>media(h,r=>r.certo?1:0);
const custoM=h=>media(h,r=>r.custo);
const latM=h=>media(h,r=>r.lat);
const cheio=(P,n)=>ult(P,n).length>=(n||JAN);
const semResp=h=>h.filter(r=>!r.servido).length;
const falsos=h=>h.filter(r=>r.servido&&!r.certo).length;

const palco={
 nodes:[
  {id:'pedidos',label:'Pedidos',x:.1,y:.5},{id:'roteador',label:'Roteador',x:.36,y:.5},
  {id:'p',label:'Modelo P',x:.62,y:.16},{id:'m',label:'Modelo M',x:.62,y:.5},{id:'g',label:'Modelo G',x:.62,y:.84},
  {id:'resposta',label:'Resposta',x:.88,y:.16},{id:'sinal',label:'Sinal',x:.88,y:.5},{id:'eval',label:'Eval',x:.88,y:.84}],
 edges:[{from:'pedidos',to:'roteador'},{from:'roteador',to:'p'},{from:'roteador',to:'m'},{from:'roteador',to:'g'},
  {from:'p',to:'sinal'},{from:'m',to:'sinal'},{from:'g',to:'sinal'},{from:'sinal',to:'resposta'},{from:'sinal',to:'eval',dash:true}],
 defaults:{modo:2,rot:1,sinal:1,limiar:70,dificeis:20,deriva:false,recal:false,fora:0,fallback:true,disjuntor:true},
 controls:[
  {type:'range',key:'modo',label:'Estratégia',min:0,max:4,fmt:v=>MODO[v]},
  {type:'range',key:'rot',label:'Roteador',min:0,max:2,fmt:v=>ROT[v].n},
  {type:'range',key:'sinal',label:'Sinal da cascata',min:0,max:2,fmt:v=>SIG[v].n},
  {type:'range',key:'limiar',label:'Limiar de confiança',min:50,max:95,step:5,fmt:v=>f2(v/100)},
  {type:'range',key:'dificeis',label:'Pedidos difíceis',min:10,max:60,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'deriva',label:'Deriva: tema novo no tráfego'},
  {type:'toggle',key:'recal',label:'Classificador recalibrado'},
  {type:'range',key:'fora',label:'Indisponível',min:0,max:3,fmt:v=>FORA[v]},
  {type:'toggle',key:'fallback',label:'Fallback para outro modelo'},
  {type:'toggle',key:'disjuntor',label:'Disjuntor (circuit breaker)'}],
 presets:[
  {label:'Tudo no modelo G',cfg:{modo:0}},
  {label:'Roteador por regras',cfg:{modo:2,rot:0}},
  {label:'Cascata só com autoconfiança',cfg:{modo:3,sinal:0,limiar:60}},
  {label:'Deriva sem recalibrar',cfg:{modo:2,rot:1,deriva:true}},
  {label:'Modelo P fora, sem fallback',cfg:{fora:1,fallback:false}},
  {label:'60% difíceis em cascata',cfg:{modo:3,dificeis:60}}],
 counters:[
  {key:'ped',label:'Pedidos'},
  {key:'accC',label:'Acerto (últ. 40)',get:P=>P.s.hist&&P.s.hist.length?pct(acerto(ult(P)))+'%':'—',dep:['ped']},
  {key:'custoC',label:'Custo/pedido',get:P=>P.s.hist&&P.s.hist.length?f1(custoM(ult(P)))+' cr':'—',dep:['ped']},
  {key:'latC',label:'Latência média',get:P=>P.s.hist&&P.s.hist.length?f1(latM(ult(P)))+' s':'—',dep:['ped']},
  {key:'falhas',label:'Erradas ou sem resposta',tone:'fail'},
  {key:'esc',label:'Escalonamentos',tone:'mid'}],
 windows:[{key:'ped',label:'Últimos pedidos',size:12}],
 legend:[['ok','resposta certa no 1º degrau'],['mid','certa após escalar ou fallback'],['fail','errada servida ou sem resposta'],['mute','modelo indisponível']],
 configNome:'roteamento.yml (simulação, números ilustrativos)',
 init(){return {n:0,hist:[],ult:null,brk:[0,1,2].map(()=>({fails:0,open:false,skip:0})),mat:[0,1,2].map(()=>[0,0,0,0])}},
 tick(P){P.every('ped',1.2,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult,casc=c.modo===3||c.modo===4,rot=c.modo===2||c.modo===4;
  P.node('pedidos',{st:c.deriva?'alert':'on',sub:c.deriva?'tema novo!':c.dificeis+'% difíceis'});
  P.node('roteador',{st:'on',sub:rot?['regras','classific.','LLM pequeno'][c.rot]+(c.rot===1&&c.recal?' ✓':''):c.modo===0?'fixo: G':c.modo===1?'fixo: P':'começa no P'});
  TIER.forEach((T,t)=>{const fora=c.fora===t+1,b=s.brk[t];
   P.node(T.id,{st:fora?'off':(u&&u.fim===t)?(u.certo?'on':'alert'):'idle',sub:fora?(c.disjuntor&&b.open?'disj. aberto':'fora do ar'):T.c+' cr · '+f1(T.l)+' s'})});
  P.node('sinal',{st:casc?'mid':'idle',sub:casc?(c.sinal===1?'validador':(c.sinal===0?'conf':'val+c')+' ≥ '+f2(c.limiar/100)):'só observa'});
  P.node('resposta',{st:!u?'idle':u.certo?'on':'alert',sub:!u?'—':'#'+u.i+(u.servido?(u.certo?' certa':' errada'):' falhou')});
  const h=ult(P);P.node('eval',{st:h.length?(acerto(h)>=.95?'on':'alert'):'idle',sub:h.length?'acerto '+pct(acerto(h))+'%':'amostra'})},
 configText(c){const L=['estrategia: '+['tudo_no_G','tudo_no_P','roteador','cascata','hibrido'][c.modo]];
  if(c.modo===2||c.modo===4){L.push('roteador:','  tipo: '+['regras','classificador','llm_pequeno'][c.rot]+'   # custo '+ROT[c.rot].c+' cr, +'+ROT[c.rot].l+' s');
   if(c.rot===1)L.push('  recalibrado_com_trafego_recente: '+c.recal);
   L.push('  classe -> modelo: {simples: P, media: M, dificil: G}')}
  if(c.modo===3||c.modo===4){L.push('cascata:','  degraus: '+(c.modo===3?'[P, M, G]':'a partir do escolhido pelo roteador'),'  sinal: '+['autoconfianca','validador','validador_e_confianca'][c.sinal]+'   # custo '+SIG[c.sinal].c+' cr por checagem');
   if(c.sinal!==1)L.push('  limiar_confianca: '+(c.limiar/100).toFixed(2));
   L.push('  no_topo: aceita a resposta do G')}
  L.push('modelos:   # créditos e segundos ilustrativos');
  TIER.forEach((T,t)=>L.push('  '+T.nome+': {custo: '+T.c+', latencia_s: '+T.l+(c.fora===t+1?', status: INDISPONIVEL':'')+'}'));
  L.push('resiliencia:','  fallback: '+c.fallback+(c.fallback?'   # P->M->G; M->G->P; G->M->P':''),'  timeout_s: '+TIMEOUT,'  disjuntor: '+(c.disjuntor?'{abre_apos: 2 falhas, sonda: 1 a cada 8}':'false'));
  L.push('trafego: {dificeis: '+c.dificeis+'%, medias: 30%, simples: '+(70-c.dificeis)+'%'+(c.deriva?', tema_novo: ~30% (deriva)':'')+'}');
  return L.join('\n')},
 leitura(P){const u=P.s.ult;if(!u)return 'Aguardando o primeiro pedido…';const h=ult(P),c=P.cfg;
  const t=[`Pedido #${u.i} (classe real: <b>${CLS[u.cls]}</b>${u.novo?', tema novo':u.disf?', parece simples':''}): ${u.trilha.join(' → ')}. Custo ${f2(u.custo)} cr, latência ${f1(u.lat)} s.`];
  if(u.falsoConf)t.push('<b>Falso confiante:</b> o sinal aceitou uma resposta errada.');
  if(u.to)t.push(`${u.to} timeout(s) de ${TIMEOUT} s somados na latência.`);
  t.push(`Últimos ${h.length}: acerto ${pct(acerto(h))}%, ${f2(custoM(h))} cr e ${f1(latM(h))} s por pedido em média; ${falsos(h)} errada(s) servida(s), ${semResp(h)} sem resposta.`);
  if(c.modo===0)t.push('Referência de qualidade: tudo no G custa 15 cr por pedido.');
  return t.join(' ')}
};

/* ---------- provas: janela das últimas 40 respostas ---------- */
const janela=(P,lim)=>{const n=lim.n||JAN,h=ult(P,n);if(h.length<n)return false;
 return falsos(h)+semResp(h)<=lim.err&&(lim.custo==null||custoM(h)<=lim.custo+1e-9)&&(lim.lat==null||latM(h)<=lim.lat+1e-9)};
const resumo=P=>{const h=ult(P);return h.length?`Últimos ${h.length}: acerto ${pct(acerto(h))}%, ${f2(custoM(h))} cr/pedido, ${f1(latM(h))} s em média, ${falsos(h)} errada(s) servida(s), ${semResp(h)} sem resposta.`:'—'};

/* replay offline: os mesmos 200 pedidos rotulados, sem animação (é o que um eval de roteamento faz) */
function replay(cfg,n){const P={cfg,s:palco.init()};const rs=[];for(let i=1;i<=(n||200);i++)rs.push(resolve(P,i).r);
 return {acc:acerto(rs),custo:custoM(rs),lat:latM(rs),err:rs.filter(r=>!r.certo).length,n:rs.length}}

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_CUSTO=`// Custo e latência esperados: soma ponderada pelas probabilidades (números ilustrativos)
public class Custo {
    public static void main(String[] args) {
        double cP = 1, cM = 4, cG = 15, cVal = 0.2;     // créditos por chamada
        double lP = 0.4, lM = 1.2, lG = 3.0, lVal = 0.2; // segundos por chamada
        double pS = 0.5, pM = 0.3, pD = 0.2;             // simples, média, difícil

        // roteador perfeito: cada pedido vai direto ao degrau certo
        double custoRot = pS * cP + pM * cM + pD * cG;
        double latRot = pS * lP + pM * lM + pD * lG;

        // cascata P -> M -> G com validador perfeito: todos pagam P + checagem,
        // médias e difíceis pagam também M + checagem, difíceis pagam também G
        double custoCasc = (cP + cVal) + (pM + pD) * (cM + cVal) + pD * cG;
        double latCasc = (lP + lVal) + (pM + pD) * (lM + lVal) + pD * lG;

        System.out.printf("tudo no G:         %.2f cr  %.2f s%n", cG, lG);
        System.out.printf("roteador perfeito: %.2f cr  %.2f s%n", custoRot, latRot);
        System.out.printf("cascata P->M->G:   %.2f cr  %.2f s%n", custoCasc, latCasc);
    }
}
// $ java Custo.java
// tudo no G:         15.00 cr  3.00 s
// roteador perfeito: 4.70 cr  1.16 s
// cascata P->M->G:   6.30 cr  1.90 s`;

const CODE_REGRAS=`enum Degrau { P, M, G }

// roteador por regras: barato, previsível... e cego para o que não está no texto
static Degrau rotear(String pedido) {
    String t = pedido.toLowerCase();
    if (t.length() > 2000 || t.contains("contrato")) return Degrau.G;
    if (t.length() > 300 || t.contains("compare")) return Degrau.M;
    return Degrau.P; // curto parece simples: é aqui que mora o erro
}`;

const CODE_CASCATA=`import java.util.List;

public class Cascata {
    record Resposta(String texto, double confianca, String modelo) {}

    interface Modelo {
        String nome();
        Resposta responder(String pedido) throws Indisponivel;
    }

    interface Validador {
        boolean aprova(String pedido, Resposta r); // schema, testes, citações conferidas...
    }

    static class Indisponivel extends Exception {
        Indisponivel(String msg) { super(msg); }
    }

    private final List<Modelo> degraus; // P, M, G em ordem de custo
    private final Validador validador;
    private final double limiar;

    Cascata(List<Modelo> degraus, Validador validador, double limiar) {
        this.degraus = degraus;
        this.validador = validador;
        this.limiar = limiar;
    }

    Resposta responder(String pedido) {
        Resposta ultima = null;
        for (int i = 0; i < degraus.size(); i++) {
            Resposta r;
            try {
                r = degraus.get(i).responder(pedido);   // custo e latência somam aqui
            } catch (Indisponivel e) {
                continue;                               // fallback: próximo degrau
            }
            ultima = r;
            boolean topo = i == degraus.size() - 1;
            boolean aceita = validador.aprova(pedido, r) && r.confianca() >= limiar;
            if (topo || aceita) return r;
            // escalou: registre o motivo (métrica de taxa de escalonamento)
        }
        if (ultima == null) throw new IllegalStateException("nenhum modelo respondeu");
        return ultima; // degradado: o topo não respondeu; marque na resposta e na métrica
    }
}`;

const CODE_MATRIZ=`// linha = classe real (rótulo humano: degrau mais barato que resolve)
// coluna = degrau escolhido pelo roteador
static int[][] matriz(Degrau[] real, Degrau[] rota) {
    int[][] m = new int[3][3];
    for (int i = 0; i < real.length; i++) m[real[i].ordinal()][rota[i].ordinal()]++;
    return m;
}
// abaixo da diagonal (real G, rota P): sub-roteamento -> resposta errada
// acima da diagonal (real P, rota M): sobre-roteamento -> custo a mais`;

const CON=[
 ['Roteador','Decide, <b>antes</b> de chamar qualquer modelo, qual modelo atende o pedido.','Pode ser <b>regras</b> (tamanho, palavras-chave, tipo de tela), um <b>classificador</b> treinado com pedidos rotulados ou um <b>LLM pequeno</b> que lê o pedido e escolhe. Paga uma chamada só (mais o custo do próprio roteador), mas erra sem segunda chance: rota errada para baixo é resposta errada.','Triagem no pronto-socorro.','“Qual o horário da loja?” vai ao P; “compare os dois contratos” vai ao G.'],
 ['Cascata','Tenta o modelo barato primeiro e só escala se um <b>sinal</b> disser que a resposta não serve.','Degraus P → M → G. Cada degrau que falha no sinal soma o seu custo e a sua latência aos do próximo. Ganha quando a maioria dos pedidos é resolvida no primeiro degrau; perde quando a maioria escala.','Pedir ajuda ao colega júnior antes de interromper o sênior.','80% dos pedidos param no P; os difíceis pagam P + M + G.'],
 ['Sinal de escalonamento','O critério que decide “aceito” ou “subo um degrau”.','Autoconfiança do modelo (probabilidades dos tokens ou nota que o próprio modelo dá), <b>validador</b> verificável (schema, testes, citação que existe na fonte, regra de negócio) ou um juiz. Cada um erra de um jeito: aceitar uma resposta errada (<b>falso confiante</b>) ou escalar uma certa (custo jogado fora).','Detector de fumaça: alarme falso custa pouco; silêncio no incêndio custa caro.','Resposta em JSON válido com valor errado passa no schema.'],
 ['Custo esperado','A média ponderada pelas probabilidades de cada caminho.','Roteador: <code>c_rot + Σ P(rota = k) · c_k</code>. Cascata: <code>Σ P(chegar ao degrau k) · (c_k + c_sinal)</code>. Fallback e timeouts entram como mais um caminho com a sua probabilidade.','Conta do mercado: quantidade × preço, somado.','50/30/20 com 1/4/15 cr: roteador perfeito 4,70 cr; cascata com validador perfeito 6,30 cr.'],
 ['Fallback','Outro modelo atende quando o escolhido falha por erro ou indisponibilidade.','Não é o mesmo que escalar por qualidade: o motivo é o modelo não responder. Pode subir (P fora → M, mais caro) ou descer (G fora → M, <b>degradado</b>). Cada tentativa que falha soma o timeout na latência.','Estepe: te leva para casa, não para a corrida.','P fora: os pedidos simples custam 4 cr em vez de 1.'],
 ['Deriva','O tráfego muda e o roteador, calibrado no passado, passa a errar sem nenhum erro de código.','Tema novo, produto novo, público novo. A matriz de confusão do mês passado não vale mais. Sinais: muda a distribuição de rotas, sobe a taxa de escalonamento ou de reclamações, cai o acerto na amostra rotulada.','Mapa velho numa cidade que ganhou ruas.','30% dos pedidos viram um tema novo que o classificador lê como simples.']];

window.TEMA={
id:'ia-roteamento-cascata',titulo:'Roteamento e cascata de modelos',curto:'Roteamento e cascata',alvo:4,
premissa:'Nível assumido: dev que já chama LLM por API e fez os labs “LLMOps” (custo, latência, roteamento em uma linha), “Tokenização e custo” (quanto custa uma chamada) e “Evals” (medir qualidade). Aqui o recorte é a decisão de qual modelo atende cada pedido. Modelos genéricos P (pequeno), M (médio) e G (grande); custos em créditos ilustrativos (cr) e latências ilustrativas. A simulação é determinística e não chama modelo.',
palco,
inicio:{titulo:'Nem todo pedido precisa do modelo maior',
 lead:'Mandar tudo para o modelo grande é a forma mais simples de ter qualidade, e a mais cara. Roteamento e cascata tentam pagar o modelo grande só quando ele faz diferença. O roteador decide antes, de uma vez; a cascata tenta o barato e escala quando um sinal desconfia. Os dois economizam, os dois erram de jeitos diferentes, e nenhum dos dois se mede sem eval.',
 pontos:[['Por que existe','Em muitos produtos, boa parte dos pedidos é simples. Pagar o preço e a latência do modelo grande para “qual o horário da loja?” é desperdício; mandar “esse reajuste é legal?” para o pequeno é resposta errada.'],
  ['Duas famílias','<b>Roteador</b>: classifica e chama um modelo (regras, classificador, LLM pequeno). <b>Cascata</b>: P → M → G, escalando por sinal (autoconfiança, validador). <b>Híbrido</b>: o roteador escolhe por onde a cascata começa.'],
  ['A conta','Custo e latência esperados são somas ponderadas pelas probabilidades de cada caminho. Na cascata, a latência de quem escala é a <b>soma</b> dos degraus.'],
  ['Onde quebra','Rota para baixo é resposta errada. Sinal “confiante” em resposta errada passa direto. Tráfego que muda (deriva) envelhece o roteador. Modelo fora do ar sem fallback vira erro, e fallback sem disjuntor vira timeout.'],
  ['O palco','Pedidos → Roteador → Modelo P, M ou G → Sinal → Resposta. O Eval acompanha o acerto. Token azul: certo; violeta: escalou; vermelho: errado ou falhou.']]},
labIntro:'Troque a estratégia, o tipo de roteador, o sinal da cascata e o limiar; derrube um modelo; ligue a deriva. O arquivo ao lado acompanha. Abaixo, a matriz de confusão dos pedidos atendidos e um replay offline com 200 pedidos rotulados comparando as estratégias.',

context:[
 {titulo:'Tudo no G: qualidade cara',cfg:{modo:0},texto:'Uma loja fictícia manda todo pedido do assistente para o modelo G. Nada sai errado, mas cada pedido custa 15 cr e leva 3 s, inclusive “qual o horário da loja?”.',olhe:'Custo/pedido em 15 cr e Latência em 3 s, com metade do tráfego sendo pedido simples.',foco:['g','roteador']},
 {titulo:'Roteador por regras: barato e cego',cfg:{modo:2,rot:0},texto:'Regras por tamanho e palavra-chave mandam o curto para o P. Custo despenca. Só que “esse reajuste é legal?” é curto e difícil: vai para o P e volta errado, sem nenhum alarme.',olhe:'o contador vermelho subindo e a matriz de confusão (no Lab) com pedidos difíceis na coluna P.',foco:['roteador','p']},
 {titulo:'Cascata com validador',cfg:{modo:3,sinal:1},texto:'Agora todo pedido começa no P. Um validador confere a resposta (formato, testes, citação na fonte). Reprovou, sobe para o M; reprovou de novo, sobe para o G. Quem é simples para no P.',olhe:'os tokens violeta (escalonamentos) e as raras erradas que passam no validador: formato certo, conteúdo errado.',foco:['p','sinal','m']},
 {titulo:'Muitos difíceis: a cascata perde',cfg:{modo:3,sinal:2,dificeis:60},texto:'Com 60% de pedidos difíceis, quase todo mundo paga P + M + G. O custo chega perto do “tudo no G” e a latência passa dele: degraus somam.',olhe:'Latência média acima de 3 s, pior que mandar tudo direto ao G.',foco:['sinal','g']},
 {titulo:'O P cai: fallback e timeout',cfg:{fora:1,fallback:true,disjuntor:false},texto:'O modelo P sai do ar. Com fallback, os pedidos dele vão para o M, mas cada um espera 2 s de timeout antes. Com o disjuntor ligado, o gateway para de tentar o P e só sonda de vez em quando.',olhe:'a latência subindo com timeouts; ligue o disjuntor no Lab e veja cair.',foco:['roteador','p','m']},
 {titulo:'Deriva: o roteador envelhece',cfg:{deriva:true},texto:'Lançaram um produto novo e 30% dos pedidos viraram perguntas difíceis sobre ele. O classificador, treinado antes, lê como simples. Nada mudou no código; o acerto caiu.',olhe:'o nó Pedidos em alerta e o Eval abaixo de 95%. Recalibrar com tráfego recente resolve.',foco:['pedidos','roteador','eval']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../llmops/">LLMOps</a> (custo, latência, o roteamento em visão geral), <a href="../ia-tokenizacao-custo/">Tokenização e custo</a> (quanto custa uma chamada) e <a href="../evals/">Evals</a> (como medir qualidade). <b>Este lab não ensina</b> cache de prompt (<a href="../ia-prompt-caching/">lab próprio</a>), cache semântico, fine-tuning do roteador nem escolha de fornecedor. <b>Propriedade a preservar:</b> nenhum pedido recebe resposta pior que o piso de qualidade combinado, ao menor custo e latência que cumpram isso, e você consegue provar com números.</p>'],
  ['A simplificação do palco','<p>Cada pedido tem uma classe real: simples (o P resolve), média (precisa do M) ou difícil (só o G). Um modelo acerta se o degrau dele alcança a classe. Na vida real a fronteira é borrada: o P às vezes acerta pedido difícil e o G às vezes erra o simples. O modelo didático mantém o que importa para a decisão: rota para baixo erra, rota para cima gasta.</p><p>Os pedidos seguem uma sequência determinística (sem sorteio), então o mesmo cenário sempre dá o mesmo resultado. Custos, latências, o timeout de 2 s e as taxas de erro dos sinais são ilustrativos.</p>'],
  ['Por que não “sempre o melhor modelo”','<p>Às vezes é a resposta certa: volume baixo, erro caro, latência que não importa. Roteamento é complexidade a mais (dois ou três modelos para operar, eval por classe, monitoração de deriva). Só compensa quando a diferença de custo ou latência é grande e o tráfego tem uma parcela relevante de pedidos fáceis.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto e Passos “um pedido pelo roteador”.</li><li>Passos “um pedido pela cascata” + a conta do custo esperado.</li><li>Lab: presets, matriz de confusão e replay offline.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Um modelo só (o G)','Volume baixo; erro caro; não há eval por classe; time pequeno para operar mais de um modelo.','O volume é alto e boa parte dos pedidos é simples; latência do G incomoda.','Zero erro de rota e operação mínima, mas paga o preço e a latência máximos em todo pedido.'],
   ['Roteador (regras, classificador ou LLM pequeno)','Dá para saber a dificuldade olhando o pedido (tela, tipo, tamanho, tema) e há pedidos rotulados para medir a matriz de confusão.','A dificuldade só aparece na resposta; o tráfego muda rápido e ninguém recalibra.','Uma chamada só e latência baixa, mas sub-roteamento vira resposta errada sem segunda chance; precisa de eval e de recalibração.'],
   ['Cascata P → M → G','Existe um sinal verificável da resposta (schema, testes, citação conferida) e a maioria dos pedidos para no primeiro degrau.','A maioria dos pedidos é difícil; latência é crítica; o único sinal é a autoconfiança do modelo.','Corrige o erro de avaliação do pedido olhando a resposta, mas quem escala paga e espera todos os degraus; o falso confiante passa.'],
   ['Híbrido (roteador escolhe o degrau inicial)','Há um roteador razoável e um sinal razoável; os difíceis evidentes podem pular degraus.','Nenhum dos dois sinais é medido; a equipe não consegue operar a combinação.','Menos degraus desperdiçados que a cascata pura e uma rede de segurança que o roteador puro não tem, ao custo de mais peças para medir.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Sub-roteamento silencioso','<p><b>Como acontece:</b> o pedido parece fácil (curto, sem palavra-chave) e é difícil. <b>Impacto:</b> resposta errada com custo baixo, e o dashboard de custo comemora. <b>Detecção:</b> matriz de confusão numa amostra rotulada (abaixo da diagonal), acerto por rota, reclamações por rota. <b>Recuperação:</b> classificador ou LLM pequeno no lugar das regras, cascata a partir da rota (híbrido) ou subir o degrau padrão das classes ambíguas.</p>'],
   ['Falso confiante na cascata','<p>Autoconfiança do modelo pequeno não é calibrada por padrão: ele pode errar com nota alta. Validadores pegam o que é verificável (formato, testes, citação) e deixam passar o conteúdo errado em formato certo. <b>Mitigação:</b> combinar sinais independentes, calibrar o limiar contra uma amostra rotulada, e medir a taxa de aceitos-errados, não só a taxa de escalonamento.</p>'],
   ['Latência somada e cauda','<p>Na cascata, o pedido difícil paga P + sinal + M + sinal + G. A média pode parecer boa e o p95 ficar pior que mandar direto ao G. Com muitos difíceis, a média também piora. <b>Mitigação:</b> pular degraus quando o roteador tem certeza (híbrido), orçamento de latência por pedido, ou não usar cascata em rotas sensíveis a tempo.</p>'],
   ['Indisponibilidade, timeout e fallback','<p>Sem fallback, modelo fora vira erro para o usuário. Com fallback e sem disjuntor, cada pedido espera o timeout antes de cair no próximo. Fallback para baixo (G fora → M) é resposta <b>degradada</b>: marque na resposta e na métrica, não esconda. Fallback para cima custa mais: tenha orçamento para isso.</p>'],
   ['Custo operacional','<p>Dois ou três modelos para versionar e monitorar; eval por classe e por rota; amostra rotulada recorrente; alertas de distribuição de rotas e de taxa de escalonamento; teste de regressão do roteador a cada troca de modelo (o “P” de amanhã não é o de hoje).</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual abordagem preserva o piso de qualidade ao menor custo? Pense antes de abrir.',itens:[
   ['Extração de campos de notas fiscais em JSON, 90% padronizadas, com schema e regras de soma conferíveis.','Cascata com validador','O validador é forte (schema + soma bate) e quase tudo para no P; o resto escala.'],
   ['Chat de suporte em que a tela de origem já diz o assunto (rastreio, troca, jurídico).','Roteador (regras pela tela ou classificador)','A dificuldade está visível antes da chamada; uma chamada só, latência baixa.'],
   ['Ferramenta interna de análise contratual, 200 pedidos por dia, erro caro.','Um modelo só (o G)','Volume baixo não paga a complexidade; o risco de sub-roteamento é o que mais custa.'],
   ['Assistente de voz com orçamento de 1 s e 40% de pedidos difíceis.','Roteador (ou híbrido que pula degraus)','Cascata soma latências: os difíceis estourariam o orçamento.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'A conta do custo esperado (ilustrativa)',head:['Estratégia','Custo esperado','Latência esperada'],rows:[
  ['Tudo no G','15','3,0 s'],
  ['Roteador perfeito','0,5·1 + 0,3·4 + 0,2·15 = 4,70','0,5·0,4 + 0,3·1,2 + 0,2·3,0 = 1,16 s'],
  ['Cascata, validador perfeito','(1 + 0,2) + 0,5·(4 + 0,2) + 0,2·15 = 6,30','(0,4 + 0,2) + 0,5·(1,2 + 0,2) + 0,2·3,0 = 1,90 s'],
  ['Cascata com 60% difíceis','(1 + 0,2) + 0,9·(4 + 0,2) + 0,6·15 = 13,98','(0,4 + 0,2) + 0,9·(1,2 + 0,2) + 0,6·3,0 = 3,66 s']],
  nota:'Mistura 50% simples, 30% médias, 20% difíceis; P/M/G custam 1/4/15 cr e levam 0,4/1,2/3,0 s; checagem do validador 0,2 cr e 0,2 s. Na cascata, 0,5 é a fração que chega ao M (médias + difíceis) e 0,2 a que chega ao G. Números ilustrativos, conferidos com o programa Custo.java dos Passos. Com sinais imperfeitos, o palco mostra valores diferentes: aceitar errado barateia e piora; escalar certo encarece.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Escalar × fallback','Escalar é por <b>qualidade</b> (o sinal reprovou). Fallback é por <b>falha</b> (o modelo não respondeu). Os dois mudam de modelo; as métricas e os alertas são diferentes.'],
  ['Taxa de escalonamento baixa × cascata boa','Escalonamento baixo pode ser sinal frouxo: o P está aceitando o que devia escalar. Meça os aceitos-errados numa amostra rotulada.'],
  ['Acerto do roteador × acerto do sistema','Um roteador pode errar a classe para cima (sobre-roteamento) sem piorar a resposta, só o custo. O erro que dói é para baixo.'],
  ['Custo médio × custo por classe','Média boa pode esconder uma classe inteira mal atendida. Quebre custo e acerto por rota.']]}],

passosCfg:{},
passos:[
 {titulo:'Um pedido pelo roteador',intro:'Decidir antes, chamar uma vez. A dificuldade é estimada olhando só o pedido.',passos:fl([
  ['O pedido chega','Texto, tela de origem, usuário, histórico. Tudo isso é sinal possível para o roteador; a resposta ainda não existe.',null],
  ['O roteador estima a classe','Regras (tamanho, palavra-chave, tela), classificador treinado com pedidos rotulados, ou um LLM pequeno que escolhe. Regras são grátis e cegas para o que não está escrito.',CODE_REGRAS],
  ['Chama um modelo','Um só. Custo e latência são os dele mais os do roteador (o LLM pequeno como roteador não é de graça).',null],
  ['Sem segunda chance','Sem cascata, o sinal só observa. Se a rota foi para baixo, a resposta errada sai para o usuário.',null],
  ['Resposta','Custo esperado = custo do roteador + Σ P(rota) · custo do modelo da rota.',null],
  ['Amostra para o eval','Uma fração dos pedidos é rotulada por humanos (classe real) e alimenta a matriz de confusão e o acerto por rota.',CODE_MATRIZ]],
  [{foco:['pedidos'],caminho:['pedidos','roteador']},{foco:['roteador']},{foco:['roteador','m'],caminho:['roteador','m']},{foco:['p','sinal'],caminho:['p','sinal'],tipo:'fail'},{foco:['resposta'],caminho:['sinal','resposta']},{foco:['eval'],caminho:['sinal','eval']}])},
 {titulo:'Um pedido pela cascata',intro:'Tentar o barato e olhar a resposta antes de decidir subir.',passos:fl([
  ['Começa no P','Todo pedido paga o P. É a aposta: se a maioria parar aqui, a cascata ganha.',null],
  ['O sinal decide','Validador (schema, testes, citação que existe na fonte) e/ou autoconfiança contra um limiar. Aceitou: responde. Reprovou: sobe.',null],
  ['Escalar para o M','O token violeta é o pedido subindo. O custo e a latência do P já foram gastos: somam.',null],
  ['No topo, aceita','O G não tem para onde escalar. Se o G estiver fora, a cascata devolve a melhor resposta que tem, marcada como degradada.',CODE_CASCATA],
  ['A conta','Custo esperado = Σ P(chegar ao degrau k) · (custo do degrau + custo do sinal). Confira com o programa abaixo (roda com <code>java Custo.java</code>).',CODE_CUSTO],
  ['O falso confiante','Se o sinal aceita uma resposta errada, ela sai como se fosse certa, e mais barata. Medir só a taxa de escalonamento não mostra isso.',null]],
  [{foco:['roteador','p'],caminho:['roteador','p']},{foco:['sinal'],caminho:['p','sinal']},{foco:['m'],caminho:['sinal','m'],tipo:'mid'},{foco:['g'],caminho:['g','sinal']},{foco:['sinal','resposta'],caminho:['sinal','resposta']},{foco:['sinal','resposta'],caminho:['p','sinal','resposta'],tipo:'fail'}])},
 {titulo:'Quando um modelo cai',intro:'Indisponibilidade não é problema de qualidade, mas muda custo, latência e qualidade.',passos:fl([
  ['A chamada falha','O gateway espera o timeout (2 s no palco) e recebe erro. Sem fallback, o usuário recebe erro.',null],
  ['Fallback','Tenta o próximo modelo da lista. P fora → M: mais caro. G fora → M: degradado (os difíceis voltam errados). Registre qual modelo respondeu.',null],
  ['Disjuntor','Depois de 2 falhas seguidas, para de chamar o modelo fora e vai direto ao fallback, sem pagar timeout. A cada 8 pedidos, sonda para saber se voltou.',null],
  ['Degradação explícita','Resposta de fallback para baixo deve ser marcada (na resposta e na métrica), não apresentada como normal.',null]],
  [{foco:['roteador','p'],caminho:['roteador','p'],tipo:'fail'},{foco:['m'],caminho:['roteador','m']},{foco:['roteador']},{foco:['g','m','resposta']}])},
 {titulo:'Avaliar e vigiar o roteador',intro:'Sem números, roteamento é palpite. O eval é por classe e por rota, e precisa ser repetido.',passos:fl([
  ['Conjunto rotulado','Pedidos reais (anonimizados) com a classe real: o degrau mais barato que resolve. Rotular custa; comece com algumas centenas e estratifique por tela/tema.',null],
  ['Matriz de confusão','Linhas: classe real. Colunas: rota. Abaixo da diagonal é resposta errada; acima é custo a mais. Acurácia sozinha esconde a direção do erro.',null],
  ['Fronteira custo × qualidade','Para cada configuração (tipo de roteador, sinal, limiar), rode o mesmo conjunto offline e anote acerto, custo e latência. Escolha o ponto mais barato acima do piso de qualidade.',null],
  ['Deriva em produção','Vigie a distribuição de rotas, a taxa de escalonamento e o acerto numa amostra rotulada recorrente. Mudança brusca sem deploy é deriva: recalibre e reavalie.',null]],
  [{foco:['eval']},{foco:['eval','roteador']},{foco:['sinal','eval']},{foco:['pedidos','eval']}])}],

cenarios:[
 Q('Roteador classificador, 50% simples, 30% médias, 20% difíceis, sem deriva. O custo médio por pedido fica perto de…',['15 cr (como tudo no G)','4,7 cr','1 cr','8 cr'],1,
  'Com o classificador acertando todas as classes, o custo é a soma ponderada 0,5·1 + 0,3·4 + 0,2·15 = 4,70 cr, mais o custo do roteador (zero no palco).',
  {titulo:'Caminho feliz',situacao:'Roteador classificador calibrado, tráfego conhecido.',skill:'esperado',setup:{},rotulo:'roteador calibrado',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Calcular a média simples dos custos (1+4+15)/3 em vez da ponderada.','Esquecer o custo do próprio roteador quando ele é um LLM.']}),
 Q('Troque o classificador por regras de tamanho e palavra-chave. O que aparece?',['Nada muda','Custo cai e surgem respostas erradas, sem nenhum erro técnico','Custo sobe','Todos os pedidos vão para o G'],1,
  'Pedidos curtos e difíceis (e médios que não têm a palavra-chave) caem no P. A conta fica mais barata justamente porque a qualidade caiu.',
  {titulo:'Regras cegas',situacao:'Roteador por regras: o curto vai para o P.',skill:'roteador',setup:{modo:2,rot:0},rotulo:'roteador por regras',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Comemorar a queda de custo sem olhar acerto por rota.','Achar que o erro aparece como exceção no log.']}),
 Q('Cascata com autoconfiança do modelo e limiar 0,60. O que domina?',['Escalonamento demais','Falso confiante: o P aceita respostas erradas com nota alta','Timeout','Nada, a cascata resolve'],1,
  'Com limiar baixo, quase tudo passa no primeiro degrau, inclusive o que o P errou com confiança acima de 0,60. Barato e errado.',
  {titulo:'Falso confiante',situacao:'Cascata, sinal = autoconfiança, limiar 0,60.',skill:'sinal',setup:{modo:3,sinal:0,limiar:60},rotulo:'autoconfiança 0,60',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Confiar na nota que o modelo dá a si mesmo sem calibrar.','Ler taxa de escalonamento baixa como cascata eficiente.']}),
 Q('Mesma cascata, limiar subido para 0,95. E agora?',['Fica barato e certo','Fica certo e mais caro que mandar tudo no G','Fica errado e caro','Para de responder'],1,
  'Limiar altíssimo escala quase tudo, inclusive respostas certas do P e do M. Quase todo pedido paga P + M + G: mais que 15 cr e mais que 3 s.',
  {titulo:'Limiar no talo',situacao:'Cascata, autoconfiança, limiar 0,95.',skill:'sinal',setup:{modo:3,sinal:0,limiar:95},rotulo:'autoconfiança 0,95',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Achar que subir o limiar só traz qualidade.','Não comparar com a linha de base “tudo no G”.']}),
 Q('Cascata com validador + confiança, mas agora 60% dos pedidos são difíceis. Comparada a “tudo no G”, a latência média…',['Fica menor','Fica maior','Fica igual','Zera'],1,
  'Quase todo pedido sobe os três degraus: 0,4 + 1,2 + 3,0 s mais as checagens. A cascata só ganha quando a maioria para cedo.',
  {titulo:'Cascata no tráfego errado',situacao:'60% difíceis, cascata P → M → G.',skill:'latencia',setup:{modo:3,sinal:2,dificeis:60},rotulo:'60% difíceis',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Olhar só o custo médio e esquecer que a latência soma.','Achar que a cascata é sempre mais barata que o modelo grande.']}),
 Q('O modelo P sai do ar e não há fallback. O que o usuário vê?',['Respostas do M','Erro em cerca de metade dos pedidos','Respostas mais lentas','Nada'],1,
  'Os pedidos roteados para o P falham depois do timeout. Os que iam para M e G seguem normais.',
  {titulo:'P fora, sem fallback',situacao:'Modelo P indisponível; fallback desligado.',skill:'fallback',setup:{fora:1,fallback:false,disjuntor:false},rotulo:'P fora',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Tratar indisponibilidade como problema de qualidade (escalar).','Esquecer que o timeout também entra na latência.']}),
 Q('Ligou o fallback (P → M), mas o disjuntor está desligado. O que acontece com a latência?',['Volta ao normal','Sobe: cada pedido do P espera o timeout antes de ir ao M','Cai','Fica igual à do G'],1,
  'Sem disjuntor, todo pedido tenta o P de novo, espera 2 s e só então vai ao M. Ligue o disjuntor: o gateway para de insistir e só sonda de vez em quando.',
  {titulo:'Fallback sem disjuntor',situacao:'P fora, fallback ligado, disjuntor desligado.',skill:'fallback',setup:{fora:1,fallback:true,disjuntor:false},rotulo:'fallback sem disjuntor',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Achar que fallback resolve latência.','Esquecer que o fallback para cima custa mais por pedido.']}),
 Q('Um produto novo gera 30% de pedidos difíceis que o classificador nunca viu. Sem deploy nenhum, o que muda?',['Nada: o código é o mesmo','O acerto cai: os novos vão para o P','O custo explode','O roteador dá erro'],1,
  'O classificador aprendeu a distribuição antiga. Os pedidos novos parecem simples para ele. É deriva: o sistema piora sem mudança de código.',
  {titulo:'Deriva',situacao:'Tema novo no tráfego; classificador antigo.',skill:'deriva',setup:{modo:2,rot:1,deriva:true},rotulo:'deriva',
   ate:P=>(P.c.ped||0)>=12,tempo:24,resultado:resumo,
   erros:['Procurar bug no código.','Avaliar o roteador uma vez e nunca mais.']})],

skills:[
 {id:'esperado',nome:'Calcular custo e latência esperados',curto:'Custo esperado',
  main:Q('Tudo no G custa 15 cr por pedido. Com 50% simples, 30% médias e 20% difíceis, e P/M/G a 1/4/15 cr, quanto custaria um roteador perfeito?',['6,67 cr','4,70 cr','1 cr','15 cr'],1,'0,5·1 + 0,3·4 + 0,2·15 = 0,5 + 1,2 + 3,0 = 4,70.',
   {setup:{modo:0},rotulo:'tudo no G',ate:P=>(P.c.ped||0)>=6,tempo:16,resultado:resumo}),
  nar:Q('Por que não dá para usar a média simples (1 + 4 + 15) / 3?',['Porque cada modelo é chamado com frequência diferente: o peso é a probabilidade da rota','Porque o G é mais caro','Porque há impostos'],0,'Custo esperado é média ponderada pela fração de pedidos de cada caminho.'),
  devil:Q('“A cascata é sempre mais barata que o roteador, porque começa no modelo barato.” Procede?',['Procede','Não: quem escala paga todos os degraus; com validador perfeito, 6,30 cr contra 4,70 cr do roteador perfeito','Procede só com limiar alto'],1,'A cascata paga a tentativa desperdiçada de quem não para no P.'),
  explica:'Custo esperado é a soma, sobre cada caminho possível, de <b>probabilidade do caminho × custo do caminho</b>. Roteador: <code>c_rot + Σ P(rota = k)·c_k</code>. Cascata: <code>Σ P(chegar ao degrau k)·(c_k + c_sinal)</code>; com 50/30/20, 50% chegam ao M e 20% ao G. A latência segue a mesma conta, e na cascata os degraus <b>somam</b> para quem escala.',
  reteste:Q('Cascata com validador perfeito (0,2 cr por checagem, sem checagem no G), mistura 50/30/20. Custo esperado?',['(1 + 0,2) + 0,5·(4 + 0,2) + 0,2·15 = 6,30','1 + 4 + 15 = 20','0,5·1 + 0,3·4 + 0,2·15 = 4,70'],0,'Todos pagam P + checagem; 50% pagam M + checagem; 20% pagam G.'),
  tarefa:{texto:'Hoje tudo vai para o G (15 cr por pedido). Mantendo pelo menos <b>20% de difíceis</b>, chegue a <b>custo médio ≤ 8 cr</b> com <b>no máximo 1 resposta errada ou sem resposta</b> nos <b>últimos 40 pedidos</b>.',setup:{modo:0},restricao:c=>c.dificeis>=20,
   check:P=>janela(P,{err:1,custo:8}),dica:'Faça a conta da soma ponderada antes de mexer: quais estratégias deixam metade dos pedidos no P sem errar os difíceis?',ok:'Você trocou custo fixo máximo por custo esperado, sem abrir mão do piso de qualidade. Compare o número do palco com a conta: 4,70 cr é o piso de um roteador perfeito.'}},
 {id:'roteador',nome:'Escolher e avaliar o roteador',curto:'Roteador',
  main:Q('Roteador por regras (tamanho e palavra-chave). Para onde vão os pedidos curtos e difíceis?',['Para o G','Para o P, e voltam errados','Para a cascata'],1,'Regras só enxergam o que está escrito; curto parece simples.',
   {setup:{modo:2,rot:0},rotulo:'roteador por regras',ate:P=>(P.c.ped||0)>=10,tempo:20,resultado:resumo}),
  nar:Q('Na matriz de confusão (linha = classe real, coluna = rota), onde ficam as respostas erradas?',['Na diagonal','Abaixo da diagonal: classe real acima da rota','Acima da diagonal'],1,'Rota abaixo da classe real é sub-roteamento.'),
  devil:Q('“O roteador LLM pequeno manda alguns simples para o M. Então ele é pior que o classificador.” Procede?',['Procede: acurácia menor','Não necessariamente: sobre-roteamento custa dinheiro, não qualidade; compare acerto e custo juntos','Procede, sempre'],1,'A direção do erro importa mais que a acurácia.'),
  explica:'Três famílias: <b>regras</b> (grátis, previsíveis, cegas ao que não está no texto), <b>classificador</b> (barato, aprende com pedidos rotulados, envelhece com a deriva) e <b>LLM pequeno</b> (generaliza melhor, custa uma chamada e latência, tende a errar para cima). Avalie com <b>matriz de confusão</b> numa amostra rotulada: abaixo da diagonal é resposta errada, acima é custo a mais. Escolha pelo par acerto × custo, não pela acurácia.',
  reteste:Q('Dois roteadores com 90% de acurácia. O A erra 10% para cima; o B erra 10% para baixo. Qual preserva a qualidade?',['A','B','Iguais'],0,'Erro para cima custa mais; erro para baixo responde errado.'),
  tarefa:{texto:'O <b>roteador</b> (estratégia Roteador, não mude) usa regras e deixa passar respostas erradas. Com pelo menos 20% de difíceis, chegue a <b>zero erradas</b> e <b>custo ≤ 6 cr</b> nos <b>últimos 40 pedidos</b>.',setup:{modo:2,rot:0},restricao:c=>c.modo===2&&c.dificeis>=20,
   check:P=>janela(P,{err:0,custo:6}),dica:'Olhe a matriz de confusão no Lab: o erro está abaixo da diagonal. Que tipo de roteador enxerga o que o texto curto esconde?',ok:'Sem pedidos abaixo da diagonal, nenhuma resposta errada; o custo continua perto da soma ponderada.'}},
 {id:'sinal',nome:'Escolher o sinal da cascata e o limiar',curto:'Sinal',
  main:Q('Cascata com autoconfiança e limiar 0,60. O que mais acontece?',['Escalonamento de quase tudo','Respostas erradas aceitas com nota alta','Nada de errado'],1,'Falso confiante: o P erra com confiança acima do limiar.',
   {setup:{modo:3,sinal:0,limiar:60},rotulo:'autoconfiança 0,60',ate:P=>(P.c.ped||0)>=10,tempo:20,resultado:resumo}),
  nar:Q('Se você sobe o limiar de 0,60 para 0,95, o que acontece com as respostas certas do P?',['Continuam aceitas','Muitas passam a escalar: custo e latência sobem','Viram erradas'],1,'Limiar alto também reprova o que estava certo.'),
  devil:Q('“Usei só o validador de schema. Resolvido: nada errado passa.” Procede?',['Procede','Não: JSON válido com valor errado passa no schema','Procede se o limiar for alto'],1,'Validador pega o verificável, não tudo.'),
  explica:'O sinal pode errar de dois jeitos: <b>aceitar errado</b> (falso confiante: barato e ruim) ou <b>escalar certo</b> (caro e lento). A autoconfiança sozinha costuma ser mal calibrada; validadores verificáveis (schema, testes, citação conferida) são precisos mas não cobrem tudo. Combinar sinais independentes reduz o aceito-errado; o limiar troca custo por qualidade e se escolhe numa amostra rotulada.',
  reteste:Q('Qual métrica mostra o falso confiante?',['Taxa de escalonamento','Fração de respostas aceitas no 1º degrau que estão erradas, numa amostra rotulada','Custo médio'],1,'Escalonamento baixo pode ser sinal frouxo.'),
  tarefa:{texto:'Na <b>cascata</b> (não mude a estratégia), com pelo menos 20% de difíceis, chegue a <b>no máximo 1 errada</b> com <b>custo ≤ 10,5 cr</b> nos <b>últimos 60 pedidos</b> (janela maior: aceito-errado é evento raro e precisa de amostra).',setup:{modo:3,sinal:0,limiar:60},restricao:c=>c.modo===3&&c.dificeis>=20,
   check:P=>janela(P,{n:60,err:1,custo:10.5}),dica:'Um sinal sozinho erra para um lado; o limiar sozinho troca um erro pelo outro. Qual combinação erra menos dos dois lados?',ok:'Sinais independentes combinados deixam passar menos respostas erradas sem escalar quase tudo. O limiar ficou onde o custo ainda cabe.'}},
 {id:'latencia',nome:'Latência somada: quando a cascata não compensa',curto:'Latência',
  main:Q('Com 60% de pedidos difíceis, a latência média da cascata comparada a “tudo no G” é…',['Menor','Maior','Igual'],1,'Quase todo pedido paga os três degraus.',
   {setup:{modo:3,sinal:2,limiar:70,dificeis:60},rotulo:'60% difíceis',ate:P=>(P.c.ped||0)>=10,tempo:20,resultado:resumo}),
  nar:Q('Um pedido difícil na cascata leva quanto, sem contar as checagens?',['3,0 s','0,4 + 1,2 + 3,0 = 4,6 s','1,2 s'],1,'Na cascata, as latências dos degraus somam.'),
  devil:Q('“Na média a cascata dá 1,9 s, abaixo dos 3 s do G, então nenhum usuário espera mais.” Procede?',['Procede','Não: os difíceis esperam 5 s (degraus + checagens), mais que no G; a média esconde a cauda','Procede se o validador for rápido'],1,'Olhe a latência por classe e o p95, não só a média.'),
  explica:'Latência esperada da cascata = <code>Σ P(chegar ao degrau k)·(l_k + l_sinal)</code>; o pedido que escala paga todos os degraus. Com muitos difíceis, a cascata perde do “tudo no G” em latência e quase empata em custo. Saídas: <b>roteador</b> (uma chamada), <b>híbrido</b> (o roteador manda o difícil evidente direto ao G e a cascata cobre o resto), ou orçamento de latência que corta degraus.',
  reteste:Q('Quando a cascata tende a ganhar em latência média do “tudo no G”?',['Quando a maioria dos pedidos para no P','Quando a maioria é difícil','Nunca'],0,'Ela ganha se poucos pedidos pagam a soma toda.'),
  tarefa:{texto:'O tráfego tem <b>60% de difíceis</b> (não mude). Chegue a <b>zero erradas</b>, <b>latência média ≤ 2,6 s</b> e <b>custo ≤ 12 cr</b> nos <b>últimos 40 pedidos</b>.',setup:{modo:3,sinal:2,limiar:70,dificeis:60},restricao:c=>c.dificeis>=60,
   check:P=>janela(P,{err:0,lat:2.6,custo:12}),dica:'Quem está pagando os três degraus? Dá para saber antes, olhando o pedido, que ele vai precisar do G?',ok:'Com os difíceis indo direto ao degrau certo, ninguém soma P + M + G: a latência e o custo caem sem perder acerto.'}},
 {id:'fallback',nome:'Fallback por erro e indisponibilidade',curto:'Fallback',
  main:Q('O modelo P está fora e não há fallback. O que acontece com os pedidos roteados para ele?',['Vão ao M','Falham depois do timeout: sem resposta','Esperam o P voltar'],1,'Sem fallback, a indisponibilidade vira erro para o usuário.',
   {setup:{modo:2,rot:1,fora:1,fallback:false,disjuntor:false},rotulo:'P fora',ate:P=>(P.c.ped||0)>=10,tempo:20,resultado:resumo}),
  nar:Q('Com fallback e sem disjuntor, quanto tempo um pedido do P espera a mais?',['Nada','O timeout (2 s no palco) a cada pedido','Só no primeiro'],1,'Sem disjuntor, cada pedido tenta o P de novo.'),
  devil:Q('“Se o G cair, o fallback para o M resolve.” Resolve?',['Resolve igual','Responde, mas degradado: os difíceis voltam errados; marque e alerte','Não responde'],1,'Fallback para baixo troca indisponibilidade por qualidade menor.'),
  explica:'<b>Fallback</b> troca de modelo porque o escolhido não respondeu (erro, timeout, limite de taxa). Para cima custa mais; para baixo é <b>degradado</b> e deve ser marcado. Cada tentativa falha soma o timeout na latência; o <b>disjuntor</b> (circuit breaker) abre depois de algumas falhas seguidas, vai direto ao fallback e sonda de vez em quando para fechar quando o modelo voltar.',
  reteste:Q('Qual a diferença entre escalar e fazer fallback?',['Nenhuma','Escalar é por qualidade (sinal reprovou); fallback é por falha (modelo não respondeu)','Fallback é sempre para o G'],1,'Motivos e métricas diferentes.'),
  tarefa:{texto:'O <b>modelo P está fora</b> (não mude isso). Chegue a <b>zero sem resposta e zero erradas</b> com <b>latência média ≤ 2,0 s</b> nos <b>últimos 40 pedidos</b>.',setup:{modo:2,rot:1,fora:1,fallback:false,disjuntor:false},restricao:c=>c.fora===1,
   check:P=>janela(P,{err:0,lat:2.0}),dica:'Primeiro faça todo pedido receber resposta. Depois olhe a leitura: em que a latência está sendo gasta?',ok:'Fallback garante resposta; o disjuntor para de pagar o timeout de um modelo que já se sabe fora. Repare que o custo subiu: os simples agora vão ao M.'}},
 {id:'deriva',nome:'Detectar e corrigir deriva',curto:'Deriva',
  main:Q('Tema novo no tráfego, classificador antigo. Para onde vão os pedidos novos?',['Para o G','Para o P, e voltam errados','Para o M'],1,'O classificador nunca viu esse tema; para ele, parece simples.',
   {setup:{modo:2,rot:1,deriva:true},rotulo:'deriva',ate:P=>(P.c.ped||0)>=10,tempo:20,resultado:resumo}),
  nar:Q('Que sinal de produção mostraria isso sem um rótulo por pedido?',['Mudança na distribuição de rotas e queda do acerto na amostra rotulada','O log de exceções','O uso de CPU'],0,'Deriva não lança exceção.'),
  devil:Q('“Basta trocar para o LLM pequeno como roteador, ele generaliza: nunca mais preciso avaliar.” Procede?',['Procede','Não: ele também erra e também envelhece; ele só erra de outro jeito e custa mais. Continue medindo','Procede se o limiar for alto'],1,'Nenhum roteador dispensa eval recorrente.'),
  explica:'<b>Deriva</b> é o tráfego mudando sob um roteador calibrado no passado. Não há erro técnico: só piora. Detecte com distribuição de rotas, taxa de escalonamento e acerto numa amostra rotulada recorrente. Corrija <b>recalibrando</b> com tráfego recente, trocando por um roteador que generaliza melhor, ou colocando uma rede de segurança (cascata/híbrido) que olha a resposta.',
  reteste:Q('Seu roteador foi avaliado com 98% de acerto há seis meses. Isso garante o quê hoje?',['98% hoje','Nada sobre o tráfego de hoje: reavalie numa amostra recente','Pelo menos 90%'],1,'Avaliação vale para a distribuição em que foi feita.'),
  tarefa:{texto:'Há <b>deriva</b> no tráfego (não desligue). Chegue a <b>zero erradas</b> com <b>custo ≤ 10 cr</b> nos <b>últimos 40 pedidos</b>.',setup:{modo:2,rot:1,deriva:true},restricao:c=>!!c.deriva,
   check:P=>janela(P,{err:0,custo:10}),dica:'O código está certo; o que ficou velho? Há mais de uma saída honesta.',ok:'O roteador voltou a enxergar o tráfego de hoje. Repare que o custo subiu: há mais difíceis agora, e isso é verdade, não defeito.'}}],

diagnostico:[
 Q('Metade dos pedidos custa 1 cr e metade custa 15 cr. O custo esperado é…',['15 cr','8 cr','1 cr','Não sei'],1,'',{skill:'esperado'}),
 Q('Um roteador manda um pedido difícil para o modelo pequeno. O que acontece num roteador puro?',['Ele escala sozinho','Sai uma resposta errada','Dá erro de execução','Não sei'],1,'',{skill:'roteador'}),
 Q('Numa cascata, o que é um “falso confiante”?',['Resposta certa que escalou','Resposta errada aceita pelo sinal','Modelo fora do ar','Não sei'],1,'',{skill:'sinal'}),
 Q('Numa cascata P → M → G, o pedido que vai até o G espera…',['Só o G','A soma de P, M, G e das checagens','O mais lento dos três','Não sei'],1,'',{skill:'latencia'}),
 Q('Escalar e fazer fallback são…',['A mesma coisa','Escalar é por qualidade; fallback é por falha do modelo','Fallback é por qualidade','Não sei'],1,'',{skill:'fallback'})],

final:{pergunta:Q('Palco: roteador por regras, tema novo no tráfego, modelo P fora, sem fallback e sem disjuntor. Qual o conjunto mínimo de mudanças?',['Mandar tudo para o G','Roteador que enxerga o tráfego de hoje (recalibrado ou LLM pequeno), fallback e disjuntor','Só ligar o fallback','Cascata com autoconfiança 0,60'],1,'Cada problema tem uma causa diferente: regras cegas e deriva erram a rota; P fora sem fallback deixa pedidos sem resposta; fallback sem disjuntor paga timeout. Tudo no G resolve a qualidade, mas estoura o custo.',
  {setup:{modo:2,rot:0,deriva:true,fora:1,fallback:false,disjuntor:false,dificeis:30},rotulo:'roteador em pane',tempo:6}),
 tarefa:{texto:'Sem desligar a <b>deriva</b>, com o <b>modelo P fora</b> e pelo menos <b>30% de difíceis</b>, chegue a <b>zero erradas e zero sem resposta</b>, <b>custo ≤ 11 cr</b> e <b>latência média ≤ 2,6 s</b> nos <b>últimos 40 pedidos</b>.',
  setup:{modo:2,rot:0,deriva:true,fora:1,fallback:false,disjuntor:false,dificeis:30},restricao:c=>!!c.deriva&&c.fora===1&&c.dificeis>=30,
  check:P=>janela(P,{err:0,custo:11,lat:2.6}),
  dica:'Separe os problemas: quem decide a rota errada, quem fica sem resposta e onde a latência está sendo gasta. Tudo no G não cabe no custo.',
  ok:'Rota certa para o tráfego de hoje, fallback para o modelo fora e disjuntor para não pagar timeout: qualidade, custo e latência dentro do combinado.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico; números ilustrativos.',itens:[
  ['Case 1 · A economia que era erro','<p><b>Contexto.</b> Um time trocou “tudo no G” por regras de tamanho. O custo caiu 70% no primeiro mês. <b>Problema.</b> Reclamações em perguntas curtas sobre reajuste e cancelamento. <b>Investigação.</b> Matriz de confusão em 300 pedidos rotulados: um bloco inteiro de “difícil” na coluna P. <b>Correção.</b> Classificador treinado com esses rótulos e a regra “tela jurídica → G”. <b>Aprendizado.</b> Queda de custo sem eval por rota não é economia comprovada.</p>'],
  ['Case 2 · A cascata que escalava tudo','<p><b>Contexto.</b> Extração de documentos com cascata e autoconfiança, limiar 0,9. <b>Sintoma.</b> Conta maior que antes da cascata. <b>Causa.</b> A confiança do P raramente passava de 0,9, mesmo quando ele acertava: quase tudo pagava P + M + G. <b>Correção.</b> Validador de schema e de somas como primeiro sinal; limiar recalibrado numa amostra. <b>Aprendizado.</b> Sinal mal calibrado transforma cascata em imposto.</p>'],
  ['Case 3 · Fallback que ninguém viu','<p><b>Contexto.</b> O modelo G ficou fora por uma tarde; o fallback mandou tudo para o M. <b>Problema.</b> Respostas piores nos pedidos difíceis, sem nenhum alerta. <b>Correção.</b> Marcar resposta degradada, métrica “respostas por fallback” por modelo e alerta. <b>Aprendizado.</b> Fallback para baixo é decisão de produto, não detalhe de infraestrutura.</p>'],
  ['Case 4 · O lançamento que mudou o tráfego','<p><b>Contexto.</b> Um produto novo trouxe perguntas que o classificador não conhecia. <b>Sintoma.</b> A fração de pedidos roteados para o P subiu de um dia para o outro, sem deploy. <b>Correção.</b> Rotular uma amostra recente, retreinar e adicionar o alerta de distribuição de rotas. <b>Aprendizado.</b> Roteador é modelo: precisa de reavaliação recorrente.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Medir só custo','Custo cai, reclamação sobe','Acerto por rota numa amostra rotulada'],
   ['Avaliar o roteador por acurácia','Erros para baixo escondidos','Matriz de confusão com direção do erro'],
   ['Autoconfiança como único sinal','Falso confiante ou escalonamento de tudo','Validador verificável + calibração do limiar'],
   ['Cascata com muitos difíceis','Latência acima do modelo grande','Roteador ou híbrido que pula degraus'],
   ['Fallback sem disjuntor','Timeout somado em todo pedido','Disjuntor com sonda'],
   ['Fallback para baixo silencioso','Qualidade cai sem alerta','Marcar degradado e alertar'],
   ['Roteador avaliado uma vez','Acerto cai sem deploy','Amostra recorrente e alerta de distribuição de rotas']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Regras','Grátis, explicáveis','Cegas ao que o texto não mostra'],['Classificador','Barato, aprende com rótulos','Precisa de rótulos; envelhece'],['LLM pequeno como roteador','Generaliza melhor','Custo e latência por pedido; tende a sobre-rotear'],['Cascata','Olha a resposta antes de decidir','Soma latência e custo de quem escala'],['Híbrido','Menos degraus desperdiçados','Mais peças para medir']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Como você decidiria entre roteador e cascata para um produto novo?',partes:[['Resposta.','Pela visibilidade da dificuldade antes da chamada (roteador) versus a existência de um sinal verificável na resposta (cascata), pela mistura de tráfego (muitos fáceis favorecem cascata) e pelo orçamento de latência (cascata soma degraus). Em qualquer caso, com eval por classe e conta do custo esperado.'],['Armadilha.','Escolher por moda, sem a conta e sem amostra rotulada.','mid']]},
   {q:'Seu roteador tem 95% de acurácia. Está bom?',partes:[['Resposta.','Depende da direção dos 5%: para cima é custo, para baixo é resposta errada. Mostre a matriz de confusão e o acerto do sistema por rota.']]},
   {q:'Como você detectaria deriva no roteamento sem rotular todo pedido?',partes:[['Resposta.','Distribuição de rotas e taxa de escalonamento ao longo do tempo, mais uma amostra pequena rotulada com frequência; alerta quando muda sem deploy.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Conta: me dê uma mistura de tráfego e custos e confira meu custo esperado para roteador, cascata e híbrido.','Matriz: monte uma matriz de confusão fictícia e me pergunte o que cada célula custa.','Falhas: liste o que pode dar errado num roteador em produção e como cada coisa aparece nas métricas.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Custo esperado · classe do pedido · degrau · sub e sobre-roteamento'],['Dependentes','Roteador (regras, classificador, LLM pequeno) · cascata · sinal e limiar · falso confiante · latência somada'],['Avançados','Híbrido · fallback e degradação · disjuntor · deriva · fronteira custo × qualidade'],['Labs relacionados','LLMOps (antes) · Tokenização e custo (antes) · Evals (antes) · Prompt caching (outra alavanca de custo) · Resiliência (disjuntor e timeout)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Degrau','Um modelo na ordem de custo: P, M, G.'],['Sub-roteamento','Rota abaixo da classe real: resposta errada.'],['Sobre-roteamento','Rota acima da classe real: custo a mais.'],['Falso confiante','Resposta errada aceita pelo sinal.'],['Fallback','Outro modelo atende porque o escolhido falhou.'],['Disjuntor','Para de chamar um serviço que está falhando e sonda de tempos em tempos.'],['Deriva','Mudança no tráfego que envelhece o roteador.']]},
 {tipo:'lista',titulo:'Referências',itens:['Chen, Zaharia e Zou, “FrugalGPT: How to Use Large Language Models While Reducing Cost and Improving Performance” (2023): cascata de LLMs com avaliador de resposta.','Ong et al., “RouteLLM: Learning to Route LLMs with Preference Data” (2024): roteadores treinados para escolher entre um modelo forte e um fraco.','Michael T. Nygard, “Release It!”: padrão circuit breaker (disjuntor) e timeouts.','Labs da trilha: <a href="../llmops/">LLMOps</a>, <a href="../evals/">Evals</a>, <a href="../ia-tokenizacao-custo/">Tokenização e custo</a>, <a href="../resiliencia/">Resiliência</a>.']}]
};

/* ---------- Lab livre: matriz de confusão e replay offline ---------- */
window.TEMA.labExtra=function(box,{palco:pl,el,H}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const s=pl.s,c=pl.cfg;const key=(s.n||0)+'|'+JSON.stringify(c);if(key===prev)return;prev=key;
  const rot=c.modo===2||c.modo===4,m=s.mat||[[0,0,0,0],[0,0,0,0],[0,0,0,0]];
  const cel=(i,j)=>{const v=m[i][j];const st=v&&j<3&&j<i?' style="color:var(--red);font-weight:700"':v&&j===3?' style="color:var(--red)"':'';return `<td${st}>${v}</td>`};
  const tab=`<table><thead><tr><th>Real \\ ${rot?'rota':'degrau final'}</th><th>P</th><th>M</th><th>G</th><th>sem resp.</th></tr></thead><tbody>`+
   [0,1,2].map(i=>`<tr><td><b>${CLS[i]}</b></td>${[0,1,2,3].map(j=>cel(i,j)).join('')}</tr>`).join('')+'</tbody></table>';
  const base=Object.assign({},c,{fora:0});
  const linhas=[['Tudo no G',{modo:0}],['Tudo no P',{modo:1}],['Roteador ('+ROT[c.rot].n+')',{modo:2}],['Cascata ('+SIG[c.sinal].n+')',{modo:3}],['Híbrido',{modo:4}]];
  const rp=linhas.map(([n,x])=>{const r=replay(Object.assign({},base,x));return `<tr><td>${n}</td><td>${pct(r.acc)}%</td><td>${f2(r.custo)}</td><td>${f1(r.lat)} s</td></tr>`}).join('');
  let varre='';if(c.sinal!==1){varre='<p class="muted">Varredura do limiar na cascata (mesmos 200 pedidos):</p><table><thead><tr><th>Limiar</th><th>Acerto</th><th>Custo (cr)</th><th>Latência</th></tr></thead><tbody>'+
   [50,60,70,80,90,95].map(l=>{const r=replay(Object.assign({},base,{modo:3,limiar:l}));return `<tr><td>${f2(l/100)}</td><td>${pct(r.acc)}%</td><td>${f2(r.custo)}</td><td>${f1(r.lat)} s</td></tr>`}).join('')+'</tbody></table>'}
  out.replaceChildren(H('p',null,`Matriz de confusão desde o último reinício (${s.n||0} pedidos). Linha: classe real; coluna: ${rot?'rota escolhida pelo roteador':'degrau que respondeu'}. Em vermelho, abaixo da diagonal: resposta errada.`),H('div',null,tab),
   H('p',null,`Replay offline com 200 pedidos rotulados e a configuração atual (sem indisponibilidade${c.deriva?', com deriva':''}). É o que um eval de roteamento faz antes de ir para produção.`),
   H('div',null,'<table><thead><tr><th>Estratégia</th><th>Acerto</th><th>Custo (cr)</th><th>Latência</th></tr></thead><tbody>'+rp+'</tbody></table>'+varre))};
 box.append(H('h3',null,'Matriz de confusão e replay'),H('p','muted','Simulação: classes, custos e latências ilustrativos; sequência de pedidos determinística.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},700)};
})();
