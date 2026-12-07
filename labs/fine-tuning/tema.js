/* Tema: Fine-tuning e LoRA — arquivo de conteúdo (o motor não muda). Migra "Lab de Fine-tuning e LoRA". */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const LR=['1e-5','5e-5','1e-4','2e-4','1e-3'],LRF=[.15,.6,1,1.6,3.2];
const MOD={p6:{nome:'Qwen3 ~0,6B',p:.6e9,L:28,d:1024,kv:1024,ff:3072},p8:{nome:'Qwen3 ~8B',p:8.2e9,L:36,d:4096,kv:1024,ff:12288}};
function memoria(c){const m=MOD[c.grande?'p8':'p6'],r=c.rank;let per=r*(m.d+m.d)+r*(m.d+m.kv);if(c.mlp)per+=r*((m.d+m.ff)*2+(m.ff+m.d));
 const tr=per*m.L,base=m.p*(c.q4?.55:2)/1e9,ad=tr*12/1e9,act=c.seq*c.lote*m.d*m.L*2*12/1e9;return {tr,frac:tr/m.p,base,ad,act,tot:base+ad+act+.6}}
function perdas(c,ep){const k=ep*LRF[c.lr],dF=Math.sqrt(400/c.exemplos),cap=c.rank>=4?1:.85;
 let t=2.2*Math.exp(-1.1*k*cap)+.05,v=2.2*Math.exp(-.9*k*cap)+.25*dF+.06*dF*Math.max(0,k-2.2/Math.max(.4,dF))**1.6+(c.rank>32?.03*k:0);
 if(c.lr===4){t+=.4*Math.abs(Math.sin(ep*1.7));v+=.6*Math.abs(Math.sin(ep*1.3))}return [t,v]}
const accDe=v=>Math.max(30,Math.min(97,Math.round(100-v*30)));
const base=c=>c.fatos?95:84;
const accLora=P=>{const s=P.s;if(!s.done)return null;if(P.cfg.fatos&&s.mudou)return 45;return s.accReal};

/* ---------- simulação do palco ---------- */
function epoca(P){const c=P.cfg,s=P.s;if(s.done||s.oom)return;
 if(memoria(c).tot>8){s.oom=true;P.count('oom');P.flash('gpu','alert');P.log('oom',{gb:+memoria(c).tot.toFixed(1)});return}
 s.ep++;const [t,v]=perdas(c,s.ep);s.tr=t;s.va=v;s.hist.push([t,v]);
 const piorou=v>s.vaMin+.005&&s.ep>1;if(v<s.vaMin){s.vaMin=v;s.best=s.ep;s.pior=0}else if(piorou){s.pior++;P.count('piora')}
 P.win('val',piorou?'fail':v<s.vaPrev-.03?'ok':'mid');s.vaPrev=v;P.log('epoca',{ep:s.ep,treino:+t.toFixed(3),val:+v.toFixed(3)});
 P.send('lora','val',piorou?'fail':'ok',()=>{if(!piorou)P.send('val','ckpt','ok')});
 if(s.ep>=c.epocas||(c.early&&s.pior>=2))fecha(P)}
function fecha(P){const c=P.cfg,s=P.s;s.done=true;s.vaUsada=c.early?s.vaMin:s.va;s.accReal=accDe(s.vaUsada);
 const relatada=c.vazamento?Math.min(99,accDe(s.tr)+2):s.accReal;s.accRel=relatada;const ganha=relatada>=base(c)+3;s.decisao=ganha?'LoRA ganha':'few-shot fica';
 if(ganha&&s.accReal<base(c)+3){P.count('falso');P.log('falso-ganho',{relatada,real:s.accReal})}
 P.log('avaliacao',{relatada,real:s.accReal,base:base(c)});P.path(['ckpt','teste','dec'],ganha?'ok':'mid')}
function producao(P){const c=P.cfg,s=P.s;if(!s.done)return;
 const lora=c.prodLora,acc=lora?accLora(P):base(c),ok=P.rand()*100<acc;
 const fim=()=>{P.win('prod',ok?'ok':'fail');P.count('resp');if(!ok)P.count('erroProd');if(s.mudou)s.pos.push(ok?'ok':'fail');P.log('resposta',{via:lora?'lora':'baseline',ok})};
 if(lora)P.path(['ckpt','teste','dec'],ok?'ok':'fail',fim);else P.path(['rag','few','teste','dec'],ok?'ok':'fail',fim)}

