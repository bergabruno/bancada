/* Tema: Tokenização e custo na prática — BPE, tipo de conteúdo, entrada × saída, janela como orçamento, contagem antes de enviar e alavancas de custo. (o motor não muda)
 Números de tokens, janelas e custos do palco são ILUSTRATIVOS (créditos fictícios). Nenhum preço real aparece aqui. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
/* ---------- simulação (copiada para o tema.js) ----------
 Números de tokens e custos são ILUSTRATIVOS: mostram proporções, não preços nem contagens reais. */
const FAT=[1,1.35,1.6,1.8,2],CONT=['inglês simples','português','código','números e JSON','emojis e misto'],CONTS=['inglês','português','código','números/JSON','emoji/misto'];
const JAN=[8000,16000,32000,64000],JANL=['8k','16k','32k','64k'];
const PR={g:{i:1,o:5},p:{i:.2,o:1}}; /* créditos por 1k tokens (ilustrativo): saída 5× a entrada; pequeno 5× mais barato */
const SYSV=3000,SYSE=400,TRECHO=600,PERG=150,COLA=9000,PROSA=700,ENX=120,RES=400,TURNOS=10;
const MODL=['grande sempre','pequeno sempre','roteia por tarefa'],MODS=['grande','pequeno','roteia'],
 HISTL=['inteiro','últimos 3 turnos','resumo + último turno'],HISTS=['inteiro','últimos 3','resumo'],
 CONTL=['não conta','estima (caracteres ÷ 4)','conta com o endpoint'],CONTSS=['desligado','estima ÷4','endpoint'],
 TARL=['simples','mista (1 em 3 complexa)','complexa'];
const k=n=>n>=1000?(n/1000).toFixed(n>=10000?0:1).replace('.',',')+'k':String(Math.round(n));
const cr=v=>(+v).toFixed(1).replace('.',',');
const fx=f=>'×'+String(f).replace('.',',');
const ult=(P,n)=>{const r=P.s.rec||[];return r.length>=n?r.slice(-n):null};
const media=rs=>{const v=rs.filter(r=>!r.est);return v.length?v.reduce((a,r)=>a+r.cost,0)/v.length:0};
const soma=a=>a.reduce((x,y)=>x+y,0);
function histT(turns,pol,f){if(!turns.length)return 0;
 if(pol===0)return soma(turns);if(pol===1)return soma(turns.slice(-3));
 return turns.length===1?turns[0]:Math.round(RES*f)+turns[turns.length-1]}

/* decide o pedido de forma síncrona e determinística (sem sorteio) */
function calc(c,s){
 const f=FAT[c.conteudo],jan=JAN[c.janela],n=s.n+1;
 const complexa=c.tarefa===2||(c.tarefa===1&&n%3===0);
 const cola=c.colagem>0&&Math.floor(n*c.colagem/100)>Math.floor((n-1)*c.colagem/100);
 const mod=c.modelo===0?'g':c.modelo===1?'p':(complexa?'g':'p');
 const sys=c.sysEnxuto?SYSE:SYSV;let h=histT(s.turns,c.hist,f),docs=c.docs,perg=Math.round(PERG*f+(cola?COLA*f:0));
 const tot=()=>sys+h+Math.round(docs*TRECHO*f)+perg;
 let rec=false;
 if(c.contar>0){const med=x=>c.contar===2?x:Math.round(x/f),orc=JAN[c.janela]-c.maxTok;
  if(med(tot())>orc){rec=true;
   if(s.turns.length>1)h=s.turns[s.turns.length-1];
   while(med(tot())>orc&&docs>0)docs--;
   if(med(tot())>orc){const ex=med(tot())-orc;perg=Math.max(Math.round(PERG*f),perg-(c.contar===2?ex:Math.round(ex*f)))}}}
 const entrada=tot(),est=entrada>jan;
 const desejada=Math.round((c.enxuto?ENX:PROSA)*f),out=est?0:Math.min(desejada,c.maxTok),cort=!est&&desejada>c.maxTok,fraca=!est&&complexa&&mod==='p';
 let cost=0,cache='';
 if(!est){let sysF=1;if(c.cache){if(s.cache[mod]===sys){sysF=.1;cache='lido'}else{sysF=1.25;cache='gravado'}}
  cost=((entrada-sys)+sys*sysF)*PR[mod].i/1000+out*PR[mod].o/1000;
  if(c.hist===2&&s.turns.length>1)cost+=(s.turns[s.turns.length-1]+RES*f)*PR.p.i/1000+RES*f*PR.p.o/1000}
 const res=est||cort||fraca?'fail':rec?'mid':'ok';
 const why=est?'recusado: a entrada não cabe na janela':cort?'cortada em max_tokens':fraca?'fraca: modelo pequeno em tarefa complexa':rec?'recortada antes de enviar':'resposta inteira';
 return {n,complexa,cola,mod,sys,h,docs,docT:Math.round(docs*TRECHO*f),perg,entrada,est,out,desejada,cort,fraca,rec,cost,cache,res,why,turno:s.turno+1}}

function aplica(s,r,c){s.n=r.n;s.turno++;if(!r.est)s.turns.push(r.perg+r.out);if(c.cache&&!r.est)s.cache[r.mod]=r.sys;
 s.rec.push(r);if(s.rec.length>30)s.rec.shift();s.last=r;if(s.turno>=TURNOS){s.turns=[];s.turno=0;s.conv++}}
const novoEstado=()=>({n:0,turno:0,conv:1,turns:[],cache:{},rec:[],last:null});

/* ---------- BPE de brinquedo (o mesmo algoritmo do passo a passo; conferido em Python) ---------- */
const SP='▁',CORPUS={'▁the':10,'▁token':6,'▁tokens':5,'▁cost':5,'▁costs':3,'▁count':4,'▁to':6,'▁test':3};
const utf8=w=>{const o=[];for(const ch of w){const c=ch.codePointAt(0);if(c<0x80)o.push(c);else if(c<0x800)o.push(0xC0|c>>6,0x80|c&63);else if(c<0x10000)o.push(0xE0|c>>12,0x80|c>>6&63,0x80|c&63);else o.push(0xF0|c>>18,0x80|c>>12&63,0x80|c>>6&63,0x80|c&63)}return o};
const bytesDe=w=>{const out=[];for(const b of utf8(w))out.push(b<128?String.fromCharCode(b):'<'+b.toString(16).toUpperCase().padStart(2,'0')+'>');return out};
const simb=w=>w.startsWith(SP)?[SP].concat(bytesDe(w.slice(1))):bytesDe(w);
const fundir=(s,a,b)=>{const o=[];for(let i=0;i<s.length;i++){if(i<s.length-1&&s[i]===a&&s[i+1]===b){o.push(a+b);i++}else o.push(s[i])}return o};
function treinar(corpus,n){let ws=Object.entries(corpus).map(([w,f])=>[simb(w),f]);const M=[];
 for(let k=0;k<n;k++){const cnt=new Map();for(const [s,f] of ws)for(let i=0;i<s.length-1;i++){const p=s[i]+'\u0000'+s[i+1];cnt.set(p,(cnt.get(p)||0)+f)}
  let best=null,bc=0;for(const [p,c] of cnt)if(c>bc||(c===bc&&p<best)){best=p;bc=c}
  if(!best)break;const [a,b]=best.split('\u0000');M.push([a,b,bc]);ws=ws.map(([s,f])=>[fundir(s,a,b),f])}
 return M}
const MERGES=treinar(CORPUS,12);
function codificar(txt){const out=[];for(const w of txt.split(/\s+/).filter(Boolean)){let s=simb(SP+w);for(const [a,b] of MERGES)s=fundir(s,a,b);out.push(...s)}return out}

/* ---------- palco ---------- */
function pedido(P){const c=P.cfg,s=P.s,r=calc(c,s);aplica(s,r,c);
 const fim=()=>{P.count('pedidos');if(r.est)P.count('estouro');if(r.cort)P.count('cortada');if(r.fraca)P.count('fraca');if(r.rec)P.count('recorte');
  P.win('resp',r.res);P.log(r.res==='ok'?'resposta':r.why,{n:r.n,turno:r.turno,entrada:r.entrada,saida:r.out,custo:+r.cost.toFixed(2),modelo:r.mod==='g'?'grande':'pequeno'})};
 P.send('sys','tok','ok');if(r.h)P.send('hist','tok','mid');if(r.docs)P.send('docs','tok','ok');
 P.send('perg','tok',r.cola?'mid':'ok',()=>P.send('tok','cont','ok',()=>{if(r.rec)P.flash('cont','mid');
  P.send('cont','rot',r.rec?'mid':'ok',()=>P.send('rot','mod','ok',()=>{
   if(r.est){P.flash('mod','alert');P.send('mod','rot','fail',fim,{ring:true});return}
   P.send('mod','saida',r.res==='fail'?'fail':'ok',()=>P.send('saida','fat',r.res==='fail'?'fail':'ok',fim))}))}))}

