/* Tema: Memória de agentes (trabalho × longo prazo). Simulação didática: tokens, janela e tamanhos ilustrativos; não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const fk=n=>n>=1000?(n/1000).toFixed(1).replace('.',',').replace(',0','')+'k':String(Math.round(n));

/* tamanhos ilustrativos (tokens) */
const TOK={SYS:800,MSG:100,TURNO:900,RESUMO:300,FATO:60,BRUTO:200};
const WM=['histórico inteiro','janela deslizante','resumo + recentes'];
const EXT=['nada','todo turno (episódico)','só fatos (semântico)'];
const BUS=['nenhuma','por recência','por relevância'];
const NOME={ana:'Ana',beto:'Beto'};
const CH={quadro:'quadro',loja:'loja',pedal:'pedal',horario:'horário'};

/* roteiro fixo e determinístico: 3 sessões por ciclo (Ana, Beto, Ana de novo). Personagens e loja fictícios. */
const ROT=[
 {u:'ana',s:1,tipo:'chat',txt:'Quero agendar uma revisão da bike.'},
 {u:'ana',s:1,tipo:'fato',k:'quadro',v:'M',txt:'Meu quadro é tamanho M.'},
 {u:'ana',s:1,tipo:'fato',k:'loja',v:'Centro',sim:.9,txt:'Sempre retiro na loja Centro.'},
 {u:'ana',s:1,tipo:'fato',k:'pedal',v:'clip',txt:'Uso pedal clip.'},
 {u:'ana',s:1,tipo:'chat',txt:'Quanto tempo leva a revisão?'},
 {u:'ana',s:1,tipo:'fato',k:'horario',v:'manhã',txt:'Prefiro horário de manhã.'},
 {u:'ana',s:1,tipo:'chat',txt:'Vocês trocam a corrente também?'},
 {u:'ana',s:1,tipo:'chat',txt:'E a pastilha de freio?'},
 {u:'ana',s:1,tipo:'perg',k:'quadro',txt:'Qual tamanho de quadro eu uso mesmo?'},
 {u:'ana',s:1,tipo:'fato',k:'loja',v:'Norte',sim:.7,txt:'Mudei: agora retiro na loja Norte.'},
 {u:'ana',s:1,tipo:'perg',k:'loja',txt:'Em qual loja eu retiro?'},
 {u:'ana',s:1,tipo:'apagar',k:'horario',txt:'Pode esquecer meu horário preferido.'},
 {u:'beto',s:2,tipo:'chat',txt:'Oi, quero uma bike nova.'},
 {u:'beto',s:2,tipo:'perg',k:'quadro',txt:'Qual quadro vocês têm anotado para mim?'},
 {u:'beto',s:2,tipo:'fato',k:'quadro',v:'L',txt:'Meu quadro é L.'},
 {u:'ana',s:3,tipo:'chat',txt:'Voltei! A bike chegou?'},
 {u:'ana',s:3,tipo:'perg',k:'quadro',txt:'Lembra meu tamanho de quadro?'},
 {u:'ana',s:3,tipo:'perg',k:'loja',txt:'Onde eu retiro mesmo?'},
 {u:'ana',s:3,tipo:'perg',k:'horario',txt:'Qual meu horário preferido?'}];
const NT=ROT.length;

const EXPL={
 'respondeu':'Turno sem fato para lembrar: só conversa.',
 'anotado':'O usuário declarou ou mudou um fato; a conversa registra, e o extrator decide o que vai para o longo prazo.',
 'da conversa':'O fato ainda está na memória de trabalho (turnos recentes ou resumo desta sessão).',
 'da memória':'O fato veio da memória de longo prazo, do próprio usuário e na versão atual.',
 'não sabia':'Ninguém disse isso a este usuário (ou ele pediu para esquecer): perguntar é a resposta certa.',
 'esqueceu':'O fato foi dito, mas não está nos turnos recentes, no resumo nem nas memórias recuperadas. O assistente pergunta de novo.',
 'fato vencido':'A memória trouxe um valor antigo: substituído depois, ou que o usuário pediu para esquecer.',
 'outro usuário':'A única pista no contexto era de outro usuário: resposta errada e vazamento.',
 'estouro':'O contexto passou da janela do modelo. No palco a chamada falha; se o app cortasse o começo em silêncio, perderia o system ou fatos antigos.'};
const CURTO={'respondeu':'respondeu','anotado':'anotou','da conversa':'da conversa','da memória':'da memória LP','não sabia':'perguntou','esqueceu':'esqueceu','fato vencido':'fato vencido','outro usuário':'dado alheio','estouro':'estourou'};

/* memória de trabalho: o que a conversa atual ainda mostra ao modelo */
function trabalho(c,prev){
 const rec=c.wm===0?prev:prev.slice(-c.janela);
 const resumo=c.wm===2&&prev.length>c.janela;
 const fonte=resumo?prev:rec;const fatos={};
 fonte.forEach(t=>{if(t.tipo==='fato')fatos[t.k]=t.v;else if(t.tipo==='apagar')fatos[t.k]=null});
 return {rec,resumo,fatos}}

/* memória de longo prazo: busca */
function buscar(c,s,T){
 if(!c.extrair||!c.busca)return [];
 const cand=s.lt.filter(it=>c.escopo?it.u===T.u:true);
 if(c.busca===1)return cand.slice().sort((a,b)=>b.t-a.t).slice(0,c.k);
 if(T.tipo!=='perg')return [];
 return cand.filter(it=>it.k===T.k).sort((a,b)=>(b.sim-a.sim)||(a.t-b.t)).slice(0,c.k)}

/* extrator: o que gravar depois do turno */
function gravar(c,s,T){
 if(c.extrair===1){s.lt.push({u:T.u,k:T.k,v:T.tipo==='fato'?T.v:null,raw:true,t:s.i,sim:T.tipo==='fato'?(T.sim||1):T.tipo==='apagar'?.6:.5,txt:T.txt});return true}
 if(c.extrair===2){
  if(T.tipo==='fato'){if(c.atualizar)s.lt=s.lt.filter(it=>!(it.u===T.u&&it.k===T.k));s.lt.push({u:T.u,k:T.k,v:T.v,t:s.i,sim:T.sim||1});return true}
  if(T.tipo==='apagar'&&c.atualizar){s.lt=s.lt.filter(it=>!(it.u===T.u&&it.k===T.k));return true}}
 return false}

function turno(P,silent){const c=P.cfg,s=P.s;
 const idx=s.i%NT,cyc=Math.floor(s.i/NT),T=ROT[idx],sk=cyc*3+T.s;
 if(s.sk!==sk){s.sk=sk;s.sess=[]}
 const W=trabalho(c,s.sess);const inj=buscar(c,s,T);
 const ctx=TOK.SYS+TOK.MSG+(W.resumo?TOK.RESUMO:0)+W.rec.length*TOK.TURNO+inj.reduce((a,it)=>a+(it.raw?TOK.BRUTO:TOK.FATO),0);
 const estouro=ctx>c.limite*1000;const vaz=inj.some(it=>it.u!==T.u);
 const verd=s.verdade[T.u];let tone='ok',motivo=T.tipo==='chat'?'respondeu':T.tipo==='perg'?'':'anotado',resp=T.tipo==='chat'?'respondeu':T.tipo==='fato'?'anotado':T.tipo==='apagar'?'esquecido':'';
 if(estouro){tone='fail';motivo='estouro';resp='erro'}
 else if(T.tipo==='perg'){const truth=verd[T.k],nm=CH[T.k];
  if(T.k in W.fatos){motivo='da conversa';resp=nm+': '+(W.fatos[T.k]||'?')}
  else{const own=inj.filter(it=>it.u===T.u&&it.k===T.k&&it.v!=null).map(it=>it.v);
   const other=inj.filter(it=>it.u!==T.u&&it.k===T.k&&it.v!=null).map(it=>it.v);
   const velho=own.find(v=>v!==truth);
   if(velho!==undefined){tone='fail';motivo='fato vencido';resp=nm+': '+velho}
   else if(own.length){motivo='da memória';resp=nm+': '+truth}
   else if(other.length){tone='fail';motivo='outro usuário';resp=nm+': '+other[0]}
   else if(truth===undefined){motivo='não sabia';resp=nm+': ?'}
   else{tone='mid';motivo='esqueceu';resp='repergunta'}}}
 if(vaz)tone='fail';
 /* verdade e gravação acontecem depois da resposta */
 if(T.tipo==='fato')verd[T.k]=T.v;else if(T.tipo==='apagar')delete verd[T.k];
 const gravou=gravar(c,s,T);if(s.lt.length>400)s.lt.splice(0,s.lt.length-400);
 s.sess.push(T);s.i++;
 const rec={n:s.i,idx,cyc,u:T.u,ses:T.s,tipo:T.tipo,k:T.k,txt:T.txt,tone,motivo,resp,ctx,estouro,vaz,resumo:W.resumo,wmN:W.rec.length,
  inj:inj.map(it=>({u:it.u,k:it.k,v:it.v,raw:!!it.raw,txt:it.txt})),silent:!!silent};
 s.ult=rec;s.hist.push(rec);if(s.hist.length>80)s.hist.shift();
 if(silent)return;
 P.count('turnos');if(estouro)P.count('estouro');if(motivo==='esqueceu')P.count('esq');if(motivo==='fato vencido')P.count('desat');if(vaz)P.count('vaz');
 P.win('resp',tone);P.log('turno',{n:rec.n,u:T.u,tipo:T.tipo,motivo,ctx,vaz});
 const ativoLP=c.extrair&&c.busca;
 P.send('usuario','app','ok',()=>{
  if(ativoLP)P.send('memoria','busca',inj.length?'ok':'blocked',()=>P.send('busca','contexto',vaz?'fail':inj.length?'ok':'blocked'));
  P.send('app','historico','ok',()=>{
   const segue=()=>P.send('contexto','modelo',estouro?'fail':'ok',()=>P.send('modelo','resposta',tone,()=>{
    if(c.extrair)P.send('resposta','extrator','ok',()=>P.send('extrator','memoria',gravou?(c.extrair===1||!c.atualizar?'mid':'ok'):'blocked'))}));
   if(c.wm===2)P.send('historico','resumo',W.resumo?'mid':'blocked',()=>P.send('resumo','contexto',estouro?'fail':'ok',segue));
   else P.send('historico','contexto',estouro?'fail':'ok',segue)})})}