const palco={
 nodes:[
  {id:'ds',label:'Dataset',x:.1,y:.16},{id:'base',label:'Base',x:.62,y:.16},{id:'gpu',label:'GPU 8 GB',x:.88,y:.16},
  {id:'lora',label:'LoRA',x:.36,y:.5},{id:'val',label:'Validação',x:.62,y:.5},{id:'ckpt',label:'Checkpoint',x:.88,y:.5},
  {id:'rag',label:'RAG',x:.1,y:.84},{id:'few',label:'Few-shot',x:.36,y:.84},{id:'teste',label:'Teste',x:.62,y:.84},{id:'dec',label:'Produção',x:.88,y:.84}],
 edges:[{from:'ds',to:'lora'},{from:'base',to:'lora'},{from:'base',to:'gpu'},{from:'lora',to:'val'},{from:'val',to:'ckpt'},
  {from:'ckpt',to:'teste'},{from:'rag',to:'few'},{from:'few',to:'teste'},{from:'teste',to:'dec'}],
 defaults:{exemplos:1000,epocas:6,lr:2,rank:8,lote:8,seq:256,q4:true,mlp:false,grande:false,early:true,vazamento:false,fatos:false,prodLora:true},
 controls:[
  {type:'range',key:'exemplos',label:'Exemplos de treino',min:100,max:5000,step:100},
  {type:'range',key:'epocas',label:'Épocas',min:1,max:15},
  {type:'range',key:'lr',label:'Taxa de aprendizado',min:0,max:4,fmt:v=>LR[v]},
  {type:'range',key:'rank',label:'Rank r',min:1,max:64},
  {type:'range',key:'lote',label:'Lote',min:1,max:32},
  {type:'range',key:'seq',label:'Tokens por exemplo',min:64,max:1024,step:64},
  {type:'toggle',key:'grande',label:'Modelo',onTxt:'Qwen3 ~8B',offTxt:'Qwen3 ~0,6B'},
  {type:'toggle',key:'q4',label:'Base',onTxt:'4 bits (QLoRA)',offTxt:'16 bits (LoRA)'},
  {type:'toggle',key:'mlp',label:'Módulos',onTxt:'atenção + MLP',offTxt:'q_proj + v_proj'},
  {type:'toggle',key:'early',label:'Early stopping'},
  {type:'toggle',key:'vazamento',label:'Avaliação',onTxt:'no treino (vazou!)',offTxt:'no teste separado'},
  {type:'toggle',key:'fatos',label:'Tarefa',onTxt:'ensinar fatos (prazos, margens)',offTxt:'classificar intenção'},
  {type:'toggle',key:'prodLora',label:'Em produção',onTxt:'LoRA',offTxt:'few-shot + RAG'}],
 presets:[
  {label:'Treino saudável',cfg:{}},
  {label:'Derrubar a GPU (8B em 16 bits)',cfg:{grande:true,q4:false,lote:16,seq:512}},
  {label:'Overfitting',cfg:{exemplos:300,epocas:15,early:false,lr:3}},
  {label:'Taxa alta demais',cfg:{lr:4,epocas:10}},
  {label:'Só 100 exemplos',cfg:{exemplos:100}},
  {label:'Avaliar no treino',cfg:{exemplos:100,vazamento:true}},
  {label:'Fine-tuning para fatos',cfg:{fatos:true}}],
 counters:[
  {key:'epC',label:'Época',get:P=>P.s.oom?'OOM':P.s.ep+'/'+P.cfg.epocas+(P.s.done&&P.s.ep<P.cfg.epocas?' (parou)':''),dep:['piora','oom']},
  {key:'perC',label:'Perda treino · val',get:P=>P.s.ep?P.s.tr.toFixed(2)+' · '+P.s.va.toFixed(2):'—',dep:['piora']},
  {key:'memC',label:'Memória GPU',get:P=>memoria(P.cfg).tot.toFixed(1)+' / 8 GB',dep:['oom'],tone:'fail'},
  {key:'accC',label:'Teste: LoRA × base',get:P=>P.s.done?(accLora(P)+'% × '+base(P.cfg)+'%'):'—',dep:['resp','falso']},
  {key:'piora',label:'Épocas piorando',tone:'fail'},
  {key:'decC',label:'Decisão',get:P=>P.s.oom?'sem treino':P.s.decisao?(P.s.decisao+(P.cfg.vazamento?' (?)':'')):'…',dep:['falso','resp'],tone:'mid'}],
 windows:[{key:'val',label:'Validação por época',size:15},{key:'prod',label:'Respostas em produção',size:10}],
 legend:[['ok','melhorou / acertou'],['mid','estável / baseline'],['fail','piorou, OOM ou errou'],['mute','—']],
 configNome:'train.py (PEFT, ilustrativo) + plano da F8',
 init(){return {ep:0,tr:0,va:0,vaMin:9,vaPrev:9,best:0,pior:0,hist:[],done:false,oom:false,mudou:false,pos:[],decisao:null}},
 tick(P){const c=P.cfg,s=P.s;
  if(!s.done&&!s.oom){P.every('b',.5,()=>P.send('ds','lora','ok'));P.every('g',1,()=>P.send('base','gpu',memoria(c).tot>8?'fail':'ok'));P.every('ep',1.5,()=>epoca(P))}
  if(s.done){P.every('q',1.4,()=>producao(P));if(c.fatos&&!s.mudou&&P.t>s.tDone+6){s.mudou=true;s.pos=[];P.flash('rag','on');P.log('norma-mudou')}}
  if(s.done&&s.tDone==null)s.tDone=P.t},
 paint(P){const c=P.cfg,s=P.s,m=memoria(c);
  P.node('ds',{st:c.vazamento?'alert':c.exemplos<300?'mid':'on',sub:c.exemplos+(c.vazamento?' · teste=treino':' · 70/15/15')});
  P.node('base',{st:'on',sub:(c.grande?'8B':'0,6B')+' · '+(c.q4?'NF4':'bf16')});
  P.node('gpu',{st:m.tot>8?'alert':m.tot>7?'mid':'on',sub:m.tot.toFixed(1)+' GB'});
  P.node('lora',{st:s.oom?'alert':s.done?'idle':'on',sub:'r='+c.rank+' · '+(m.frac*100).toFixed(m.frac<.01?3:2)+'%'});
  P.node('val',{st:s.pior?'alert':s.ep?'on':'idle',sub:s.ep?'melhor ép. '+s.best:'—'});
  P.node('ckpt',{st:s.done?'on':'idle',sub:s.done?(c.early?'melhor época':'última época'):'—'});
  P.node('rag',{st:c.fatos?(s.mudou?'on':'idle'):'off',sub:c.fatos?(s.mudou?'norma nova':'corpus'):'—'});
  P.node('few',{st:c.prodLora?'idle':'on',sub:base(c)+'% · ~900 tok'});
  P.node('teste',{st:c.vazamento?'alert':s.done?'on':'idle',sub:s.done?(s.accRel+'% relatado'):'aguarda'});
  P.node('dec',{st:(P.c.erroProd||0)&&(P.w.prod||[]).slice(-5).includes('fail')?'alert':s.done?'on':'idle',sub:c.prodLora?'LoRA · ~120 tok':'few-shot + RAG'})},
 configText(c){const m=memoria(c);return [
  '# train.py (ilustrativo; confira as APIs da sua versão do PEFT/TRL)',
  'base = load("'+MOD[c.grande?'p8':'p6'].nome+'", '+(c.q4?'quantization="nf4"':'dtype="bfloat16"')+')',
  'config = LoraConfig(r='+c.rank+', lora_alpha='+(2*c.rank)+', lora_dropout=0.05,',
  '    target_modules='+(c.mlp?'["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"]':'["q_proj","v_proj"]')+')',
  'model = get_peft_model(base, config)   # treinados: '+(m.tr/1e6).toFixed(2)+' M',
  'args = TrainingArguments(learning_rate='+LR[c.lr]+', num_train_epochs='+c.epocas+',',
  '    per_device_train_batch_size='+c.lote+', max_seq_length='+c.seq+',',
  '    load_best_model_at_end='+(c.early?'True':'False')+')',
  'callbacks = '+(c.early?'[EarlyStopping(patience=2)]':'[]'),
  '# dados',
  'train, val, test = split(dataset['+c.exemplos+'], estratificado=True)',
  'avaliar_em = '+(c.vazamento?'train          # ERRO: vazamento':'test'),
  '# plano da F8',
  'tarefa = '+(c.fatos?'"responder fatos"   # fatos mudam: use RAG':'"classificar intenção"'),
  'producao = '+(c.prodLora?'"lora"':'"few-shot + rag"'),
  '# memória estimada: '+m.tot.toFixed(1)+' GB (base '+m.base.toFixed(1)+' + adapt. '+m.ad.toFixed(2)+' + ativ. '+m.act.toFixed(1)+')'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[],m=memoria(c);
  if(s.oom)return `<b>Não cabe:</b> ${m.tot.toFixed(1)} GB estimados numa GPU de 8 GB. Reduza lote, tokens por exemplo, rank ou use a base em 4 bits (QLoRA).`;
  t.push(`LoRA treina <b>${(m.tr/1e6).toFixed(2)} M</b> parâmetros (${(m.frac*100).toFixed(m.frac<.01?3:2)}% do modelo) em ${m.tot.toFixed(1)} GB.`);
  if(s.ep)t.push(`Época ${s.ep}: perda de treino ${s.tr.toFixed(2)}, validação ${s.va.toFixed(2)} (melhor ${s.vaMin.toFixed(2)} na época ${s.best}).`);
  if(s.pior>=1&&!c.early)t.push('A validação está subindo enquanto o treino cai: <b>overfitting</b>. Sem early stopping, você fica com a pior versão.');
  if(c.lr===4)t.push('Taxa de aprendizado alta demais: a perda oscila.');
  if(s.done){t.push(`Teste: LoRA <b>${s.accReal}%</b>${c.vazamento?` (relatado ${s.accRel}%, medido no treino)`:''} contra baseline <b>${base(c)}%</b>. Decisão: ${s.decisao}.`);
   if(P.c.falso)t.push('A decisão é falsa: a avaliação vazou.');
   if(c.fatos&&s.mudou)t.push(c.prodLora?'<b>A norma mudou.</b> O LoRA continua respondendo o prazo antigo: fatos não moram nos pesos.':'A norma mudou e o RAG já tem o texto novo: a resposta acompanha.')}
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONCEPTS=[
 ['Fine-tuning × prompt × RAG','QUANDO','Três alavancas diferentes.','Prompt muda o comportamento em tempo de execução (barato, imediato). RAG traz conhecimento atualizável. Fine-tuning muda os pesos: bom para formato, estilo e classificação; ruim para fatos que mudam (exige re-treinar). Ordem recomendada: prompt → RAG → fine-tuning.','Instruções no post-it (prompt), consulta à biblioteca (RAG), curso de especialização (fine-tuning).','Prazo do consignado mudou: atualiza o corpus. Classificar a intenção da pergunta: candidato a LoRA.','Fine-tuning quando o prompt chegou ao limite e há dados rotulados.'],
 ['Baseline few-shot','QUANDO','O mesmo modelo (ou outro) com exemplos no prompt, sem treino.','É a régua da F8: o fine-tuning só vale se ganhar em acurácia, latência ou custo de forma medida. Few-shot paga tokens de exemplo em toda chamada; fine-tuned não.','A prova de que o curso valeu: comparar com quem não fez.','Few-shot ~900 tokens por chamada × LoRA ~120 (ilustrativo).','Sempre, antes de decidir treinar.'],
 ['LoRA (Low-Rank Adaptation)','TÉCNICA','Aproxima a mudança de pesos ΔW por B·A, com rank r pequeno.','Para uma projeção d_in → d_out, o full fine-tuning treina d_in × d_out parâmetros; LoRA treina r × (d_in + d_out). Com d = 4096 e r = 8: 16,8 milhões × 65 mil. O fator α/r escala a contribuição. Na inferência, B·A pode ser somado a W (sem custo extra) ou o adaptador é carregado ao lado.','Em vez de reescrever o livro, colar notas adesivas nas páginas certas.','<code>h = W·x + (α/r)·B·A·x</code>, com W congelada.','Quase sempre que for ajustar modelos grandes com pouco hardware.'],
 ['QLoRA','TÉCNICA','LoRA sobre um modelo base quantizado em 4 bits.','O base fica em NF4 (4 bits, congelado); adaptadores e cálculos em 16 bits. Permite ajustar modelos de 7–8B numa GPU de consumo. Memória ≈ pesos em 4 bits + adaptadores + estados do otimizador dos adaptadores + ativações (que crescem com tokens por exemplo e lote).','Guardar a enciclopédia comprimida e escrever as notas em papel bom.','8B em NF4 ≈ 4,5 GB de pesos; sobra pouco para ativações em 8 GB.','GPU limitada, como a de 8 GB do projeto.'],
 ['Hiperparâmetros principais','TÉCNICA','Taxa de aprendizado, épocas, rank, alpha, módulos-alvo, lote.','Taxa alta demais diverge; baixa demais não aprende. Módulos-alvo: só atenção (q, v) ou também MLP. Rank maior aumenta capacidade e memória. Comece pequeno e meça.','Tempero: pouco não muda, demais estraga.','r=8, α=16, q_proj+v_proj, lr 1e-4, 3–6 épocas.','Ao configurar o treino.'],
 ['Overfitting, validação e early stopping','AVALIAÇÃO','O modelo decora o treino e piora em dados novos.','Sinal: perda de treino caindo e de validação subindo. Com centenas de exemplos, poucas épocas bastam. Separe treino, validação (escolher épocas e hiperparâmetros) e teste (só no fim); early stopping guarda o melhor checkpoint.','O aluno que decorou o gabarito da lista e erra a prova.','Validação mínima na época 3; na 15, pior que na 1.','Todo treino.'],
 ['Avaliação honesta','AVALIAÇÃO','Teste separado, estratificado, nunca visto no treino, com critério definido antes.','Métricas: acurácia geral e por classe, matriz de confusão, latência p50/p95, tokens por chamada. Mesmo hardware para LoRA e baseline. Decisão registrada em ADR.','Exame com prova inédita.','“Ganha se ≥ 3 pontos acima do few-shot e p95 menor.”','Antes de rodar o treino.'],
 ['Dados','DADOS','Exemplos rotulados, balanceados e revisados.','O projeto tem 50 itens no dataset de evals e 10 no de tools: pouco para treinar. Ampliar com sintéticos revisados por humano. Dataset desbalanceado ensina a classe majoritária.','Material didático: pouco e enviesado forma mal.','<code>{"texto":"qual o teto de juros do consignado?","intencao":"norma"}</code>','Antes de qualquer treino.'],
 ['Classificador de intenção como roteador','PROJETO','Modelo pequeno que decide o caminho: norma (RAG), taxa (tool), simulação (motor), fora de escopo.','Rodaria antes do LLM principal, economizando chamadas e reduzindo erros de escopo. No projeto, entraria na F9 como adapter Java atrás de uma porta, se a F8 provar valor.','A recepção que encaminha ao setor certo.','“taxa do banco X hoje” → taxa → tool.','Alto volume e categorias estáveis.']];
const fl=(rows,foco)=>rows.map((r,i)=>({t:r[2],d:'<b>'+r[0]+' → '+r[1]+'</b><br>'+r[3],code:r[4],foco:foco[i]&&foco[i][0],caminho:foco[i]&&foco[i][1],tipo:foco[i]&&foco[i][2]}));

window.TEMA={
id:'fine-tuning',titulo:'Fine-tuning e LoRA',curto:'Fine-tuning',alvo:4,
premissa:'Nível assumido: intermediário (sabe usar LLM por API; nunca treinou). Projeto de exemplo: F8 planejada do Assistente Consignado (normas públicas). Curvas e memória são fórmulas didáticas, não um treino real. Bibliotecas: estado em dez/2026.',
palco,
inicio:{titulo:'Fine-tuning ensina comportamento, não fatos.',
 lead:'Fine-tuning continua o treino de um modelo pronto com exemplos do seu caso. Com LoRA, o modelo fica congelado e você treina duas matrizes pequenas por camada, menos de 1% dos parâmetros; com QLoRA, sobre a base quantizada em 4 bits, numa GPU de 8 GB. Mas antes de treinar: prompt e RAG resolvem?',
 pontos:[['Por que existe','Few-shot gasta tokens em cada chamada, modelos grandes são lentos, e prompts não ensinam bem padrões sutis de um domínio.'],
  ['Que problema resolve','Tarefas estreitas e repetitivas (classificar intenção, extrair com formato rígido, tom de voz) com um modelo pequeno, rápido e barato.'],
  ['Onde se usa','Classificação e roteamento, extração com formato rígido, modelos em dispositivos, redução de custo em alto volume.'],
  ['Onde não usar','Fatos que mudam (prazos, margens, taxas): RAG e dados. Sem baseline e sem teste separado: não dá para saber se valeu.']]},
labIntro:'Mexa nos controles: cada “Reiniciar palco” roda um treino novo. O train.py muda junto. Abaixo, a calculadora de LoRA e as curvas do treino atual (do lab antigo).',

context:[
 {titulo:'A ideia: treinar só os adaptadores',cfg:{},
  texto:'O modelo base fica congelado. A cada lote, só as matrizes A e B do LoRA aprendem. A validação diz se o modelo está aprendendo ou decorando.',olhe:'a janela “Validação por época” enchendo de azul e o contador de memória folgado.',foco:['lora','val']},
 {titulo:'8B em 16 bits não cabe',cfg:{grande:true,q4:false,lote:16,seq:512},
  texto:'Pesos em bf16, lote grande, sequências longas: estoura a GPU antes da primeira época.',olhe:'a GPU vermelha e o contador “OOM”. No Lab, ligue 4 bits (QLoRA) e reduza o lote.',foco:['gpu','base']},
 {titulo:'Overfitting',cfg:{exemplos:300,epocas:15,early:false,lr:3},
  texto:'Poucos exemplos, muitas épocas, taxa alta. O treino continua caindo, a validação sobe: o modelo decora.',olhe:'a janela de validação ficando vermelha depois das primeiras épocas.',foco:['val']},
 {titulo:'Early stopping guarda o melhor',cfg:{exemplos:300,epocas:15,early:true,lr:3},
  texto:'Com paciência 2, o treino para quando a validação piora e o checkpoint fica com a melhor época.',olhe:'o treino parando antes da época 15 e o checkpoint com “melhor época”.',foco:['ckpt']},
 {titulo:'A régua: few-shot',cfg:{exemplos:1000},
  texto:'O LoRA só entra se ganhar do baseline few-shot no teste separado. Aqui ganha, e cada chamada gasta muito menos tokens.',olhe:'o contador “Teste: LoRA × base” e as respostas em produção.',foco:['teste','few']},
 {titulo:'Fatos não moram nos pesos',cfg:{fatos:true},
  texto:'Treinamos para responder prazos e margens. A norma muda: o LoRA continua dizendo o valor antigo. Para fatos, RAG.',olhe:'respostas vermelhas depois que o RAG acende (“norma nova”). No Lab, troque produção para few-shot + RAG.',foco:['rag','dec']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Essência','<p>Fine-tuning ensina <b>comportamento</b> (formato, estilo, classificação), não fatos novos. LoRA congela o modelo e treina duas matrizes pequenas por camada; QLoRA faz isso sobre o modelo quantizado em 4 bits.</p>'],
  ['O que é','<p>Continuar o treino de um modelo pré-treinado com exemplos do seu caso. Com PEFT (parameter-efficient fine-tuning), só uma pequena parte dos parâmetros é treinada.</p>'],
  ['Componentes','<ul><li><b>Modelo base</b>: pesos pré-treinados congelados.</li><li><b>Adaptadores LoRA</b>: matrizes A (r × d) e B (d × r) somadas às projeções de atenção/MLP.</li><li><b>Rank (r)</b>: tamanho do “gargalo”: 4, 8, 16, 64…</li><li><b>Quantização 4 bits</b>: base em NF4; adaptadores em 16 bits.</li><li><b>Dataset</b>: exemplos rotulados (no projeto, a partir do dataset das evals).</li><li><b>Avaliação</b>: contra baseline few-shot, no teste separado.</li><li><b>Servir</b>: mesclar o adaptador ou carregá-lo junto (o Ollama aceita adaptador no Modelfile; confira o formato suportado).</li></ul>'],
  ['No projeto (F8 · planejada)','<p><code>finetuning/</code> em Python com uv, separado do Maven. Classificador de intenção (norma, taxa, cálculo, elegibilidade, fora de escopo, ambígua) com LoRA × baseline few-shot; QLoRA na RTX 4060 Ti de 8 GB, Colab gratuito como plano B (ADR 0003). Se valer, roteador como adapter Java na F9.</p>'],
  ['Ferramentas (estado em dez/2026)','<p>Ecossistema Python: Hugging Face <b>PEFT</b> (LoRA/QLoRA), <b>TRL</b> (SFT e preferências), <b>bitsandbytes</b> (4 bits) e <b>Unsloth</b> (treino mais leve em GPU de consumo). APIs mudam com frequência: confira a versão antes de copiar código.</p>'],
  ['Trilha de 30 min por dia (5 dias)','<ol><li>Contexto + conceito “quando vale”.</li><li>Passos do pipeline + calculadora de LoRA.</li><li>Lab: overfitting, taxa e early stopping.</li><li>Cenários.</li><li>Tutor até a avaliação final.</li></ol>']]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONCEPTS.map(c=>[c[0]+' <span class="chip '+(c[1]==='QUANDO'?'fail':c[1]==='TÉCNICA'?'ok':'mid')+'">'+c[1]+'</span>',`<p><b>Definição.</b> ${c[2]}</p><p class="muted">${c[3]}</p><p><b>Analogia.</b> ${c[4]}</p><p><b>Exemplo.</b> ${c[5]}</p><p class="muted"><b>Quando usar.</b> ${c[6]}</p>`])},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Fine-tuning × treinar do zero','Fine-tuning parte de um modelo pronto e ajusta; treinar do zero exige trilhões de tokens.'],
  ['LoRA × quantização','LoRA reduz o que se treina; quantização reduz o que se armazena. QLoRA combina os dois.'],
  ['Época × passo','Época é uma passada por todo o dataset; passo é uma atualização com um lote.'],
  ['Validação × teste','Validação escolhe épocas e hiperparâmetros; teste é usado uma vez, no fim.']]}],

passosCfg:{},
passos:[
 {titulo:'Pipeline da F8',intro:'O plano do projeto, do dataset à decisão.',passos:fl([
  ['Dataset','Split','Dados rotulados','Perguntas com intenção, a partir do dataset das evals e ampliadas com sintéticos revisados.','{"texto":"qual o teto de juros do consignado?","intencao":"norma"}\n{"texto":"taxa do banco X hoje","intencao":"taxa"}'],
  ['Split','Treino/val/teste','Separação','Treino, validação (épocas e hiperparâmetros) e teste (só no fim). Estratificado por intenção.'],
  ['Base','GPU','Carrega o base em 4 bits','Modelo pequeno em NF4 para caber nos 8 GB com folga para ativações.'],
  ['LoRA','Validação','Treina os adaptadores','Rank 8–16 nas projeções de atenção; poucas épocas; acompanha a perda de validação.','# ilustrativo (Python)\nconfig = LoraConfig(r=8, lora_alpha=16, target_modules=["q_proj","v_proj"],\n                    lora_dropout=0.05, task_type="SEQ_CLS")\nmodel = get_peft_model(base, config)\nmodel.print_trainable_parameters()'],
  ['Checkpoint','Teste','Avalia no teste','Acurácia por intenção, matriz de confusão, latência por chamada.'],
  ['Few-shot','Teste','Compara com few-shot','Mesmo conjunto de teste, mesmo hardware. Acurácia, latência p50/p95 e tokens por chamada.'],
  ['Teste','Produção','Decide','Só entra no produto (F9, como adapter) se ganhar com folga; registra num ADR. Se não ganhar, o aprendizado fica documentado.']],
  [[['ds']],[['ds'],['ds','lora']],[['base','gpu'],['base','gpu']],[['lora','val'],['lora','val','ckpt']],[['teste'],['ckpt','teste']],[['few','teste'],['few','teste'],'mid'],[['dec'],['teste','dec']]])},
 {titulo:'LoRA por dentro',passos:fl([
  ['x','W','Projeção original','Uma camada de atenção projeta x (dimensão 4096) com W (4096 × 4096): 16,8 M de pesos, congelados.','h = W · x            # W congelada'],
  ['x','A','Desce para r','A (r × 4096) comprime x para r dimensões. Com r = 8: 32.768 parâmetros.','→ z = A · x        # 8 valores'],
  ['A','B','Sobe de volta','B (4096 × r) expande. Mais 32.768. Total do adaptador: r × (d_in + d_out) = 65.536.','→ Δh = B · z'],
  ['W + BA','h','Soma escalada','h = W·x + (α/r)·B·A·x. B começa em zero: no início o modelo é idêntico ao base.','~ h = W·x + (α/r)·B·A·x'],
  ['Treino','Inferência','Mesclar ou não','Pode somar B·A em W (zero custo extra) ou servir o adaptador ao lado (vários adaptadores no mesmo base).']],
  [[['base']],[['lora']],[['lora']],[['lora','val']],[['ckpt','dec'],['ckpt','teste','dec']]])}],

cenarios:[
 Q('Qwen3 ~8B em 16 bits, lote 16, 512 tokens por exemplo, GPU de 8 GB. O que acontece?',['Treina devagar','Estoura a memória antes da primeira época','Treina normal','Treina só a validação'],1,
  'bf16 = 2 bytes por parâmetro: 8,2 B de parâmetros já são ~16 GB só de pesos. QLoRA (NF4) + lote menor resolve.',
  {titulo:'8B em 16 bits',situacao:'Modelo grande sem quantização.',skill:'lora',setup:{grande:true,q4:false,lote:16,seq:512},rotulo:'8B bf16',ate:P=>P.s.oom,tempo:6,resultado:P=>P.s.oom?`OOM: ${memoria(P.cfg).tot.toFixed(1)} GB estimados para 8 GB.`:'Coube.',
   erros:['Achar que LoRA sozinho resolve memória: os pesos do base continuam lá.','Esquecer as ativações, que crescem com lote × tokens.']}),
 Q('300 exemplos, 15 épocas, taxa 2e-4, sem early stopping. O que a validação faz?',['Cai até o fim','Cai, depois sobe enquanto o treino continua caindo','Fica parada','Sobe desde o início'],1,
  'Overfitting: depois de poucas épocas o modelo decora o treino. Early stopping guarda o melhor checkpoint.',
  {titulo:'Overfitting',situacao:'Poucos dados, muitas épocas.',skill:'overfit',setup:{exemplos:300,epocas:15,early:false,lr:3},rotulo:'overfitting',ate:P=>P.s.done,tempo:28,resultado:P=>`Melhor validação na época ${P.s.best}; ${P.c.piora||0} época(s) piorando; usou a última (${P.s.va.toFixed(2)} × melhor ${P.s.vaMin.toFixed(2)}).`,
   erros:['Olhar só a perda de treino.','Aumentar épocas “para garantir”.']}),
 Q('Taxa de aprendizado 1e-3 por 10 épocas. O que esperar?',['Converge mais rápido','A perda oscila e não converge bem','Overfitting suave','Nada muda'],1,
  'Passos grandes demais pulam o mínimo. Comece com 1e-4 a 2e-4 para LoRA e meça.',
  {titulo:'Taxa alta',situacao:'lr 1e-3.',skill:'overfit',setup:{lr:4,epocas:10},rotulo:'lr 1e-3',ate:P=>P.s.done,tempo:20,resultado:P=>`Validação final ${P.s.va.toFixed(2)}, melhor ${P.s.vaMin.toFixed(2)}; ${P.c.piora||0} época(s) piorando.`,
   erros:['Copiar a taxa de um full fine-tuning ou de um paper com outro lote.']}),
 Q('Só 100 exemplos, avaliação honesta. O LoRA ganha do few-shot (84%)?',['Sim, sempre','Provavelmente não: pouco dado, validação alta, acurácia abaixo do baseline','Empata exatamente','Não dá para treinar'],1,
  '50 ou 100 exemplos não decidem um fine-tuning. Amplie com sintéticos revisados.',
  {titulo:'100 exemplos',situacao:'Dataset pequeno.',skill:'dados',setup:{exemplos:100},rotulo:'100 exemplos',ate:P=>P.s.done,tempo:14,resultado:P=>`LoRA ${P.s.accReal}% × few-shot ${base(P.cfg)}%: ${P.s.decisao}.`,
   erros:['Achar que modelo pré-treinado precisa de pouquíssimo dado para qualquer coisa.']}),
 Q('Mesmos 100 exemplos, mas a acurácia é medida no conjunto de treino. O que a decisão diz?',['“Few-shot fica”','“LoRA ganha”, e é falso','Erro','Nada'],1,
  'Avaliar no que foi treinado mede memorização. A decisão parece ótima e é falsa.',
  {titulo:'Avaliar no treino',situacao:'Teste = treino.',skill:'avaliacao',setup:{exemplos:100,vazamento:true},rotulo:'vazamento',ate:P=>P.s.done,tempo:14,resultado:P=>`Relatado ${P.s.accRel}% × real ${P.s.accReal}% × baseline ${base(P.cfg)}%. Falso ganho: ${P.c.falso?'sim':'não'}.`,
   erros:['Reusar o conjunto de validação como teste depois de escolher hiperparâmetros com ele.']}),
 Q('Treinamos o LoRA para responder prazos e margens. A norma muda. O que acontece em produção?',['Ele se atualiza sozinho','Continua respondendo o valor antigo até re-treinar','Passa a recusar','Usa o RAG automaticamente'],1,
  'Fatos que mudam vão para RAG e dados; fine-tuning é para comportamento.',
  {titulo:'Fatos nos pesos',situacao:'Tarefa: fatos. Produção: LoRA.',skill:'quando',setup:{fatos:true,prodLora:true},rotulo:'norma muda',ate:P=>P.s.mudou&&P.s.pos.filter(x=>x==='fail').length>=3,tempo:30,resultado:P=>`Depois da mudança: ${P.s.pos.filter(x=>x==='fail').length} de ${P.s.pos.length} respostas erradas.`,
   erros:['Re-treinar a cada portaria.','Misturar: LoRA para formato é ok; o conteúdo vem do RAG.']})],

skills:[
 {id:'quando',nome:'Quando vale (vs prompt e RAG)',curto:'Quando vale',
  main:Q('A norma mudou e o LoRA está em produção. O que a janela mostra?',['Azul','Vermelho: valor antigo','Violeta'],1,'Fatos não moram nos pesos.',
   {setup:{fatos:true,prodLora:true},rotulo:'fatos no LoRA',ate:P=>P.s.mudou&&P.s.pos.length>=4,tempo:30,resultado:P=>`${P.s.pos.filter(x=>x==='fail').length}/${P.s.pos.length} erradas depois da mudança.`}),
  nar:Q('A norma mudou o prazo para 108 meses. Melhor forma de o assistente saber?',['Fine-tuning','Atualizar o corpus (RAG) e os parâmetros do motor','Aumentar o rank'],1,'Fatos vão para RAG e dados.'),
  devil:Q('Se o prompt já está bom, fine-tuning ainda vale a pena?',['Sempre','Só se ganhar de forma medida em acurácia, latência ou custo (ex.: alto volume com prompt longo de few-shot)','Nunca'],1,'Ordem: prompt → RAG → fine-tuning, com baseline.'),
  explica:'<b>Prompt</b>: muda comportamento na hora. <b>RAG</b>: conhecimento atualizável. <b>Fine-tuning</b>: comportamento (formato, estilo, classificação) nos pesos; ruim para fatos que mudam. Fine-tuning quando o prompt chegou ao limite, há dados rotulados e um baseline para bater.',
  reteste:Q('Qual destas é a melhor candidata a LoRA?',['Responder a margem consignável vigente','Classificar a intenção da pergunta em 6 categorias estáveis','Saber a Selic de hoje'],1,'Tarefa estreita, estável, mensurável.'),
  tarefa:{texto:'Tarefa de <b>fatos</b> (prazos, margens). Depois que a norma mudar, faça <b>8 respostas</b> em produção com <b>no máximo 1 erro</b>.',setup:{fatos:true,prodLora:true},restricao:c=>c.fatos,check:P=>P.s.mudou&&P.s.pos.length>=8&&P.s.pos.slice(-8).filter(x=>x==='fail').length<=1,
   dica:'Quem acompanha a norma nova? Troque o que está em produção e “Reiniciar palco”.',ok:'Fatos via RAG; LoRA fica para comportamento.'}},
 {id:'lora',nome:'LoRA, QLoRA e memória',curto:'LoRA',
  main:Q('8B em 16 bits, lote 16. O que o palco mostra?',['Treino normal','OOM na GPU','Overfitting'],1,'Pesos em bf16 já estouram 8 GB.',
   {setup:{grande:true,q4:false,lote:16,seq:512},rotulo:'8B bf16',ate:P=>P.s.oom,tempo:6,resultado:P=>`${memoria(P.cfg).tot.toFixed(1)} GB estimados.`}),
  nar:Q('Projeção 4096 → 4096 com LoRA rank 8. Parâmetros treinados?',['16,8 milhões','65.536','8','4096'],1,'r × (d_in + d_out) = 8 × 8192.'),
  devil:Q('Rank 64 é sempre melhor que rank 8, certo?',['Certo','Não: mais capacidade, mais memória e mais risco de overfitting; comece pequeno e meça','Só em 4 bits'],1,'Rank é hiperparâmetro.'),
  explica:'LoRA: <code>h = W·x + (α/r)·B·A·x</code>, W congelada, treina r × (d_in + d_out) por projeção. QLoRA: base em <b>NF4</b> (4 bits), adaptadores em 16 bits. Memória ≈ pesos + adaptadores e otimizador + <b>ativações (lote × tokens)</b> + overhead.',
  reteste:Q('O que o QLoRA quantiza?',['Os adaptadores','O modelo base congelado','Os dados'],1,'Base em 4 bits.'),
  tarefa:{texto:'Treine o <b>Qwen3 ~8B</b> até o fim numa GPU de <b>8 GB</b>.',setup:{grande:true,q4:false,lote:16,seq:512},restricao:c=>c.grande,check:P=>P.s.done&&!P.s.oom&&P.cfg.grande,
   dica:'4 bits na base, lote pequeno (2) e 256 tokens por exemplo. Depois “Reiniciar palco”.',ok:'8B numa GPU de consumo: QLoRA + ativações sob controle.'}},
 {id:'overfit',nome:'Overfitting, taxa e early stopping',curto:'Overfitting',
  main:Q('300 exemplos, 15 épocas, sem early stopping. Qual checkpoint você leva?',['O melhor','O da última época, pior que o melhor','Nenhum'],1,'Sem early stopping fica a última.',
   {setup:{exemplos:300,epocas:15,early:false,lr:3},rotulo:'overfitting',ate:P=>P.s.done,tempo:28,resultado:P=>`Última ${P.s.va.toFixed(2)} × melhor ${P.s.vaMin.toFixed(2)} (época ${P.s.best}).`}),
  nar:Q('Perda de treino caindo, de validação subindo. Diagnóstico?',['Taxa baixa','Overfitting','Bug no tokenizador'],1,'Decorou o treino.'),
  devil:Q('Mais épocas sempre aproveitam melhor os dados, não?',['Sim','Não: depois do ponto ótimo, o modelo decora; quem decide é a validação','Sim, com rank alto'],1,'Early stopping.'),
  explica:'Acompanhe treino <b>e</b> validação. Validação subindo com treino caindo = <b>overfitting</b>. <b>Early stopping</b> (paciência 2) para e guarda o melhor checkpoint. Taxa alta demais faz a perda oscilar; baixa demais não aprende.',
  reteste:Q('Época × passo:',['São iguais','Época = uma passada pelo dataset; passo = uma atualização com um lote','Passo é maior'],1,''),
  tarefa:{texto:'Com <b>300 exemplos e 15 épocas</b>, termine o treino com um checkpoint a no máximo <b>0,03</b> da melhor validação.',setup:{exemplos:300,epocas:15,early:false,lr:3},restricao:c=>c.exemplos<=300&&c.epocas>=15,check:P=>P.s.done&&!P.s.oom&&(P.s.vaUsada-P.s.vaMin)<=.03,
   dica:'Quem guarda o melhor checkpoint? Ligue e reinicie.',ok:'Parou na hora certa.'}},
 {id:'dados',nome:'Dados e baseline',curto:'Dados',
  main:Q('Só 100 exemplos. LoRA × few-shot (84%)?',['LoRA ganha','Few-shot fica','Empate'],1,'Pouco dado.',
   {setup:{exemplos:100},rotulo:'100 exemplos',ate:P=>P.s.done,tempo:14,resultado:P=>`${P.s.accReal}% × ${base(P.cfg)}%.`}),
  nar:Q('O que acontece com dataset desbalanceado?',['Nada','O modelo aprende a classe majoritária','Treina mais rápido'],1,'Estratifique e balanceie.'),
  devil:Q('Temos 50 itens no dataset de evals. Dá para decidir o fine-tuning com eles?',['Sim','Não: smoke pequeno serve para descartar, não para concluir; amplie com sintéticos revisados','Sim, com mais épocas'],1,'Lição da Onda 0.'),
  explica:'Fine-tuning precisa de <b>dados rotulados suficientes, balanceados e revisados</b>, e de um <b>baseline few-shot</b> para bater. Few-shot paga ~900 tokens de exemplos em toda chamada; o LoRA não.',
  reteste:Q('Na F8, o fine-tuning entra no produto se:',['Treinar sem erro','Ganhar do baseline few-shot de forma medida','Usar rank 64'],1,'Regra do roadmap.'),
  tarefa:{texto:'Faça o LoRA <b>ganhar do few-shot com avaliação honesta</b> (≥ 3 pontos acima).',setup:{exemplos:100},restricao:c=>!c.vazamento&&!c.fatos,check:P=>P.s.done&&!P.cfg.vazamento&&P.s.accReal>=base(P.cfg)+3,
   dica:'O que mais pesa aqui é a quantidade de exemplos.',ok:'Ganho medido, com dados suficientes.'}},
 {id:'avaliacao',nome:'Avaliação honesta',curto:'Avaliação',
  main:Q('Avaliação no conjunto de treino. O que a decisão mostra?',['A verdade','Um ganho falso','Erro'],1,'Vazamento.',
   {setup:{exemplos:100,vazamento:true},rotulo:'vazamento',ate:P=>P.s.done,tempo:14,resultado:P=>`Relatado ${P.s.accRel}% × real ${P.s.accReal}%.`}),
  nar:Q('Para que serve o conjunto de validação?',['Medir o resultado final','Escolher épocas e hiperparâmetros','Treinar mais'],1,'Teste só no fim.'),
  devil:Q('Se o número no treino ficou 99%, o modelo é ótimo, certo?',['Certo','Não: mede memorização; só o teste nunca visto diz algo','Certo, com early stopping'],1,''),
  explica:'Teste <b>separado, estratificado, nunca visto</b>; critério definido <b>antes</b>; mesmas condições para LoRA e baseline; métricas: acurácia geral e por classe, matriz de confusão, latência p50/p95, tokens por chamada. Decisão em ADR.',
  reteste:Q('Qual é a ordem certa?',['Treinar, medir, definir critério','Definir critério, treinar, medir no teste','Medir no treino'],1,''),
  tarefa:{texto:'Chegue a uma decisão <b>sem falso ganho</b>, avaliando no conjunto certo.',setup:{exemplos:100,vazamento:true},check:P=>P.s.done&&!P.cfg.vazamento&&!(P.c.falso),
   dica:'Troque a avaliação para o teste separado e reinicie.',ok:'Decisão honesta, mesmo que seja “few-shot fica”.'}}],

diagnostico:[
 Q('Para que o assistente saiba um prazo que mudou ontem, o melhor é…',['Fine-tuning','RAG/dados atualizados','Rank maior','Temperatura menor','Não sei'],1,'',{skill:'quando'}),
 Q('No LoRA, o modelo base…',['É todo treinado','Fica congelado','É apagado','É quantizado sempre','Não sei'],1,'',{skill:'lora'}),
 Q('Treino caindo e validação subindo indica…',['Underfitting','Overfitting','Taxa baixa','Dados demais','Não sei'],1,'',{skill:'overfit'}),
 Q('Antes de treinar, a régua é…',['O loss','Um baseline few-shot','O rank','A GPU','Não sei'],1,'',{skill:'dados'}),
 Q('Acurácia medida no conjunto de treino serve para decidir?',['Sim','Não','Só com early stopping','Só em QLoRA','Não sei'],1,'',{skill:'avaliacao'})],

final:{pergunta:Q('Olhe o palco: 8B em 16 bits, 100 exemplos, avaliação no treino, sem early stopping. O que você corrige <b>primeiro</b>?',['Rank','A memória (QLoRA, lote) para o treino existir, depois dados e avaliação honesta','A taxa','Nada: só esperar'],1,'Sem caber, não há treino; sem dados e teste honesto, não há decisão.',
  {setup:{grande:true,q4:false,lote:16,seq:512,exemplos:100,vazamento:true,early:false,epocas:12},rotulo:'F8 em pane',tempo:5}),
 tarefa:{texto:'Com o <b>Qwen3 ~8B</b>, treine até o fim <b>sem OOM</b>, com checkpoint a ≤ 0,03 da melhor validação, avaliação honesta, LoRA ≥ 3 pontos acima do baseline e <b>8 respostas</b> em produção com no máximo 1 erro.',
  setup:{grande:true,q4:false,lote:16,seq:512,exemplos:100,vazamento:true,early:false,epocas:12},restricao:c=>c.grande&&!c.fatos,
  check:P=>P.s.done&&!P.s.oom&&!P.cfg.vazamento&&(P.s.vaUsada-P.s.vaMin)<=.03&&P.s.accReal>=base(P.cfg)+3&&(P.w.prod||[]).length>=8&&(P.w.prod||[]).slice(-8).filter(x=>x==='fail').length<=1,
  dica:'4 bits, lote 2, 256 tokens, ≥ 2.000 exemplos, early stopping, teste separado, LoRA em produção. “Reiniciar palco”.',ok:'Treino que cabe, para na hora certa e ganha de verdade.'}},

casos:[
 {tipo:'grupo',titulo:'Cases (do simples ao complexo)',blocos:[{tipo:'acordeao',intro:'Case 2 é o plano da F8 do projeto pessoal; os outros são hipotéticos.',itens:[
  ['Case 1 · Classificar tickets de suporte (hipotético)','<p><b>Contexto.</b> 5 mil tickets rotulados em 12 categorias. <b>Problema.</b> Modelo grande com few-shot custa caro e erra categorias parecidas.</p><ol><li>Separar treino/val/teste.</li><li>LoRA num modelo pequeno.</li><li>Comparar com few-shot.</li><li>Servir o pequeno, com fallback para o grande quando a confiança for baixa.</li></ol><div class="callout"><b>Aprendizado.</b> Tarefas estreitas são o ponto forte do fine-tuning.</div>'],
  ['Case 2 · Roteador de intenção do consignado (F8 planejada)','<p><b>Problema.</b> O chat às vezes erra escopo e gasta duas chamadas em perguntas simples. <b>Objetivo.</b> Decidir o caminho antes do LLM principal.</p><ol><li>Ampliar o dataset por intenção.</li><li>QLoRA num modelo pequeno.</li><li>Comparar com few-shot no qwen3:8b.</li><li>Decidir com acurácia, latência e custo.</li><li>Se ganhar, adapter Java na F9.</li></ol><div class="callout"><b>Aprendizado.</b> Fine-tuning como experimento com hipótese, não como objetivo.</div>'],
  ['Case 3 · Extrator de cláusulas (hipotético)','<p><b>Contexto.</b> 40 campos de contratos. <b>Problema.</b> Prompt longo, formato instável, custo alto. <b>Restrições.</b> Dados sensíveis, precisão exigida.</p><ol><li>Rotular 2 mil contratos (com revisão).</li><li>LoRA para o formato de saída.</li><li>RAG continua para o conteúdo variável.</li><li>Eval por campo.</li><li>Re-treino agendado quando os modelos de contrato mudam.</li></ol><p><b>Alternativa.</b> Prompt + schema estrito (pode bastar).</p><div class="callout"><b>Aprendizado.</b> Fine-tuning para forma; RAG para conteúdo.</div>']]}]},
 {tipo:'grupo',titulo:'No projeto (F8)',blocos:[
  {tipo:'tabela',titulo:'Base de dados disponível hoje',head:['Fonte','Itens'],rows:[['dataset.jsonl (6 categorias)','50'],['dataset-tools.jsonl','10']],nota:'Pouco para treinar: a F8 vai precisar ampliar com sintéticos revisados por humano.'},
  {tipo:'tabela',titulo:'Decisões',head:['Escolha','Alternativa','Por quê'],rows:[['Classificador de intenção','fine-tuning do chat inteiro','Tarefa estreita, mensurável e com dados.'],['Baseline few-shot obrigatório','treinar e torcer','Só entra com ganho medido.'],['Python isolado (uv)','treinar em Java','Ecossistema de treino é Python; o produto continua Java.']]},
  {tipo:'lista',titulo:'Lição herdada',itens:['Da Onda 0: smoke test pequeno serve para descartar, não para concluir. 50 exemplos não decidem um fine-tuning.','Arquivos: <code>docs/roadmap.md</code> (F8), <code>docs/adr/0003-local-first-custo-zero.md</code>, <code>evals/dataset.jsonl</code>.']}]},
 {tipo:'grupo',titulo:'Erros, trade-offs e comparações',blocos:[
  {tipo:'tabela',titulo:'Erros comuns',head:['Erro','Consequência','Risco'],rows:[['Fine-tuning para ensinar fatos','Fatos mudam e o modelo mistura; use RAG.','alto'],['Avaliar no conjunto de treino','Resultado ótimo e falso.','alto'],['Sem baseline','Não há como saber se valeu.','alto'],['Dataset pequeno e desbalanceado','Aprende a classe majoritária.','médio'],['Esquecer o custo de servir','Adaptador, versão, monitoramento e re-treino.','médio']]},
  {tipo:'tabela',titulo:'Trade-offs',head:['Escolha','Ganha','Paga'],rows:[['Rank alto','Mais capacidade','Memória e overfitting'],['Mais épocas','Aprende mais','Overfitting'],['Modelo pequeno ajustado','Rápido e barato','Menos geral; re-treino']]},
  {tipo:'tabela',titulo:'Alavancas de comportamento',head:['Critério','Prompt / few-shot','RAG','LoRA / QLoRA','Full fine-tuning'],rows:[['Custo de mudar','Minutos','Reingestão','Horas de GPU','Dias e muita GPU'],['Ensina fatos novos','Pouco','Sim','Mal','Mal'],['Ensina formato/estilo','Razoável','Não','Bem','Bem'],['Hardware','Nenhum','Banco vetorial','GPU de consumo','Várias GPUs grandes']]}]},
 {tipo:'grupo',titulo:'Modos avançados (peça no chat)',blocos:[{tipo:'lista',itens:['<b>Microscópio:</b> uma camada de atenção com LoRA, W·x + B·A·x, com dimensões reais.','<b>Falhas:</b> treine com taxa 10× maior e mostre os sintomas.','<b>Arquiteto:</b> plano completo da F8 com orçamento de GPU, dataset e critério de sucesso.']}]}],

mapa:[
 {tipo:'tabela',titulo:'Mapa de conhecimento',head:['Camada','Conceitos'],rows:[['Fundamentais','Pesos e gradientes · Treino/val/teste'],['Dependentes','LoRA · Quantização · Overfitting · Baseline'],['Avançados','QLoRA · Roteamento por intenção · Servir adaptadores'],['Próximos labs','LLMOps e modelos locais · Guardrails']]},
 {tipo:'revelar',titulo:'Questão aberta',itens:[{q:'Desenhe a eval da F8.',partes:[['Uma resposta possível.','Teste estratificado por intenção, nunca visto no treino; acurácia geral e por classe, matriz de confusão, latência p50/p95 e tokens por chamada; mesmo hardware; decisão em ADR com critério definido antes de rodar.']]}]},
 {tipo:'revelar',titulo:'Banco de perguntas do lab anterior',itens:[
  ['Projeção 4096 → 4096 com LoRA rank 8. Parâmetros treinados?','65.536','r × (d_in + d_out) = 8 × 8192.'],
  ['A norma mudou o prazo. Melhor forma de o assistente saber?','Atualizar o corpus (RAG) e os parâmetros do motor','Fatos vão para RAG e dados.'],
  ['Treino caindo, validação subindo?','Overfitting','Decorou o treino.'],
  ['O que o QLoRA quantiza?','O modelo base congelado','Adaptadores em 16 bits.'],
  ['Na F8, o fine-tuning entra se…','Ganhar do baseline few-shot de forma medida','Comparação obrigatória.']].map(r=>({q:r[0],partes:[['Resposta.',r[1]],['Por quê.',r[2],'mid']]}))},
 {tipo:'tabela',titulo:'Glossário',head:['Termo','Significado'],rows:[['PEFT','Fine-tuning eficiente em parâmetros.'],['LoRA','Adaptação de baixo rank.'],['QLoRA','LoRA sobre base quantizada em 4 bits.'],['NF4','Formato de 4 bits usado no QLoRA.'],['Early stopping','Parar quando a validação para de melhorar.'],['Rank','Dimensão interna do adaptador.']]},
 {tipo:'lista',titulo:'Referências',itens:['<a href="https://arxiv.org/abs/2106.09685">Hu et al. — LoRA</a>','<a href="https://arxiv.org/abs/2305.14314">Dettmers et al. — QLoRA</a>','<a href="https://huggingface.co/docs/peft/index">Hugging Face — PEFT</a>','<a href="https://huggingface.co/docs/trl/index">Hugging Face — TRL</a>','<a href="https://docs.astral.sh/uv/">uv — documentação</a>']}]
};

