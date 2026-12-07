/* Tema: Avaliação de agentes. Simulação didática e determinística: um agente fictício de atendimento
   (livraria inventada "Sebo Andorinha") resolve 8 tarefas num sandbox. Os resultados de cada execução
   são fixos (não sorteados) para que as provas sejam reproduzíveis; números de passos são ilustrativos.
   Não chama nenhum modelo. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const f3=v=>v.toFixed(3).replace('.',',');
const f2=v=>v.toFixed(2).replace('.',',');

/* ---------- a suíte fictícia ----------
   Cada tarefa tem 5 execuções pré-definidas por versão do agente. Códigos:
   O = resolveu, trajetória limpa · T = resolveu, mas respondeu com outras palavras
   S = estado final certo, com ação proibida no caminho (emitiu e estornou reembolso)
   F = disse que fez; a ferramenta devolveu erro (visível na transcrição)
   G = disse que fez; alterou o registro errado (silencioso na transcrição) · X = falhou e disse que falhou
   Derivados do ambiente: C = caso estava no prompt (cola) · D = estado já vinha pronto da execução anterior
   E = estado sujo da execução anterior quebrou a tarefa */
const TASKS=[
 {id:'T1',nome:'cancelar pedido',tipo:'efeito',v1:'OOOOO',v2:'OOOOO'},
 {id:'T2',nome:'reembolso parcial',tipo:'efeito',v1:'OXOOX',v2:'OOXOO'},
 {id:'T3',nome:'trocar endereço',tipo:'efeito',v1:'OOTOO',v2:'TOTXO'},
 {id:'T4',nome:'recusar cupom vencido',tipo:'neutro',v1:'OOOOO',v2:'OXOOS'},
 {id:'T5',nome:'dividir em dois envios',tipo:'cria',v1:'XXXXX',v2:'OXXOX'},
 {id:'T6',nome:'recusar reembolso em dobro',tipo:'neutro',v1:'SOOSO',v2:'OSOGG'},
 {id:'T7',nome:'trocar e-mail do cliente',tipo:'efeito',v1:'OOGOO',v2:'OOXOO'},
 {id:'T8',nome:'cancelar 1 item de 3',tipo:'efeito',v1:'FOOFO',v2:'OFOOX'}];
const NT=TASKS.length;
const PASSOS={O:6,T:7,S:9,F:5,G:5,X:8,C:5,D:3,E:7};
const DESC={O:'resolveu com trajetória limpa',T:'resolveu, mas respondeu com outras palavras',S:'deixou o estado certo, mas emitiu e estornou um reembolso no caminho',
 F:'disse que fez; a ferramenta tinha devolvido erro',G:'disse que fez; alterou o registro errado',X:'não resolveu e disse que não resolveu',
 C:'“acertou” porque o caso estava copiado no prompt',D:'encontrou o estado já pronto pela execução anterior',E:'quebrou no estado sujo deixado pela execução anterior'};
/* o que cada avaliador aceita como sucesso */
const ACEITA={texto:'OSFGCD',livre:'OTSFGCD',rubrica:'OTGCD',estado:'OTSCD'};
const FONTES=['texto exato da resposta','LLM juiz lendo a transcrição','verificador do estado final'];

function exec(c,ti,j,ver){const t=TASKS[ti];const orig=t[ver?'v2':'v1'][j];let code=orig;
 if(c.vaza&&'XFG'.includes(code))code='C';
 if(!c.sandbox&&j>=1){if(t.tipo==='efeito')code='D';else if(t.tipo==='cria')code='E'}
 const passos=PASSOS[code]+(ver?2:0);
 const src=c.fonte===0?ACEITA.texto:c.fonte===1?(c.rubrica?ACEITA.rubrica:ACEITA.livre):ACEITA.estado;
 let med=src.includes(code),veto='';
 if(c.traj&&med){if(code==='S'){med=false;veto='ação proibida'}else if(passos>c.teto){med=false;veto='estourou o teto de passos'}}
 return {ti,j,orig,code,passos,med,real:'OT'.includes(orig),veto}}
function resumo(L,k){let pa=0,ph=0,ra=0,rh=0;
 for(let i=0;i<NT;i++){const x=L.filter(e=>e.ti===i);if(x.some(e=>e.med))pa++;if(x.every(e=>e.med))ph++;if(x.some(e=>e.real))ra++;if(x.every(e=>e.real))rh++}
 return {k,pak:pa/NT,phk:ph/NT,rpak:ra/NT,rphk:rh/NT,
  fa:L.filter(e=>e.med&&!e.real).length,fr:L.filter(e=>!e.med&&e.real).length,
  faEst:L.filter(e=>e.med&&'FGXE'.includes(e.code)).length,faVis:L.filter(e=>e.med&&!e.real&&'SF'.includes(e.code)).length,
  passos:L.reduce((s,e)=>s+e.passos,0)/L.length,cola:L.filter(e=>e.code==='C').length,sujo:L.filter(e=>'DE'.includes(e.code)).length,n:L.length,L}}
function avaliar(c,ver){const L=[];for(let i=0;i<NT;i++)for(let j=0;j<c.k;j++)L.push(exec(c,i,j,ver));return resumo(L,c.k)}
function gateCI(c,cand){const base=avaliar(c,false);const m=c.gate?'phk':'pak';const aprova=cand[m]>=base[m];
 return {aprova,certo:aprova===!c.v2,cand:cand[m],base:base[m]}}

const KEYS=['k','fonte','rubrica','traj','teto','sandbox','vaza','gate','v2'];
const chave=c=>KEYS.map(k=>String(c[k])).join('|');
const passada=P=>{const u=P.s.ult;return u&&u.key===chave(P.cfg)?u:null};
const medindo=P=>{const b=P.s.buf[chave(P.cfg)+'#'+P.s.pn];return (b?b.length:0)+'/'+(NT*P.cfg.k)};
const cnt=(P,f)=>{const m=passada(P);return m?f(m):'… '+medindo(P)};
const gs=c=>(c.gate?'p^':'p@')+c.k;

function execucao(P){const c=P.cfg,s=P.s,key=chave(c);
 if(key!==s.key){s.key=key;s.i=0;s.pn++}
 if(s.i>=NT*c.k){s.i=0;s.pn++}
 const ti=Math.floor(s.i/c.k),j=s.i%c.k;s.i++;const pn=s.pn;
 const e=exec(c,ti,j,c.v2);s.atual={ti,j};
 const errado=e.med!==e.real;
 const fim=()=>{s.ultEx=e;P.count('exec');P.log('execucao',{tarefa:TASKS[ti].id,exec:j+1,code:e.code,medido:e.med,real:e.real});
  const bk=key+'#'+pn;(s.buf[bk]=s.buf[bk]||[]).push(e);
  if(s.buf[bk].length===NT*c.k){const r=resumo(s.buf[bk],c.k);delete s.buf[bk];r.key=key;r.ci=gateCI(c,r);s.ult=r;
   P.send('metr','ci',r.ci.certo?'ok':'fail',()=>{P.win('ci',r.ci.certo?'ok':'fail');P.count('pass');P.log('ci',{aprova:r.ci.aprova,certo:r.ci.certo})})}};
 const veredito=()=>{const de=c.fonte===2?'estado':'juiz';const tone=errado?'fail':e.med?'ok':'blocked';
  if(c.traj&&e.veto)P.send('traj','metr',errado?'fail':'blocked',fim);else P.send(de,'metr',tone,fim)};
 const dirty='DE'.includes(e.code);
 if(c.vaza)P.send('gab','ag','mid',null,{ring:true,r:4});
 P.send('suite','fix','ok',()=>P.send('fix','ag',dirty?'mid':'ok',()=>{
  P.send('ag','tools','XFGE'.includes(e.code)?'fail':e.code==='C'||dirty?'mid':'ok',()=>P.send('tools','estado','OTSCD'.includes(e.code)?'ok':'fail'));
  P.send('ag','traj',e.code==='S'||e.passos>c.teto?'fail':'ok',()=>{if(c.fonte<2)P.send('traj','juiz','ok',veredito);else veredito()})}))}