const palco={
 nodes:[
  {id:'sys',label:'System',x:.1,y:.16},{id:'hist',label:'Histórico',x:.36,y:.16},{id:'docs',label:'Trechos',x:.62,y:.16},{id:'perg',label:'Pergunta',x:.88,y:.16},
  {id:'tok',label:'Tokenizer',x:.36,y:.5},{id:'cont',label:'Contador',x:.62,y:.5},{id:'rot',label:'Roteador',x:.88,y:.5},
  {id:'fat',label:'Fatura',x:.36,y:.84},{id:'saida',label:'Saída',x:.62,y:.84},{id:'mod',label:'Modelo',x:.88,y:.84}],
 edges:[{from:'sys',to:'tok'},{from:'hist',to:'tok'},{from:'docs',to:'tok'},{from:'perg',to:'tok'},
  {from:'tok',to:'cont'},{from:'cont',to:'rot'},{from:'rot',to:'mod'},{from:'mod',to:'saida'},{from:'saida',to:'fat'}],
 defaults:{carga:8,conteudo:1,sysEnxuto:false,cache:false,docs:6,hist:0,colagem:0,contar:0,janela:2,enxuto:false,maxTok:1024,modelo:0,tarefa:1},
 controls:[
  {type:'range',key:'carga',label:'Pedidos por minuto',min:0,max:12},
  {type:'range',key:'conteudo',label:'Conteúdo',min:0,max:4,fmt:v=>CONT[v]+' '+fx(FAT[v])},
  {type:'toggle',key:'sysEnxuto',label:'System prompt',onTxt:'enxuto (400 tok)',offTxt:'verboso (3.000 tok)'},
  {type:'toggle',key:'cache',label:'Cache do prefixo (system)'},
  {type:'range',key:'docs',label:'Trechos recuperados',min:0,max:12},
  {type:'range',key:'hist',label:'Histórico enviado',min:0,max:2,fmt:v=>HISTL[v]},
  {type:'range',key:'colagem',label:'Pedidos com log colado',min:0,max:50,step:10,fmt:v=>v+'%'},
  {type:'range',key:'contar',label:'Antes de enviar',min:0,max:2,fmt:v=>CONTL[v]},
  {type:'range',key:'janela',label:'Janela (ilustrativa)',min:0,max:3,fmt:v=>JANL[v]},
  {type:'toggle',key:'enxuto',label:'Formato da saída',onTxt:'JSON enxuto',offTxt:'prosa livre'},
  {type:'range',key:'maxTok',label:'max_tokens',min:128,max:2048,step:128},
  {type:'range',key:'modelo',label:'Modelo',min:0,max:2,fmt:v=>MODL[v]},
  {type:'range',key:'tarefa',label:'Tarefas',min:0,max:2,fmt:v=>TARL[v]}],
 presets:[
  {label:'Ponto de partida',cfg:{}},
  {label:'Janela 16k, histórico inteiro',cfg:{janela:1}},
  {label:'Logs colados + estimativa ÷4',cfg:{janela:1,hist:1,colagem:30,contar:1}},
  {label:'max_tokens 512 com prosa',cfg:{maxTok:512}},
  {label:'Modelo pequeno em tudo',cfg:{modelo:1}},
  {label:'Enxuto e roteado',cfg:{sysEnxuto:true,cache:true,hist:2,enxuto:true,modelo:2,contar:2}}],
 counters:[
  {key:'entC',label:'Entrada / janela',get:P=>P.s.last?k(P.s.last.entrada)+' / '+JANL[P.cfg.janela]:'—',dep:['pedidos']},
  {key:'custoC',label:'Custo médio (ilustr.)',get:P=>{const r=(P.s.rec||[]).slice(-12);return r.length?cr(media(r))+' cr':'—'},dep:['pedidos']},
  {key:'estouro',label:'Recusados',tone:'fail'},
  {key:'cortada',label:'Cortadas',tone:'fail'},
  {key:'fraca',label:'Fracas',tone:'fail'},
  {key:'recorte',label:'Recortados',tone:'mid'}],
 windows:[{key:'resp',label:'Últimos 12 pedidos',size:12}],
 legend:[['ok','resposta inteira'],['mid','recortado antes de enviar, histórico ou log colado'],['fail','recusado, cortado ou fraco'],['mute','desligado']],
 configNome:'pedido ao provedor (simulação)',
 init(){return novoEstado()},
 tick(P){const c=P.cfg;if(c.carga>0)P.every('q',10/c.carga,()=>pedido(P))},
 paint(P){const c=P.cfg,s=P.s,r=s.last,f=FAT[c.conteudo],sys=c.sysEnxuto?SYSE:SYSV;
  P.node('sys',{st:'on',sub:k(sys)+(c.cache?(r&&r.cache==='lido'?' · cache':' · grava'):' tok')});
  P.node('hist',{st:r&&r.h?(c.hist?'on':r.h>6000?'mid':'on'):'idle',sub:HISTS[c.hist]+(r?' '+k(r.h):'')});
  P.node('docs',{st:c.docs?'on':'off',sub:(r&&r.docs!==c.docs?r.docs+'/':'')+c.docs+' × '+k(TRECHO*f)});
  P.node('perg',{st:r&&r.cola?'mid':'on',sub:r?k(r.perg)+(r.cola?' · log':' tok'):'turno 1'});
  P.node('tok',{st:'on',sub:['inglês','pt','código','números','emoji'][c.conteudo]+' '+fx(f)});
  P.node('cont',{st:!c.contar?'off':r&&r.est?'alert':r&&r.rec?'mid':'on',sub:CONTSS[c.contar]});
  P.node('rot',{st:'on',sub:MODS[c.modelo]});
  P.node('mod',{st:r&&r.est?'alert':r&&r.fraca?'alert':'on',sub:r?(r.est?'recusou':(r.mod==='g'?'grande':'pequeno')):'—'});
  P.node('saida',{st:r&&r.cort?'alert':'on',sub:(r?k(r.out):'0')+' / máx '+k(c.maxTok)});
  P.node('fat',{st:r?'on':'idle',sub:r?cr(r.cost)+' cr':'—'})},
 configText(c){const f=FAT[c.conteudo];return [
  '# pedido ao provedor (simulação; tokens e créditos ILUSTRATIVOS)',
  'model: '+MODS[c.modelo]+'            # roteador: '+MODL[c.modelo],
  'max_tokens: '+c.maxTok+'          # teto de corte; o modelo não o vê',
  'system: '+(c.sysEnxuto?SYSE:SYSV)+' tokens ('+(c.sysEnxuto?'enxuto':'verboso')+')'+(c.cache?'   # prefixo marcado para cache':''),
  'messages:',
  '  historico: '+HISTL[c.hist],
  '  trechos: '+c.docs+' x '+Math.round(TRECHO*f)+' tokens',
  '  pergunta: '+Math.round(PERG*f)+' tokens'+(c.colagem?' (+'+Math.round(COLA*f)+' quando cola log; '+c.colagem+'% dos pedidos)':''),
  '# conteúdo: '+CONT[c.conteudo]+' (fator '+fx(f)+' sobre o inglês)',
  'formato_pedido: '+(c.enxuto?'JSON enxuto (~'+Math.round(ENX*f)+' tokens)':'prosa livre (~'+Math.round(PROSA*f)+' tokens)'),
  'antes_de_enviar: '+CONTL[c.contar]+(c.contar?'   # orçamento = janela - max_tokens':''),
  'janela: '+JANL[c.janela]+'   # ilustrativa',
  'tarefas: '+TARL[c.tarefa]].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,r=s.last,t=[];
  if(!r)return 'Aguardando o primeiro pedido.';
  t.push(`Pedido ${r.n} (turno ${r.turno} da conversa): system <b>${k(r.sys)}</b> + histórico <b>${k(r.h)}</b> + ${r.docs} trecho(s) <b>${k(r.docT)}</b> + pergunta <b>${k(r.perg)}</b> = <b>${k(r.entrada)}</b> tokens de entrada, numa janela de ${JANL[c.janela]}.`);
  if(r.est)t.push('<b>Recusado</b>: a entrada não cabia na janela. O usuário ficou sem resposta.');
  else t.push(`Saída: <b>${k(r.out)}</b> tokens (pedido de ~${k(r.desejada)}); custo <b>${cr(r.cost)} créditos</b> (ilustrativo), modelo ${r.mod==='g'?'grande':'pequeno'}${r.cache?', system '+(r.cache==='lido'?'lido do cache':'gravado no cache'):''}.`);
  if(r.cort)t.push('<b>Cortada em max_tokens</b>: você pagou a saída e não recebeu a resposta inteira.');
  if(r.fraca)t.push('<b>Resposta fraca</b>: tarefa complexa foi para o modelo pequeno.');
  if(r.rec)t.push('O contador <b>recortou</b> histórico, trechos ou o log colado antes de enviar.');
  const rs=(s.rec||[]).slice(-12);t.push(`Custo médio dos últimos ${rs.length}: <b>${cr(media(rs))} créditos</b>.`);
  if(c.contar===1&&c.conteudo>0)t.push('Atenção: “caracteres ÷ 4” foi calibrado para inglês; com '+CONT[c.conteudo]+' ele <b>subestima</b>.');
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CODE_BPE_1=`from collections import Counter

corpus = {"▁the": 10, "▁token": 6, "▁tokens": 5, "▁cost": 5,
          "▁costs": 3, "▁count": 4, "▁to": 6, "▁test": 3}
palavras = {tuple(p): f for p, f in corpus.items()}  # começa em caracteres
# ('▁','t','h','e'): 10   ('▁','t','o','k','e','n'): 6   ...`;
const CODE_BPE_2=`def contar_pares(palavras):
    pares = Counter()
    for simbolos, f in palavras.items():
        for a, b in zip(simbolos, simbolos[1:]):
            pares[(a, b)] += f
    return pares

# ('▁','t') = the 10 + to 6 + token 6 + tokens 5 + test 3 = 30`;
const CODE_BPE_3=`def fundir(simbolos, a, b):
    out, i = [], 0
    while i < len(simbolos):
        if i + 1 < len(simbolos) and simbolos[i] == a and simbolos[i + 1] == b:
            out.append(a + b)
            i += 2
        else:
            out.append(simbolos[i])
            i += 1
    return tuple(out)

merges = []
for _ in range(12):
    pares = contar_pares(palavras)
    # mais frequente; empate: menor par em ordem de código Unicode
    (a, b), n = min(pares.items(), key=lambda kv: (-kv[1], kv[0]))
    merges.append((a, b))
    palavras = {fundir(s, a, b): f for s, f in palavras.items()}
    print(f"{len(merges):2} {a!r} + {b!r} -> {a + b!r} ({n}x)")`;
const CODE_BPE_4=` 1 '▁' + 't' -> '▁t' (30x)
 2 '▁t' + 'o' -> '▁to' (17x)
 3 'c' + 'o' -> 'co' (12x)
 4 '▁' + 'co' -> '▁co' (12x)
 5 'e' + 'n' -> 'en' (11x)
 6 'k' + 'en' -> 'ken' (11x)
 7 's' + 't' -> 'st' (11x)
 8 '▁to' + 'ken' -> '▁token' (11x)
 9 'h' + 'e' -> 'he' (10x)
10 '▁t' + 'he' -> '▁the' (10x)
11 '▁co' + 'st' -> '▁cost' (8x)
12 '▁token' + 's' -> '▁tokens' (5x)`;
const CODE_BPE_5=`def simbolos(palavra):
    return ["▁"] + [chr(b) if b < 128 else f"<{b:02X}>" for b in palavra.encode("utf-8")]

def codificar(texto):
    tokens = []
    for palavra in texto.split():
        s = simbolos(palavra)
        for a, b in merges:  # aplica na ordem em que foram aprendidos
            s = list(fundir(s, a, b))
        tokens += s
    return tokens

print(codificar("the tokens cost"))   # ['▁the', '▁tokens', '▁cost']  -> 3
print(codificar("o custo do token"))  # ['▁', 'o', '▁', 'c', 'u', 'st', 'o',
                                      #  '▁', 'd', 'o', '▁token']        -> 11`;
const CODE_BPE_6=`print(codificar("tokenização"))
# ['▁token', 'i', 'z', 'a', '<C3>', '<A7>', '<C3>', '<A3>', 'o']   -> 9
print(codificar("total = 1234567"))
# ['▁to', 't', 'a', 'l', '▁', '=', '▁', '1', '2', '3', '4', '5', '6', '7']  -> 14
print(codificar("custo 🙂"))
# ['▁', 'c', 'u', 'st', 'o', '▁', '<F0>', '<9F>', '<99>', '<82>']   -> 10`;
const CODE_API_1=`import os
import anthropic

client = anthropic.Anthropic()
MODELO = os.environ["MODELO"]  # o mesmo id de modelo que a chamada real vai usar

SYSTEM = "Você é o suporte do Agendê, um app de agendamento."
mensagens = [{"role": "user", "content": "Como remarco um horário?"}]`;
const CODE_API_2=`contagem = client.messages.count_tokens(
    model=MODELO,
    system=SYSTEM,
    messages=mensagens,
)
print(contagem.input_tokens)`;
const CODE_API_3=`# pseudocódigo: política do seu app, não da API
orcamento = janela_do_modelo - max_tokens        # reserve espaço para a resposta
if contagem.input_tokens > orcamento:
    historico = resumir(historico)               # 1º: histórico
    trechos = trechos[:k_menor]                  # 2º: trechos menos relevantes
    pergunta = cortar_log(pergunta)              # 3º: o anexo do usuário
    # recontar antes de enviar`;
const CODE_API_4=`resp = client.messages.create(
    model=MODELO,
    max_tokens=1024,
    system=SYSTEM,
    messages=mensagens,
)
print(resp.usage.input_tokens, resp.usage.output_tokens)
if resp.stop_reason == "max_tokens":
    print("cortada: a saída foi paga e a resposta veio incompleta")`;
const CODE_API_5=`// Java (SDK oficial da Anthropic)
import com.anthropic.models.messages.MessageCountTokensParams;

long tokens = client.messages().countTokens(
    MessageCountTokensParams.builder()
        .model(modelo)
        .addUserMessage(pergunta)
        .build()
).inputTokens();`;

const CON=[
 ['Token','A unidade que o modelo lê e escreve: um pedaço de texto com um ID num vocabulário fixo.','O modelo nunca vê letras: vê IDs. Preço, limite da janela e latência são contados em tokens, não em palavras ou caracteres.','Peças de Lego padronizadas: textos comuns usam peças grandes; textos raros, muitas peças pequenas.','No BPE de brinquedo, “the tokens cost” vira 3 tokens; “o custo do token”, 11.'],
 ['BPE (Byte Pair Encoding)','Treino: começa com símbolos básicos (bytes) e funde, repetidamente, o par adjacente mais frequente do corpus. Cada fusão vira um <i>merge</i> com uma ordem.','Codificar um texto novo é aplicar os merges aprendidos, na mesma ordem. Quem aparece muito no corpus de treino vira um token só; quem aparece pouco fica em pedaços.','Um dicionário de abreviações montado a partir dos textos mais comuns.','Merge 1: “▁”+“t” (30 ocorrências) → “▁t”. Merge 8: “▁to”+“ken” → “▁token”.'],
 ['Byte-level e o marcador “▁”','Tokenizers byte-level partem dos 256 bytes do UTF-8; assim nenhum texto fica sem representação. O “▁” marca início de palavra (convenção do SentencePiece).','Letra acentuada ocupa 2 bytes em UTF-8; muitos emojis, 4. Se o vocabulário não tem merges para eles, cada byte vira um token.','Uma impressora que, sem o tipo pronto, monta a letra com pontinhos.','“ç” = C3 A7; “🙂” = F0 9F 99 82.'],
 ['Tipo de conteúdo','Inglês comum tende a ser o texto mais barato por informação, porque domina os corpora de treino. Português, código, números longos, JSON indentado e emojis quebram em mais tokens.','O quanto muda depende do tokenizer e do texto. Os fatores do palco (×1,35, ×1,6…) são <b>ilustrativos</b>: meça o seu conteúdo com o contador do provedor.','Sotaque: o tokenizer “fala” melhor a língua que mais ouviu.','Um orçamento calculado com amostras em inglês estoura quando os usuários escrevem em português.'],
 ['Entrada × saída','Entrada: tudo que você envia (system, histórico, trechos, pergunta, ferramentas). Saída: o que o modelo gera, incluindo raciocínio (thinking), quando ligado.','Em geral o provedor cobra o token de saída várias vezes mais caro que o de entrada: a entrada é processada em paralelo (prefill); a saída sai um token por vez (decode). Confira a tabela do seu provedor.','Ler um processo inteiro é rápido; ditar a resposta palavra por palavra é lento.','No palco, trocar prosa livre por JSON enxuto derruba o custo mais do que ligar o cache.'],
 ['Janela de contexto como orçamento','Teto de tokens por chamada. Tudo disputa o mesmo espaço: system, ferramentas, histórico, trechos, pergunta e a resposta.','Trate como orçamento com rubricas: reserve a resposta (max_tokens), fixe o essencial e corte o resto por prioridade. Se a entrada não cabe, a API recusa a requisição.','Mala de mão com limite de peso: decida antes do aeroporto o que fica.','Histórico inteiro numa janela de 16k: a partir do 8º turno, recusado.'],
 ['Contar antes de enviar','Pedir ao provedor a contagem exata da entrada antes da chamada real. Na API da Anthropic: <code>POST /v1/messages/count_tokens</code> (SDK: <code>messages.count_tokens</code>), que devolve <code>input_tokens</code>.','A contagem é específica do modelo: use o mesmo id de modelo da chamada. Tokenizer de outro provedor (ou “caracteres ÷ 4”) dá número diferente, e o erro cresce com português, código e números.','Pesar a mala em casa, na balança certa.','Com logs colados e português, a estimativa ÷4 deixa passar pedidos que a API recusa.'],
 ['max_tokens e stop_reason','Teto da saída de uma chamada. Ao atingi-lo, a geração para e a resposta volta com <code>stop_reason: "max_tokens"</code>.','O modelo não enxerga o max_tokens: ele não “resume para caber”, ele é cortado. Para respostas curtas, peça o formato curto no prompt; max_tokens é cinto de segurança.','Cortar a ligação no meio da frase não deixa a conversa mais objetiva.','Prosa de ~945 tokens com max_tokens 512: todas cortadas, todas pagas.'],
 ['Cache de prefixo','Reaproveitar o processamento de um prefixo idêntico (system, ferramentas, documentos fixos) entre chamadas; a leitura do cache sai bem mais barata que reenviar.','Só vale para a parte que se repete byte a byte e vem antes do que muda. Detalhes (TTL, pontos de cache, gravação) no lab <b>Prompt caching</b>.','Deixar a parte fixa do processo já carimbada.','No palco, o cache mexe só no system: ajuda, mas não resolve histórico nem saída.'],
 ['Modelo do tamanho da tarefa','Classificar, extrair e rotear costumam caber num modelo menor; diagnóstico e raciocínio longo pedem o maior.','Compare custo <b>por tarefa concluída</b>, não por pedido: o pedido barato que erra e precisa ser refeito sai caro. Valide com evals por tipo de tarefa.','Não chame o especialista para carimbar documento.','Roteando 2 de cada 3 pedidos para o pequeno, o custo médio cai pela metade sem respostas fracas.']];

window.TEMA={
id:'ia-tokenizacao-custo',titulo:'Tokenização e custo na prática: BPE, orçamento de janela e alavancas de custo',curto:'Tokenização e custo',alvo:4,
premissa:'Nível assumido: dev que já chama LLM por API (fez o lab LLM por dentro). Tokens, janelas, fatores por tipo de conteúdo e custos do palco são ILUSTRATIVOS, em créditos fictícios; não são preços nem contagens reais. Fatos de API (count_tokens, usage, stop_reason) conferidos na documentação do SDK da Anthropic em dez/2026. App e dados fictícios.',
palco,
inicio:{titulo:'Token é a moeda: conte antes de gastar',
 lead:'Você já sabe que o modelo lê tokens. Aqui a pergunta é de engenharia: quantos tokens o seu pedido realmente tem, por que o mesmo assunto custa mais em português, código ou números, onde a janela estoura e quais alavancas baixam a conta sem quebrar a resposta.',
 pontos:[['Por que existe','Custo, limite de janela e latência são medidos em tokens. Quem estima em palavras ou caracteres erra o orçamento, e erra mais em português, código e números.'],
  ['Que problema resolve','Pedidos recusados por estouro, respostas cortadas em max_tokens, conta que cresce a cada turno da conversa e modelo grande gasto em tarefa simples.'],
  ['Onde se usa','Em todo produto com LLM. Neste lab: o assistente de suporte do Agendê, um app fictício de agendamento, com system, histórico, trechos recuperados e logs colados pelo usuário.'],
  ['O palco','System + Histórico + Trechos + Pergunta → Tokenizer → Contador → Roteador → Modelo → Saída → Fatura. Cada token animado é um pedido; a Fatura mostra o custo ilustrativo.'],
  ['Antes de começar','Pré-requisito: <b>LLM por dentro</b> (o que é token, prefill e decode). Vizinhos: <b>Prompt e contexto</b> (o que pôr na janela), <b>LLMOps</b> (operar e medir) e <b>Prompt caching</b> (o cache a fundo).']]},
labIntro:'Mexa nos controles (aba Controles): o pedido ao provedor muda junto. Abaixo, o BPE de brinquedo do passo a passo: escreva qualquer texto e veja os merges aprendidos virando tokens.',

context:[
 {titulo:'Um pedido, cinco parcelas',cfg:{},texto:'Cada pergunta leva junto o system, o histórico da conversa e os trechos recuperados. A conversa tem 10 turnos; o histórico é reenviado inteiro a cada turno, então a entrada e a fatura sobem turno a turno.',olhe:'o sub-rótulo do Histórico crescendo e o custo na Fatura subindo até a conversa recomeçar.',foco:['hist','tok','fat']},
 {titulo:'A janela é um orçamento: estoura',cfg:{janela:1},texto:'Com janela de 16k (ilustrativa), o histórico inteiro passa do limite no 8º turno. A API recusa o pedido e o usuário fica sem resposta, justamente na conversa mais longa.',olhe:'tokens vermelhos voltando do Modelo e o contador de Recusados.',foco:['hist','mod']},
 {titulo:'Português e logs colados: ÷4 mente',cfg:{janela:1,hist:1,colagem:30,contar:1},texto:'O app até “conta” antes de enviar, mas com a regra caracteres ÷ 4, calibrada para inglês. Em português, e com um log colado, a conta subestima: o recorte não basta e a API recusa.',olhe:'o Contador ficando vermelho nos pedidos com log.',foco:['perg','tok','cont']},
 {titulo:'Conte com o contador do provedor',cfg:{janela:1,hist:1,colagem:30,contar:2},texto:'Com a contagem exata do provedor e um orçamento de janela − max_tokens, o app recorta histórico, trechos e o log antes de enviar. Nenhuma recusa; alguns pedidos saem recortados (violeta), uma degradação consciente.',olhe:'tokens violeta saindo do Contador e Recusados parado.',foco:['cont','rot']},
 {titulo:'max_tokens não encurta, corta',cfg:{maxTok:512},texto:'Baixar o max_tokens para economizar, mantendo o pedido de prosa livre: o modelo continua escrevendo ~945 tokens e é cortado em 512. Cada resposta é paga e chega incompleta.',olhe:'a Saída em vermelho e o contador de Cortadas.',foco:['saida','fat']},
 {titulo:'As alavancas, juntas',cfg:{sysEnxuto:true,cache:true,hist:2,enxuto:true,modelo:2,contar:2},texto:'System enxuto e em cache, histórico resumido, saída em JSON enxuto, modelo pequeno para as tarefas simples e contagem antes de enviar. Compare o custo médio com a primeira cena.',olhe:'o Custo médio (ilustrativo) e o Roteador alternando entre pequeno e grande.',foco:['sys','rot','fat']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['O que é','<p>Tokenização é a troca de texto por IDs de um vocabulário fixo, aprendido por um algoritmo como o BPE. Custo é tokens × preço, separado em entrada e saída. Este lab junta os dois: prever tokens, orçar a janela e escolher as alavancas certas.</p>'],
  ['Pré-requisitos e vizinhos','<p><b>LLM por dentro</b> apresenta token, janela, prefill e decode; aqui aprofundamos como o BPE quebra o texto e como orçar. <b>Prompt e contexto</b> decide o que entra na janela; aqui medimos quanto custa. <b>LLMOps</b> trata de operar e observar; aqui está a conta por pedido. <b>Prompt caching</b> é o lab dedicado ao cache.</p>'],
  ['O que o lab simula','<p>O assistente de suporte do Agendê (fictício). Conversas de 10 turnos; system de 3.000 ou 400 tokens; trechos de 600 tokens (em inglês); pergunta de 150; log colado de 9.000; prosa de 700 ou JSON de 120. Conteúdo não inglês multiplica por um fator. Preço em créditos por mil tokens: modelo grande 1 (entrada) e 5 (saída); pequeno 0,2 e 1; cache lido a 10% e gravado a 125% da entrada. <b>Tudo ilustrativo</b>: proporções para raciocinar, não preços.</p>'],
  ['O que o lab não ensina','<p>Preços reais e limites de janela de modelos específicos (mudam; consulte o provedor), detalhes de prompt caching (lab próprio), como funciona a atenção, e fine-tuning de tokenizer.</p>'],
  ['Propriedade a preservar','<p>Nenhum pedido recusado ou cortado sem decisão consciente, e custo por tarefa concluída dentro do orçamento, sem respostas fracas.</p>'],
  ['Trilha de 30 minutos por dia (5 dias)','<ol><li>Contexto (6 cenas) e o BPE de brinquedo no Lab.</li><li>Passos: BPE merge a merge.</li><li>Passos: contar, enviar, medir.</li><li>Passos: alavancas de custo; Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Mandar tudo, sempre (não otimizar)','Protótipo, volume baixo, conversa curta','Conversa longa, janela apertada, volume alto','Zero esforço; custo cresce por turno e estoura sem aviso'],
   ['Estimar (caracteres ÷ 4)','Ordem de grandeza em planilha, texto em inglês','Decidir corte ou orçamento por pedido; português, código, números','Instantâneo e offline; erra para baixo justamente no conteúdo caro'],
   ['Contar com o endpoint do provedor','Antes de enviar pedidos de tamanho variável (anexos, logs, RAG)','Caminho quente em que uma chamada extra pesa e o tamanho é fixo e já medido','Número exato do modelo; uma chamada a mais por pedido'],
   ['Cortar contexto (menos trechos, system enxuto)','Trechos redundantes, system com regras que nunca disparam','Quando o trecho cortado é o que responde (cai a qualidade)','Menos entrada; risco de tirar a fonte certa: valide com evals'],
   ['Resumir histórico (ou últimos N turnos)','Conversas longas','Quando detalhes antigos são exigidos (número de pedido citado no turno 1)','Entrada estável; resumo custa uma chamada e perde detalhe'],
   ['Saída enxuta (formato) + max_tokens de folga','Consumidor é código (JSON, rótulo)','Usuário final precisa de explicação','Corta a parte mais cara; o max_tokens só protege, não encurta'],
   ['Cache de prefixo','System, ferramentas e documentos fixos repetidos','Prefixo muda a cada pedido; tráfego esparso','Leitura barata do que se repete; não ajuda no que muda'],
   ['Modelo menor / roteamento','Tarefas simples e verificáveis em volume','Tarefas complexas, ou sem como saber qual é qual','Custo menor por pedido; classificar errado gera resposta fraca']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Estouro silencioso no fim da conversa','<p><b>Como acontece.</b> O histórico reenviado inteiro cresce a cada turno; o pedido passa da janela nos turnos finais. <b>Impacto.</b> Recusa justo para o usuário mais engajado. <b>Detecção.</b> Erros de requisição concentrados em turnos altos; <code>usage.input_tokens</code> crescendo por conversa. <b>Recuperação.</b> Política de histórico (resumo ou últimos N) e contagem antes de enviar.</p>'],
   ['Estimativa calibrada no idioma errado','<p><b>Como acontece.</b> “caracteres ÷ 4” (ou o tokenizer de outro provedor) subestima português, código e números. <b>Impacto.</b> O recorte do app não basta e a API recusa; o orçamento mensal estoura. <b>Detecção.</b> Compare a estimativa com <code>usage.input_tokens</code> real por tipo de conteúdo. <b>Recuperação.</b> Contar com o endpoint do provedor, usando o mesmo modelo.</p>'],
   ['Resposta cortada e paga','<p><b>Como acontece.</b> max_tokens abaixo do tamanho que o formato pedido exige. <b>Impacto.</b> JSON quebrado, frase pela metade, nova chamada. <b>Detecção.</b> Taxa de <code>stop_reason == "max_tokens"</code>. <b>Recuperação.</b> Pedir formato curto no prompt; max_tokens com folga; trate o corte como falha, não como resposta.</p>'],
   ['Economia que piora a tarefa','<p><b>Como acontece.</b> Modelo pequeno ou contexto cortado em tarefa que precisava deles. <b>Impacto.</b> Resposta fraca, retrabalho, custo por tarefa concluída maior. <b>Detecção.</b> Evals por tipo de tarefa e taxa de reabertura. <b>Recuperação.</b> Roteamento por tarefa, mudar uma alavanca por vez e medir.</p>'],
   ['Custo operacional da otimização','<p>Contagem é uma chamada a mais; resumo é outra chamada; roteador precisa de regra ou classificador (que erra); cache exige prefixo estável. Monitore tokens de entrada, saída e cache por rota, não só a fatura total.</p>']]},
  {tipo:'classificar',titulo:'Escolha a alavanca',intro:'Para cada situação, qual alavanca resolve primeiro? Pense antes de abrir.',itens:[
   ['Classificador interno devolve um rótulo, mas o prompt pede “explique seu raciocínio”.','Saída enxuta (formato)','A saída é a parte cara e ninguém lê a explicação. Peça só o rótulo em JSON.'],
   ['Usuários colam logs de tamanho imprevisível; às vezes a API recusa.','Contar com o endpoint antes de enviar','O tamanho varia por pedido; só a contagem exata permite recortar antes, sem recusa.'],
   ['Conversas passam de 30 turnos e o custo por turno não para de subir.','Resumir histórico','O custo cresce porque o histórico é reenviado inteiro; resumo (ou últimos N) estabiliza a entrada.'],
   ['System de 3.000 tokens idêntico em todo pedido, tráfego constante.','Cache de prefixo','A parte que se repete byte a byte é exatamente o que o cache barateia.'],
   ['80% dos pedidos são “qual meu próximo horário?”; 20% são diagnósticos de erro.','Roteamento por tarefa','Modelo pequeno para a consulta simples, grande para o diagnóstico; medir com evals por rota.']]}]},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Token × palavra × caractere','Token é o que o tokenizer produz. A proporção para palavras e caracteres muda com idioma e tipo de texto.'],
  ['max_tokens × resposta curta','max_tokens corta; formato pedido no prompt encurta. O modelo não vê o max_tokens.'],
  ['Janela grande × barato','Caber não é ser barato nem rápido: cada token de entrada é cobrado e processado.'],
  ['Custo por pedido × custo por tarefa','Pedido barato que falha e é refeito custa mais que um pedido caro que acerta.'],
  ['Cache × resumo','Cache barateia o que se repete igual; resumo encolhe o que cresce. Resolvem problemas diferentes.'],
  ['Contagem de um modelo × de outro','Cada família tem seu tokenizer, e versões podem mudar a contagem. Recontar ao trocar de modelo.']]}],