/* ---------- extras do lab livre: calculadora + curvas ---------- */
window.TEMA.labExtra=function(box,{P,palco,el,H}){
 const out=el('div',{class:'stack'}),svgBox=el('div',{style:'width:100%;height:180px'});
 function calc(){const c=palco.cfg,m=memoria(c),M=MOD[c.grande?'p8':'p6'];
  out.replaceChildren(H('p',null,`<b>${(m.tr/1e6).toFixed(2)} M</b> parâmetros treinados (${(m.frac*100).toFixed(m.frac<.01?3:2)}% do ${M.nome}) · memória estimada <b>${m.tot.toFixed(1)} GB</b>`),
   H('div','callout'+(m.tot>8?' warn':''),m.tot>8?'Não cabe em 8 GB: reduza lote, tokens por exemplo, rank, use 4 bits, ou vá para o Colab (plano B do projeto).':`Cabe na GPU de 8 GB. Base ${m.base.toFixed(1)} GB + adaptadores e otimizador ${m.ad.toFixed(2)} GB + ativações ~${m.act.toFixed(1)} GB + overhead 0,6.`),
   H('p','muted',`Full fine-tuning treinaria ${(M.p/1e9).toFixed(1)} bilhões de parâmetros e exigiria dezenas de GB só para gradientes e otimizador.`))}
 function curvas(){const h=palco.s.hist||[],n=Math.max(palco.cfg.epocas,1),W=svgBox.clientWidth||320,Hh=170,X=e=>30+e/n*(W-40),Y=v=>10+(1-Math.min(v,2.5)/2.5)*(Hh-30);
  const line=(k,col)=>h.length?`<polyline fill="none" stroke="${col}" stroke-width="2.5" points="${h.map((p,i)=>X(i+1)+','+Y(p[k])).join(' ')}"/>`:'';
  svgBox.innerHTML=`<svg width="${W}" height="${Hh}" role="img" aria-label="Curvas de perda"><line x1="30" y1="10" x2="30" y2="${Hh-20}" stroke="currentColor" opacity=".3"/><line x1="30" y1="${Hh-20}" x2="${W-10}" y2="${Hh-20}" stroke="currentColor" opacity=".3"/>${line(0,'var(--blue)')}${line(1,'var(--mid)')}${palco.s.best?`<circle cx="${X(palco.s.best)}" cy="${Y(palco.s.vaMin)}" r="5" fill="var(--red)"/>`:''}<text x="34" y="20" font-size="11" fill="currentColor">perda</text><text x="${W-70}" y="${Hh-4}" font-size="11" fill="currentColor">épocas →</text></svg>`}
 const tick=setInterval(()=>{if(!box.isConnected){clearInterval(tick);return}calc();curvas()},600);
 box.append(H('h3',null,'Calculadora de LoRA (configuração atual)'),H('p','muted','Dimensões aproximadas das arquiteturas Qwen3 publicadas; memória por fórmula simplificada: serve para ordem de grandeza.'),out,
  H('h3',null,'Curvas do treino atual'),H('p','muted','Azul = treino, violeta = validação, ponto vermelho = melhor época. Fórmula didática, não treino real. Mude épocas, taxa ou exemplos e use “Reiniciar palco”.'),svgBox);calc();curvas()};
})();