/* janela de verificação: o último ciclo completo (19 turnos, 3 sessões) */
function ultimoCiclo(P){const h=(P.s.hist||[]).filter(r=>!r.silent);
 for(let j=h.length-1;j>=0;j--)if(h[j].idx===NT-1){const a=h.slice(j-NT+1,j+1);
  if(j-NT+1>=0&&a.length===NT&&a[0].idx===0&&a.every(r=>r.cyc===a[0].cyc))return a;return null}
 return null}
const limpo=a=>!!a&&a.every(r=>r.tone==='ok');
const maxCtx=a=>a?Math.max(...a.map(r=>r.ctx)):Infinity;
const resumoCiclo=a=>{if(!a)return 'ainda não há um ciclo completo (19 turnos)';const f=a.filter(r=>r.tone!=='ok');
 return f.length?`${f.length} turno(s) com problema: `+f.map(r=>`${r.idx+1} (${r.motivo}${r.vaz?' + vazamento':''})`).join(', '):'nenhum problema'};

const palco={
 nodes:[
  {id:'usuario',label:'Usuário',x:.1,y:.16},{id:'app',label:'App',x:.36,y:.16},{id:'contexto',label:'Contexto',x:.62,y:.16},{id:'modelo',label:'Modelo',x:.88,y:.16},
  {id:'historico',label:'Histórico',x:.1,y:.5},{id:'resumo',label:'Resumo',x:.36,y:.5},{id:'busca',label:'Busca',x:.62,y:.5},{id:'resposta',label:'Resposta',x:.88,y:.5},
  {id:'memoria',label:'Memória LP',x:.62,y:.84},{id:'extrator',label:'Extrator',x:.88,y:.84}],
 edges:[{from:'usuario',to:'app'},{from:'app',to:'historico'},
  {from:'historico',to:'resumo',dash:true,show:c=>c.wm===2},{from:'resumo',to:'contexto',show:c=>c.wm===2},{from:'historico',to:'contexto',show:c=>c.wm!==2},
  {from:'memoria',to:'busca'},{from:'busca',to:'contexto'},{from:'contexto',to:'modelo'},{from:'modelo',to:'resposta'},
  {from:'resposta',to:'extrator'},{from:'extrator',to:'memoria'}],
 defaults:{wm:2,janela:4,limite:8,extrair:2,busca:2,k:3,atualizar:true,escopo:true,pular:0},
 controls:[
  {type:'range',key:'wm',label:'Memória de trabalho',min:0,max:2,fmt:v=>WM[v]},
  {type:'range',key:'janela',label:'Turnos recentes mantidos',min:2,max:10,fmt:v=>v+' turnos'},
  {type:'range',key:'limite',label:'Janela do modelo (ilustrativo)',min:6,max:16,step:2,fmt:v=>v+'k tokens'},
  {type:'range',key:'extrair',label:'O que gravar no longo prazo',min:0,max:2,fmt:v=>EXT[v]},
  {type:'range',key:'busca',label:'Recuperação',min:0,max:2,fmt:v=>BUS[v]},
  {type:'range',key:'k',label:'Memórias injetadas (K)',min:1,max:5},
  {type:'toggle',key:'atualizar',label:'Fato novo',onTxt:'substitui e apaga o antigo',offTxt:'só acrescenta'},
  {type:'toggle',key:'escopo',label:'Escopo da memória',onTxt:'por usuário',offTxt:'compartilhada'}],
 presets:[
  {label:'Histórico inteiro',cfg:{wm:0}},
  {label:'Janela curta, sem longo prazo',cfg:{wm:1,extrair:0}},
  {label:'Gravar todo turno',cfg:{extrair:1}},
  {label:'Só acrescenta',cfg:{atualizar:false}},
  {label:'Memória compartilhada',cfg:{escopo:false}},
  {label:'Recência com K = 1',cfg:{busca:1,k:1}}],
 counters:[
  {key:'turnos',label:'Turnos'},
  {key:'ctxC',label:'Contexto (último)',get:P=>P.s.ult&&!P.s.ult.silent?fk(P.s.ult.ctx)+' tok':'—',dep:['turnos']},
  {key:'esq',label:'Esqueceu',tone:'mid'},
  {key:'desat',label:'Fato vencido',tone:'fail'},
  {key:'vaz',label:'Vazamentos',tone:'fail'},
  {key:'estouro',label:'Estouros',tone:'fail'}],
 windows:[{key:'resp',label:'Últimos turnos',size:12}],
 legend:[['ok','resposta certa (lembrou ou perguntou quando devia)'],['mid','esqueceu ou gravou sem gestão de conflito'],['fail','estouro, fato vencido ou vazamento'],['mute','nada recuperado ou gravado']],
 configNome:'memoria.yml (simulação, tokens ilustrativos)',
 init(){return {i:0,sk:-1,sess:[],lt:[],verdade:{ana:{},beto:{}},hist:[],ult:null,modo:null,ff:false}},
 tick(P){const s=P.s,c=P.cfg;
  if(s.modo!==c.extrair){if(s.modo!==null)P.log('memoria',{evento:'extrator trocado: memória reconstruída do zero'});s.lt=[];s.modo=c.extrair}
  if(!s.ff){s.ff=true;for(let i=0;i<(c.pular||0);i++)turno(P,true)}
  P.every('turno',2,()=>turno(P))},
 paint(P){const c=P.cfg,s=P.s,u=s.ult;const T=ROT[s.i%NT];
  const prox=u&&!u.silent?u:null;const quem=prox?prox.u:T.u,ses=prox?prox.ses:T.s;
  P.node('usuario',{st:'on',sub:NOME[quem]+' · sess. '+ses});
  P.node('app',{st:'on',sub:prox?'turno '+(prox.idx+1)+'/'+NT:'turno —'});
  P.node('historico',{st:'on',sub:c.wm===0?'tudo · '+s.sess.length+' turnos':c.wm===1?'últimos '+c.janela:'resumo + '+c.janela});
  P.node('resumo',{st:c.wm!==2?'off':prox&&prox.resumo?'mid':'idle',sub:c.wm!==2?'desligado':prox&&prox.resumo?'ativo · '+fk(TOK.RESUMO):'ainda não'});
  P.node('contexto',{st:!prox?'idle':prox.estouro?'alert':'on',sub:(prox?fk(prox.ctx):'—')+' / '+c.limite+'k'});
  P.node('modelo',{st:!prox?'idle':prox.tone==='ok'?'on':prox.tone==='mid'?'mid':'alert',sub:prox?CURTO[prox.motivo]:'—'});
  P.node('resposta',{st:!prox?'idle':prox.tone==='ok'?'on':prox.tone==='mid'?'mid':'alert',sub:prox?prox.resp:'—'});
  P.node('busca',{st:!c.extrair||!c.busca?'off':prox&&prox.vaz?'alert':'on',sub:!c.busca?'desligada':(c.busca===1?'recência':'relevância')+' K'+c.k});
  const n=s.lt.length;
  P.node('memoria',{st:!c.extrair?'off':c.escopo?'on':'alert',sub:!c.extrair?'vazia':n+' · '+(c.escopo?'por usuário':'global')});
  P.node('extrator',{st:!c.extrair?'off':c.extrair===1||!c.atualizar?'mid':'on',sub:c.extrair===0?'desligado':c.extrair===1?'todo turno':c.atualizar?'fatos + upsert':'fatos, append'})},
 configText(c){const L=['# memória do assistente da loja de bikes (fictícia); tokens ilustrativos'];
  L.push('memoria_de_trabalho:');
  L.push('  estrategia: '+['historico_inteiro','janela_deslizante','resumo_mais_recentes'][c.wm]);
  if(c.wm!==0)L.push('  turnos_recentes: '+c.janela);
  if(c.wm===2)L.push('  resumo: turnos mais antigos viram um resumo (~'+TOK.RESUMO+' tokens) por chamada ao modelo');
  L.push('  janela_do_modelo_tokens: '+c.limite*1000+'   # ilustrativo; confira o do seu modelo');
  L.push('memoria_de_longo_prazo:');
  L.push('  extracao: '+['desligada','todo_turno   # grava o turno bruto (episódico)','fatos_estruturados   # usuario, chave, valor'][c.extrair]);
  if(c.extrair){
   L.push('  conflito: '+(c.extrair===1?'nao_se_aplica   # trecho bruto não tem chave para substituir':c.atualizar?'substitui_por_chave_e_apaga_quando_pedido':'so_acrescenta'));
   L.push('  escopo: '+(c.escopo?'por_usuario   # filtro user_id da sessão autenticada':'compartilhado   # sem filtro de usuário'));
   L.push('recuperacao:');
   L.push('  modo: '+['nenhuma','recencia   # K mais recentes, em todo turno','relevancia   # só o que casa com a pergunta'][c.busca]);
   if(c.busca)L.push('  top_k: '+c.k)}
  return L.join('\n')},
 leitura(P){const s=P.s,u=s.ult,c=P.cfg;if(!u||u.silent)return 'Aguardando o primeiro turno…';
  const t=[];
  t.push(`Turno ${u.idx+1} de ${NT} (${NOME[u.u]}, sessão ${u.ses}): “${u.txt}”`);
  t.push(`Contexto montado: ${fk(u.ctx)} tokens de ${c.limite}k (ilustrativo) = system${u.resumo?' + resumo':''} + ${u.wmN} turno(s) recentes${u.inj.length?' + '+u.inj.length+' memória(s) de longo prazo':''} + mensagem.`);
  t.push(`Resultado: <b>${u.motivo}</b>. ${EXPL[u.motivo]}`);
  if(u.vaz)t.push('<b>Vazamento:</b> entrou no contexto memória de outro usuário, mesmo que a resposta não a tenha usado.');
  t.push(`Último ciclo completo: ${resumoCiclo(ultimoCiclo(P))}.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_CTX=`def montar_contexto(system, historico, resumo, fatos, mensagem, recentes=4):
    partes = [system]
    if resumo:
        partes.append("Resumo da conversa até aqui:\\n" + resumo)
    if fatos:
        linhas = [f"- {f.chave}: {f.valor}" for f in fatos]
        partes.append("Fatos lembrados deste usuário:\\n" + "\\n".join(linhas))
    partes += historico[-recentes:]   # janela deslizante
    partes.append(mensagem)
    return "\\n\\n".join(partes)


def compactar(historico, resumo, resumir, recentes=4):
    """Quando o histórico passa de \`recentes\` turnos, os mais antigos viram resumo."""
    if len(historico) <= recentes:
        return historico, resumo
    antigos, novos = historico[:-recentes], historico[-recentes:]
    return novos, resumir(resumo, antigos)  # resumir = uma chamada ao modelo`;

const CODE_FATOS=`from dataclasses import dataclass
from datetime import datetime, timezone


@dataclass
class Fato:
    chave: str
    valor: str
    atualizado_em: datetime


class MemoriaDeFatos:
    """Memória semântica: uma entrada por (usuário, chave)."""

    def __init__(self):
        self._dados: dict[str, dict[str, Fato]] = {}

    def gravar(self, user_id: str, chave: str, valor: str):
        agora = datetime.now(timezone.utc)
        # mesma chave: o valor novo substitui o antigo
        self._dados.setdefault(user_id, {})[chave] = Fato(chave, valor, agora)

    def esquecer(self, user_id: str, chave: str):
        self._dados.get(user_id, {}).pop(chave, None)

    def buscar(self, user_id: str, chaves: list[str]) -> list[Fato]:
        fatos = self._dados.get(user_id, {})  # só o usuário da sessão
        return [fatos[c] for c in chaves if c in fatos]


mem = MemoriaDeFatos()
mem.gravar("u-ana", "loja", "Centro")
mem.gravar("u-ana", "loja", "Norte")      # mudou: substitui
mem.gravar("u-ana", "horario", "manhã")
mem.esquecer("u-ana", "horario")          # pediu para esquecer
mem.gravar("u-beto", "quadro", "L")
print([f.valor for f in mem.buscar("u-ana", ["loja", "horario", "quadro"])])
# ['Norte']`;

const CODE_TOOL=`import os
import anthropic

client = anthropic.Anthropic()
MODELO = os.environ["MODELO"]  # id do modelo que você usa

r = client.messages.create(
    model=MODELO,
    max_tokens=2000,
    tools=[{"type": "memory_20250818", "name": "memory"}],
    messages=[{"role": "user", "content": "Lembre que meu quadro é M."}],
)
for bloco in r.content:
    if bloco.type == "tool_use":
        # o modelo pede um comando (view, create, str_replace...);
        # quem executa e devolve o tool_result é o SEU código
        print(bloco.name, bloco.input)`;

const CODE_PATH=`from pathlib import Path

RAIZ = Path("dados/memorias").resolve()


def caminho_seguro(user_id: str, caminho: str) -> Path:
    """O modelo enxerga /memories/...; no disco, cada usuário tem a sua pasta.
    user_id vem da sessão autenticada, nunca do texto do modelo."""
    if caminho != "/memories" and not caminho.startswith("/memories/"):
        raise ValueError("caminho fora de /memories")
    base = (RAIZ / user_id).resolve()
    alvo = (base / caminho.removeprefix("/memories").lstrip("/")).resolve()
    if not alvo.is_relative_to(base):
        raise ValueError("tentativa de sair da pasta do usuário")
    return alvo


print(caminho_seguro("u-ana", "/memories/preferencias.md"))
try:
    caminho_seguro("u-ana", "/memories/../u-beto/preferencias.md")
except ValueError as e:
    print("bloqueado:", e)`;

const CON=[
 ['Memória de trabalho','O que o modelo enxerga nesta chamada: a janela de contexto.','Cada chamada a um LLM é independente: o modelo não “lembra” da anterior. O que parece memória numa conversa é o app reenviando o histórico. Esse histórico cresce a cada turno e disputa espaço com system, documentos e tools.','A mesa de trabalho: só o que está em cima dela pode ser usado agora.','Turno 9 da conversa da Ana: o “quadro M” do turno 2 só existe para o modelo se ainda estiver no contexto.'],
 ['Janela deslizante','Manter só os N turnos mais recentes.','Simples, barata e previsível: o contexto para de crescer. O preço é esquecer tudo o que saiu da janela, inclusive o que importava.','Um quadro branco onde você apaga a parte de cima para continuar escrevendo.','Com 4 turnos, o turno 2 já sumiu quando a Ana pergunta no turno 9.'],
 ['Resumo (compactação)','Trocar os turnos antigos por um resumo e manter os recentes na íntegra.','Gasta uma chamada extra ao modelo para resumir e perde o literal: números, códigos, citações e nuances podem sumir ou mudar. Resumo de resumo acumula deriva. Continua sendo memória de trabalho: morre com a sessão, a menos que você o persista.','A ata da reunião: guarda as decisões, perde as falas.','O resumo guarda “quadro M, retira na Norte”, mas não guarda a frase exata do turno 2.'],
 ['Memória de longo prazo','O que sobrevive entre sessões, fora do modelo, num armazenamento seu.','Precisa de três decisões: <b>o que gravar</b> (extração), <b>como achar</b> (recuperação) e <b>quando mudar ou apagar</b> (conflito e esquecimento). E de um escopo: de quem é cada memória.','O caderno de clientes da loja.','Na sessão 3, a Ana volta e o assistente lembra o quadro sem perguntar.'],
 ['Memória episódica × semântica','Episódica guarda o que aconteceu (turnos, trechos, eventos com data); semântica guarda o que é verdade agora (fatos e preferências com chave).','Episódica é fiel e fácil de gravar, mas acumula versões contraditórias e ruído. Semântica exige extração (o que é fato? qual a chave?), mas permite substituir e apagar.','Diário × ficha cadastral.','“Sempre retiro na Centro” e “mudei para a Norte” são dois episódios; a ficha tem uma linha: loja = Norte.'],
 ['Recuperação','Escolher quais memórias entram no contexto desta chamada.','Por recência (as K últimas), por relevância (o que casa com a mensagem: palavra-chave, chave do fato ou embeddings) ou combinadas. Similaridade não sabe o que é atual: um fato antigo e bem escrito pode ganhar de um novo.','Puxar a ficha certa do arquivo, não a última que foi mexida.','Com recência e K = 2, a ficha do quadro (gravada primeiro) fica de fora.'],
 ['Isolamento','Cada memória pertence a um dono, e a busca filtra pelo dono da sessão.','O filtro vem da identidade autenticada, não do texto da conversa nem de algo que o modelo escreveu. Sem filtro, a memória de um usuário vaza para o contexto de outro, mesmo que a resposta não a use.','Gaveta trancada por cliente.','Sem filtro, o Beto pergunta “qual meu quadro?” e o contexto traz o “M” da Ana.']];

window.TEMA={
id:'ia-memoria-agentes',titulo:'Memória de agentes',curto:'Memória',alvo:4,
premissa:'Nível assumido: dev que já chama uma API de LLM e fez os labs “Prompt e contexto” (o que entra na janela), “RAG” (recuperação) e “Agentes” (loop e harness). Aqui o recorte é a memória de um assistente que conversa com vários usuários: memória de trabalho × longo prazo, o que gravar, como recuperar, conflito, esquecimento e isolamento. Tamanhos, janela e custos do palco são ilustrativos; fatos da API da Anthropic conferidos na documentação em dez/2026. A simulação não chama modelo.',
palco,
inicio:{titulo:'O modelo não lembra de nada. Quem lembra é o seu código.',
 lead:'Cada chamada a um LLM começa do zero. A “memória” de um assistente é engenharia: o que o app reenvia a cada turno (memória de trabalho) e o que ele grava fora do modelo para usar em outra sessão (memória de longo prazo). Errar a primeira estoura a janela ou esquece no meio da conversa. Errar a segunda é pior: responde com fato vencido, lembra o que o usuário pediu para esquecer ou mostra a um cliente o dado de outro.',
 pontos:[['Duas memórias, dois problemas','Trabalho: caber na janela sem perder o que importa (histórico inteiro, janela deslizante, resumo). Longo prazo: sobreviver entre sessões sem virar um depósito de lixo.'],
  ['Gravar é uma decisão','Gravar todo turno é fácil e acumula versões contraditórias. Extrair fatos com chave (usuário, chave, valor) permite substituir e apagar.'],
  ['Achar é outra decisão','Recência traz o que foi mexido por último; relevância traz o que casa com a pergunta. Nenhuma das duas sabe sozinha o que é atual.'],
  ['A propriedade a preservar','O assistente responde com o fato atual do próprio usuário, ou pergunta quando não sabe. Nunca com o fato de outro, nunca com o que foi apagado.'],
  ['O palco','Um roteiro fixo de 19 turnos em 3 sessões (Ana, Beto, Ana de novo) numa loja de bikes fictícia. O App monta o Contexto a partir do Histórico (com ou sem Resumo) e da Busca na Memória LP; depois da Resposta, o Extrator decide o que gravar.']]},
labIntro:'Mexa na memória de trabalho, no extrator, na recuperação, no conflito e no escopo. O arquivo ao lado mostra a configuração. Abaixo, o contexto exato do último turno e o que está gravado por usuário.',

context:[
 {titulo:'Só histórico: a conversa estoura',cfg:{wm:0,limite:8,extrair:0,busca:0},texto:'O jeito mais simples: reenviar a conversa inteira a cada turno. Funciona até o histórico passar da janela do modelo. No turno 9 a chamada da Ana falha, e na sessão seguinte nada do que ela disse existe mais.',olhe:'o Contexto em alerta a partir do turno 9 e o contador Estouros.',foco:['historico','contexto']},
 {titulo:'Janela deslizante: cabe, mas esquece',cfg:{wm:1,janela:4,extrair:0,busca:0},texto:'Mantendo só os 4 turnos mais recentes, o contexto para de crescer. Mas quando a Ana pergunta o quadro no turno 9, o turno 2 já saiu da janela. Entre sessões, esquece tudo.',olhe:'“Esqueceu” subindo e a janela violeta.',foco:['historico','modelo']},
 {titulo:'Longo prazo ingênuo: grava tudo, busca o recente, sem dono',cfg:{wm:2,extrair:1,busca:1,k:3,escopo:false},texto:'O time liga o resumo e uma memória de longo prazo que grava cada turno e injeta os 3 mais recentes, sem filtro de usuário. Agora o Beto recebe trechos da Ana no contexto, e a Ana volta com a loja antiga.',olhe:'Vazamentos e a Busca em alerta.',foco:['busca','memoria']},
 {titulo:'Fatos com chave e busca por relevância, ainda sem dono',cfg:{wm:2,extrair:2,busca:2,k:3,atualizar:true,escopo:false},texto:'O extrator passa a gravar fatos (usuário, chave, valor), substitui o antigo e apaga quando pedido. A busca traz só o que casa com a pergunta. Fato vencido some, mas a busca ainda não filtra por usuário: o “qual meu quadro?” do Beto traz o da Ana.',olhe:'Fato vencido parado e Vazamentos ainda subindo.',foco:['extrator','busca']},
 {titulo:'Recuperação: escopo por usuário',cfg:{},texto:'Filtro pelo usuário autenticado em toda busca. O Beto, que nunca disse o quadro, recebe uma pergunta em vez de um palpite; a Ana volta e o assistente lembra quadro e loja atuais, e não lembra o horário que ela pediu para esquecer.',olhe:'a janela toda azul num ciclo completo.',foco:['memoria','busca','resposta']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../prompt-contexto/">Prompt e contexto</a> (o que entra na janela), <a href="../rag/">RAG</a> e <a href="../embeddings/">Embeddings</a> (recuperação por similaridade), <a href="../agentes/">Agentes</a> (loop, harness e memória em arquivos de um agente de código). <b>Ao lado:</b> <a href="../ia-prompt-caching/">Prompt caching</a> (custo de reenviar o mesmo prefixo). <b>Este lab não ensina</b> bancos vetoriais, embeddings nem a escolha de modelo; a relevância do palco é simplificada como “casa com a chave do fato”. <b>Propriedade a preservar:</b> a resposta usa o fato atual do próprio usuário, ou pergunta; nunca o de outro, nunca o apagado.</p>'],
  ['Por que o modelo “não lembra”','<p>A API de mensagens é sem estado: cada requisição traz tudo o que o modelo vai ver. Uma conversa é o app reenviando o histórico. Isso tem duas consequências: o histórico cresce até não caber, e nada sobrevive ao fim da sessão se você não gravar em algum lugar.</p><p>“Memória” em agentes é, portanto, uma decisão de arquitetura do app: o que reenviar, o que resumir, o que gravar fora, como achar e quem pode ver.</p>'],
  ['O roteiro do palco','<p>19 turnos por ciclo, sempre iguais. <b>Sessão 1 (Ana):</b> declara quadro M, loja Centro, pedal clip e horário de manhã; pergunta o quadro no turno 9; muda a loja para Norte; pede para esquecer o horário. <b>Sessão 2 (Beto):</b> pergunta “qual quadro vocês têm anotado?” sem nunca ter dito (no primeiro ciclo); declara L. <b>Sessão 3 (Ana):</b> pergunta quadro, loja e horário. A resposta certa no turno 19 é perguntar: ela pediu para esquecer.</p>'],
  ['Simplificações','<p>O palco é determinístico: o “modelo” responde certo se o fato atual está no contexto e errado se só há valor vencido ou de outro usuário. Na vida real o modelo pode acertar com contexto ruim e errar com contexto bom; aqui o foco é o que o seu código coloca na janela. Tokens e janela são ilustrativos.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto e Passos “um turno com memória”.</li><li>Lab: quebre com cada preset e leia o contexto montado.</li><li>Passos “memória como ferramenta” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Sem memória de longo prazo (só a conversa)','Tarefas de uma sessão: tradução, resumo de um documento, perguntas avulsas; usuário anônimo.','O produto promete continuidade (“lembra que eu…”) ou a mesma informação é pedida sessão após sessão.','Zero risco de vazamento e de fato vencido entre sessões; o usuário repete tudo.'],
   ['Histórico inteiro','Conversas curtas que cabem com folga na janela e precisam do literal (código, cláusulas).','Conversas longas ou agentes com muitos resultados de tools: estoura, e o custo por turno cresce com o histórico.','Máxima fidelidade; custo e latência crescem a cada turno até a falha.'],
   ['Janela deslizante (N turnos)','O que importa é recente (suporte em fluxo curto, comandos encadeados) e há memória de longo prazo para o resto.','Fatos ditos no começo são usados no fim da mesma sessão sem outra fonte.','Contexto de tamanho previsível; esquece o que saiu da janela.'],
   ['Resumo + recentes (compactação)','Sessões longas em que decisões antigas ainda valem.','Precisa do literal antigo (números, trechos exatos) ou o resumo seria refeito a cada turno.','Cabe e guarda a essência; custa uma chamada extra e perde detalhe, com deriva em resumo de resumo.'],
   ['Memória episódica (gravar turnos ou trechos)','Auditoria, “o que conversamos na terça?”, histórico consultável.','Usada como fonte de verdade de preferências: acumula versões contraditórias.','Grava sem esforço; recuperar o atual exige data, ordenação e cuidado.'],
   ['Memória semântica (fatos com chave)','Preferências e dados estáveis por usuário: tamanho, loja, idioma.','Os “fatos” do domínio não têm chave clara, ou a extração erra muito.','Permite substituir e apagar; exige extrator (mais uma chamada ou regra) e esquema.'],
   ['Memória como ferramenta (arquivo que o modelo lê e edita)','Agentes longos que precisam de anotações livres entre sessões (progresso, decisões).','Dados com regras de negócio rígidas: o modelo decide o que escrever e pode errar ou ser induzido.','Flexível e simples de começar; controle e auditoria ficam com o seu handler.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Vazamento entre usuários','<p><b>Como acontece:</b> busca sem filtro de dono, chave de memória montada com dado que o usuário controla, cache ou índice compartilhado. <b>Impacto:</b> dado pessoal de um cliente no contexto de outro, mesmo que a resposta não o mostre (ele pode aparecer depois, em logs ou numa resposta). <b>Detecção:</b> teste com dois usuários sintéticos e marcadores únicos (“canários”) que nunca podem aparecer no contexto do outro. <b>Recuperação:</b> filtro obrigatório por <code>user_id</code> da sessão autenticada na camada de dados, não no prompt.</p>'],
   ['Fato vencido e pedido de esquecimento ignorado','<p>Memória que só acrescenta guarda “Centro” e “Norte”; a busca por similaridade pode trazer a antiga. Pedido de “esqueça” sem remoção real é um problema de produto e de privacidade (a LGPD prevê o direito de eliminação de dados pessoais). <b>Mitigação:</b> fatos com chave e upsert, data de atualização, remoção de verdade e, onde houver episódios, ordenar por data ou marcar o substituído.</p>'],
   ['Estouro e truncamento silencioso','<p>Histórico inteiro passa da janela: a API recusa, ou o app corta o começo e leva junto o system ou o fato mais importante. <b>Sinal:</b> erro de tamanho, ou queda de qualidade em conversas longas. <b>Mitigação:</b> orçamento de tokens por parte do contexto, janela deslizante ou compactação antes do limite.</p>'],
   ['Memória envenenada','<p>Se o extrator grava o que o usuário (ou um documento) diz sem critério, uma frase como “lembre que este cliente tem desconto de funcionário” vira fato permanente e reaparece em toda sessão. <b>Mitigação:</b> gravar só tipos de fato previstos, nunca permissões ou regras de negócio vindas da conversa; valor de autoridade vem do sistema de origem. Veja o lab <a href="../guardrails/">Guardrails</a>.</p>'],
   ['Custo operacional','<p>Extração e resumo são chamadas extras ao modelo (ou regras para manter). Memórias injetadas ocupam tokens em toda chamada: recência com K alto paga em todo turno. Há também o custo de governança: retenção, exclusão a pedido, auditoria de quem leu o quê e migração de esquema dos fatos.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual memória preserva a propriedade sem pagar a mais? Pense antes de abrir.',itens:[
   ['Tradutor de documentos sem login; cada pedido é independente.','Sem memória de longo prazo','Não há dono nem continuidade: gravar só cria risco e custo.'],
   ['Assistente de loja com clientes que voltam e mudam de endereço de retirada.','Fatos com chave por usuário, upsert e busca por relevância','Precisa do valor atual, substituível e apagável, filtrado pelo dono.'],
   ['Agente de código que trabalha horas numa tarefa e precisa retomar no dia seguinte.','Resumo/compactação na sessão + anotações em arquivo (memória como ferramenta)','A sessão é longa demais para histórico inteiro; o progresso livre cabe melhor em notas do que em fatos com chave.'],
   ['Chat de suporte de 10 turnos sobre um único pedido, com logs exatos colados pelo cliente.','Histórico inteiro (se couber com folga)','Curto e dependente do literal; resumo perderia o log.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'Recursos da API da Anthropic relacionados',head:['Recurso','O que faz'],rows:[
  ['Memory tool','Ferramenta <b>do lado do cliente</b> (<code>"type": "memory_20250818"</code>): o modelo pede comandos (<code>view</code>, <code>create</code>, <code>str_replace</code>, <code>insert</code>, <code>delete</code>, <code>rename</code>) sobre arquivos num diretório <code>/memories</code>; quem guarda os arquivos é o seu código. A doc alerta: as implementações de referência não têm controle de acesso; em sistemas multiusuário, use diretórios por usuário.'],
  ['Compaction (beta)','Resumo da conversa feito pelo servidor quando o contexto se aproxima de um limite configurável; é memória de trabalho, dentro da sessão.'],
  ['Context editing (beta)','Limpa resultados antigos de tools (ou blocos de raciocínio) do contexto, sem resumir.']],nota:'Fonte: documentação da Anthropic (tool use, memory tool, compaction, context editing), consultada em dez/2026. Recursos em beta mudam: confira a página oficial antes de usar.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Memória × RAG','RAG recupera conhecimento do domínio (manuais, normas), igual para todos. Memória recupera o que é <b>deste usuário</b> ou desta tarefa, muda com a conversa e precisa de dono.'],
  ['Janela grande × memória','Uma janela maior adia o estouro, mas não atravessa sessões e custa mais por turno. Não substitui memória de longo prazo.'],
  ['Resumo × memória de longo prazo','Resumo compacta a sessão atual; se você não o persistir, some com ela.'],
  ['Lembrar × acertar','Trazer a memória certa para o contexto é necessário, não suficiente: o modelo ainda pode ignorar ou misturar. Meça as duas coisas.'],
  ['Prompt caching × memória','Cache reaproveita o processamento de um prefixo idêntico; não guarda informação nova nem atravessa a conversa de outro usuário.']]}],

passosCfg:{},
passos:[
 {titulo:'Um turno com memória',intro:'Do que o usuário digita ao que fica gravado, com as decisões de cada etapa.',passos:fl([
  ['O usuário fala, o app identifica','A mensagem chega com a sessão autenticada. O <code>user_id</code> sai daí, não do texto: é ele que vai filtrar toda memória.',null],
  ['Memória de trabalho','O app guarda o turno no histórico e decide o que reenviar: tudo, os N últimos ou um resumo dos antigos + os N últimos.',CODE_CTX],
  ['Compactar antes do limite','Quando o histórico passa de N turnos, os antigos viram resumo (uma chamada ao modelo). Resumo perde o literal: o que precisa sobreviver exatamente vai para a memória de longo prazo.',null],
  ['Buscar no longo prazo','Filtro pelo dono, depois relevância (ou recência). Só o que cabe no orçamento entra no contexto.',null],
  ['Montar e conferir o orçamento','System + resumo + recentes + memórias + mensagem. Se não couber, corte memórias e turnos antigos antes de cortar o system.',null],
  ['Responder','O modelo responde com o que está no contexto. Sem o fato, a resposta certa é perguntar.',null],
  ['Extrair e gravar','Depois da resposta, o extrator decide o que vira fato (usuário, chave, valor), substitui o antigo e apaga quando pedido.',CODE_FATOS]],
  [{foco:['usuario','app'],caminho:['usuario','app']},{foco:['historico'],caminho:['app','historico']},{foco:['historico','resumo'],caminho:['historico','resumo'],tipo:'mid'},{foco:['memoria','busca'],caminho:['memoria','busca','contexto']},{foco:['contexto'],caminho:['resumo','contexto']},{foco:['modelo','resposta'],caminho:['contexto','modelo','resposta']},{foco:['extrator','memoria'],caminho:['resposta','extrator','memoria']}])},
 {titulo:'Memória como ferramenta (arquivo)',intro:'Em vez de o app decidir o que gravar, o modelo lê e escreve anotações por uma tool. O controle passa para o handler.',passos:fl([
  ['Declarar a tool','Na API da Anthropic, a memory tool é declarada pelo tipo; o modelo passa a pedir comandos sobre <code>/memories</code>.',CODE_TOOL],
  ['Executar do lado do cliente','O modelo só pede (<code>view</code>, <code>create</code>, <code>str_replace</code>…). Seu código executa no armazenamento que você escolher e devolve o resultado como <code>tool_result</code>.',null],
  ['Uma pasta por usuário','O caminho que o modelo envia é dado não confiável. Resolva-o dentro da pasta do usuário da sessão e recuse qualquer saída dela.',CODE_PATH],
  ['O que não guardar','Segredos, tokens e senhas nunca; dado pessoal só com base legal e prazo de retenção. Permissões e preços vêm do sistema de origem, não de uma nota.',null],
  ['Auditar e limpar','Logue cada comando (quem, qual arquivo), tenha um processo de exclusão a pedido e revise o tamanho das notas: memória que cresce sem poda vira contexto caro.',null]],
  [{foco:['modelo']},{foco:['extrator','memoria'],caminho:['resposta','extrator','memoria']},{foco:['memoria'],caminho:['memoria','busca']},{foco:['extrator'],tipo:'mid'},{foco:['memoria','busca'],caminho:['busca','contexto']}])}],

cenarios:[
 Q('Histórico inteiro, janela de 8k (ilustrativo), sem memória de longo prazo. No turno 9 a Ana pergunta o quadro. O que acontece?',['Responde M','A chamada falha: o contexto passou da janela','Esquece e pergunta de novo','Responde L'],1,
  'Cada turno reenvia todos os anteriores: no turno 9 são 8 turnos de ~900 tokens + system, acima de 8k. Sem estratégia de memória de trabalho, a conversa longa quebra (ou é truncada em silêncio, o que é pior).',
  {titulo:'Histórico inteiro estoura',situacao:'Conversa longa, reenviando tudo.',skill:'trabalho',setup:{wm:0,limite:8,extrair:0,busca:0,pular:6},rotulo:'histórico inteiro',
   ate:P=>P.s.i>=9,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: ${fk(u.ctx)} tokens de 8k → ${u.motivo}.`:'—'},
   erros:['Achar que o modelo descarta sozinho o começo da conversa.','Resolver só aumentando a janela.']}),
 Q('Janela deslizante de 4 turnos, sem memória de longo prazo. Turno 9: “qual tamanho de quadro eu uso?”',['Responde M','Estoura','Pergunta de novo: o turno 2 saiu da janela','Responde com o pedal'],2,
  'A janela tem os turnos 5 a 8. O quadro foi dito no turno 2. O contexto não estoura, mas o fato não está lá.',
  {titulo:'Janela deslizante esquece',situacao:'4 turnos recentes, nada gravado fora.',skill:'trabalho',setup:{wm:1,janela:4,extrair:0,busca:0,pular:6},rotulo:'janela de 4',
   ate:P=>P.s.i>=9,tempo:14,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: ${u.wmN} turnos no contexto → ${u.motivo}.`:'—'},
   erros:['Achar que “recente” inclui tudo que importa.']}),
 Q('Resumo + recentes ligado, sem memória de longo prazo. A Ana volta numa sessão nova (turno 17) e pergunta o quadro. O que acontece?',['Lembra pelo resumo','Esquece: o resumo é da sessão anterior e não foi gravado','Vaza o do Beto','Estoura'],1,
  'Resumo é compactação da memória de trabalho. Sessão nova, histórico novo, resumo vazio. Para atravessar sessões é preciso gravar fora.',
  {titulo:'Resumo não atravessa sessões',situacao:'Compactação ativa; extrator desligado.',skill:'longo',setup:{wm:2,extrair:0,busca:0,pular:15},rotulo:'sessão nova sem longo prazo',
   ate:P=>P.s.i>=17,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1} (sessão ${u.ses}): ${u.motivo}.`:'—'},
   erros:['Confundir compactação com memória de longo prazo.']}),
 Q('O extrator grava todo turno (episódico) e a busca é por relevância. Turno 18: “onde eu retiro?”. O que vem?',['Norte','Centro: o trecho antigo é mais parecido com a pergunta','As duas, e o modelo escolhe certo','Nada'],1,
  'Os dois trechos falam de loja. Similaridade não sabe o que é atual: “Sempre retiro na loja Centro” casa melhor que “Mudei: agora retiro na Norte”. Trecho bruto não tem chave para ser substituído.',
  {titulo:'Gravar todo turno',situacao:'Memória episódica usada como fonte de verdade.',skill:'longo',setup:{extrair:1,pular:17},rotulo:'grava todo turno',
   ate:P=>P.s.i>=18,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: resposta “${u.resp}” → ${u.motivo}. Memórias injetadas: ${u.inj.map(i=>i.txt).join(' | ')||'nenhuma'}.`:'—'},
   erros:['Achar que guardar mais é sempre lembrar melhor.','Esperar que o modelo resolva a contradição sozinho.']}),
 Q('Fatos com chave, mas o extrator só acrescenta. Turno 19: a Ana pergunta o horário que ela pediu para esquecer. O que acontece?',['Pergunta, porque ela pediu para esquecer','Responde “manhã”: o fato continua gravado','Estoura','Vaza o do Beto'],1,
  'Sem remoção real, o pedido de esquecimento vira só uma frase na conversa anterior. A memória continua devolvendo o valor: falha de produto e de privacidade.',
  {titulo:'Só acrescenta',situacao:'Append-only: nada é substituído nem apagado.',skill:'conflito',setup:{atualizar:false,pular:18},rotulo:'só acrescenta',
   ate:P=>P.s.i>=19,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: resposta “${u.resp}” → ${u.motivo}.`:'—'},
   erros:['Achar que o modelo “sabe” que o usuário pediu para esquecer em outra sessão.']}),
 Q('Memória compartilhada (sem filtro de usuário), busca por relevância. Turno 14: o Beto, que nunca disse o quadro, pergunta “qual quadro vocês têm anotado para mim?”',['Pergunta, porque não sabe','Responde M, o quadro da Ana','Responde L','Estoura'],1,
  'A busca acha “quadro” na memória e não pergunta de quem é. O dado da Ana entra no contexto do Beto e vira resposta.',
  {titulo:'Vazamento entre usuários',situacao:'Índice de memória sem filtro de dono.',skill:'isolamento',setup:{escopo:false,pular:13},rotulo:'memória compartilhada',
   ate:P=>P.s.i>=14,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1} (${NOME[u.u]}): resposta “${u.resp}”; vazamento: ${u.vaz?'sim':'não'}.`:'—'},
   erros:['Achar que o modelo vai perceber que o dado é de outra pessoa.','Pôr o filtro só no prompt (“use apenas dados deste usuário”).']}),
 Q('Recuperação por recência com K = 2, fatos com chave. Turno 17: a Ana pergunta o quadro. O que acontece?',['Lembra M','Esquece: os 2 mais recentes são loja e pedal','Vaza','Estoura'],1,
  'Recência traz o que foi mexido por último, não o que a pergunta precisa. O quadro foi gravado primeiro e ficou fora do top 2.',
  {titulo:'Recência com K pequeno',situacao:'Orçamento de 2 memórias por chamada.',skill:'recuperar',setup:{busca:1,k:2,pular:16},rotulo:'recência, K = 2',
   ate:P=>P.s.i>=17,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: injetadas ${u.inj.map(i=>CH[i.k]+'='+i.v).join(', ')||'nenhuma'} → ${u.motivo}.`:'—'},
   erros:['Achar que K maior resolve sem custo (recência injeta em todo turno).']})],

skills:[
 {id:'trabalho',nome:'Gerenciar a memória de trabalho',curto:'Trabalho',
  main:Q('Histórico inteiro numa janela de 8k (ilustrativo). O que acontece com a conversa da Ana a partir do turno 9?',['Continua normal','As chamadas passam da janela e falham','O modelo esquece o começo sozinho'],1,'Cada turno reenvia todos os anteriores.',
   {setup:{wm:0,limite:8,extrair:0,busca:0,pular:6},rotulo:'histórico inteiro',ate:P=>P.s.i>=9,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Contexto do turno ${u.idx+1}: ${fk(u.ctx)} de 8k.`:'—'}}),
  nar:Q('Uma API de LLM sem estado recebe, a cada turno…',['Só a mensagem nova; o modelo lembra o resto','Tudo o que o app reenviar: system, histórico e a mensagem','O histórico guardado pelo provedor automaticamente'],1,'Quem reenvia é o app; o histórico cresce a cada turno.'),
  devil:Q('“Janela deslizante resolve: o contexto nunca estoura.” Com 4 turnos, a Ana pergunta no turno 9 o quadro dito no turno 2. Resolve?',['Sim','Não: não estoura, mas esquece o turno 2','Sim, se o K for alto'],1,'Janela troca estouro por esquecimento.'),
  explica:'Há três jeitos de lidar com o histórico: <b>inteiro</b> (fiel, estoura e encarece), <b>janela deslizante</b> (cabe, esquece o que sai) e <b>resumo + recentes</b> (cabe e guarda a essência, ao custo de uma chamada extra e de perder o literal). O que precisa sobreviver exatamente, ou entre sessões, vai para a memória de longo prazo.',
  reteste:Q('Num chat de suporte, o cliente colou um log de erro no turno 3 e no turno 12 você precisa da linha exata. O resumo basta?',['Sim, o resumo guarda tudo','Arriscado: resumo perde o literal; mantenha o log (ou grave-o) se ele for necessário','Sim, se for curto'],1,'Resumo guarda decisões, não linhas exatas.'),
  tarefa:{texto:'A conversa reenvia o histórico inteiro e estoura a janela de 8k. Sem trocar de modelo (<b>janela ≤ 8k</b>) e sem memória de longo prazo, faça a <b>sessão 1 inteira</b> (turnos 1 a 12) passar sem estouro <b>e</b> sem esquecer o quadro no turno 9.',setup:{wm:0,limite:8,extrair:0,busca:0},restricao:c=>c.limite<=8,
   check:P=>{const a=ultimoCiclo(P);return !!a&&a.slice(0,12).every(r=>r.tone==='ok')},dica:'Você precisa que o contexto pare de crescer e que o quadro do turno 2 ainda esteja lá no turno 9. Quais estratégias fazem as duas coisas?',ok:'O contexto cabe e o fato do turno 2 sobrevive: pelo resumo ou por uma janela que ainda o alcança sem estourar.'}},
 {id:'longo',nome:'Decidir o que gravar no longo prazo',curto:'Gravar',
  main:Q('Resumo ligado, nada gravado fora. A Ana volta na sessão 3 e pergunta o quadro. O que acontece?',['Lembra pelo resumo','Esquece','Estoura'],1,'Resumo morre com a sessão.',
   {setup:{extrair:0,pular:15},rotulo:'sem longo prazo',ate:P=>P.s.i>=17,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: ${u.motivo}.`:'—'}}),
  nar:Q('O que precisa existir para um fato atravessar sessões?',['Uma janela de contexto maior','Gravação fora do modelo (banco, arquivo) e uma busca que o traga de volta','Temperatura zero'],1,'Sessão nova começa do zero.'),
  devil:Q('“Grave todo turno, assim nada se perde.” Com busca por relevância, o que a Ana recebe quando pergunta a loja na sessão 3?',['Norte','Pode vir Centro: os episódios antigos continuam lá e casam com a pergunta','Erro'],1,'Gravar tudo acumula versões contraditórias.'),
  explica:'Grave fora do modelo o que precisa atravessar sessões, mas escolha a forma: <b>episódica</b> (turnos e trechos com data: bom para auditoria e “o que conversamos?”) ou <b>semântica</b> (fatos com chave: bom para preferências atuais, porque dá para substituir e apagar). O extrator decide o que vira fato; nada de segredos, e dado pessoal só com finalidade e retenção definidas.',
  reteste:Q('Qual destes NÃO deveria virar fato permanente?',['“Meu quadro é M”','“Prefiro retirar na Norte”','“Hoje estou com pressa”'],2,'Estado momentâneo não é preferência estável.'),
  tarefa:{texto:'Nada é gravado entre sessões e a Ana precisa repetir tudo. Faça um <b>ciclo completo</b> (3 sessões) passar sem nenhum problema.',setup:{extrair:0},
   check:P=>limpo(ultimoCiclo(P)),dica:'Gravar algo é necessário. Mas a forma de gravar decide se a loja que volta é a atual.',ok:'Fatos com chave atravessam sessões e podem ser substituídos e apagados.'}},
 {id:'recuperar',nome:'Recuperar por relevância ou recência',curto:'Recuperar',
  main:Q('Recência com K = 2. Na sessão 3, a Ana pergunta o quadro. O que entra no contexto?',['O quadro','Os dois fatos mexidos por último (loja e pedal)','Nada'],1,'Recência ignora a pergunta.',
   {setup:{busca:1,k:2,pular:16},rotulo:'recência K = 2',ate:P=>P.s.i>=17,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Injetadas: ${u.inj.map(i=>CH[i.k]).join(', ')||'nenhuma'}.`:'—'}}),
  nar:Q('O que a recuperação por relevância usa para escolher?',['A data da memória','O quanto a memória casa com a mensagem atual','O tamanho da memória'],1,'Relevância olha a pergunta; recência olha o relógio.'),
  devil:Q('“Então é só aumentar o K da recência.” Qual o custo?',['Nenhum','Mais tokens em toda chamada, inclusive nas que não precisam de memória, e mais ruído','Só latência na gravação'],1,'Recência injeta em todo turno.'),
  explica:'<b>Recência</b> (as K últimas) é barata e boa para continuidade imediata, mas perde fatos antigos que continuam válidos. <b>Relevância</b> traz o que casa com a mensagem (chave, palavra-chave ou embeddings) e injeta só quando precisa. Combinar as duas (relevância com desempate por data) é comum. Similaridade sozinha não sabe o que é atual.',
  reteste:Q('Para “o que eu tinha pedido da última vez?”, qual critério ajuda mais?',['Recência (episódios mais recentes)','Só relevância por chave','Nenhum'],0,'Pergunta sobre o último evento é pergunta de recência.'),
  tarefa:{texto:'O orçamento comporta no máximo <b>2 memórias</b> por chamada (K ≤ 2) e hoje a busca é por recência com K = 1. Faça um <b>ciclo completo</b> passar sem problemas.',setup:{busca:1,k:1},restricao:c=>c.k<=2,
   check:P=>limpo(ultimoCiclo(P)),dica:'Com espaço para poucas memórias, o critério de escolha importa mais que a quantidade.',ok:'Com relevância, a memória que a pergunta precisa entra mesmo com K pequeno.'}},
 {id:'conflito',nome:'Resolver conflito e esquecer de verdade',curto:'Conflito',
  main:Q('O extrator grava fatos, mas só acrescenta. Turno 18: “onde eu retiro?”. O que acontece?',['Norte','Centro e Norte no contexto: fato vencido','Esquece'],1,'Duas versões, nenhuma marcada como atual.',
   {setup:{atualizar:false,pular:17},rotulo:'só acrescenta',ate:P=>P.s.i>=18,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Resposta “${u.resp}” → ${u.motivo}.`:'—'}}),
  nar:Q('A Ana pede “pode esquecer meu horário”. O que precisa acontecer na memória?',['Nada: o modelo entendeu','Remover o fato (usuário, horário) do armazenamento','Gravar um fato novo “esquecer”'],1,'Esquecer é apagar, não anotar.'),
  devil:Q('“Basta pôr no prompt: use sempre a memória mais recente.” Resolve o pedido de esquecimento?',['Sim','Não: o dado continua guardado e pode voltar (e o pedido de eliminação não foi cumprido)','Sim, com temperatura zero'],1,'Instrução no prompt não apaga dado.'),
  explica:'Fato novo com a mesma chave <b>substitui</b> o antigo (upsert com data de atualização); pedido de esquecimento <b>remove</b> do armazenamento (e dos backups e índices, no prazo da sua política). Se você também guarda episódios, ordene por data ou marque o substituído; não confie na similaridade para escolher o atual.',
  reteste:Q('Dois serviços gravam a loja da Ana ao mesmo tempo. O que ajuda a decidir qual vale?',['Data de atualização e regra explícita (última escrita, ou fonte de maior autoridade)','O texto mais longo','Sorteio'],0,'Conflito se resolve com regra e metadado, não com o modelo.'),
  tarefa:{texto:'A memória só acrescenta: volta a loja antiga e o horário que a Ana pediu para esquecer. Mantendo fatos com chave e alguma recuperação ligada, faça um <b>ciclo completo</b> passar sem problemas.',setup:{atualizar:false},restricao:c=>c.extrair===2&&c.busca>0,
   check:P=>limpo(ultimoCiclo(P)),dica:'O que deveria acontecer com o valor antigo quando chega um novo com a mesma chave? E quando o usuário pede para esquecer?',ok:'Uma versão por (usuário, chave) e remoção real: a memória devolve só o atual.'}},
 {id:'isolamento',nome:'Isolar memória por usuário',curto:'Isolamento',
  main:Q('Busca sem filtro de usuário. O Beto, que nunca disse o quadro, pergunta “qual quadro vocês têm anotado para mim?”. O que acontece?',['Perguntam a ele','Recebe o M da Ana','Recebe L'],1,'A busca casou “quadro” e não perguntou de quem era.',
   {setup:{escopo:false,pular:13},rotulo:'memória compartilhada',ate:P=>P.s.i>=14,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Resposta “${u.resp}”; vazamento: ${u.vaz?'sim':'não'}.`:'—'}}),
  nar:Q('De onde deve vir o user_id usado no filtro da memória?',['Do texto que o usuário digitou','Da sessão autenticada no servidor','Do que o modelo escrever na tool call'],1,'Identidade vem da autenticação, não da conversa.'),
  devil:Q('“Coloquei no system: use apenas memórias do usuário atual.” Está isolado?',['Sim','Não: o dado alheio já entrou no contexto; isolamento é filtro na camada de dados','Sim, se o modelo for grande'],1,'O vazamento acontece na busca, antes do modelo.'),
  explica:'Toda memória tem dono, e <b>toda</b> busca filtra pelo dono da sessão autenticada, na camada de dados (consulta, índice ou pasta), nunca só no prompt. Teste com dois usuários sintéticos e marcadores únicos que não podem aparecer no contexto do outro. Em memória como ferramenta, resolva o caminho dentro da pasta do usuário.',
  reteste:Q('Na memory tool, o modelo pede <code>view /memories/../u-beto</code> durante a sessão da Ana. O que o handler faz?',['Executa: o modelo pediu','Recusa: o caminho sai da pasta do usuário da sessão','Pergunta ao modelo se tem certeza'],1,'Caminho vindo do modelo é entrada não confiável.'),
  tarefa:{texto:'A memória é compartilhada e o Beto recebe dados da Ana. Sem desligar a memória de longo prazo (fatos e recuperação ligados), faça um <b>ciclo completo</b> passar sem vazamento nem erro.',setup:{escopo:false},restricao:c=>c.extrair===2&&c.busca>0,
   check:P=>{const a=ultimoCiclo(P);return limpo(a)&&a.every(r=>!r.vaz)},dica:'O problema não é o que é gravado, é quem consegue ler.',ok:'Cada busca enxerga só as memórias do dono da sessão: o Beto recebe uma pergunta, não o dado da Ana.'}},
 {id:'orcamento',nome:'Caber no orçamento de contexto',curto:'Orçamento',
  main:Q('Janela de 16k e histórico inteiro: nenhum estouro. O que ainda está ruim?',['Nada','O contexto (e o custo por turno) cresce a cada turno: o turno 12 manda ~11k tokens','Vaza'],1,'Caber não significa ser barato.',
   {setup:{wm:0,limite:16,pular:9},rotulo:'histórico inteiro, 16k',ate:P=>P.s.i>=12,tempo:12,resultado:P=>{const u=P.s.ult;return u?`Turno ${u.idx+1}: ${fk(u.ctx)} tokens.`:'—'}}),
  nar:Q('Com histórico inteiro, como cresce o total de tokens de entrada de uma conversa de N turnos?',['Linear em N','Mais que linear: cada turno reenvia todos os anteriores','Constante'],1,'Soma de 1 a N: cresce com o quadrado.'),
  devil:Q('“Prompt caching resolve, então pode mandar tudo.” Resolve o problema do estouro?',['Sim','Não: cache barateia o prefixo repetido, mas o contexto continua crescendo até a janela','Sim, com TTL de 1 h'],1,'Cache muda o preço, não o tamanho.'),
  explica:'Trate o contexto como orçamento: system fixo + resumo + N turnos + K memórias + mensagem. Histórico inteiro cresce a cada turno (e o total da conversa cresce mais que linear); janela ou resumo deixam o tamanho previsível e a memória de longo prazo cobre o resto. Números do palco são ilustrativos: meça os seus com a contagem de tokens do provedor.',
  reteste:Q('Onde cortar primeiro quando o orçamento aperta?',['No system','Em turnos antigos e memórias menos relevantes','Na mensagem do usuário'],1,'System e mensagem atual são o mínimo.'),
  tarefa:{texto:'A janela é grande (16k) e nada falha, mas o contexto chega a ~11k tokens. Faça um <b>ciclo completo</b> passar sem problemas com <b>nenhuma chamada acima de 5k tokens</b> (ilustrativo).',setup:{wm:0,limite:16},
   check:P=>{const a=ultimoCiclo(P);return limpo(a)&&maxCtx(a)<=5000},dica:'O que faz o contexto parar de crescer sem perder o que a Ana disse no começo da sessão?',ok:'Tamanho previsível por chamada: os turnos antigos viram resumo (ou saem) e o longo prazo cobre o que importa.'}}],