passosCfg:{},
passos:[
 {titulo:'BPE de brinquedo, merge a merge',intro:'Um BPE de verdade em miniatura: corpus em inglês, 12 merges, desempate explícito. O código roda em Python 3 como está.',passos:[
  {t:'Comece pelos símbolos',d:'O corpus é uma lista de palavras com frequência. “▁” marca início de palavra (convenção do SentencePiece). Cada palavra começa quebrada em caracteres; acentos e emojis viram bytes, mais adiante.',code:CODE_BPE_1,hl:[2,3],foco:['tok']},
  {t:'Conte os pares adjacentes',d:'Some a frequência de cada par de símbolos vizinhos em todas as palavras. O campeão é “▁”+“t”: aparece em the, to, token, tokens e test.',code:CODE_BPE_2,hl:[7],foco:['tok']},
  {t:'Funda o mais frequente e repita',d:'Troque todas as ocorrências do par vencedor por um símbolo novo e conte de novo. Empate: vence o menor par em ordem de código Unicode (por isso “c”+“o” ganha de “▁”+“c”, ambos com 12).',code:CODE_BPE_3,hl:[16,17],foco:['tok']},
  {t:'Os 12 merges aprendidos',d:'Saída do script. A ordem importa: é a mesma ordem usada para codificar texto novo. “▁tokens” virou um token só; “costs” não (só 3 ocorrências).',code:CODE_BPE_4,hl:[7,11],foco:['tok']},
  {t:'Codifique texto novo',d:'Para cada palavra: símbolos iniciais, depois os merges na ordem. Inglês do corpus compacta; português cai para letras soltas.',code:CODE_BPE_5,hl:[13,14],foco:['perg','tok'],caminho:['perg','tok']},
  {t:'Acentos, números e emojis',d:'Em UTF-8, “ç” e “ã” têm 2 bytes cada e o emoji tem 4; sem merges para eles, cada byte vira um token. Dígitos sem merges saem um a um. Tokenizers reais têm muito mais merges (inclusive para português e código) e regras próprias de pré-tokenização para números, mas o efeito de direção é o mesmo: o que é raro no treino quebra em mais pedaços.',code:CODE_BPE_6,hl:[1,3,5],foco:['tok'],cfg:{conteudo:4}}]},
 {titulo:'Contar, enviar, medir',intro:'O ciclo de um pedido com orçamento. Código Python do SDK oficial; o trecho de política está marcado como pseudocódigo.',passos:[
  {t:'Monte o pedido',d:'System, mensagens e o modelo que você vai de fato chamar. A contagem é específica do modelo.',code:CODE_API_1,hl:[4],foco:['sys','hist','docs','perg'],caminho:['perg','tok']},
  {t:'Conte antes de enviar',d:'O endpoint de contagem (POST /v1/messages/count_tokens) devolve os tokens de entrada exatos para aquele modelo. Não use tokenizer de outro provedor nem “caracteres ÷ 4” para decidir corte.',code:CODE_API_2,hl:[0,5],foco:['tok','cont'],caminho:['tok','cont'],cfg:{contar:2}},
  {t:'Aplique a política de orçamento',d:'Orçamento = janela − max_tokens. Se não cabe, corte por prioridade: histórico, depois trechos menos relevantes, depois o anexo. A ordem é decisão de produto.',code:CODE_API_3,hl:[1],foco:['cont'],tipo:'mid',cfg:{janela:1,hist:1,colagem:30,contar:2}},
  {t:'Envie e leia o usage',d:'A resposta traz usage.input_tokens e usage.output_tokens (e campos de cache quando houver). É o número que vai para o seu painel de custo por rota.',code:CODE_API_4,hl:[6],foco:['mod','saida','fat'],caminho:['rot','mod','saida','fat']},
  {t:'Trate stop_reason "max_tokens" como falha',d:'O modelo não enxerga o max_tokens. Se o formato pedido é longo e o teto é baixo, a resposta é cortada e a saída já foi paga.',code:CODE_API_4,hl:[7,8],foco:['saida'],cfg:{maxTok:512}},
  {t:'Em Java',d:'O SDK Java tem o mesmo endpoint de contagem.',code:CODE_API_5,hl:[3,8],foco:['cont']}]},
 {titulo:'Alavancas de custo, uma por vez',intro:'Ligue uma alavanca, observe o Custo médio (ilustrativo) e os contadores de falha. Mude uma por vez, como num experimento.',passos:[
  {t:'Saída enxuta primeiro',d:'Se o consumidor é código, peça JSON curto. Como a saída custa mais, é a alavanca que mais derruba a conta no palco (de ~18 para ~10,5 créditos).',code:'# no prompt (não no max_tokens):\nResponda só com JSON: {"intencao": "...", "proximo_passo": "..."}',foco:['saida','fat'],cfg:{enxuto:true}},
  {t:'Cache no que se repete',d:'O system de 3.000 tokens é igual em todo pedido: lido do cache, sai a 10% (ilustrativo). Ajuda pouco aqui porque o grosso é histórico e saída. Mais no lab Prompt caching.',code:'# usage traz cache_creation_input_tokens e cache_read_input_tokens\n# se cache_read ficar em zero, algo muda no prefixo a cada pedido',foco:['sys','fat'],cfg:{cache:true}},
  {t:'Histórico: resumo ou últimos N',d:'O histórico inteiro faz o turno 10 pagar os 9 anteriores. Resumir estabiliza a entrada; o resumo custa uma chamada (no palco, feita pelo modelo pequeno).',code:'# pseudocódigo\nhistorico = [resumo_curto] + ultimo_turno',foco:['hist','tok'],tipo:'mid',cfg:{hist:2}},
  {t:'Modelo do tamanho da tarefa',d:'Tarefa simples no pequeno, complexa no grande. Com 1 em 3 complexas, o custo médio cai pela metade sem respostas fracas. Mandar tudo para o pequeno é mais barato e erra 1 em 3.',code:'# pseudocódigo\nmodelo = MODELO_GRANDE if eh_complexa(pedido) else MODELO_PEQUENO',foco:['rot','mod'],caminho:['rot','mod'],cfg:{modelo:2}},
  {t:'Corte contexto com evidência',d:'Menos trechos e system enxuto baixam a entrada, mas cortar o trecho que responde piora a qualidade. Meça com evals antes de cortar.',code:'# compare antes de cortar: mesma eval, k=6 vs k=3 trechos',foco:['docs','sys'],cfg:{docs:3,sysEnxuto:true}},
  {t:'Tudo junto e medido',d:'Contagem antes de enviar, saída enxuta, cache, resumo e roteamento: o custo médio fica perto de um quarto do ponto de partida (ilustrativo), sem recusas nem cortes.',code:'# acompanhe por rota: input_tokens, output_tokens,\n# cache_read_input_tokens, taxa de stop_reason == "max_tokens"',foco:['fat'],cfg:{sysEnxuto:true,cache:true,hist:2,enxuto:true,modelo:2,contar:2}}]}],