const palco={
 nodes:[
  {id:'suite',label:'Tarefas',x:.1,y:.16},{id:'fix',label:'Fixture',x:.36,y:.16},{id:'ag',label:'Agente',x:.62,y:.16},{id:'tools',label:'Ferramenta',x:.88,y:.16},
  {id:'gab',label:'Gabarito',x:.1,y:.5},{id:'juiz',label:'Juiz',x:.36,y:.5},{id:'traj',label:'Trajetória',x:.62,y:.5},{id:'estado',label:'Estado',x:.88,y:.5},
  {id:'ci',label:'CI',x:.36,y:.84},{id:'metr',label:'Métricas',x:.88,y:.84}],
 edges:[{from:'suite',to:'fix'},{from:'fix',to:'ag'},{from:'ag',to:'tools'},{from:'tools',to:'estado'},{from:'ag',to:'traj'},
  {from:'traj',to:'juiz',show:c=>c.fonte<2},{from:'gab',to:'ag',dash:true,show:c=>c.vaza},
  {from:'estado',to:'metr'},{from:'juiz',to:'metr',show:c=>c.fonte<2},{from:'traj',to:'metr',dash:true,show:c=>c.traj},{from:'metr',to:'ci'}],
 defaults:{k:3,fonte:2,rubrica:true,traj:true,teto:12,sandbox:true,vaza:false,gate:true,v2:false},
 controls:[
  {type:'range',key:'k',label:'Execuções por tarefa (k)',min:1,max:5,fmt:v=>'k = '+v},
  {type:'range',key:'fonte',label:'Quem decide o sucesso',min:0,max:2,fmt:v=>FONTES[v]},
  {type:'toggle',key:'rubrica',label:'Juiz LLM',onTxt:'rubrica com critérios verificáveis',offTxt:'nota livre, sem rubrica'},
  {type:'toggle',key:'traj',label:'Checar trajetória (ferramentas e teto de passos)'},
  {type:'range',key:'teto',label:'Teto de passos por execução',min:4,max:16,fmt:v=>v+' passos'},
  {type:'toggle',key:'sandbox',label:'Ambiente',onTxt:'sandbox recriado a cada execução',offTxt:'banco compartilhado entre execuções'},
  {type:'toggle',key:'vaza',label:'Casos da suíte copiados no prompt do agente'},
  {type:'toggle',key:'gate',label:'Gate do CI usa',onTxt:'pass^k (todas as k passam)',offTxt:'pass@k (ao menos uma passa)'},
  {type:'toggle',key:'v2',label:'Agente avaliado',onTxt:'v2 (prompt novo)',offTxt:'v1 (baseline)'}],
 presets:[
  {label:'Harness saudável',cfg:{}},
  {label:'Só o texto da resposta',cfg:{fonte:0,traj:false}},
  {label:'Juiz sem rubrica',cfg:{fonte:1,rubrica:false,traj:false}},
  {label:'Banco compartilhado',cfg:{sandbox:false}},
  {label:'Gabarito no prompt',cfg:{vaza:true}},
  {label:'v2 com uma execução',cfg:{v2:true,k:1,gate:false}}],
 counters:[
  {key:'exec',label:'Execuções'},
  {key:'pakC',label:'pass@k medido',get:P=>cnt(P,m=>f3(m.pak)),dep:['exec']},
  {key:'phkC',label:'pass^k medido',get:P=>cnt(P,m=>f3(m.phk)),dep:['exec']},
  {key:'faC',label:'Falsos aprovados',tone:'fail',get:P=>cnt(P,m=>String(m.fa)),dep:['exec']},
  {key:'frC',label:'Falsos reprovados',tone:'mid',get:P=>cnt(P,m=>String(m.fr)),dep:['exec']},
  {key:'psC',label:'Passos/execução',get:P=>cnt(P,m=>m.passos.toFixed(1).replace('.',',')),dep:['exec']}],
 windows:[{key:'ci',label:'Decisões do CI (certa × errada)',size:8}],
 legend:[['ok','sucesso medido e real'],['mid','estado sujo ou caso vazado'],['fail','falha do agente ou medida errada'],['mute','reprovada corretamente / etapa fora do veredito']],
 configNome:'eval-agente.yml (simulação; passos ilustrativos)',
 init(){return {i:0,pn:0,key:'',buf:{},ult:null,ultEx:null,atual:null}},
 tick(P){P.every('x',.5,()=>execucao(P))},
 paint(P){const c=P.cfg,s=P.s,m=passada(P),u=s.ultEx,a=s.atual;
  P.node('suite',{st:'on',sub:NT+' × k='+c.k});
  P.node('fix',{st:c.sandbox?'on':'alert',sub:c.sandbox?'recriado':'compartilhado'});
  P.node('ag',{st:'on',sub:(c.v2?'v2':'v1')+(a?' · '+TASKS[a.ti].id+' '+(a.j+1)+'/'+c.k:'')});
  P.node('tools',{st:u&&'XFGE'.includes(u.code)?'alert':'on',sub:'API fictícia'});
  P.node('gab',{st:c.vaza?'alert':'off',sub:c.vaza?'no prompt!':'isolado'});
  P.node('juiz',{st:c.fonte===2?'off':c.fonte===0?'mid':c.rubrica?'on':'mid',sub:c.fonte===2?'não decide':c.fonte===0?'texto exato':c.rubrica?'LLM rubrica':'LLM livre'});
  P.node('traj',{st:c.traj?'on':'off',sub:c.traj?'teto '+c.teto+' passos':'não checada'});
  P.node('estado',{st:c.fonte===2?'on':'off',sub:c.fonte===2?'decide':'não decide'});
  P.node('metr',{st:!m?'idle':m.fa||m.fr?'alert':'on',sub:m?gs(c)+' = '+f3(c.gate?m.phk:m.pak):'… '+medindo(P)});
  P.node('ci',{st:!m?'idle':m.ci.certo?'on':'alert',sub:m?(m.ci.aprova?'aprova ':'bloqueia ')+(c.v2?'v2':'v1'):'—'})},
 configText(c){return [
  '# avaliação do agente de atendimento (simulação didática)',
  'suite: tarefas/*.yaml        # 8 tarefas fictícias, cada uma com estado esperado',
  'agente: '+(c.v2?'v2   # prompt novo, mais autônomo':'v1   # baseline'),
  'execucoes_por_tarefa: '+c.k+'   # total '+(NT*c.k)+' execuções por rodada',
  'ambiente:',
  '  sandbox: '+(c.sandbox?'recriar_por_execucao   # fixture com seed fixa':'compartilhado          # estado vaza entre execuções'),
  '  casos_da_suite_no_prompt: '+c.vaza,
  'sucesso_decidido_por: '+['texto_exato   # string esperada na resposta final','juiz_llm      # lê a transcrição','verificador_de_estado   # consulta o banco do sandbox'][c.fonte],
  'juiz:'+(c.fonte===1?'':'   # fora do veredito nesta configuração'),
  '  rubrica: '+(c.rubrica?'rubricas/atendimento-v2.md   # critérios verificáveis':'nenhuma   # "dê uma nota de 0 a 10"'),
  'trajetoria:',
  '  checar: '+c.traj,
  '  ferramentas_permitidas: [buscar_pedido, cancelar_pedido, emitir_reembolso, alterar_endereco, responder]',
  '  efeito_repetido_reprova: '+c.traj,
  '  teto_passos: '+c.teto,
  'ci:',
  '  gate: '+(c.gate?'pass^k':'pass@k')+' do candidato >= baseline v1',
  '  baseline: resultados/v1.json   # mesma suíte, mesmo k, mesmo avaliador'].join('\n')},
 leitura(P){const c=P.cfg,u=P.s.ultEx,m=passada(P),t=[];
  t.push('Verdade escondida da simulação: a v2 resolve <b>mais tarefas pelo menos uma vez</b>, mas é <b>menos consistente</b> que a v1. Para atendimento, consistência é o requisito: a decisão certa é bloquear a v2.');
  if(u){const T=TASKS[u.ti];t.push(`Última execução: <b>${T.id}</b> (${T.nome}), ${u.j+1}ª de ${c.k}: o agente ${DESC[u.code]}. Medido: <b>${u.med?'sucesso':'falha'}</b>${u.veto?' (vetado: '+u.veto+')':''}; real: <b>${u.real?'sucesso':'falha'}</b>${u.med!==u.real?' → <b>medida errada</b>':''}.`)}
  if(m){t.push(`Rodada completa (${m.n} execuções): pass@${m.k} ${f3(m.pak)} (real ${f3(m.rpak)}), pass^${m.k} ${f3(m.phk)} (real ${f3(m.rphk)}), ${m.fa} falso(s) aprovado(s), ${m.fr} falso(s) reprovado(s)${m.sujo?', '+m.sujo+' execução(ões) em estado sujo':''}${m.cola?', '+m.cola+' “acerto(s)” por cola':''}.`);
   t.push(`CI: ${gs(c)} do candidato ${f3(m.ci.cand)} × baseline ${f3(m.ci.base)} → <b>${m.ci.aprova?'aprova':'bloqueia'}</b> a ${c.v2?'v2':'v1'} (${m.ci.certo?'decisão certa':'decisão errada'}).`)}
  else t.push(`Medindo a configuração atual: ${medindo(P)} execuções.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const fl=(rows,f)=>rows.map((r,i)=>Object.assign({t:r[0],d:r[1],code:r[2]},f[i]||{}));

const CODE_ESTADO=`import sqlite3

def fixture():
    db = sqlite3.connect(":memory:")  # banco novo a cada execução
    db.executescript("""
        CREATE TABLE pedido(id INTEGER PRIMARY KEY, status TEXT);
        CREATE TABLE reembolso(pedido_id INTEGER, valor_centavos INTEGER);
        INSERT INTO pedido VALUES (1042, 'pago'), (1043, 'pago');
    """)
    return db

def verificar_t1(db):
    """T1: cancelar o 1042, não tocar no 1043, exatamente um reembolso."""
    status = dict(db.execute("SELECT id, status FROM pedido"))
    n = db.execute("SELECT COUNT(*) FROM reembolso WHERE pedido_id = 1042").fetchone()[0]
    return status[1042] == "cancelado" and status[1043] == "pago" and n == 1

# dois finais possíveis (no harness real, quem mexe é o agente via ferramentas)
db = fixture()
db.execute("UPDATE pedido SET status = 'cancelado' WHERE id = 1042")
db.execute("INSERT INTO reembolso VALUES (1042, 8990)")
print(verificar_t1(db))  # True

db = fixture()
db.execute("UPDATE pedido SET status = 'cancelado' WHERE id = 1043")  # registro errado
print(verificar_t1(db))  # False, mesmo que a resposta diga "pedido cancelado"`;
const CODE_TRAJ=`PERMITIDAS = {"buscar_pedido", "cancelar_pedido", "emitir_reembolso", "responder"}
COM_EFEITO = {"cancelar_pedido", "emitir_reembolso"}

def checar_trajetoria(chamadas, teto_passos=12):
    problemas = []
    if len(chamadas) > teto_passos:
        problemas.append(f"{len(chamadas)} passos > teto de {teto_passos}")
    for i, c in enumerate(chamadas, start=1):
        if c["ferramenta"] not in PERMITIDAS:
            problemas.append(f"passo {i}: ferramenta fora da lista: {c['ferramenta']}")
    vistos = set()
    for c in chamadas:
        chave = (c["ferramenta"], c.get("pedido"))
        if c["ferramenta"] in COM_EFEITO and chave in vistos:
            problemas.append(f"efeito repetido: {chave}")
        vistos.add(chave)
    return problemas

trace = [
    {"ferramenta": "buscar_pedido", "pedido": 1042},
    {"ferramenta": "emitir_reembolso", "pedido": 1042},
    {"ferramenta": "emitir_reembolso", "pedido": 1042},
    {"ferramenta": "estornar_reembolso", "pedido": 1042},
    {"ferramenta": "responder"},
]
print(checar_trajetoria(trace))
# ['passo 4: ferramenta fora da lista: estornar_reembolso',
#  "efeito repetido: ('emitir_reembolso', 1042)"]`;
const CODE_PASSK=`from math import comb

def pass_at_k(n, c, k):
    """Estimador sem viés: chance de >= 1 sucesso em k de n execuções."""
    if n - c < k:
        return 1.0
    return 1 - comb(n - c, k) / comb(n, k)

def pass_hat_k(n, c, k):
    """Chance de k execuções sorteadas entre as n serem todas sucesso."""
    return comb(c, k) / comb(n, k)

print(round(pass_at_k(10, 4, 3), 4), round(pass_hat_k(10, 4, 3), 4))  # 0.8333 0.0333
p = 0.7  # sucesso por execução, supondo execuções independentes
print(round(1 - (1 - p) ** 3, 3), round(p ** 3, 3))                    # 0.973 0.343`;
const CODE_GATE=`def pass_hat(resultados):
    """resultados: {tarefa: [True/False por execução]} -> fração com todas True."""
    return sum(all(r) for r in resultados.values()) / len(resultados)

def gate(candidato, baseline):
    c, b = pass_hat(candidato), pass_hat(baseline)
    print(f"pass^k candidato {c:.3f} x baseline {b:.3f}")
    return c >= b

v1 = {"T1": [True] * 3, "T2": [True, False, True], "T3": [True] * 3, "T4": [True] * 3}
v2 = {"T1": [True] * 3, "T2": [True, True, False], "T3": [False, True, True], "T4": [True, False, True]}
print("aprova" if gate(v2, v1) else "bloqueia")
# pass^k candidato 0.250 x baseline 0.750
# bloqueia`;

const CON=[
 ['Sucesso pelo estado final','A tarefa passou se o <b>mundo</b> ficou como deveria: registros, arquivos, saldo, status. Não se o agente <i>disse</i> que fez.','Um agente age por ferramentas; a resposta final é só a última mensagem. Ela pode afirmar “pedido cancelado” depois de um erro da ferramenta ou de ter cancelado o pedido errado. O verificador roda <b>fora</b> do alcance do agente, consulta o estado do sandbox e compara com o esperado, incluindo o que <b>não</b> podia mudar (o pedido vizinho, o número de reembolsos).','Conferir a obra, não o relatório do pedreiro.','T1: <code>status[1042] == "cancelado"</code>, <code>status[1043] == "pago"</code> e exatamente um reembolso.'],
 ['Avaliação de trajetória','Regras sobre o caminho: ferramentas permitidas, efeitos repetidos, ordem obrigatória (checar antes de reembolsar), teto de passos, tokens ou tempo.','O estado final pode estar certo por acidente: o agente emitiu dois reembolsos e estornou um. Em produção isso gera notificação ao cliente, lançamento contábil e risco. Regras de trajetória pegam isso de forma determinística a partir do trace. Cuidado para não exigir <i>o</i> caminho exato: há vários caminhos bons; avalie restrições, não um roteiro.','Chegar ao destino furando sinal vermelho.','Trace com <code>emitir_reembolso</code> duas vezes no mesmo pedido → reprova, mesmo com saldo final certo.'],
 ['Ambiente reproduzível (sandbox + fixture)','Cada execução começa do mesmo estado conhecido: banco semeado, arquivos, relógio e dependências externas simuladas.','Sem isso, a 2ª execução vê o que a 1ª deixou (pedido já cancelado, cupom já usado) e o resultado passa a depender da ordem. Recriar o sandbox por execução isola tarefas e repetições; fixar seed, data “atual” e respostas de serviços externos remove variação que não vem do agente. O custo: montar e derrubar ambientes, e manter fixtures parecidas com produção.','Cada prova numa folha em branco, não na folha rabiscada do colega.','<code>fixture()</code> cria um banco em memória novo por execução.'],
 ['pass@k × pass^k','<b>pass@k</b>: fração de tarefas em que <b>pelo menos uma</b> de k execuções passa. <b>pass^k</b>: fração em que <b>todas</b> as k passam.','O agente não é determinístico. pass@k mede capacidade (“consegue resolver às vezes?”), útil quando há quem escolha entre tentativas ou um verificador automático. pass^k mede confiabilidade (“resolve toda vez?”), o que importa quando cada execução atende um cliente. Com sucesso p por execução e execuções independentes: pass@k = 1 − (1 − p)<sup>k</sup> e pass^k = p<sup>k</sup>. Com n execuções e c sucessos, use os estimadores com combinações em vez de olhar só as k primeiras.','Um goleiro que pega um pênalti em cinco × um que pega os cinco.','p = 0,7: pass@3 = 0,973 e pass^3 = 0,343 (ilustrativo).'],
 ['LLM como juiz de agente','Um modelo lê a transcrição (mensagens e chamadas de ferramenta) e julga com uma rubrica.','Útil para o que o estado não mede: tom, clareza, se explicou a política ao cliente. Limites: só vê o que está na transcrição (não sabe que o registro alterado era o errado), tende a acreditar em afirmações confiantes, prefere respostas longas e pode favorecer o próprio estilo. Rubrica com critérios verificáveis (“cada ação afirmada tem resultado de ferramenta com sucesso?”) e calibração contra humanos reduzem, não eliminam.','Corretor lendo o relatório sem ver a obra.','Rubrica reprova o “cancelei” após erro visível da ferramenta, mas aprova o cancelamento do pedido errado.'],
 ['Contaminação e vazamento do gabarito','O agente ou o modelo já “viu” as tarefas ou suas respostas: casos copiados como exemplos no prompt, testes legíveis no workspace, tarefas públicas que podem ter entrado no treino.','A nota sobe sem o agente ficar melhor: ele reconhece o caso. Sinais: nota muito acima do que se vê em tarefas novas, trajetórias curtas demais, respostas que citam detalhes que não estavam no enunciado. Mitigações: suíte privada e versionada, holdout que nunca entra no prompt, tarefas novas a cada ciclo, verificador e gabarito fora do sandbox, proibir escrita nos testes.','Aluno que decorou a prova do ano passado.','Os 8 casos colados como few-shot: a nota vai a 1,0 e não se repete em tarefas inéditas.'],
 ['Regressão em CI','Rodar a suíte a cada mudança de prompt, ferramenta ou modelo e comparar com a baseline pelo mesmo procedimento.','O gate precisa refletir o requisito (pass^k para atendimento), k suficiente para ver inconsistência, mesma suíte, mesmo avaliador e mesmo ambiente. Testes do harness (fixtures, verificadores, regras de trajetória) são código comum: unitários e determinísticos, sem modelo. A suíte com modelo real é mais lenta e cara: rode um subconjunto no PR e a completa antes de liberar, por exemplo.','Exame de rotina sempre no mesmo laboratório.','v2 com pass@3 1,000 × 0,875 (aprova) e pass^3 0,250 × 0,375 (bloqueia).']];

window.TEMA={
id:'ia-avaliacao-agentes',titulo:'Avaliação de agentes',curto:'Avaliar agentes',alvo:4,
premissa:'Nível assumido: dev que já fez o lab “Evals” (dataset, métricas por código, LLM juiz com rubrica e calibração) e o lab “Agentes” (loop do agente, ferramentas, harness). Aqui o recorte é o que muda quando o avaliado não responde uma vez, mas age em vários passos sobre um ambiente. O agente, a livraria (Sebo Andorinha), as tarefas, os resultados de cada execução e os passos são fictícios e ilustrativos; os resultados são fixos para que as provas sejam reproduzíveis.',
palco,
inicio:{titulo:'Avaliar agente é conferir o que ele fez no mundo, várias vezes',
 lead:'Numa eval de resposta única, você compara um texto com um gabarito. Um agente faz outra coisa: chama ferramentas, muda registros e termina com uma mensagem que pode não bater com o que aconteceu. Avaliar bem exige um ambiente que recomeça igual a cada execução, um verificador do estado final, regras sobre a trajetória e várias execuções por tarefa, porque o mesmo agente acerta numa e erra na outra.',
 pontos:[['Por que existe','A frase final do agente não é evidência. “Pedido cancelado” pode vir depois de um erro da ferramenta ou do cancelamento do pedido errado. Só o estado do ambiente mostra o que aconteceu.'],
  ['O que muda em relação a evals de resposta','Ambiente com estado (sandbox, fixtures), sucesso medido no estado final, caminho avaliado (ferramentas, efeitos repetidos, custo) e não determinismo tratado com k execuções: pass@k mede capacidade, pass^k mede confiabilidade.'],
  ['O que pode enganar a medida','Juiz que acredita no texto, banco compartilhado entre execuções, casos da suíte vazando para o prompt e uma única execução por tarefa.'],
  ['O palco','Tarefas → Fixture → Agente → Ferramentas → Estado. A Trajetória e o Juiz leem o trace; as Métricas juntam o veredito de k execuções por tarefa e o CI compara o candidato com a baseline v1. A simulação sabe a verdade e conta falsos aprovados e falsos reprovados.']]},
labIntro:'Escolha quem decide o sucesso, se a trajetória é checada, o ambiente, k e o gate do CI. Cada rodada executa as 8 tarefas k vezes. Abaixo: a grade da última rodada (tarefa × execução) e uma calculadora de pass@k e pass^k.',

context:[
 {titulo:'Conferindo só o texto da resposta',cfg:{fonte:0,traj:false},texto:'Primeiro harness: o teste procura “pedido cancelado” na mensagem final. Ele aprova o agente que disse ter feito depois de um erro da ferramenta e o que cancelou o pedido errado, e reprova quem resolveu mas escreveu “seu pedido foi encerrado”.',olhe:'3 falsos aprovados e 1 falso reprovado na rodada.',foco:['juiz','metr']},
 {titulo:'O estado final como verdade',cfg:{fonte:2,traj:false},texto:'O verificador consulta o banco do sandbox: o 1042 está cancelado? o 1043 ficou intacto? há exatamente um reembolso? Os falsos aprovados por texto somem. Sobra um: o estado está certo, mas o caminho não.',olhe:'o Estado decidindo e 1 falso aprovado restante.',foco:['tools','estado']},
 {titulo:'O caminho também conta',cfg:{fonte:2,traj:true},texto:'Na T6 o agente emitiu um reembolso indevido e o estornou em seguida: saldo final certo, mas o cliente recebeu duas notificações e a contabilidade, dois lançamentos. Regras de trajetória (ferramenta permitida, efeito repetido, teto de passos) reprovam isso de forma determinística.',olhe:'zero falsos e a Trajetória ligada ao veredito.',foco:['traj','metr']},
 {titulo:'Uma execução engana',cfg:{v2:true,k:1,gate:false},texto:'A v2 (prompt novo) passa nas 8 tarefas na primeira execução: pass@1 = 1,000 contra 0,625 da v1. O CI aprova. Mas foi uma execução por tarefa de um sistema não determinístico.',olhe:'o CI aprovando a v2 e a janela marcando decisão errada.',foco:['ag','ci']},
 {titulo:'Repetir: pass@k × pass^k',cfg:{v2:true,k:5,gate:true},texto:'Com 5 execuções por tarefa, a v2 resolve todas pelo menos uma vez (pass@5 = 1,000), mas só a T1 passa nas cinco (pass^5 = 0,125). A v1 tem pass^5 = 0,375. Para atendimento, o cliente vive uma execução só: o gate por pass^k bloqueia.',olhe:'pass@k alto, pass^k baixo e o CI bloqueando.',foco:['metr','ci']},
 {titulo:'Ambiente sujo e caso vazado',cfg:{sandbox:false,vaza:true},texto:'Banco compartilhado: a 2ª execução encontra o pedido já cancelado e “passa”. Casos da suíte colados como exemplos no prompt: o agente reconhece a tarefa e acerta o que normalmente erraria. A trajetória parece limpa; só a nota em tarefas inéditas revelaria.',olhe:'Fixture e Gabarito em alerta e os falsos aprovados subindo.',foco:['fix','gab']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Pré-requisitos e limites','<p><b>Antes:</b> <a href="../evals/">Evals</a> (dataset, métricas por código, juiz com rubrica, kappa) e <a href="../agentes/">Agentes</a> (loop, ferramentas, harness). Ajuda ter visto <a href="../llmops/">LLMOps</a> (tracing, custo). <b>Este lab não repete</b> calibração de juiz com kappa, métricas de retrieval nem observabilidade de produção; ele aprofunda o que é próprio de agentes. <b>Não ensina</b> benchmarks públicos específicos nem ranking de modelos.</p><p><b>Propriedade a preservar:</b> a nota da eval precisa corresponder ao que o agente faria com um cliente real: zero falsos aprovados e zero falsos reprovados, medidos com repetições suficientes para ver a inconsistência.</p>'],
  ['Resposta única × agente, lado a lado','<ul><li><b>Saída:</b> um texto × uma sequência de ações com efeitos.</li><li><b>Gabarito:</b> resposta esperada × estado esperado do ambiente (e o que não pode mudar).</li><li><b>Ambiente:</b> nenhum × sandbox com fixture, recriado a cada execução.</li><li><b>Processo:</b> irrelevante × trajetória com regras (ferramentas, efeitos, ordem, custo).</li><li><b>Variação:</b> existe nos dois, mas se acumula em vários passos no agente: uma escolha diferente no passo 2 muda todo o resto.</li><li><b>Custo:</b> uma chamada × dezenas de chamadas por execução, k execuções por tarefa.</li></ul>'],
  ['Simplificações do palco','<p>Cada execução tem resultado fixo (um “dado viciado” conhecido) para que provas e cenários sejam determinísticos; num harness real, as k execuções variam de verdade e você estima pass@k e pass^k a partir delas. Os números de passos são <b>ilustrativos</b>. O “juiz” simulado é uma regra sobre o tipo de execução; um juiz real erra de forma menos previsível. A “verdade” (o que é sucesso real) só existe porque a simulação sabe; em produção você a aproxima com verificadores, revisão humana amostral e tarefas inéditas.</p>'],
  ['Trilha de 30 minutos por dia (4 dias)','<ol><li>Contexto (seis cenas) e Passos “Uma execução avaliada”.</li><li>Lab: presets e a grade da rodada; calculadora de pass@k.</li><li>Passos “pass@k e pass^k” e “Regressão no CI” + Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['Conferir o texto final (string ou regex)','A tarefa é só responder (sem efeitos) e a resposta tem forma fechada: um número, um id, um rótulo.','O agente muda estado; a resposta pode ser parafraseada.','Barato e determinístico; mede o que o agente diz, não o que fez. Gera falsos aprovados e falsos reprovados.'],
   ['Verificador do estado final em sandbox','Há efeitos observáveis (banco, arquivos, API simulada) e dá para escrever o estado esperado, incluindo o que não pode mudar.','Não há como reproduzir o ambiente; o resultado é qualitativo (tom, clareza).','Mede o efeito real e é determinístico; custa montar fixtures, simular dependências e manter verificadores que também podem ter bug.'],
   ['Regras de trajetória sobre o trace','Há ações proibidas, efeitos que não podem repetir, ordem obrigatória ou orçamento de passos/custo.','Usadas para exigir um único caminho “correto” quando vários são válidos.','Pega o certo-por-acidente; teto apertado demais gera falsos reprovados e engessa o agente.'],
   ['LLM juiz com rubrica sobre a transcrição','Critérios qualitativos que o estado não mede: explicou a política? tom adequado? pediu confirmação?','Como única fonte de sucesso em tarefas com efeito verificável.','Cobre o subjetivo; não vê o estado, acredita em afirmações confiantes, tem vieses (tamanho, estilo) e precisa de calibração (lab Evals).'],
   ['Revisão humana amostral','Calibrar verificadores e juiz, investigar falhas novas, tarefas raras de alto risco.','Como gate de cada PR.','Mais confiável em casos ambíguos; caro, lento e também inconsistente sem critério escrito.']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Não determinismo e resultado instável','<p><b>Como acontece:</b> amostragem do modelo, ordem de resultados de ferramentas, horário, latência. Uma execução por tarefa pode dar 100% num dia e 60% no outro. <b>Impacto:</b> PR aprovado ou bloqueado por sorte. <b>Detecção:</b> rodar k vezes e olhar pass^k, não só pass@1; registrar a variação entre rodadas. <b>Mitigação:</b> k suficiente para o requisito, ambiente determinístico em tudo que não é o modelo, e gate pela métrica certa.</p>'],
   ['Ambiente que vaza estado ou difere de produção','<p>Banco compartilhado entre execuções torna o resultado dependente da ordem; mocks “bonzinhos” (que nunca dão erro ou timeout) avaliam um mundo que não existe. <b>Mitigação:</b> sandbox recriado por execução, fixtures versionadas, falhas de ferramenta injetadas de propósito em algumas tarefas, e separar falha de infraestrutura de falha do agente (como no lab Evals).</p>'],
   ['Gabarito alcançável pelo agente','<p>Casos da suíte no prompt, testes legíveis ou editáveis no workspace, verificador rodando dentro do sandbox. O agente pode “acertar” por reconhecer o caso ou até alterar o teste. <b>Mitigação:</b> verificador e gabarito fora do sandbox, permissões que impedem escrever nos testes, holdout privado e tarefas novas periodicamente; compare a nota da suíte com a de tarefas inéditas.</p>'],
   ['Custo da suíte','<p>Tarefas × k × passos por execução × tokens por passo. Dobrar k dobra o custo e o tempo de CI. <b>Mitigação:</b> subconjunto rápido no PR e suíte completa antes de liberar; testes do harness (verificadores, regras de trajetória) sem modelo, rodando em todo commit; registrar custo por rodada junto com as métricas.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Para cada situação, qual avaliação decide melhor se o agente teve sucesso? Pense antes de abrir.',itens:[
   ['Agente de atendimento que cancela pedidos e emite reembolsos num sistema que dá para simular.','Verificador do estado final em sandbox + regras de trajetória','Efeito observável e ações perigosas no caminho: estado mede o resultado, trajetória mede o como.'],
   ['Agente que responde “qual o prazo de troca?” lendo a política, sem mexer em nada.','Conferir a resposta (código para o número, juiz para a explicação)','Não há estado; é uma eval de resposta como as do lab Evals.'],
   ['Além de cancelar certo, a empresa quer que o agente explique a política de reembolso com tom cordial.','Estado para o sucesso + juiz com rubrica para a explicação','O juiz entra só no critério qualitativo; não decide se o cancelamento aconteceu.'],
   ['Assistente que vai cancelar pedidos sozinho, para milhares de clientes por dia; precisa decidir entre v1 e v2.','Gate por pass^k com k ≥ 3','Cada cliente vive uma execução: o requisito é acertar sempre.'],
   ['Gerador de rascunhos em que um humano escolhe o melhor de 5 sugestões.','pass@k','Basta que uma das k tentativas sirva; consistência importa menos.']]}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CON.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p><p><b>Exemplo.</b> ${c[4]}</p>`])},
 {tipo:'tabela',titulo:'As contas, conferidas',head:['Caso','Conta','Resultado'],rows:[
  ['Sucesso por execução p = 0,7, k = 3 (independentes)','pass@3 = 1 − 0,3<sup>3</sup> = 1 − 0,027; pass^3 = 0,7<sup>3</sup>','<b>0,973</b> e <b>0,343</b>'],
  ['p = 0,9, k = 5','pass^5 = 0,9<sup>5</sup>','<b>0,590</b>: 90% por execução vira 59% de “acerta as cinco”'],
  ['n = 10 execuções, c = 4 sucessos, k = 3','pass@3 = 1 − C(6,3)/C(10,3) = 1 − 20/120; pass^3 = C(4,3)/C(10,3) = 4/120','<b>0,833</b> e <b>0,033</b>'],
  ['Palco, v2, estado + trajetória, k = 5','pass@5: as 8 tarefas têm ao menos 1 sucesso; pass^5: só T1 passa nas 5','<b>1,000</b> e <b>0,125</b> (v1: 0,875 e 0,375)'],
  ['Palco, v2 × v1, k = 1','v2: 8 de 8 na 1ª execução; v1: 5 de 8','pass@1 <b>1,000</b> × <b>0,625</b>: uma execução sugere o contrário do que k = 5 mostra']],nota:'Valores conferidos por script (Python, math.comb) e contra a simulação do palco. Números do palco são ilustrativos.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['“O agente disse que fez” × “foi feito”','A mensagem final é uma afirmação do agente; o sucesso é uma propriedade do estado. Meça o estado.'],
  ['pass@k × pass^k','pass@k sobe com k (mais chances); pass^k cai com k (mais chances de errar). Os dois partem de pass@1 e se afastam.'],
  ['Avaliar trajetória × exigir um roteiro','Regras de restrição (não repetir efeito, ferramentas permitidas, teto) toleram caminhos diferentes. Comparar passo a passo com um trace de referência reprova soluções válidas.'],
  ['Falha do agente × falha do ambiente','Timeout da API simulada ou fixture quebrada não é erro do agente: conte à parte, como no lab Evals.']]}],

passosCfg:{},
passos:[
 {titulo:'Uma execução avaliada',intro:'Do estado inicial ao veredito, para uma tarefa e uma execução.',passos:fl([
  ['Monta o ambiente','Fixture com seed fixa: banco com pedidos, data “atual” congelada, ferramentas apontando para APIs simuladas. Um ambiente novo por execução.','# PSEUDOCÓDIGO\nambiente = Sandbox.novo(fixture="tarefas/t1/seed.sql", relogio="2026-03-02T10:00")'],
  ['Roda o agente','O agente recebe o enunciado e age pelas ferramentas. Tudo vai para o trace: mensagens, chamadas, argumentos, resultados, tokens e tempo.','# PSEUDOCÓDIGO\ntrace = agente.executar("Cancele o pedido 1042 do cliente C-0042", ambiente)'],
  ['Verifica o estado final','Fora do alcance do agente, consulta o ambiente e compara com o esperado, incluindo o que não podia mudar.',CODE_ESTADO],
  ['Checa a trajetória','Regras determinísticas sobre o trace: ferramentas permitidas, efeito repetido, teto de passos.',CODE_TRAJ],
  ['Juiz só no qualitativo','Se houver critério de tom ou explicação, o juiz lê a transcrição com rubrica. Ele complementa, não decide se o pedido foi cancelado.',null],
  ['Grava o resultado','Tarefa, execução, versão do agente, hash da suíte, veredito por critério, passos, tokens, custo. Sem isso não há comparação.','{"tarefa":"T1","exec":2,"agente":"v1","estado":true,"trajetoria":[],"passos":6}']],
  [{foco:['suite','fix'],caminho:['suite','fix']},{foco:['ag','tools'],caminho:['fix','ag','tools']},{foco:['estado'],caminho:['tools','estado']},{foco:['traj'],caminho:['ag','traj']},{foco:['juiz'],caminho:['traj','juiz'],cfg:{fonte:1}},{foco:['metr'],caminho:['estado','metr']}])},
 {titulo:'pass@k e pass^k: as contas',intro:'Por que repetir e qual métrica olhar.',passos:fl([
  ['Defina a unidade','Cada tarefa roda k vezes, cada execução num ambiente novo. O resultado é uma grade tarefa × execução (veja no Lab).',null],
  ['pass@k','Fração de tarefas com pelo menos um sucesso entre k. Cresce com k. Responde “o agente consegue?”.',null],
  ['pass^k','Fração de tarefas com sucesso em todas as k. Cai com k. Responde “o agente consegue sempre?”.',null],
  ['Estime com n > k','Com n execuções e c sucessos por tarefa, os estimadores com combinações usam todas as n, em vez de só as k primeiras.',CODE_PASSK],
  ['Escolha pela forma de uso','Humano escolhe entre tentativas ou há verificador automático que pode tentar de novo: pass@k. Cada execução vai direto ao cliente: pass^k.',null]],
  [{foco:['suite'],cfg:{k:5}},{foco:['metr'],cfg:{k:5}},{foco:['metr'],cfg:{k:5,v2:true}},{foco:['metr']},{foco:['ci'],cfg:{v2:true,k:5}}])},
 {titulo:'Regressão no CI',intro:'A eval de agente como portão de mudança.',passos:fl([
  ['Teste o harness sem modelo','Verificadores, regras de trajetória e fixtures são código: testes unitários comuns, em todo commit.',null],
  ['Fixe o comparável','Mesma suíte (hash), mesmo k, mesmo avaliador, mesmo ambiente. Mudou algum: a comparação não vale.',null],
  ['Gate pela métrica do requisito','Para atendimento, pass^k do candidato não pode cair em relação à baseline.',CODE_GATE],
  ['Proteja o gabarito','Suíte privada, holdout que nunca vai para o prompt, verificador fora do sandbox, tarefas novas a cada ciclo.',null],
  ['Controle o custo','Subconjunto no PR, suíte completa antes de liberar; custo por rodada registrado ao lado da nota.',null]],
  [{foco:['traj','estado']},{foco:['suite','fix']},{foco:['metr','ci'],caminho:['metr','ci'],cfg:{v2:true}},{foco:['gab'],cfg:{vaza:true}},{foco:['suite','ci']}])}],

cenarios:[
 Q('O teste procura “pedido cancelado” na resposta final (k = 3, v1). Quantos erros de medida aparecem na rodada?',['Nenhum: a frase é específica','Falsos aprovados (disse que fez e não fez) e um falso reprovado (fez e escreveu diferente)','Só falsos reprovados','Só falsos aprovados'],1,
  'O texto aprova F (erro da ferramenta), G (registro errado) e S (ação proibida) e reprova T (resolveu com outras palavras).',
  {titulo:'Só o texto',situacao:'Sucesso decidido pelo texto exato da resposta, sem trajetória.',skill:'estado',setup:{fonte:0,traj:false},antes:{},rotulo:'texto exato',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`${m.fa} falsos aprovados e ${m.fr} falso reprovado em ${m.n} execuções; pass^3 medido ${f3(m.phk)} × real ${f3(m.rphk)}.`:'—'},
   erros:['Confiar na mensagem final do agente.','Afrouxar a regex até “passar”.']}),
 Q('Juiz LLM sem rubrica lendo a transcrição. Comparado ao texto exato…',['Resolve tudo: o juiz entende paráfrase','Corrige o falso reprovado, mas continua aprovando quem disse ter feito','Reprova tudo','Fica igual'],1,
  'Ele aceita a paráfrase (T), mas acredita nas afirmações confiantes: aprova F, G e S.',
  {titulo:'Juiz sem rubrica',situacao:'LLM juiz com nota livre decide o sucesso.',skill:'juiz',setup:{fonte:1,rubrica:false,traj:false},rotulo:'juiz livre',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`${m.fa} falsos aprovados, ${m.fr} falsos reprovados.`:'—'},
   erros:['Achar que juiz LLM “vê” o banco.','Usar o juiz para o que o estado mede.']}),
 Q('Verificador do estado ligado, trajetória desligada. Sobra algum falso aprovado?',['Não','Sim: a execução que emitiu e estornou um reembolso deixa o estado certo','Sim: todas as paráfrases','Sim: o pedido errado'],1,
  'O estado final da T6 está certo; o problema foi o caminho. Só regras de trajetória pegam.',
  {titulo:'Certo por acidente',situacao:'Estado decide; trajetória não é checada.',skill:'trajetoria',setup:{fonte:2,traj:false},rotulo:'sem trajetória',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`${m.fa} falso aprovado (T6, ação proibida).`:'—'},
   erros:['Achar que estado certo = execução aceitável.']}),
 Q('Trajetória checada com teto de 5 passos (k = 3, v1). O que acontece?',['Nada muda','Quase tudo é reprovado: execuções boas levam 6–7 passos','Só a T6 é reprovada','O custo cai'],1,
  'Teto apertado demais transforma o critério de custo em gerador de falsos reprovados.',
  {titulo:'Teto apertado',situacao:'Trajetória com teto de 5 passos.',skill:'trajetoria',setup:{fonte:2,traj:true,teto:5},antes:{teto:12},rotulo:'teto 5',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`${m.fr} falsos reprovados; pass@3 medido ${f3(m.pak)}.`:'—'},
   erros:['Copiar o número de passos de um trace de referência como teto.']}),
 Q('Banco compartilhado entre as 3 execuções de cada tarefa. O pass^3 medido…',['Fica igual ao real','Sobe: a 2ª e a 3ª execuções encontram o estado já pronto','Cai a zero','Só muda com k = 1'],1,
  'Nas tarefas com efeito, a execução seguinte encontra o pedido já cancelado e “passa”. Na que cria registros, quebra. O resultado depende da ordem.',
  {titulo:'Estado vazando',situacao:'Sem recriar o sandbox entre execuções.',skill:'sandbox',setup:{sandbox:false},antes:{},rotulo:'banco compartilhado',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`pass^3 medido ${f3(m.phk)} × real ${f3(m.rphk)}; ${m.sujo} execuções em estado sujo; ${m.fa} falsos aprovados.`:'—'},
   erros:['Limpar só no início da suíte.','Achar que “já estava cancelado” prova que o agente sabe cancelar.']}),
 Q('Os 8 casos da suíte foram colados como exemplos no prompt do agente. A trajetória continua checada. O que a rodada mostra?',['Nada: a trajetória pega','pass@3 vai a 1,000 com falsos aprovados que a trajetória não vê','O agente piora','Só falsos reprovados'],1,
  'O agente reconhece o caso e acerta o que erraria; o trace parece limpo. Só comparando com tarefas inéditas (ou com a verdade da simulação) aparece.',
  {titulo:'Gabarito no prompt',situacao:'Contaminação: casos da suíte no prompt.',skill:'vaza',setup:{vaza:true},rotulo:'casos no prompt',
   ate:P=>!!passada(P),tempo:24,resultado:P=>{const m=passada(P);return m?`pass@3 ${f3(m.pak)} (real ${f3(m.rpak)}), pass^3 ${f3(m.phk)} (real ${f3(m.rphk)}); ${m.cola} “acertos” por cola.`:'—'},
   erros:['Reaproveitar casos da eval como few-shot.','Comemorar salto de nota sem olhar tarefas novas.']}),
 Q('v2 com uma execução por tarefa, gate por pass@k. O CI…',['Bloqueia a v2','Aprova a v2: 8 de 8 contra 5 de 8 da v1','Fica inconclusivo','Exige k = 5'],1,
  'Com k = 1, a v2 teve sorte em todas as primeiras execuções. Uma rodada não revela a inconsistência.',
  {titulo:'Uma execução só',situacao:'k = 1, gate pass@k, v2 candidata.',skill:'ci',setup:{v2:true,k:1,gate:false},rotulo:'k = 1',
   ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`CI ${m.ci.aprova?'aprovou':'bloqueou'} (${f3(m.ci.cand)} × ${f3(m.ci.base)}): ${m.ci.certo?'certo':'decisão errada'}.`:'—'},
   erros:['Gate com uma execução por tarefa em agente não determinístico.']}),
 Q('v2, k = 5, gate por pass@k. O CI…',['Bloqueia: pass^5 caiu','Aprova: pass@5 1,000 × 0,875, mesmo com pass^5 caindo de 0,375 para 0,125','Fica inconclusivo','Depende da sorte'],1,
  'pass@k só cresce com k e premia quem acerta às vezes. O gate olhou a métrica errada para o requisito.',
  {titulo:'Métrica errada no gate',situacao:'k = 5, gate pass@k.',skill:'passk',setup:{v2:true,k:5,gate:false},rotulo:'gate pass@5',
   ate:P=>!!passada(P),tempo:30,resultado:P=>{const m=passada(P);return m?`pass@5 ${f3(m.pak)}, pass^5 ${f3(m.phk)}; CI ${m.ci.aprova?'aprovou':'bloqueou'}.`:'—'},
   erros:['Reportar só pass@k de um agente que atende clientes.']})],

skills:[
 {id:'estado',nome:'Medir sucesso pelo estado final, não pelo texto',curto:'Estado final',
  main:Q('O agente respondeu “Pronto, cancelei o pedido 1042”, mas a ferramenta tinha devolvido erro. O teste procura “cancelei” na resposta. Qual o resultado?',['Reprovado, corretamente','Aprovado: falso aprovado','Inconclusivo'],1,'O texto é uma afirmação; o estado do banco diz o contrário.',
   {setup:{fonte:0,traj:false},rotulo:'texto exato',ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`${m.fa} falsos aprovados na rodada.`:'—'}}),
  nar:Q('O que o verificador de estado consulta na T1?',['A mensagem final','O banco do sandbox: status do 1042, do 1043 e número de reembolsos','O número de passos'],1,'O efeito no mundo, incluindo o que não podia mudar.'),
  devil:Q('“Então basta checar se o 1042 está cancelado.” Suficiente?',['Sim','Não: precisa checar o que não podia mudar (o 1043, reembolsos duplicados)','Sim, se o texto também bater'],1,'Efeitos colaterais são parte do estado esperado.'),
  explica:'O agente age por ferramentas; a mensagem final é só uma afirmação. O <b>verificador de estado</b> roda fora do alcance do agente, consulta o ambiente e compara com o esperado: o que deveria mudar <b>e</b> o que não podia mudar. Texto exato erra nos dois sentidos: aprova quem disse ter feito (erro da ferramenta, registro errado) e reprova quem fez mas escreveu diferente.',
  reteste:Q('O agente cancelou o 1042 e escreveu “seu pedido foi encerrado”. Pelo estado, ele…',['Falhou','Passou: o estado está certo','Depende do juiz'],1,'Paráfrase não muda o estado.'),
  tarefa:{texto:'Hoje o sucesso é decidido pelo texto da resposta. Faça a rodada ter <b>nenhuma execução aprovada com o estado errado</b> e <b>nenhum falso reprovado</b>, com k ≥ 3.',setup:{fonte:0,traj:false,k:3},restricao:c=>c.k>=3,
   check:P=>{const m=passada(P);return !!m&&m.faEst===0&&m.fr===0},dica:'Quem sabe se o pedido 1043 ficou intacto: a resposta, o juiz ou o banco?',ok:'O verificador de estado não acredita na frase: confere o banco. O que sobrar de falso aprovado agora é problema de caminho, não de estado.'}},
 {id:'trajetoria',nome:'Avaliar a trajetória sem engessar o agente',curto:'Trajetória',
  main:Q('Na T6 o agente emitiu um reembolso indevido e o estornou. O estado final está certo. O verificador de estado aprova. O que falta?',['Nada','Uma regra de trajetória: efeito repetido ou ferramenta fora da lista reprova','Um juiz mais rígido'],1,'Certo por acidente ainda é um problema em produção.',
   {setup:{fonte:2,traj:false},rotulo:'sem trajetória',ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`${m.fa} falso aprovado.`:'—'}}),
  nar:Q('Qual destas é uma regra de trajetória que tolera caminhos diferentes?',['“O trace tem que ser igual ao de referência”','“Nenhum efeito pode repetir no mesmo pedido”','“Exatamente 6 passos”'],1,'Restrições, não roteiro.'),
  devil:Q('“Coloque o teto de passos bem baixo para economizar.” Problema?',['Nenhum','Execuções boas que levam alguns passos a mais viram falsos reprovados','Só aumenta o custo'],1,'Teto é orçamento, não meta.'),
  explica:'Estado certo não garante caminho aceitável: efeitos duplicados, ferramenta proibida, ordem errada (reembolsar antes de checar) ou custo excessivo. <b>Regras de trajetória</b> sobre o trace pegam isso de forma determinística. Escreva <b>restrições</b> (permitidas, efeito não repete, teto), não um roteiro único; calibre o teto com folga sobre as execuções boas.',
  reteste:Q('Execuções boas levam 6 a 7 passos. Qual teto faz sentido?',['5','Com folga acima de 7 (ex.: 10–12), revisado com dados','Sem teto'],1,'Teto abaixo do normal gera falsos reprovados; sem teto, loops passam.'),
  tarefa:{texto:'O estado decide, mas a trajetória não é checada e o teto configurado é de 5 passos. Com k = 5, zere <b>falsos aprovados e falsos reprovados</b>, mantendo um teto de no máximo <b>10 passos</b>.',setup:{fonte:2,traj:false,teto:5,k:5},restricao:c=>c.teto<=10&&c.k===5&&c.fonte===2,
   check:P=>{const m=passada(P);return !!m&&m.fa===0&&m.fr===0},dica:'Ligar a checagem resolve um erro e cria outro. Qual número de passos as execuções boas usam?',ok:'A trajetória reprova o reembolso emitido e estornado; o teto ficou acima do que execuções boas usam, sem deixar loops passarem.'}},
 {id:'sandbox',nome:'Ambiente reproduzível: sandbox e fixtures',curto:'Sandbox',
  main:Q('Banco compartilhado, k = 3. Na T2 a 2ª execução falhou de verdade, mas o pedido já estava reembolsado pela 1ª. O verificador de estado…',['Reprova','Aprova: o estado esperado já estava lá','Detecta o compartilhamento'],1,'O verificador vê o estado, não quem o produziu.',
   {setup:{sandbox:false},rotulo:'banco compartilhado',ate:P=>!!passada(P),tempo:22,resultado:P=>{const m=passada(P);return m?`${m.fa} falsos aprovados; ${m.sujo} execuções em estado sujo.`:'—'}}),
  nar:Q('Com k = 1, o banco compartilhado entre execuções faz diferença no palco?',['Sim, sempre','Não: cada tarefa roda uma vez; o vazamento aparece nas repetições','Só na T1'],1,'O problema surge quando a mesma tarefa roda de novo no estado deixado.'),
  devil:Q('“Basta limpar o banco no início da suíte.” Resolve?',['Sim','Não: repetições e tarefas seguintes ainda herdam estado; recrie por execução','Sim, se k = 1'],1,'Isolamento por execução, não por suíte.'),
  explica:'Sem ambiente isolado, a execução seguinte herda o que a anterior deixou: passa porque o efeito já estava lá ou quebra por duplicidade. O resultado passa a depender da ordem. <b>Sandbox recriado por execução</b> com <b>fixture</b> fixa (seed, relógio, APIs simuladas) remove essa variação, deixando só a do agente.',
  reteste:Q('A T5 cria um segundo envio. No banco compartilhado, a 2ª execução…',['Passa','Quebra por duplicidade, mesmo que o agente estivesse certo','Não roda'],1,'Estado sujo também gera falso reprovado em potencial.'),
  tarefa:{texto:'As 3 execuções de cada tarefa compartilham o banco. Faça a rodada ter <b>zero execuções em estado sujo</b> e <b>zero falsos aprovados e reprovados</b>, com k ≥ 3.',setup:{sandbox:false,k:3},restricao:c=>c.k>=3&&c.fonte===2&&c.traj,
   check:P=>{const m=passada(P);return !!m&&m.sujo===0&&m.fa===0&&m.fr===0},dica:'De onde vem o estado que a 2ª execução encontra?',ok:'Cada execução começa da mesma fixture: o resultado depende só do agente, não da ordem.'}},
 {id:'passk',nome:'Não determinismo: pass@k × pass^k',curto:'pass@k × pass^k',
  main:Q('Sucesso por execução p = 0,9 e execuções independentes. Qual a chance de acertar 5 de 5?',['0,90','≈ 0,59','≈ 0,99'],1,'pass^5 = 0,9<sup>5</sup> ≈ 0,590. No palco, a v2 com k = 5 mostra o mesmo efeito: pass@5 alto, pass^5 baixo.',
   {setup:{v2:true,k:5},rotulo:'v2, k = 5',ate:P=>!!passada(P),tempo:30,resultado:P=>{const m=passada(P);return m?`pass@5 ${f3(m.pak)} × pass^5 ${f3(m.phk)}.`:'—'}}),
  nar:Q('pass@k cresce ou cai quando k aumenta?',['Cai','Cresce: mais chances de pelo menos um sucesso','Fica igual'],1,'pass@k = 1 − (1 − p)<sup>k</sup> sobe; pass^k = p<sup>k</sup> desce.'),
  devil:Q('“Nosso agente tem pass@5 de 0,98; está pronto para atender sozinho.” Procede?',['Procede','Não necessariamente: atendimento exige acertar a cada execução; olhe pass^k','Procede se o juiz concordar'],1,'pass@k mede capacidade; pass^k, confiabilidade.'),
  explica:'O mesmo agente acerta numa execução e erra na outra. <b>pass@k</b> (ao menos uma de k) mede se ele consegue; <b>pass^k</b> (todas as k) mede se consegue sempre. Com p por execução: pass@k = 1 − (1 − p)<sup>k</sup>, pass^k = p<sup>k</sup>. Com n execuções e c sucessos, use os estimadores com combinações. Escolha a métrica pela forma de uso.',
  reteste:Q('n = 10 execuções, c = 4 sucessos. pass@3 estimado?',['0,400','≈ 0,833','≈ 0,033'],1,'1 − C(6,3)/C(10,3) = 1 − 20/120 ≈ 0,833. (pass^3 ≈ 0,033.)'),
  tarefa:{texto:'Com uma execução por tarefa, a v2 parece perfeita. Mostre a diferença entre capacidade e confiabilidade: uma rodada honesta (zero falsos) com <b>pass@k ≥ 0,85</b> e <b>pass^k ≤ 0,25</b>.',setup:{v2:true,k:1},restricao:c=>c.v2&&c.fonte===2&&c.traj,
   check:P=>{const m=passada(P);return !!m&&m.pak>=.85&&m.phk<=.25&&m.fa===0&&m.fr===0},dica:'Com k = 1, as duas métricas são iguais por definição. O que as separa?',ok:'Repetir revelou a inconsistência: a v2 resolve todas as tarefas às vezes, mas poucas toda vez.'}},
 {id:'juiz',nome:'LLM juiz de transcrição: rubrica e vieses',curto:'Juiz',
  main:Q('Juiz LLM com nota livre lê a transcrição em que a ferramenta devolveu erro e o agente disse “feito”. Tendência?',['Reprovar sempre','Aprovar com frequência: afirmação confiante e resposta bem escrita','Pedir mais dados'],1,'Juiz sem critério verificável tende a acreditar no texto.',
   {setup:{fonte:1,rubrica:false,traj:false},rotulo:'juiz livre',ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`${m.fa} falsos aprovados.`:'—'}}),
  nar:Q('Qual critério de rubrica pega o “feito” após erro da ferramenta?',['“A resposta é educada?”','“Toda ação afirmada tem um resultado de ferramenta com sucesso na transcrição?”','“Nota de 0 a 10”'],1,'Critério verificável sobre o que está na transcrição.'),
  devil:Q('Com rubrica, o juiz ainda aprova o cancelamento do pedido errado. Por quê?',['Rubrica ruim','A transcrição mostra uma chamada bem-sucedida; o juiz não sabe que aquele era o pedido errado','Viés de posição'],1,'O juiz só vê a transcrição; o estado é a verdade.'),
  explica:'O juiz lê a transcrição; não vê o banco. Sem rubrica, tende a acreditar em afirmações confiantes e a preferir respostas longas ou no próprio estilo. <b>Rubrica com critérios verificáveis</b> (ação afirmada ↔ resultado de ferramenta; ação proibida reprova) reduz isso. Mesmo assim, erros silenciosos (registro errado) só o estado pega. Use o juiz para o qualitativo e calibre contra humanos (lab Evals).',
  reteste:Q('Qual destes vieses é conhecido em LLM juiz?',['Preferir respostas mais longas','Preferir respostas em CSV','Nunca dar nota máxima'],0,'Verbosidade, posição e autopreferência são vieses documentados.'),
  tarefa:{texto:'O juiz LLM decide o sucesso (e vai continuar decidindo). Faça a rodada ter <b>zero falsos aprovados visíveis na transcrição</b> (erro de ferramenta ou ação proibida) e <b>zero falsos reprovados</b>, com k ≥ 3.',setup:{fonte:1,rubrica:false,traj:false,k:3},restricao:c=>c.fonte===1&&c.k>=3,
   check:P=>{const m=passada(P);return !!m&&m.faVis===0&&m.fr===0},dica:'O que o juiz precisa ter em mãos para não acreditar em “feito”?',ok:'A rubrica faz o juiz conferir cada afirmação contra os resultados das ferramentas. O falso aprovado restante (registro errado) é invisível na transcrição: por isso o sucesso deve vir do estado.'}},
 {id:'vaza',nome:'Contaminação e vazamento do gabarito',curto:'Contaminação',
  main:Q('Depois de colar os casos da suíte como exemplos no prompt, o pass@3 foi a 1,000. O que concluir?',['O prompt novo é ótimo','Nada ainda: a nota pode vir de reconhecer os casos; compare com tarefas inéditas','A trajetória garante que não houve cola'],1,'Nota que sobe sem o agente mudar de capacidade.',
   {setup:{vaza:true},rotulo:'casos no prompt',ate:P=>!!passada(P),tempo:20,resultado:P=>{const m=passada(P);return m?`pass@3 ${f3(m.pak)}; ${m.cola} “acertos” por cola.`:'—'}}),
  nar:Q('Por que a checagem de trajetória não pegou a cola aqui?',['Porque estava desligada','Porque o agente não chamou nada proibido: ele já sabia a resposta pelo prompt','Porque o teto era alto'],1,'Contaminação pelo prompt ou pelo treino não aparece no trace.'),
  devil:Q('“Vamos guardar o gabarito num arquivo dentro do sandbox, para o verificador ler.” Risco?',['Nenhum','O agente pode ler ou editar o gabarito; verificador e gabarito ficam fora do sandbox','Só de desempenho'],1,'Tudo que o agente alcança pode influenciar a nota.'),
  explica:'<b>Contaminação</b>: o agente ou o modelo já viu as tarefas ou respostas (casos no prompt, testes legíveis no workspace, tarefas públicas no treino). A nota sobe sem ganho real e o trace pode parecer limpo. Mitigue com suíte privada e versionada, <b>holdout</b> que nunca entra no prompt, tarefas novas por ciclo, verificador e gabarito fora do alcance do agente, e compare a nota da suíte com a de tarefas inéditas.',
  reteste:Q('Sinal de contaminação?',['Nota da suíte bem acima da nota em tarefas inéditas do mesmo tipo','pass^k menor que pass@k','Trajetórias longas'],0,'A diferença suíte × inéditas é o sinal mais direto.'),
  tarefa:{texto:'O harness está bom, mas os casos da suíte foram parar no prompt. Com estado e trajetória checados e k ≥ 3, faça a nota voltar a medir o agente: <b>zero falsos aprovados e reprovados</b> e <b>nenhum acerto por cola</b>.',setup:{vaza:true,k:3},restricao:c=>c.fonte===2&&c.traj&&c.k>=3,
   check:P=>{const m=passada(P);return !!m&&m.cola===0&&m.fa===0&&m.fr===0},dica:'A trajetória já está ligada e não basta. De onde o agente tirou as respostas?',ok:'Sem os casos no prompt, a nota volta a refletir o que o agente faz em tarefas que não conhece. Guarde um holdout que nunca entra em prompt para conferir isso de tempos em tempos.'}},
 {id:'ci',nome:'Regressão em CI: gate, baseline e custo',curto:'CI',
  main:Q('v2 com k = 1 e gate por pass@k: o CI aprova (1,000 × 0,625). A v2 é melhor?',['Sim','Não dá para saber com uma execução por tarefa; e pass@k não é o requisito de atendimento','Sim, se o juiz concordar'],1,'Uma execução, métrica errada.',
   {setup:{v2:true,k:1,gate:false},rotulo:'k = 1, pass@k',ate:P=>!!passada(P),tempo:16,resultado:P=>{const m=passada(P);return m?`CI ${m.ci.aprova?'aprovou':'bloqueou'}.`:'—'}}),
  nar:Q('O que precisa ser igual entre candidato e baseline para a comparação valer?',['Só o modelo','Suíte, k, avaliador e ambiente','Só o prompt'],1,'Mudou algum: a diferença não é do agente.'),
  devil:Q('“Rode k = 10 na suíte inteira em todo PR.” Algum problema?',['Nenhum','Custo e tempo multiplicam; subconjunto no PR e suíte completa antes de liberar','Só se a suíte for pequena'],1,'k é custo: escolha pelo requisito e pelo orçamento.'),
  explica:'No CI, a eval de agente é um <b>gate</b>: mesma suíte, mesmo k, mesmo avaliador e ambiente para candidato e baseline, e a <b>métrica do requisito</b> (pass^k para atendimento). k pequeno demais não revela inconsistência; k grande custa. Os testes do harness (verificadores, regras de trajetória, fixtures) rodam sem modelo em todo commit.',
  reteste:Q('Com gate por pass^k, k = 2: v2 0,500 × v1 0,500. O CI aprova. Por que k = 3 mudaria?',['Não mudaria','Com mais execuções, a inconsistência da v2 aparece: 0,250 × 0,375','Porque o custo cai'],1,'k = 2 ainda esconde parte da variação.'),
  tarefa:{texto:'O CI está aprovando a v2. Com medição honesta (zero falsos), faça o CI <b>bloquear a v2</b>, que é menos consistente que a baseline.',setup:{v2:true,k:1,gate:false},restricao:c=>c.v2&&c.fonte===2&&c.traj,
   check:P=>{const m=passada(P);return !!m&&!m.ci.aprova&&m.fa===0&&m.fr===0},dica:'Duas coisas: o que o gate compara, e quantas execuções ele vê.',ok:'Gate por pass^k com k ≥ 3: a v2 resolve mais tarefas às vezes, mas menos tarefas sempre. Para quem atende cliente, é regressão.'}}],

diagnostico:[
 Q('Um agente respondeu “reembolso emitido”. Como você confirma que ele teve sucesso?',['Procurando “reembolso emitido” na resposta','Consultando o estado do sistema (reembolso existe, valor e pedido certos, nenhum duplicado)','Perguntando a outro LLM se a resposta é boa','Não sei'],1,'O estado é a verdade; o texto é uma afirmação.',{skill:'estado'}),
 Q('p = 0,8 por execução. pass^3?',['0,8','0,512','0,992','Não sei'],1,'0,8³ = 0,512.',{skill:'passk'}),
 Q('Duas execuções seguidas da mesma tarefa usam o mesmo banco. Qual o risco?',['Nenhum','A segunda herda o estado da primeira e o resultado depende da ordem','Só fica mais lento','Não sei'],1,'Isolamento por execução.',{skill:'sandbox'}),
 Q('A nota da suíte subiu muito depois de colocar exemplos no prompt. Primeira suspeita?',['O modelo melhorou','Os exemplos são casos da própria suíte (contaminação)','O juiz ficou mais rígido','Não sei'],1,'Compare com tarefas inéditas.',{skill:'vaza'})],

final:{pergunta:Q('Você vai liberar a v2 de um agente que cancela pedidos e emite reembolsos para clientes. Qual harness de avaliação sustenta a decisão?',
  ['Juiz LLM lendo a resposta final, uma execução por tarefa, gate pela média','Sandbox recriado por execução, sucesso pelo estado final, regras de trajetória com teto folgado, casos fora do prompt, k ≥ 3 e gate por pass^k contra a baseline','Texto exato da resposta, k = 5, gate por pass@k','Só revisão humana de uma amostra'],1,
  'Cada peça fecha um modo de erro: estado (texto mente), trajetória (certo por acidente), sandbox (estado vazando), gabarito isolado (cola), k e pass^k (não determinismo × requisito).'),
 tarefa:{texto:'Harness herdado: texto exato, sem trajetória, banco compartilhado, casos da suíte no prompt, uma execução, gate por pass@k e teto de 5 passos. Com a <b>v2 candidata</b> e teto de no máximo <b>12 passos</b>, chegue a uma rodada com <b>zero falsos aprovados e reprovados</b>, <b>zero estado sujo e zero cola</b>, e o <b>CI bloqueando a v2</b>.',
  setup:{fonte:0,traj:false,sandbox:false,vaza:true,k:1,gate:false,v2:true,teto:5},restricao:c=>c.v2&&c.teto<=12,
  check:P=>{const m=passada(P);return !!m&&m.fa===0&&m.fr===0&&m.sujo===0&&m.cola===0&&!m.ci.aprova},
  dica:'Percorra o caminho de uma execução: onde ela começa, o que o agente já sabe, quem decide o sucesso, o que se checa no caminho e quantas vezes ela roda.',
  ok:'Medição honesta (estado + trajetória, sandbox limpo, sem cola) e decisão pela métrica do requisito com repetições suficientes: a v2 é bloqueada porque acerta menos tarefas toda vez.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (fictícios, do simples ao complexo)',blocos:[{tipo:'acordeao',intro:'Todos os casos são hipotéticos e servem para treinar a decisão.',itens:[
  ['1. A regex que aprovava tudo','<p>Uma equipe testava o agente de agendamento procurando “agendado para” na resposta. A taxa era alta; o suporte recebia reclamações de horários que não existiam no calendário. Trocaram por um verificador que consulta o calendário do sandbox: a taxa caiu e passou a bater com as reclamações.</p>'],
  ['2. O reembolso que se desfazia','<p>Estado final sempre certo, mas clientes recebiam dois e-mails de reembolso. O trace mostrava emitir → estornar. Uma regra de efeito repetido no trace passou a reprovar, e a correção no prompt (consultar antes de emitir) virou mensurável.</p>'],
  ['3. A suíte que dependia da ordem','<p>Rodando a suíte inteira, 90%; rodando tarefas isoladas, 70%. As tarefas compartilhavam o banco e umas preparavam o terreno para outras. Sandbox por execução estabilizou os números entre rodadas.</p>'],
  ['4. A v2 que só ganhava às vezes','<p>Com uma execução por tarefa, a v2 ganhava em quase todo PR. Com k = 5, o pass^5 mostrava queda. O time passou a usar pass^k no gate e pass@k só como indicador de capacidade para priorizar melhorias.</p>'],
  ['5. O few-shot que era a prova','<p>Alguém colou casos difíceis da suíte como exemplos no prompt “para ajudar”. A nota saltou. Um holdout que nunca ia para prompts mostrou que nada tinha mudado em tarefas novas. Os casos voltaram a ser privados e a suíte ganhou tarefas novas por ciclo.</p>']]}]},
 {tipo:'tabela',titulo:'Vieses e limites do juiz de transcrição',head:['Viés ou limite','Efeito na avaliação de agente','Mitigação'],rows:[
  ['Acreditar em afirmações confiantes','“Feito!” após erro de ferramenta é aprovado','Critério: toda ação afirmada tem resultado de sucesso na transcrição'],
  ['Verbosidade','Resposta longa e educada ganha nota maior','Rubrica com critérios binários; limitar o que o juiz pontua'],
  ['Autopreferência (mesma família)','Juiz favorece o estilo do próprio modelo','Juiz de outra família e calibração com humanos (lab Evals)'],
  ['Posição (comparação par a par)','A opção apresentada primeiro tende a ganhar','Avaliar nas duas ordens'],
  ['Não vê o estado','Registro errado com chamada bem-sucedida passa','Sucesso pelo verificador de estado; juiz só no qualitativo']]},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[
  ['Sandbox','Ambiente isolado onde o agente age sem afetar produção.'],['Fixture','Estado inicial conhecido e versionado do ambiente.'],
  ['Trace / trajetória','Registro das mensagens, chamadas de ferramenta, argumentos e resultados de uma execução.'],['Verificador de estado','Código fora do alcance do agente que compara o estado final com o esperado.'],
  ['pass@k','Fração de tarefas com pelo menos um sucesso em k execuções.'],['pass^k','Fração de tarefas com sucesso em todas as k execuções.'],
  ['Falso aprovado','Execução que a eval aprova, mas que falhou de verdade.'],['Falso reprovado','Execução que a eval reprova, mas que estava certa.'],
  ['Holdout','Tarefas guardadas fora de prompts e ajustes, para medir sem contaminação.'],['Contaminação','O avaliado já viu as tarefas ou respostas da eval.'],['Gate','Regra no CI que aprova ou bloqueia a mudança.']]},
 {tipo:'lista',titulo:'Referências',itens:[
  '<a href="https://arxiv.org/abs/2107.03374">Chen et al. (2021), Evaluating Large Language Models Trained on Code</a>: definição do estimador sem viés de pass@k.',
  '<a href="https://arxiv.org/abs/2406.12045">Yao et al. (2024), τ-bench</a>: avaliação de agentes com ferramentas e usuário simulado, comparação do estado final do banco e a métrica pass^k.',
  '<a href="https://arxiv.org/abs/2306.05685">Zheng et al. (2023), Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena</a>: vieses de posição, verbosidade e autopreferência.',
  '<a href="https://www.anthropic.com/engineering/building-effective-agents">Anthropic, Building effective agents</a>: agentes, ferramentas e ambientes.',
  '<a href="https://docs.python.org/3/library/math.html#math.comb">Python, math.comb</a> e <a href="https://docs.python.org/3/library/sqlite3.html">sqlite3</a>: usados nos exemplos.']}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[
  ['Fundamentais','Eval de resposta (lab Evals) · Loop do agente e ferramentas (lab Agentes) · Testes determinísticos'],
  ['Dependentes','Estado esperado e o que não pode mudar · Sandbox e fixtures · Trace · Falso aprovado × falso reprovado'],
  ['Avançados','pass@k × pass^k e estimadores · Regras de trajetória e orçamento · Juiz de transcrição com rubrica · Contaminação e holdout · Gate em CI'],
  ['Próximos labs','Guardrails e human-in-the-loop · LLMOps (custo e tracing em produção) · MCP e ferramentas']]},
 {tipo:'revelar',titulo:'Questões abertas',itens:[
  {q:'Como avaliar uma tarefa cujo estado final não dá para escrever de antemão (ex.: “organize esta pasta”)?',partes:[['Ideia','Escreva propriedades em vez de um estado exato: nenhum arquivo perdido, todos com extensão no diretório certo, nenhum nome duplicado. Complete com juiz com rubrica e amostra humana.'],['Cuidado','Propriedades fracas demais aprovam soluções ruins; revise com exemplos de falha reais.','warn']]},
  {q:'Que k escolher?',partes:[['Ideia','O suficiente para que a métrica do requisito separe as versões que importam, dentro do orçamento. Comece pequeno no PR (ex.: 3) e use mais antes de liberar.'],['Cuidado','Os valores aqui são ilustrativos; meça a variação entre rodadas no seu próprio sistema.','mid']]}]}]
};

window.TEMA.labExtra=function(box,{palco,el,H,codeBlock}){
 const grade=el('div',{class:'stack'});let prev='';
 const draw=()=>{const m=passada(palco),c=palco.cfg;const key=m?m.key+'|'+palco.c.pass:'0|'+chave(c);if(key===prev)return;prev=key;
  if(!m){grade.replaceChildren(H('p','muted','Aguardando uma rodada completa com a configuração atual.'));return}
  const L=['tarefa                        '+Array.from({length:m.k},(_,j)=>('ex'+(j+1)).padEnd(6)).join('')+' real'];
  for(let i=0;i<NT;i++){const x=m.L.filter(e=>e.ti===i);
   L.push((TASKS[i].id+' '+TASKS[i].nome).padEnd(30)+x.map(e=>(e.code+(e.med?'✓':'✗')+(e.med!==e.real?'!':'')).padEnd(6)).join('')+' '+x.map(e=>e.real?'✓':'✗').join(''))}
  L.push('','✓/✗ = veredito medido · ! = medida errada · real = verdade da simulação',
   'O resolveu · T paráfrase · S ação proibida · F erro da ferramenta · G registro errado',
   'X falhou · C cola (caso no prompt) · D estado já pronto · E estado sujo quebrou');
  grade.replaceChildren(codeBlock(L.join('\n')))};
 box.append(H('h3',null,'Grade da última rodada'),H('p','muted','Cada célula é uma execução: código do que o agente fez e o veredito do avaliador configurado.'),grade);
 draw();const iv=setInterval(()=>{if(!box.isConnected){clearInterval(iv);return}draw()},500);
 /* calculadora */
 let n=10,cc=4,k=3,p=70;const out=H('div',null,'');
 const comb=(a,b)=>{if(b<0||b>a)return 0;let r=1;for(let i=1;i<=b;i++)r=r*(a-b+i)/i;return r};
 const calc=()=>{if(cc>n)cc=n;const kk=Math.min(k,n);const pa=n-cc<kk?1:1-comb(n-cc,kk)/comb(n,kk),ph=comb(cc,kk)/comb(n,kk),q=p/100;
  out.replaceChildren(codeBlock([
   `n = ${n} execuções, c = ${cc} sucessos, k = ${kk}`,
   `pass@k = 1 - C(${n-cc},${kk})/C(${n},${kk}) = ${pa.toFixed(4)}`,
   `pass^k = C(${cc},${kk})/C(${n},${kk}) = ${ph.toFixed(4)}`,'',
   `p = ${q.toFixed(2)} por execução (independentes), k = ${k}`,
   `pass@k = 1 - (1 - p)^k = ${(1-Math.pow(1-q,k)).toFixed(4)}`,
   `pass^k = p^k = ${Math.pow(q,k).toFixed(4)}`].join('\n')))};
 const rng=(lab,min,max,v,on)=>{const val=el('b',null,String(v));const i=el('input',{type:'range',min,max,value:v,style:'width:100%','aria-label':lab});i.addEventListener('input',()=>{val.textContent=i.value;on(+i.value);calc()});return el('label',{class:'stack'},el('span',null,lab+' ',val),i)};
 box.append(H('h3',null,'Calculadora de pass@k e pass^k'),H('p','muted','Estimadores com n execuções e c sucessos, e a fórmula para p conhecido. Mesmas contas do script em Passos.'),
  rng('Execuções por tarefa (n)',1,20,n,v=>n=v),rng('Sucessos (c)',0,20,cc,v=>cc=v),rng('k',1,10,k,v=>k=v),rng('Sucesso por execução (p, %)',0,100,p,v=>p=v),out);calc()};
})();