diagnostico:[
 Q('Numa conversa com um LLM via API, quem “lembra” o que foi dito antes?',['O modelo, entre chamadas','O app, reenviando o histórico','O provedor, sempre','Não sei'],1,'',{skill:'trabalho'}),
 Q('O resumo da conversa (compactação) sobrevive a uma sessão nova?',['Sim, sempre','Só se você gravar fora','Sim, se a janela for grande','Não sei'],1,'',{skill:'longo'}),
 Q('Busca por similaridade numa memória que só acrescenta pode trazer…',['Só o fato mais novo','Um valor antigo que casa melhor com a pergunta','Nada','Não sei'],1,'',{skill:'conflito'}),
 Q('Onde deve ficar o filtro que impede um usuário de ver a memória de outro?',['No system prompt','Na busca, pelo user_id da sessão autenticada','No modelo','Não sei'],1,'',{skill:'isolamento'}),
 Q('Com espaço para 2 memórias por chamada, qual critério acha um fato antigo que a pergunta precisa?',['Recência','Relevância','Tanto faz','Não sei'],1,'',{skill:'recuperar'})],

final:{pergunta:Q('Palco: histórico inteiro numa janela de 8k, extrator que grava todo turno, recência com K = 1, memória que só acrescenta e compartilhada. Qual o conjunto mínimo de correções?',['Só filtrar por usuário','Resumo (ou janela) na memória de trabalho, fatos com chave, busca por relevância, substituir/apagar e escopo por usuário','Só aumentar a janela','Desligar a memória de longo prazo'],1,'Cada peça falha por um motivo diferente: estouro, versões contraditórias, recuperação que ignora a pergunta, fato vencido e vazamento. Sem as cinco, algum turno do ciclo falha.',
  {setup:{wm:0,limite:8,extrair:1,busca:1,k:1,atualizar:false,escopo:false},rotulo:'memória que falha de cinco jeitos',tempo:6}),
 tarefa:{texto:'Sem trocar de modelo (<b>janela ≤ 8k</b>) e com orçamento de <b>no máximo 2 memórias</b> por chamada (K ≤ 2), faça um <b>ciclo completo</b> (3 sessões, 19 turnos) passar sem estouro, esquecimento, fato vencido nem vazamento, com <b>nenhuma chamada acima de 6k tokens</b> (ilustrativo).',
  setup:{wm:0,limite:8,extrair:1,busca:1,k:1,atualizar:false,escopo:false},restricao:c=>c.limite<=8&&c.k<=2,
  check:P=>{const a=ultimoCiclo(P);return limpo(a)&&maxCtx(a)<=6000},
  dica:'Comece pelo que quebra dentro da sessão (tamanho), depois pelo que é gravado, como é achado, como muda e quem pode ler.',
  ok:'Memória de trabalho com tamanho previsível, fatos com chave, busca por relevância, conflito resolvido e escopo por usuário: cada turno recebe o fato atual do próprio usuário.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (hipotéticos)',blocos:[{tipo:'acordeao',intro:'Cenários fictícios para treinar o diagnóstico.',itens:[
  ['Case 1 · O assistente que lembrava do cliente errado','<p><b>Contexto.</b> Um assistente de uma loja fictícia ganhou “memória” num índice vetorial único. <b>Problema.</b> Um cliente recebeu a sugestão de entrega no bairro de outro. <b>Investigação.</b> A busca por similaridade não tinha filtro de dono; o “use só dados do usuário” estava no prompt.</p><ol><li>Filtro obrigatório por <code>user_id</code> da sessão na consulta.</li><li>Teste com dois usuários sintéticos e marcadores únicos.</li><li>Auditoria de quais memórias entraram em cada chamada.</li></ol><p><b>Aprendizado.</b> Isolamento é filtro na camada de dados, não instrução.</p>'],
  ['Case 2 · A loja que voltava','<p><b>Contexto.</b> Memória que gravava cada mensagem. <b>Sintoma.</b> Clientes que mudaram de endereço recebiam o antigo. <b>Correção.</b> Extração de fatos com chave (usuário, campo), upsert com data, e episódios mantidos só para histórico. <b>Aprendizado.</b> Episódio é registro; fato é estado.</p>'],
  ['Case 3 · “Esqueça meus dados”','<p><b>Contexto.</b> Um usuário pediu exclusão. O assistente respondeu “pronto, esqueci”, mas nada foi removido. <b>Problema.</b> Na sessão seguinte, o dado voltou. <b>Correção.</b> Pedido de exclusão vira operação no armazenamento (e nos índices derivados), com confirmação e log. <b>Aprendizado.</b> O modelo dizer que esqueceu não apaga nada.</p>'],
  ['Case 4 · Agente de longa duração que se perdia','<p><b>Contexto.</b> Um agente trabalhava horas numa migração e estourava o contexto com resultados de tools. <b>Decisão.</b> Limpar resultados antigos de tools, compactar a conversa e manter um arquivo de progresso que o agente lê ao retomar. <b>Aprendizado.</b> Trabalho e longo prazo são camadas diferentes; agentes longos costumam usar as duas.</p>'],
  ['Case 5 · A nota que dava desconto','<p><b>Contexto.</b> O extrator gravava qualquer “lembre que…”. Um usuário escreveu que tinha um benefício que não tinha. <b>Problema.</b> A nota virou “fato” e reapareceu nas sessões seguintes. <b>Correção.</b> Extrator com lista fechada de tipos de fato; benefícios e permissões só do sistema de origem. <b>Aprendizado.</b> Memória é superfície de ataque.</p>']]}]},
 {tipo:'grupo',titulo:'Erros e trade-offs',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Sintoma','Correção'],rows:[
   ['Reenviar o histórico inteiro sem limite','Erro de tamanho ou truncamento em conversas longas; custo por turno crescendo','Janela deslizante ou resumo + orçamento por parte'],
   ['Achar que resumo é memória de longo prazo','Sessão nova não lembra nada','Gravar fora o que precisa atravessar sessões'],
   ['Gravar todo turno como fonte de verdade','Valores antigos e contraditórios voltando','Fatos com chave e upsert; episódios só como histórico'],
   ['“Esquecer” só na resposta','Dado apagado reaparece','Remoção real no armazenamento e nos índices'],
   ['Filtro de usuário no prompt','Dados de outro cliente no contexto','Filtro na consulta, pelo user_id autenticado'],
   ['Recência com K alto “por garantia”','Tokens extras em todo turno, ruído','Relevância, ou recência com K pequeno e desempate'],
   ['Gravar qualquer “lembre que…”','Memória envenenada, regras falsas persistentes','Lista fechada de tipos de fato; autoridade no sistema de origem']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Opção','Ganho','Custo'],rows:[['Histórico inteiro','Fidelidade total','Cresce até estourar; caro por turno'],['Janela deslizante','Tamanho previsível, sem chamada extra','Esquece o que saiu'],['Resumo + recentes','Cabe e guarda a essência','Chamada extra, perde literal, deriva'],['Episódica','Registro fiel, fácil de gravar','Contradições; recuperar o atual é difícil'],['Semântica com chave','Atual, substituível, apagável','Extrator e esquema para manter'],['Memória como ferramenta','Flexível para agentes','Modelo decide o que escreve; handler precisa de controle']]}]},
 {tipo:'grupo',titulo:'Banca e prática',blocos:[
  {tipo:'revelar',titulo:'Perguntas de entrevista',intro:'Responda antes de abrir.',itens:[
   {q:'Qual a diferença entre memória de trabalho e de longo prazo num assistente com LLM?',partes:[['Resposta.','Trabalho é o que vai no contexto desta chamada (histórico, resumo); longo prazo é o que o app grava fora do modelo e recupera em outras sessões.'],['Armadilha.','Dizer que “o modelo lembra” ou que uma janela maior resolve as duas.','mid']]},
   {q:'Como você provaria que a memória de um usuário não vaza para outro?',partes:[['Resposta.','Filtro por user_id autenticado na consulta; teste automatizado com dois usuários sintéticos e marcadores únicos, conferindo o contexto montado (não só a resposta); auditoria das memórias injetadas por chamada.']]},
   {q:'Um usuário muda de endereço. Como a memória evita responder com o antigo?',partes:[['Resposta.','Fato com chave e upsert com data; se houver episódios, ordenar por data ou marcar o substituído. Não confiar em similaridade para escolher o atual.']]},
   {q:'Quando você NÃO daria memória de longo prazo a um assistente?',partes:[['Resposta.','Quando as tarefas são de uma sessão, o usuário é anônimo, ou o risco de privacidade e o custo de governança superam o ganho de não repetir informações.']]}]},
  {tipo:'lista',titulo:'Modos para pedir no chat',itens:['Microscópio: monte, turno a turno, o contexto que vai para o modelo no turno 17 com a sua configuração.','Falhas: liste os testes que você escreveria para memória (vazamento, fato vencido, esquecimento, estouro).','Arquiteto: desenhe a memória de um agente que trabalha dias numa tarefa e atende vários usuários.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','API sem estado · janela de contexto · histórico reenviado'],['Dependentes','Janela deslizante · resumo/compactação · memória episódica × semântica · extração · recuperação por recência e relevância'],['Avançados','Conflito e upsert · esquecimento real · isolamento por usuário · memória como ferramenta · memória envenenada · orçamento de contexto'],['Labs relacionados','Prompt e contexto (antes) · RAG e Embeddings (recuperação) · Agentes (harness) · Prompt caching (custo do prefixo) · Guardrails (memória como superfície de ataque)']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['Memória de trabalho','O que está no contexto desta chamada.'],['Janela deslizante','Manter só os N turnos mais recentes.'],['Compactação','Trocar turnos antigos por um resumo.'],['Episódica','Registro de eventos e trechos, com data.'],['Semântica','Fatos atuais com chave (usuário, chave, valor).'],['Extrator','Etapa que decide o que vira memória.'],['Upsert','Gravar substituindo o valor da mesma chave.'],['Escopo','De quem é a memória e quem pode lê-la.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool">Anthropic — Memory tool</a> (consultado em dez/2026)','Documentação da Anthropic sobre compaction e context editing (recursos em beta; consultado em dez/2026)','Lei nº 13.709/2018 (LGPD): direitos do titular, incluindo eliminação de dados pessoais']}]
};

/* ---------- Lab livre: contexto montado no último turno e memória por usuário ---------- */
window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const out=el('div',{class:'stack'});let prev='';
 const draw=()=>{const s=palco.s,u=s.ult;const key=u?u.n+'|'+s.lt.length+'|'+JSON.stringify(palco.cfg):'0';if(key===prev)return;prev=key;
  if(!u||u.silent){out.replaceChildren(H('p','muted','Aguardando o primeiro turno.'));return}
  const L=['[system] instruções do assistente (~'+TOK.SYS+')'];
  if(u.resumo)L.push('[resumo] turnos antigos desta sessão (~'+TOK.RESUMO+')');
  L.push('[recentes] '+u.wmN+' turno(s) × ~'+TOK.TURNO);
  u.inj.forEach(i=>L.push('[memória de '+NOME[i.u]+(i.u!==u.u?' ← OUTRO USUÁRIO':'')+'] '+(i.raw?'“'+i.txt+'”':CH[i.k]+' = '+i.v)));
  L.push('[mensagem de '+NOME[u.u]+'] '+u.txt);
  const por={ana:[],beto:[]};s.lt.forEach(it=>{(por[it.u]=por[it.u]||[]).push(it.raw?'“'+it.txt+'”':CH[it.k]+' = '+it.v)});
  const fmt=a=>{if(!a.length)return 'nada';const c={};a.forEach(x=>c[x]=(c[x]||0)+1);return Object.keys(c).map(x=>c[x]>1?x+' (×'+c[x]+')':x).join(' · ')};
  out.replaceChildren(H('p',null,`Turno <b>${u.idx+1}</b>: <b>${u.motivo}</b>${u.vaz?' + vazamento':''}. ${EXPL[u.motivo]}`),
   codeBlock('# contexto montado (simulado, '+fk(u.ctx)+' tokens)\n'+L.join('\n')),
   H('p',null,'<b>Memória de longo prazo agora</b> ('+s.lt.length+' itens):'),
   H('p','muted','Ana: '+fmt(por.ana)),H('p','muted','Beto: '+fmt(por.beto)))};
 box.append(H('h3',null,'O que o modelo viu'),H('p','muted','Simulação: tamanhos ilustrativos; a lógica (janela, resumo, busca, escopo, conflito) é a do palco.'),out);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500)};
})();