cenarios:[
 Q('Janela de 16k e histórico inteiro, conversas de 10 turnos. Quando aparecem as recusas?',['Nunca: 16k é bastante','Nos turnos finais de cada conversa','Desde o primeiro pedido','Aleatoriamente'],1,
  'A entrada cresce ~1,1k por turno (pergunta + resposta reenviadas). Do 8º turno em diante passa de 16k e a API recusa. Depois a conversa recomeça e o ciclo se repete.',
  {titulo:'Histórico inteiro em 16k',situacao:'Janela de 16k, histórico inteiro, sem contar antes de enviar.',skill:'janela',antes:{},setup:{janela:1},rotulo:'16k, histórico inteiro',
   ate:P=>(P.s.n||0)>=10,tempo:16,resultado:P=>{const r=(P.s.rec||[]).filter(x=>x.est).map(x=>x.turno);return `${P.c.estouro||0} recusa(s), nos turnos ${r.join(', ')||'—'}.`},
   erros:['Testar só com conversas curtas.','Achar que a janela “esquece” o antigo sozinha.']}),
 Q('Logs colados em 30% dos pedidos, português, e o app estima com “caracteres ÷ 4” antes de enviar. O que acontece?',['Nenhuma recusa: o app já conta','Ainda há recusas nos pedidos com log','Tudo fica recortado, sem recusas','Os pedidos ficam mais baratos'],1,
  'A estimativa foi calibrada para inglês; em português ela subestima. O app recorta até a estimativa caber, mas o número real ainda passa da janela.',
  {titulo:'Estimativa ÷4',situacao:'Janela 16k, últimos 3 turnos, 30% com log colado, conteúdo em português.',skill:'contar',antes:{janela:1,hist:1,colagem:30,contar:0},setup:{janela:1,hist:1,colagem:30,contar:1},rotulo:'estima ÷4',
   ate:P=>(P.s.n||0)>=10,tempo:16,resultado:P=>`${P.c.estouro||0} recusa(s) e ${P.c.recorte||0} recorte(s) em ${P.s.n} pedidos.`,
   erros:['Usar tokenizer de outro provedor como “aproximação boa”.','Calibrar a estimativa com amostras em inglês.']}),
 Q('Mesmo pedido, mas agora o app conta com o endpoint do provedor. O que muda?',['Nada','As recusas somem; alguns pedidos saem recortados','Os pedidos ficam mais caros que antes','A API passa a resumir sozinha'],1,
  'Com o número exato, o recorte para no ponto certo: histórico, trechos e o log são cortados até caber em janela − max_tokens. Recortar é degradação consciente; recusa é falha.',
  {titulo:'Contagem exata',situacao:'O mesmo cenário anterior, contando com o endpoint.',skill:'contar',antes:{janela:1,hist:1,colagem:30,contar:1},setup:{janela:1,hist:1,colagem:30,contar:2},rotulo:'conta com o endpoint',
   ate:P=>(P.s.n||0)>=10,tempo:16,resultado:P=>`${P.c.estouro||0} recusa(s), ${P.c.recorte||0} recorte(s).`,
   erros:['Contar e não ter política de corte definida.','Esquecer de reservar espaço para a saída.']}),
 Q('Para economizar, alguém baixa o max_tokens para 512 e mantém o pedido de prosa livre. O que acontece com as respostas?',['Ficam mais curtas e completas','São cortadas no meio, e a saída é cobrada','A API recusa','Nada muda'],1,
  'O modelo não vê o max_tokens: continua escrevendo a prosa de ~945 tokens e é interrompido em 512 (stop_reason "max_tokens"). Você paga 512 tokens de saída por uma resposta inútil.',
  {titulo:'max_tokens 512',situacao:'Prosa livre (~945 tokens em português), max_tokens 512.',skill:'saida',antes:{},setup:{maxTok:512},rotulo:'max_tokens 512',
   ate:P=>(P.s.n||0)>=4,tempo:8,resultado:P=>`${P.c.cortada||0} cortada(s) em ${P.s.n} pedidos; custo médio ${cr(media((P.s.rec||[]).slice(-12)))} cr.`,
   erros:['Usar max_tokens como controle de tamanho.','Não monitorar stop_reason.']}),
 Q('No ponto de partida, qual alavanca sozinha derruba mais o custo médio?',['Cache do system','Saída em JSON enxuto','System enxuto','Histórico dos últimos 3 turnos'],1,
  'Saída custa 5× a entrada no palco (ilustrativo) e a prosa tem ~945 tokens. JSON enxuto leva de ~18 para ~10,5 créditos; cache ou system enxuto ficam perto de 15.',
  {titulo:'Qual alavanca primeiro',situacao:'Ponto de partida; liga só a saída enxuta.',skill:'saida',antes:{},setup:{enxuto:true},rotulo:'saída enxuta',
   ate:P=>(P.s.n||0)>=12,tempo:18,resultado:P=>`Custo médio dos últimos 12: ${cr(media((P.s.rec||[]).slice(-12)))} cr (partida ≈ 18).`,
   erros:['Começar pelo cache só porque é o mais comentado.','Otimizar entrada quando a saída domina.']}),
 Q('Mesmo conteúdo, 12 trechos e últimos 3 turnos numa janela de 16k. Em inglês cabe. Em português:',['Cabe também','Passa a ser recusado na maioria dos pedidos','Fica só mais lento','Fica mais barato'],1,
  'Com o fator ilustrativo de ×1,35, a mesma informação ocupa mais tokens: ~16,4k na conversa já aquecida. Orçamento feito com amostras em inglês não vale para os seus usuários.',
  {titulo:'Inglês × português',situacao:'Janela 16k, 12 trechos, últimos 3 turnos, sem contar antes.',skill:'tokens',antes:{conteudo:0,janela:1,hist:1,docs:12},setup:{conteudo:1,janela:1,hist:1,docs:12},rotulo:'agora em português',
   ate:P=>(P.s.n||0)>=8,tempo:14,resultado:P=>`${P.c.estouro||0} recusa(s) em ${P.s.n} pedidos; maior entrada ${k(Math.max(0,...(P.s.rec||[]).map(r=>r.entrada)))}.`,
   erros:['Medir tokens com texto de exemplo em inglês.','Achar que o fator é o mesmo para qualquer tokenizer.']}),
 Q('Tudo vai para o modelo pequeno, e 1 em cada 3 tarefas é complexa. O que o palco mostra?',['Custo menor e tudo certo','Custo bem menor, mas 1 em 3 respostas fracas','Custo maior','Recusas'],1,
  'O pequeno resolve as simples e falha nas complexas. Custo por pedido cai; custo por tarefa concluída pode subir, porque as fracas viram retrabalho. Roteie por tarefa.',
  {titulo:'Pequeno em tudo',situacao:'Tarefas mistas, modelo pequeno sempre.',skill:'modelo',antes:{},setup:{modelo:1},rotulo:'pequeno sempre',
   ate:P=>(P.s.n||0)>=9,tempo:14,resultado:P=>`${P.c.fraca||0} fraca(s) em ${P.s.n}; custo médio ${cr(media((P.s.rec||[]).slice(-12)))} cr.`,
   erros:['Comparar só custo por pedido.','Trocar de modelo sem eval por tipo de tarefa.']})],

skills:[
 {id:'tokens',nome:'BPE e tokens por tipo de conteúdo',curto:'Tokens',
  main:Q('O orçamento de 16k foi feito com textos em inglês. Os usuários escrevem em português. Com 12 trechos e os últimos 3 turnos, o que acontece?',['Cabe igual','A maioria dos pedidos passa da janela e é recusada','Só fica mais lento'],1,'O mesmo conteúdo em português gera mais tokens (fator ilustrativo ×1,35).',
   {antes:{conteudo:0,janela:1,hist:1,docs:12},setup:{conteudo:1,janela:1,hist:1,docs:12},rotulo:'português em 16k',ate:P=>(P.s.n||0)>=6,tempo:12,resultado:P=>`${P.c.estouro||0} recusa(s) em ${P.s.n}.`}),
  nar:Q('No BPE de brinquedo (treinado em inglês), por que “custo” vira 5 tokens e “cost” vira 1?',['Porque português é mais longo','Porque “cost” é frequente no corpus e ganhou merges; “custo” não','Porque o BPE ignora acentos'],1,'Quem aparece muito no treino ganha merges e vira peça grande.'),
  devil:Q('“Basta trocar o tokenizer por um treinado em português e o problema some.” Concorda?',['Sim','Não: o tokenizer é do modelo, não seu; você mede e orça com o que o provedor usa','Sim, se o texto for curto'],1,'Na API você não escolhe tokenizer: conta com o do modelo e ajusta o orçamento.'),
  explica:'O BPE aprende merges dos pares mais frequentes do corpus de treino e os aplica na mesma ordem para codificar. Texto frequente no treino (inglês comum) vira poucas peças; português, código, dígitos, acentos (2 bytes) e emojis (4 bytes) quebram em mais tokens. A proporção exata depende do tokenizer: <b>meça com o contador do provedor</b>.',
  reteste:Q('Quantos tokens o BPE de brinquedo dá para “tokenização”?',['1','3','9','11'],2,'“▁token” + i + z + a + 4 bytes de “çã” + o = 9.'),
  tarefa:{texto:'Os usuários escrevem em <b>português</b>. Mantendo <b>janela de 16k</b>, <b>últimos 3 turnos</b>, <b>pelo menos 8 trechos</b> e <b>sem contar antes</b>, faça os <b>12 últimos pedidos</b> saírem sem nenhuma recusa.',
   setup:{conteudo:1,janela:1,hist:1,docs:12,contar:0},restricao:c=>c.conteudo>=1&&c.janela<=1&&c.hist===1&&c.docs>=8&&c.contar===0,
   check:P=>{const r=ult(P,12);return !!r&&!r.some(x=>x.est||x.rec)},
   dica:'Refaça a conta em tokens de português: cada trecho tem 810, não 600. O que mais da entrada você pode encolher sem perder trechos demais?',ok:'Orçamento refeito no idioma real: a mesma informação cabe com menos trechos ou um system mais enxuto.'}},
 {id:'saida',nome:'Entrada × saída e max_tokens',curto:'Saída',
  main:Q('Prosa livre de ~945 tokens e max_tokens 512. O que acontece?',['Respostas mais curtas e completas','Todas cortadas, e a saída é cobrada','A API recusa'],1,'max_tokens corta; não encurta.',
   {setup:{maxTok:512},rotulo:'max_tokens 512',ate:P=>(P.s.n||0)>=3,tempo:8,resultado:P=>`${P.c.cortada||0} cortada(s) em ${P.s.n}.`}),
  nar:Q('O modelo enxerga o max_tokens e ajusta o tamanho da resposta?',['Sim','Não: ele é interrompido ao atingir o teto (stop_reason "max_tokens")','Só com temperatura 0'],1,'Tamanho se pede no prompt; max_tokens é teto de segurança.'),
  devil:Q('“Saída e entrada custam igual; o que pesa é o tamanho do contexto.” Concorda?',['Sim','Não: em geral o token de saída custa várias vezes o de entrada, e o raciocínio (thinking) também conta como saída','Só em modelos pequenos'],1,'Saída é gerada um token por vez e costuma ter preço maior; confira a tabela do provedor.'),
  explica:'Entrada é processada em paralelo; saída é gerada token a token e costuma custar várias vezes mais. Para gastar menos saída, <b>peça um formato curto</b> (JSON, rótulo) no prompt. <b>max_tokens</b> é um teto que corta: dimensione com folga e trate <code>stop_reason: "max_tokens"</code> como falha.',
  reteste:Q('Um extrator devolve JSON quebrado de vez em quando. Primeiro suspeito?',['Temperatura','Resposta cortada em max_tokens','Tokenizer'],1,'JSON quebrado no fim é sintoma clássico de corte.'),
  tarefa:{texto:'O classificador interno roda com <b>max_tokens no máximo 512</b>. Faça os <b>10 últimos pedidos</b> saírem <b>sem nenhuma resposta cortada</b>.',
   setup:{maxTok:512,enxuto:false},restricao:c=>c.maxTok<=512,
   check:P=>{const r=ult(P,10);return !!r&&!r.some(x=>x.cort||x.est)},
   dica:'O teto não pode subir. O que faz a resposta caber nele: o teto ou o pedido?',ok:'Formato curto pedido no prompt: a resposta cabe no teto, e a parte cara da conta encolhe.'}},
 {id:'janela',nome:'Janela de contexto como orçamento',curto:'Janela',
  main:Q('Janela 16k, histórico inteiro. Em que turno começam as recusas?',['1º','Por volta do 8º','Nunca'],1,'O histórico cresce ~1,1k por turno.',
   {setup:{janela:1},rotulo:'histórico inteiro',ate:P=>(P.s.n||0)>=9,tempo:14,resultado:P=>`${P.c.estouro||0} recusa(s).`}),
  nar:Q('O que entra na conta da janela?',['Só a pergunta','System, histórico, trechos, pergunta e espaço para a resposta','Só o histórico'],1,'Tudo disputa o mesmo espaço.'),
  devil:Q('“Com uma janela grande, basta mandar o histórico inteiro sempre.” Concorda?',['Sim','Não: cada token reenviado é pago a cada turno, e a janela continua sendo um teto','Sim, se tiver cache'],1,'Caber não é ser barato; e conversas longas acabam no teto.'),
  explica:'A janela é um <b>orçamento por chamada</b>: reserve a resposta (max_tokens), fixe o essencial (system) e dê um teto ao que cresce. O histórico inteiro faz cada turno pagar todos os anteriores e estoura no fim da conversa; <b>resumo</b> ou <b>últimos N turnos</b> estabilizam a entrada.',
  reteste:Q('O usuário cita no turno 25 um número de pedido dito no turno 2, e a política é “últimos 3 turnos”. Risco?',['Nenhum','O número saiu do contexto; resumo que preserva entidades ou busca no histórico resolve','A API recusa'],1,'Toda política de corte perde algo; escolha o que preservar.'),
  tarefa:{texto:'Com <b>janela de 16k</b>, <b>pelo menos 4 trechos</b>, <b>system verboso</b> e <b>prosa livre</b>, faça os <b>12 últimos pedidos</b> saírem <b>sem recusa e sem recorte</b>.',
   setup:{janela:1,hist:0,contar:0},restricao:c=>c.janela<=1&&c.docs>=4&&!c.sysEnxuto&&!c.enxuto,
   check:P=>{const r=ult(P,12);return !!r&&!r.some(x=>x.est||x.rec)},
   dica:'O que cresce a cada turno sem teto? Dê um teto a ele.',ok:'Histórico com teto: a entrada fica estável do 1º ao 10º turno.'}},
 {id:'contar',nome:'Contar antes de enviar',curto:'Contar',
  main:Q('30% dos pedidos trazem log colado, conteúdo em português, e o app estima com caracteres ÷ 4. Recusas somem?',['Sim','Não: a estimativa subestima e alguns pedidos ainda passam da janela','Só se o log for curto'],1,'÷4 foi calibrado para inglês.',
   {antes:{janela:1,hist:1,colagem:30,contar:0},setup:{janela:1,hist:1,colagem:30,contar:1},rotulo:'estima ÷4',ate:P=>(P.s.n||0)>=10,tempo:16,resultado:P=>`${P.c.estouro||0} recusa(s), ${P.c.recorte||0} recorte(s).`}),
  nar:Q('O que o endpoint de contagem do provedor devolve?',['O custo em dólares','Os tokens de entrada exatos para aquele modelo','Uma estimativa por caracteres'],1,'Na API da Anthropic: input_tokens, específico do modelo.'),
  devil:Q('“Contar antes é desperdício: uma chamada a mais por pedido.” Concorda?',['Sim, sempre','Depende: se o tamanho varia (anexos, logs, RAG), a contagem evita recusa; se é fixo e já medido, pode dispensar','Nunca dispense'],1,'É um trade-off: chamada extra × recusa e corte às cegas.'),
  explica:'Pedidos de tamanho variável precisam de <b>contagem exata</b> antes de enviar: <code>messages.count_tokens</code> (endpoint <code>/v1/messages/count_tokens</code>) com o mesmo modelo. Com o número, aplique a política: orçamento = janela − max_tokens; corte histórico, depois trechos, depois o anexo; reconte. Estimativas (÷4, tokenizer de outro provedor) erram mais em português, código e números.',
  reteste:Q('Você trocou de modelo e o recorte voltou a falhar. Primeiro passo?',['Nada muda','Recontar: a contagem é específica do modelo','Subir a temperatura'],1,'Tokenizers mudam entre famílias e versões.'),
  tarefa:{texto:'<b>30% dos pedidos</b> trazem log colado, em <b>português</b>, com <b>janela de 16k</b>. Faça os <b>10 últimos pedidos</b> saírem <b>sem nenhuma recusa</b>, com o app recortando quando precisar.',
   setup:{janela:1,hist:1,colagem:30,contar:1,conteudo:1},restricao:c=>c.colagem>=30&&c.conteudo>=1&&c.janela<=1,
   check:P=>{const r=ult(P,10);return !!r&&!r.some(x=>x.est)&&r.some(x=>x.rec)},
   dica:'O app já tenta recortar. Em que número ele confia para decidir?',ok:'Recorte decidido com a contagem do próprio provedor: degradação consciente em vez de recusa.'}},
 {id:'custo',nome:'Cortar entrada: cache e histórico',curto:'Entrada',
  main:Q('Ligando só o cache do system (3.000 tokens) no ponto de partida, o custo médio cai…',['Para um décimo','Um pouco (de ~18 para ~15)','Nada'],1,'O cache só barateia o prefixo que se repete; histórico, trechos e saída continuam.',
   {antes:{},setup:{cache:true},rotulo:'só o cache',ate:P=>(P.s.n||0)>=10,tempo:14,resultado:P=>`Custo médio ${cr(media((P.s.rec||[]).slice(-12)))} cr.`}),
  nar:Q('Qual parte do pedido o cache de prefixo barateia?',['Tudo','Só a parte inicial idêntica entre pedidos (system, ferramentas, documentos fixos)','Só a saída'],1,'Prefixo idêntico, antes do que muda.'),
  devil:Q('“Resumir o histórico sempre compensa.” Concorda?',['Sim','Não: o resumo é outra chamada e perde detalhe; compensa em conversas longas','Sim, desde que use o modelo grande'],1,'Resumo tem custo e risco próprios.'),
  explica:'Separe o que <b>se repete igual</b> (system, ferramentas): cache. Do que <b>cresce</b> (histórico): resumo ou últimos N. Do que <b>varia</b> (trechos): k menor com eval. Cada alavanca ataca uma parcela; meça o custo médio antes e depois, uma por vez. Detalhes de cache: lab <b>Prompt caching</b>.',
  reteste:Q('O cache nunca é lido (cache_read_input_tokens = 0). Causa provável?',['Modelo pequeno','Algo muda no prefixo a cada pedido (data, id, ordem de ferramentas)','Histórico grande'],1,'Prefixo precisa ser idêntico byte a byte.'),
  tarefa:{texto:'A resposta é para o cliente (<b>prosa livre</b>), o <b>system verboso</b> é obrigatório, <b>pelo menos 6 trechos</b> e <b>modelo grande</b>. Deixe o <b>custo médio dos 12 últimos pedidos ≤ 13 créditos</b>, sem recusa.',
   setup:{},restricao:c=>!c.enxuto&&!c.sysEnxuto&&c.docs>=6&&c.modelo===0,
   check:P=>{const r=ult(P,12);return !!r&&!r.some(x=>x.est)&&media(r)<=13},
   dica:'Só uma alavanca não basta. O que no pedido se repete igual, e o que cresce a cada turno?',ok:'Cache no que se repete e teto no que cresce: a entrada ficou barata sem mexer na resposta.'}},
 {id:'modelo',nome:'Modelo do tamanho da tarefa',curto:'Modelo',
  main:Q('Tarefas mistas (1 em 3 complexa) e tudo no modelo pequeno. O que aparece?',['Tudo certo e barato','Barato, mas 1 em 3 respostas fracas','Recusas'],1,'O pequeno falha nas complexas.',
   {setup:{modelo:1},rotulo:'pequeno sempre',ate:P=>(P.s.n||0)>=6,tempo:10,resultado:P=>`${P.c.fraca||0} fraca(s) em ${P.s.n}.`}),
  nar:Q('Como comparar dois modelos em custo?',['Preço por token','Custo por tarefa concluída, contando refações','Tamanho do modelo'],1,'Pedido barato que falha não é barato.'),
  devil:Q('“Roteamento é sempre melhor que um modelo só.” Concorda?',['Sim','Não: precisa de um jeito confiável de saber qual tarefa é complexa; classificar errado gera resposta fraca, e cada modelo tem seu cache','Sim, com 3 modelos'],1,'Roteador é mais uma peça que erra e precisa de eval.'),
  explica:'Modelo menor para tarefa simples e verificável; maior para a complexa. Compare <b>custo por tarefa concluída</b>, não por pedido. Roteamento exige um critério confiável (tipo de tarefa conhecido pelo app, ou um classificador que também é avaliado) e evals por rota.',
  reteste:Q('O roteador manda diagnósticos para o modelo pequeno por engano. Sinal em produção?',['Custo sobe','Queda de qualidade e mais reaberturas na rota de diagnóstico','Nenhum'],1,'Monitore qualidade por rota.'),
  tarefa:{texto:'Tarefas <b>mistas</b>, resposta em <b>prosa</b> para o cliente e <b>pelo menos 6 trechos</b>. Faça os <b>12 últimos pedidos</b> saírem <b>sem resposta fraca</b> e com <b>custo médio ≤ 10 créditos</b>.',
   setup:{modelo:1},restricao:c=>c.tarefa===1&&!c.enxuto&&c.docs>=6,
   check:P=>{const r=ult(P,12);return !!r&&!r.some(x=>x.fraca||x.est)&&media(r)<=10},
   dica:'O grande em tudo acerta, mas fica caro; o pequeno em tudo é barato e erra. Precisa ser um ou outro?',ok:'Cada tarefa no modelo do seu tamanho: custo menor sem respostas fracas.'}}],

diagnostico:[
 Q('A mesma frase em português, comparada ao inglês, tende a gerar…',['Menos tokens','Mais tokens','Exatamente os mesmos','Não sei'],1,'',{skill:'tokens'}),
 Q('Para a resposta sair mais curta, o melhor é…',['Baixar o max_tokens','Pedir um formato curto no prompt','Subir a temperatura','Não sei'],1,'',{skill:'saida'}),
 Q('Num chat com histórico inteiro, o custo do 10º turno, comparado ao 1º, é…',['Igual','Maior, porque reenvia os turnos anteriores','Menor, por causa do cache','Não sei'],1,'',{skill:'janela'}),
 Q('Para saber quantos tokens um pedido terá num modelo específico, o mais confiável é…',['Caracteres ÷ 4','O tokenizer de outro provedor','O endpoint de contagem do próprio provedor, com o mesmo modelo','Não sei'],2,'',{skill:'contar'}),
 Q('Mandar todas as tarefas para o modelo menor sempre reduz o custo por tarefa concluída?',['Sim','Não necessariamente: respostas fracas viram retrabalho','Só se tiver cache','Não sei'],1,'',{skill:'modelo'})],

final:{pergunta:Q('Português, logs colados, janela 16k, max_tokens 512 com prosa e tudo no modelo pequeno. O que você ataca <b>primeiro</b>?',['O custo, trocando para o modelo grande','As falhas: contar com o endpoint (recusas), formato curto (cortes) e roteamento (fracas); depois o custo','O cache','Subir a janela'],1,'Primeiro o que entrega resposta errada ou nenhuma; depois a conta. Cada falha tem a sua alavanca.',
  {setup:{conteudo:1,colagem:20,janela:1,hist:0,contar:1,maxTok:512,modelo:1,tarefa:1},rotulo:'assistente em pane',tempo:5}),
 tarefa:{texto:'Recupere o assistente: <b>12 últimos pedidos</b> sem <b>recusa</b>, sem <b>corte</b>, sem <b>resposta fraca</b> e com <b>custo médio ≤ 7 créditos</b>. Mantidos: <b>português</b>, <b>20% de logs colados</b>, <b>janela de 16k</b>, <b>max_tokens ≤ 512</b>, <b>tarefas mistas</b> e <b>pelo menos 4 trechos</b>.',
  setup:{conteudo:1,colagem:20,janela:1,hist:0,contar:1,maxTok:512,modelo:1,tarefa:1},restricao:c=>c.conteudo>=1&&c.colagem>=20&&c.janela<=1&&c.maxTok<=512&&c.tarefa===1&&c.docs>=4,
  check:P=>{const r=ult(P,12);return !!r&&!r.some(x=>x.est||x.cort||x.fraca)&&media(r)<=7},
  dica:'Três falhas, três alavancas: em que número o recorte confia, o que faz a resposta caber no teto e quem atende cada tipo de tarefa. Depois olhe o custo.',
  ok:'Contagem exata, formato curto e roteamento: nenhuma falha, e a conta caiu para uma fração do ponto de partida.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários didáticos com o Agendê, app fictício. Números ilustrativos.',itens:[
  ['Case 1 · Simples: a planilha que errou o orçamento','<p><b>Contexto.</b> O time estimou o custo mensal contando caracteres ÷ 4 em prompts de exemplo em inglês. <b>Problema.</b> A primeira fatura veio bem acima. <b>Diagnóstico.</b> Usuários escrevem em português e colam logs; histórico reenviado inteiro. <b>Solução.</b> Medir <code>usage.input_tokens</code> e <code>output_tokens</code> reais por rota durante uma semana e refazer o orçamento com esses números. <b>Lição.</b> Orçamento se faz com tokens medidos do conteúdo real.</p>'],
  ['Case 2 · Profissional: recusas no fim da conversa','<p><b>Contexto.</b> Erros de requisição aparecem só em conversas longas. <b>Diagnóstico.</b> Histórico inteiro passa da janela nos turnos finais. <b>Solução.</b> Contar antes de enviar com o endpoint, orçamento = janela − max_tokens, resumo do histórico preservando entidades (números de pedido, datas). <b>Evidência.</b> Zero recusas; taxa de recorte monitorada; eval de conversas longas estável.</p>'],
  ['Case 3 · Complexo: cortar a conta pela metade sem perder qualidade','<p><b>Contexto.</b> Diretoria pede corte de custo. <b>Abordagem.</b> Perfil de tokens por rota (entrada, saída, cache). A saída dominava: classificadores devolviam explicação que ninguém lia. Passo 1: JSON enxuto. Passo 2: cache do system. Passo 3: roteamento das consultas simples para o modelo menor, com eval por rota. <b>Trade-off.</b> Mais peças (roteador, resumo) para operar e monitorar. <b>Lição.</b> Uma alavanca por vez, medindo custo por tarefa concluída.</p>']]}]},
 {tipo:'grupo',titulo:'Erros, limites e trade-offs',blocos:[
  {tipo:'acordeao',titulo:'Erros comuns',itens:[
   ['Estimar com caracteres ou com o tokenizer de outro provedor','<p>Erra para baixo em português, código e números. Use o contador do provedor com o mesmo modelo.</p>'],
   ['Usar max_tokens para encurtar','<p>Corta e cobra. Peça o formato curto no prompt.</p>'],
   ['Histórico inteiro para sempre','<p>Custo por turno cresce e a conversa longa estoura. Dê um teto.</p>'],
   ['Otimizar a parcela errada','<p>Cache não ajuda se a saída domina. Faça o perfil de tokens antes.</p>'],
   ['Comparar custo por pedido','<p>Pedido barato que falha custa retrabalho. Compare por tarefa concluída.</p>']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Você ganha','Você paga'],rows:[
   ['Contagem exata antes de enviar','Uma chamada a mais por pedido'],
   ['Resumo do histórico','Chamada de resumo e perda de detalhe'],
   ['Saída enxuta','Menos explicação para quem lê'],
   ['Cache de prefixo','Disciplina para manter o prefixo idêntico'],
   ['Roteamento','Um classificador (ou regra) que também erra e precisa de eval']]}]},
 {tipo:'grupo',titulo:'Banca: o colega cético pergunta',blocos:[{tipo:'revelar',intro:'Responda em voz alta antes de abrir.',itens:[
  {q:'Por que o mesmo texto custa mais em português?',partes:[['Resposta','O tokenizer aprendeu merges com corpus dominado por inglês: palavras em português quebram em mais pedaços, e acentos ocupam 2 bytes.'],['Onde ver','Passos “BPE de brinquedo” e o Lab.'],['Pergunta de volta','E como você mede o seu caso, em vez de chutar um fator?','mid']]},
  {q:'Por que não baixar o max_tokens para economizar?',partes:[['Resposta','O modelo não vê o teto: é cortado e a saída já foi paga.'],['Onde ver','Cena 5 e cenário “max_tokens 512”.'],['Pergunta de volta','Então o que encurta a resposta?','mid']]},
  {q:'Cache resolve o custo?',partes:[['Resposta','Só da parte que se repete igual. Histórico que cresce e saída longa continuam.'],['Onde ver','Habilidade “Cortar entrada”.'],['Pergunta de volta','Qual parcela domina o seu pedido?','mid']]}]}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Token · vocabulário · BPE (merges, ordem) · bytes UTF-8 · marcador ▁'],
  ['Dependentes','Tipo de conteúdo · entrada × saída · janela como orçamento · max_tokens · stop_reason'],
  ['Avançados','Contagem pelo provedor · política de recorte · resumo de histórico · cache de prefixo · roteamento · custo por tarefa concluída'],
  ['Labs vizinhos','LLM por dentro (pré-requisito) · Prompt e contexto · LLMOps · Prompt caching']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['BPE','Byte Pair Encoding: aprende merges dos pares mais frequentes e os aplica em ordem.'],
  ['Merge','Regra “junte A e B num símbolo só”, com uma posição na ordem.'],
  ['count_tokens','Endpoint da API da Anthropic que conta os tokens de entrada de um pedido para um modelo.'],
  ['usage','Campo da resposta com input_tokens, output_tokens e, quando houver, tokens de cache.'],
  ['stop_reason','Motivo da parada; "max_tokens" indica resposta cortada pelo teto.'],
  ['Orçamento de janela','Janela − max_tokens: o espaço que a entrada pode ocupar.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  'Sennrich, Haddow e Birch, “Neural Machine Translation of Rare Words with Subword Units” (ACL 2016): o BPE aplicado a subpalavras.',
  'Kudo e Richardson, “SentencePiece” (2018): o marcador ▁ de início de palavra.',
  '<a href="https://docs.anthropic.com/en/docs/build-with-claude/token-counting">Token counting (Anthropic)</a>, consultado em dez/2026.',
  'Documentação dos SDKs oficiais da Anthropic (Python e Java): <code>messages.count_tokens</code>, <code>usage</code>, <code>stop_reason</code>.',
  'Preços: consulte a página oficial do seu provedor; este lab não usa preços reais.']}]
};

window.TEMA.labExtra=function(box,{el,H}){
 const ta=el('textarea',{'aria-label':'Texto para tokenizar',style:'width:100%;min-height:80px;background:var(--s2);color:var(--ink);border:1px solid var(--line);border-radius:10px;padding:10px;font:15px/1.5 inherit'});
 ta.value='the tokens cost';
 const tk=el('div',{style:'display:flex;flex-wrap:wrap;gap:4px'}),info=H('p','muted','');
 const run=()=>{const t=codificar(ta.value);tk.replaceChildren(...t.map((x,i)=>el('span',{class:'chip'+(i%2?' mid':''),style:'font-family:JetBrains Mono,monospace;white-space:pre'},x)));
  const ch=[...ta.value].length;info.innerHTML=`<b>${t.length}</b> tokens de brinquedo para <b>${ch}</b> caracteres (${utf8(ta.value).length} bytes). Bytes de acentos e emojis aparecem como &lt;C3&gt;. Contagem real: o endpoint do seu provedor.`};
 const ex=[['inglês','the tokens cost'],['português','o custo do token'],['acentos','tokenização'],['números','total = 1234567'],['código','if (x == 10) { return; }'],['emoji','custo 🙂']];
 const bt=el('div',{class:'row',style:'flex-wrap:wrap'},...ex.map(([l,v])=>el('button',{class:'seg',on:{click:()=>{ta.value=v;run()}}},l)));
 ta.addEventListener('input',run);
 const lista=el('div',{style:'display:flex;flex-wrap:wrap;gap:4px'},...MERGES.map((m,i)=>el('span',{class:'chip',style:'font-family:JetBrains Mono,monospace;white-space:pre'},(i+1)+'. '+m[0]+' + '+m[1]+' ('+m[2]+'×)')));
 box.append(H('h3',null,'BPE de brinquedo'),H('p','muted','Treinado em 8 palavras em inglês, 12 merges (os do passo a passo). Escolha um exemplo ou escreva.'),bt,ta,tk,info,H('h3',null,'Merges aprendidos, em ordem'),lista);run()};
})();
