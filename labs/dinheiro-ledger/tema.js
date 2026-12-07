/* Tema: Dinheiro, ledger e conciliação — minor units, arredondamento, partidas dobradas, append-only, holds, estorno, settlement e conciliação. O motor não muda. */
(function(){
const Q=(q,o,a,why,x)=>Object.assign({q,o,a,why},x||{});
const lnk=(t,u)=>`<a href="${u}" target="_blank" rel="noopener">${t}</a>`;
const NUM=['double + truncar','BigDecimal, arredonda cada parte','centavos (long) + rateio do resto'];
const NCURTO=['double','BigDecimal/parte','centavos+resto'];
const brl=c=>(c<0?'−':'')+'R$ '+(Math.abs(c)/100).toFixed(2).replace('.',',');

/* ---------- simulação ----------
   Banco fictício. Eventos determinísticos em ritmo fixo: rateios, transferências, autorizações de cartão, estornos e ciclos de conciliação.
   Falhas por acumulador (30% = 3 a cada 10), nunca sorteio. Diferenças de centavos vêm de contas reais (tabela RATEIOS). */
const RATEIOS=[
 {txt:'R$ 10,00 em 3 partes',d:[-1,-1,0],por:['3,33 × 3 = 9,99','3,33 × 3 = 9,99','3,34 + 3,33 + 3,33 = 10,00']},
 {txt:'R$ 20,00 em 3 partes',d:[-2,1,0],por:['6,66 × 3 = 19,98','6,67 × 3 = 20,01','6,67 + 6,67 + 6,66 = 20,00']},
 {txt:'tarifa 1,5% de R$ 33,33',d:[-1,0,0],por:['0,49995 truncado = 0,49','HALF_EVEN = 0,50','4999,5 milésimos → 50 centavos']}];
const acc=(P,k,pct)=>{const a=P.s.acc;a[k]=(a[k]||0)+pct/100;if(a[k]>=1-1e-9){a[k]-=1;return true}return false};
const later=(P,d,fn)=>P.s.q.push({at:P.t+d,fn});
function lanc(P,n){P.s.lanc+=n;P.count('lanc',n)}
function rateio(P){const c=P.cfg,s=P.s;const r=RATEIOS[s.rateios%RATEIOS.length];const d=r.d[c.num];s.rateios++;s.ultRateio=r.txt+': '+r.por[c.num];
 P.send('api','calc','ok',()=>P.send('calc','ledger',d?'fail':'ok',()=>{lanc(P,3);if(d){s.cent+=Math.abs(d);P.count('cent',Math.abs(d));P.flash('calc','alert');P.log('centavo',{caso:r.txt,dif:d})}P.win('ev',d?'fail':'ok')}))}
function transfer(P){const c=P.cfg,s=P.s;const v=1000;const dir=s.trf%2===0;const de=dir?'c1':'c2',para=dir?'c2':'c1';s.trf++;const cai=acc(P,'crash',c.crash);
 if(c.dobradas){P.send('api','ledger',cai?'mid':'ok',()=>{if(cai){P.log('rollback',{});P.win('ev','mid');return}
   s.bal[de]-=v;s.bal[para]+=v;lanc(P,2);P.send('ledger','saldo','ok');P.win('ev','ok')})}
 else{P.send('api','saldo','ok',()=>{s.bal[de]-=v;
   if(cai){P.flash('saldo','alert');P.count('desq');P.log('debito-sem-credito',{valor:v});P.win('ev','fail');return}
   later(P,.4,()=>P.send('api','saldo','ok',()=>{s.bal[para]+=v;P.win('ev','ok')}))})}}
function autorizacoes(P){const c=P.cfg,s=P.s;s.disp=10000;s.contabil=10000;s.holdsV=0;const v=7000;const aprov=[];
 for(let i=0;i<2;i++){const disp=c.holds?s.contabil-s.holdsV:s.contabil;if(disp>=v){aprov.push(i);if(c.holds)s.holdsV+=v}}
 P.send('api','hold',c.holds?'mid':'ok',()=>{P.send('api','hold',aprov.length>1?'fail':'blocked',()=>{
  later(P,1.2,()=>P.send('hold','ledger','ok',()=>{for(const _ of aprov){s.contabil-=v;s.capt++;lanc(P,2)}s.holdsV=0;
   if(s.contabil<0){P.count('neg');P.flash('saldo','alert');P.log('saldo-negativo',{saldo:s.contabil});P.win('ev','fail')}else P.win('ev','ok');
   P.send('ledger','saldo',s.contabil<0?'fail':'ok')}))})})}
function estorno(P){const c=P.cfg,s=P.s;s.est++;
 if(c.appendOnly){P.send('api','ledger','mid',()=>{s.reversos++;lanc(P,2);P.send('ledger','aud','ok');P.win('ev','ok')})}
 else P.send('api','ledger','fail',()=>{P.count('hist');P.flash('aud','alert');P.log('update-no-lancamento',{});P.send('ledger','aud','fail');P.win('ev','fail')})}
function conciliar(P){const c=P.cfg,s=P.s;s.ciclos++;let div=0;for(let i=0;i<5;i++)if(acc(P,'div',c.diverg))div++;
 P.send('saldo','parc','ok',()=>P.send('parc','conc','ok',()=>{
  if(!div){P.send('conc','ledger','ok');P.win('ev','ok');return}
  if(!c.conciliar){s.ocultas+=div;P.count('ocu',div);P.log('divergencia-oculta',{n:div});P.win('ev','fail');return}
  P.send('conc','ledger',c.appendOnly?'mid':'fail',()=>{s.resolv+=div;P.count('res',div);
   if(c.appendOnly){lanc(P,2*div);s.ajustes+=div}else{P.count('hist');P.flash('aud','alert')}P.win('ev',c.appendOnly?'mid':'fail')})}))}

const palco={
 nodes:[
  {id:'calc',label:'Cálculo',x:.36,y:.16},{id:'aud',label:'Auditoria',x:.62,y:.16},
  {id:'api',label:'Operações',x:.1,y:.5},{id:'ledger',label:'Ledger',x:.36,y:.5},{id:'saldo',label:'Saldos',x:.62,y:.5},{id:'parc',label:'Parceiro',x:.88,y:.5},
  {id:'hold',label:'Holds',x:.36,y:.84},{id:'conc',label:'Concilia',x:.88,y:.84}],
 edges:[{from:'api',to:'calc'},{from:'api',to:'ledger'},{from:'api',to:'hold'},{from:'calc',to:'ledger'},{from:'hold',to:'ledger'},
  {from:'ledger',to:'saldo'},{from:'ledger',to:'aud',dash:true},{from:'api',to:'saldo',bend:.18,dash:true,show:c=>!c.dobradas},
  {from:'saldo',to:'parc'},{from:'parc',to:'conc'},{from:'conc',to:'ledger',dash:true}],
 defaults:{num:2,dobradas:true,crash:20,holds:true,appendOnly:true,conciliar:true,diverg:20},
 controls:[
  {type:'range',key:'num',label:'Representação do dinheiro',min:0,max:2,fmt:v=>NUM[v]},
  {type:'toggle',key:'dobradas',label:'Transferência',onTxt:'partidas dobradas numa transação',offTxt:'dois UPDATEs de saldo'},
  {type:'range',key:'crash',label:'Queda no meio da transferência',min:0,max:50,step:10,fmt:v=>v+'%'},
  {type:'toggle',key:'holds',label:'Hold na autorização (saldo disponível)'},
  {type:'toggle',key:'appendOnly',label:'Correção',onTxt:'append-only (lançamento reverso)',offTxt:'UPDATE no lançamento'},
  {type:'toggle',key:'conciliar',label:'Conciliação diária com o parceiro'},
  {type:'range',key:'diverg',label:'Itens divergentes no arquivo do parceiro',min:0,max:50,step:10,fmt:v=>v+'%'}],
 presets:[
  {label:'Saudável',cfg:{}},
  {label:'double e truncamento',cfg:{num:0}},
  {label:'Queda entre dois UPDATEs',cfg:{dobradas:false,crash:30}},
  {label:'Cartão sem hold',cfg:{holds:false}},
  {label:'Estorno por UPDATE',cfg:{appendOnly:false}},
  {label:'Sem conciliação',cfg:{conciliar:false,diverg:30}}],
 counters:[
  {key:'lancC',label:'Lançamentos',get:P=>P.s.lanc+(P.cfg.dobradas?' · Σ D−C = 0':''),dep:['lanc']},
  {key:'cent',label:'Centavos divergentes',tone:'fail'},
  {key:'desq',label:'Desequilíbrio',tone:'fail'},
  {key:'neg',label:'Saldo negativo',tone:'fail'},
  {key:'divC',label:'Divergências',get:P=>(P.c.res||0)+' resolvidas'+((P.c.ocu||0)?' · '+P.c.ocu+' ocultas':''),dep:['res','ocu'],tone:'fail'},
  {key:'hist',label:'Histórico sobrescrito',tone:'fail'}],
 windows:[{key:'ev',label:'Últimos eventos',size:14}],
 legend:[['ok','lançamento balanceado'],['mid','hold, reverso, ajuste ou rollback'],['fail','centavo, desequilíbrio, negativo ou histórico perdido'],['mute','autorização recusada']],
 configNome:'Ledger (simulação)',
 init(P){return {q:[],acc:{},lanc:0,rateios:0,cent:0,ultRateio:'',trf:0,bal:{c1:50000,c2:50000},contabil:10000,holdsV:0,capt:0,aut:0,est:0,reversos:0,ciclos:0,ocultas:0,resolv:0,ajustes:0}},
 tick(P){const s=P.s;for(let i=0;i<s.q.length;){const it=s.q[i];if(it.at<=P.t){s.q.splice(i,1);it.fn()}else i++}
  P.every('rat',4,()=>rateio(P));P.every('trf',3,()=>transfer(P));P.every('aut',8,()=>{s.aut++;autorizacoes(P)});P.every('est',7,()=>estorno(P));P.every('conc',10,()=>conciliar(P))},
 paint(P){const c=P.cfg,s=P.s;const tot=s.bal.c1+s.bal.c2;
  P.node('api',{st:'on',sub:'5 tipos'});
  P.node('calc',{st:c.num===2?'on':'alert',sub:NCURTO[c.num]});
  P.node('ledger',{st:c.dobradas?'on':'off',sub:c.dobradas?(c.appendOnly?'append-only':'com UPDATE'):'ignorado'});
  P.node('saldo',{st:tot!==100000||P.c.neg?'alert':'on',sub:'Σ '+brl(tot)});
  P.node('hold',{st:c.holds?'mid':'off',sub:c.holds?'disp − holds':'sem hold'});
  P.node('aud',{st:P.c.hist?'alert':'on',sub:P.c.hist?P.c.hist+' sobrescritos':'íntegro'});
  P.node('parc',{st:'idle',sub:'arquivo D+1'});
  P.node('conc',{st:!c.conciliar?'off':s.ocultas?'alert':'on',sub:c.conciliar?s.ciclos+' ciclos':'desligada'})},
 configText(c){return ['# Ledger do banco fictício — simulação didática',
  'dinheiro:','  representacao: '+['double','BigDecimal (escala 2, arredonda cada parte)','long centavos + alocação do resto'][c.num],
  '  arredondamento: '+['truncar','HALF_UP por parte','HALF_EVEN no total; resto distribuído'][c.num],
  '  moeda: BRL   # ISO 4217, 2 casas',
  'lancamentos:','  partidas_dobradas: '+c.dobradas+(c.dobradas?'   # débito e crédito na mesma transação':'   # UPDATE saldo origem; UPDATE saldo destino'),
  '  append_only: '+c.appendOnly+(c.appendOnly?'   # correção = lançamento reverso':'   # UPDATE/DELETE permitido'),
  '  falha_no_meio: '+c.crash+'%',
  'cartao:','  hold_na_autorizacao: '+c.holds,'  saldo_disponivel: '+(c.holds?'contabil - holds':'contabil'),
  'liquidacao_e_conciliacao:','  arquivo_parceiro: D+1 (fictício)','  conciliacao_diaria: '+c.conciliar,'  divergencia_no_arquivo: '+c.diverg+'%',
  '','-- invariante verificável sem IA','SELECT sum(CASE natureza WHEN \'D\' THEN valor ELSE -valor END) FROM lancamento; -- = 0'].join('\n')},
 leitura(P){const c=P.cfg,s=P.s,t=[];
  if(s.ultRateio)t.push(`Último rateio (${NCURTO[c.num]}): ${s.ultRateio}.`);
  t.push(`Contas da transferência somam <b>${brl(s.bal.c1+s.bal.c2)}</b> (deveriam somar R$ 1.000,00).`);
  if(P.c.cent)t.push(`<b>${P.c.cent}</b> centavo(s) criados ou destruídos em rateios.`);
  if(P.c.desq)t.push(`<b>${P.c.desq}</b> transferência(s) debitaram sem creditar.`);
  if(P.c.neg)t.push(`<b>${P.c.neg}</b> vez(es) o cartão aprovou além do saldo.`);
  if(P.c.ocu)t.push(`<b>${P.c.ocu}</b> divergência(s) com o parceiro sem ninguém ver.`);
  if(P.c.hist)t.push(`<b>${P.c.hist}</b> correção(ões) apagaram o histórico.`);
  return t.join(' ')}
};

/* ---------- conteúdo ---------- */
const CONC=[
 ['Minor units','Guardar valores como inteiro na menor unidade da moeda (centavos).','Inteiro não tem erro de representação. A quantidade de casas vem da ISO 4217: BRL e USD têm 2, JPY tem 0, BHD tem 3. Não fixe “100” no código: leia da moeda.','Contar moedas em vez de pesar o cofre.'],
 ['BigDecimal','Decimal de precisão arbitrária do Java, com escala explícita.','Use <code>BigDecimal.valueOf(0.1)</code> ou <code>new BigDecimal("0.10")</code>, nunca <code>new BigDecimal(0.1)</code> (herda o erro do double). Compare com <code>compareTo</code>: <code>new BigDecimal("2.0").equals(new BigDecimal("2.00"))</code> é false. Toda divisão precisa de escala e RoundingMode.','Régua com marcação até onde você mandou.'],
 ['Arredondamento','Regra explícita de como descartar casas.','HALF_EVEN (bancário) reduz viés em grandes volumes; HALF_UP é o “escolar”. Qual usar é regra de negócio/contrato, não do dev. Arredonde uma vez, no ponto definido, nunca a cada etapa intermediária.','Combinar antes quem fica com a moeda de 1 centavo.'],
 ['Rateio (alocação do resto)','Dividir um total em partes que somam exatamente o total.','Calcule em centavos, divida, e distribua o resto (1 centavo por vez) por um critério determinístico (maior resto, primeira parcela). Soma das partes = total, sempre.','Pizza em 3: alguém fica com a fatia um pouco maior, e todo mundo sabe quem.'],
 ['Partidas dobradas','Todo fato contábil gera débitos e créditos de mesmo valor.','Σ débitos = Σ créditos em cada transação e no razão inteiro. Dinheiro não é criado nem destruído: só muda de conta. Invariante verificável por SQL.','Balança de dois pratos: se um desce, o outro sobe igual.'],
 ['Ledger append-only','Lançamentos nunca são alterados nem apagados.','Correção = novo lançamento (reverso ou ajuste) com referência ao original e motivo. Saldo é derivado (soma) ou cache recalculável. Auditoria e conciliação dependem disso.','Livro de registro com caneta: errou, risca com um lançamento novo, não com corretivo.'],
 ['Saldo contábil × disponível','Contábil: soma dos lançamentos efetivados. Disponível: o que o cliente pode usar agora.','Disponível = contábil − holds (autorizações pendentes, bloqueios judiciais) + limite. Autorização olha o disponível; captura move o contábil.','Cheque caução: o dinheiro ainda é seu, mas não dá para gastar.'],
 ['Settlement e conciliação','Settlement (liquidação) é a troca efetiva de dinheiro entre instituições. Conciliação é comparar seus registros com os do parceiro.','No Pix, a liquidação é em tempo real no SPI do Banco Central; em cartões, costuma ocorrer em datas posteriores (D+N, conforme contrato). Conciliação diária compara item a item e trata divergências com lançamentos de ajuste, nunca editando o original.','Conferir o extrato do banco com o caderno da loja.']];

window.TEMA={
id:'dinheiro-ledger',titulo:'Dinheiro, ledger e conciliação',curto:'Dinheiro e ledger',alvo:4,
premissa:'Nível assumido: intermediário (Java, SQL, transações). Banco, parceiro e valores fictícios; prazos de liquidação de cartão são ilustrativos. Não é orientação contábil ou regulatória: regras de arredondamento e de liquidação vêm do contrato e da norma aplicável.',
palco,
inicio:{titulo:'Dinheiro não pode sumir nem nascer',
 lead:'Um centavo perdido por transação vira milhares de reais por mês e uma auditoria. Este lab treina as decisões que impedem isso: como representar valor, como registrar movimento, como corrigir sem apagar e como provar que seu saldo bate com o do parceiro.',
 pontos:[['As propriedades','Soma das partes = total. Σ débitos = Σ créditos. Saldo disponível nunca negativo sem limite. Nenhum lançamento sobrescrito. Toda divergência com o parceiro tem dono.'],
  ['Representação','double erra; BigDecimal sem regra erra de outro jeito; centavos + alocação do resto fecha a conta.'],
  ['Registro','Ledger de partidas dobradas, append-only, numa transação local. Saldo é derivado.'],
  ['Mundo externo','Holds para autorizações; liquidação e conciliação com parceiro; correção por lançamento de ajuste.'],
  ['Limites','Idempotência do pagamento: lab 15. Concorrência no saldo: lab 16. Event Sourcing como estilo geral: lab 26.']]},
labIntro:'Cada preset desliga uma defesa. Os contadores vermelhos são invariantes contábeis: o objetivo é todos em zero com a atividade rodando.',

context:[
 {titulo:'double na tarifa',cfg:{num:0},texto:'Rateio de R$ 10,00 em três com double e truncamento: 3,33 × 3 = 9,99. Um centavo sumiu, sem exceção nenhuma.',olhe:'o nó Cálculo em alerta e “Centavos divergentes” subindo.',foco:['calc']},
 {titulo:'BigDecimal não basta',cfg:{num:1},texto:'BigDecimal arredondando cada parte: R$ 20,00 / 3 vira 6,67 × 3 = 20,01. Um centavo nasceu. Precisão não substitui regra de alocação.',olhe:'centavos ainda divergindo, agora para os dois lados.',foco:['calc']},
 {titulo:'Dois UPDATEs e uma queda',cfg:{dobradas:false,crash:30},texto:'Transferência como “debita origem, depois credita destino”. Cai no meio: o dinheiro sumiu do sistema.',olhe:'a soma das contas no nó Saldos caindo abaixo de R$ 1.000,00.',foco:['api','saldo']},
 {titulo:'Partidas dobradas numa transação',cfg:{crash:30},texto:'Débito e crédito são dois lançamentos da mesma transação. Queda vira rollback inteiro (violeta) e a soma não muda.',olhe:'rollbacks violeta e Σ estável.',foco:['ledger']},
 {titulo:'Autorização sem hold',cfg:{holds:false},texto:'Duas compras de R$ 70 com saldo de R$ 100, autorizadas antes de capturar. Sem hold, o disponível não cai na autorização.',olhe:'o contador de saldo negativo.',foco:['hold','saldo']},
 {titulo:'Corrigir sem apagar e conciliar',cfg:{appendOnly:false,conciliar:false,diverg:30},texto:'Estorno por UPDATE apaga o que aconteceu; sem conciliação, divergências com o parceiro ficam invisíveis. Ligue os dois e veja ajustes virarem lançamentos novos.',olhe:'“Histórico sobrescrito” e divergências ocultas.',foco:['aud','conc']}],

contextoMais:[
 {tipo:'acordeao',titulo:'Entenda o tema',itens:[
  ['Por que existe','<p>Sistemas financeiros precisam provar, a qualquer momento, de onde veio e para onde foi cada centavo. Isso exige representação exata, registro que não se altera e comparação sistemática com quem está do outro lado.</p>'],
  ['O modelo mínimo','<pre>conta(id, moeda, tipo)\nlancamento(id, transacao_id, conta_id, natureza D|C, valor_centavos,\n           ocorrido_em, referencia, motivo, reverte_id)\n-- unique(transacao_id, conta_id, natureza); sem UPDATE/DELETE\nsaldo(conta_id, contabil, bloqueado, versao)  -- derivado/cache</pre><p class="muted">Saldo materializado é cache: atualizado na mesma transação dos lançamentos e recalculável a partir deles.</p>'],
  ['Hold, captura e expiração','<p>Autorização cria hold (reduz disponível). Captura transforma o hold em lançamento. Hold sem captura expira e libera o disponível. Captura parcial libera a diferença.</p>'],
  ['Estorno, reversão e chargeback','<p><b>Reversão</b>: desfaz um lançamento (reverso exato). <b>Estorno</b>: devolução ao cliente, total ou parcial, com lançamentos próprios. <b>Chargeback</b>: contestação via bandeira, com ciclo e prazos próprios. Os três são lançamentos novos.</p>']]},
 {tipo:'grupo',titulo:'Decisão de engenharia',blocos:[
  {tipo:'tabela',titulo:'Matriz de decisão',head:['Abordagem','Use quando','Evite quando','Trade-off principal'],rows:[
   ['long em minor units','Armazenar e transportar valores; somar; comparar.','Cálculos com taxas fracionárias intermediárias (juros compostos) sem converter.','Exato e rápido; exige conhecer as casas da moeda e converter na borda.'],
   ['BigDecimal com escala e RoundingMode','Cálculo de juros, tarifas e câmbio com regra de arredondamento definida.','Como substituto de regra de alocação.','Preciso; verboso e fácil de errar (equals, construtor double).'],
   ['Saldo como coluna atualizada (sem ledger)','Protótipo, carteira de pontos sem valor monetário.','Dinheiro real, auditoria, conciliação.','Simples; sem histórico, sem prova, sem reconciliação.'],
   ['Ledger de partidas dobradas, append-only','Dinheiro real, múltiplas contas, auditoria e conciliação.','Domínio sem necessidade de histórico auditável.','Prova e rastreabilidade; mais linhas, saldo derivado, correção só por novo lançamento.'],
   ['Event Sourcing geral','Muitos tipos de fato de domínio além do financeiro, com necessidade de replay.','Só precisa do razão financeiro: o ledger já é um log de fatos.','Flexível; custo de projeções e evolução de eventos (lab 26).']]},
  {tipo:'acordeao',titulo:'Falhas, limites e custos',itens:[
   ['Centavo fantasma','<p>Arredondar parcelas separadamente cria ou destrói centavos. Detecção: soma das partes ≠ total em teste de propriedade (property-based) sobre milhares de valores. Correção: alocação do resto.</p>'],
   ['Saldo materializado divergente','<p>Cache de saldo atualizado fora da transação dos lançamentos diverge. Detecção: job que recalcula Σ lançamentos e compara. Correção: nunca editar o saldo direto; recalcular.</p>'],
   ['Divergência com parceiro','<p>Timeout ambíguo (lab 15), tarifa diferente, data de corte diferente. Tratamento: item vira pendência com dono e prazo; resolução gera lançamento de ajuste referenciando o item do arquivo.</p>'],
   ['Custo operacional','<p>Tabela de lançamentos cresce sem parar: particionar por data, índices por conta e período, arquivamento com saldo de abertura. Conciliação diária precisa de monitoração e SLA.</p>']]},
  {tipo:'classificar',titulo:'Escolha a abordagem',intro:'Qual decisão preserva a propriedade em cada situação?',itens:[
   ['Dividir uma tarifa de R$ 10,00 entre 3 parceiros','Centavos + alocação do resto','Soma das partes = total por construção.'],
   ['Calcular juros diários de 0,0333% sobre saldo','BigDecimal com escala intermediária e RoundingMode definido em contrato','Taxa fracionária; arredonde no ponto definido.'],
   ['Estorno parcial de uma compra','Novos lançamentos referenciando a compra','Nunca editar o lançamento original.'],
   ['Programa de pontos sem valor monetário, protótipo','Coluna de saldo simples pode bastar','Sem exigência de auditoria; reavalie se virar dinheiro.']]}]},
 {tipo:'grupo',titulo:'System Design Dossier',blocos:[
  {tipo:'tabela',titulo:'Problema e requisitos',head:['Item','Conteúdo'],rows:[
   ['Problem Statement','Registrar pagamentos, transferências e cartões do banco fictício com prova contábil e conciliar diariamente com um parceiro adquirente.'],
   ['Funcionais','Lançar, estornar, autorizar/capturar, consultar saldo e extrato, conciliar arquivo do parceiro.'],
   ['Não funcionais','Σ D − C = 0 sempre; consulta de saldo p99 &lt; 50 ms (hipótese); conciliação concluída até 8h de D+1.'],
   ['Constraints','Lançamentos imutáveis; histórico mínimo de anos (prazo legal a confirmar com jurídico); parceiro envia arquivo diário.']]},
  {tipo:'html',titulo:'Capacity Estimation (premissas explícitas)',html:'<p>Premissas hipotéticas: 5 milhões de movimentos/dia, 2 lançamentos por movimento, 150 bytes por lançamento com índices.</p><ul><li>Lançamentos/dia: 5.000.000 × 2 = <b>10 milhões</b>.</li><li>Por ano: 10 M × 365 ≈ <b>3,65 bilhões</b> de linhas.</li><li>Armazenamento/ano: 3,65 × 10⁹ × 150 B ≈ <b>548 GB</b>.</li><li>Conciliação: 1 milhão de itens/dia no arquivo; a 5.000 itens/s (hipótese) ≈ <b>200 s</b>.</li></ul><p class="muted">Conclusão: particionar por mês; saldo materializado para leitura rápida; conciliação em lote cabe folgada na janela noturna.</p>'},
  {tipo:'acordeao',titulo:'Arquitetura e análise',itens:[
   ['Architecture','<p>Serviço de ledger como dono único dos lançamentos; outros serviços pedem movimentos por API/evento, nunca gravam direto. Saldos materializados na mesma transação.</p>'],
   ['Communication','<p>Síncrono para autorização e transferência (resposta imediata). Assíncrono para conciliação, relatórios e notificações (via outbox, lab 25).</p>'],
   ['Data Strategy','<p>PostgreSQL/Oracle com transação local; unique em (transacao_id, conta, natureza) para idempotência; partições por data; sem UPDATE/DELETE (permissão de banco revogada).</p>'],
   ['Failure Analysis','<p>Queda no meio: rollback. Duplicidade: unique + idempotência. Divergência externa: conciliação + ajuste. Cache de saldo errado: recálculo.</p>'],
   ['Scalability','<p>Contas quentes (conta transitória da empresa) viram gargalo: sub-contas ou lançamentos agregados por lote com detalhamento separado.</p>'],
   ['Security','<p>Segregação de funções: quem lança ajuste não aprova. Trilha de auditoria imutável. Mascaramento de dados pessoais em logs (lab 14).</p>']]},
  {tipo:'tabela',titulo:'Trade-off Matrix',head:['Critério','Coluna de saldo','Ledger append-only','Event Sourcing'],rows:[
   ['Prova contábil','Não','Sim (Σ D−C)','Sim, se modelado'],
   ['Correção','UPDATE (perde histórico)','Lançamento reverso','Evento compensatório'],
   ['Leitura de saldo','Direta','Saldo materializado','Projeção'],
   ['Complexidade','Baixa','Média','Alta']]},
  {tipo:'html',titulo:'Decision Record (ADR curto)',html:'<p><b>Decisão:</b> valores em long (minor units) com moeda; cálculos fracionários em BigDecimal com RoundingMode do contrato e alocação do resto; ledger de partidas dobradas append-only com saldo materializado na mesma transação; holds para autorização; conciliação diária com ajustes por lançamento.</p><p><b>Rejeitado:</b> saldo como fonte da verdade; correções por UPDATE; Event Sourcing geral para o domínio inteiro (custo sem necessidade).</p>'}]},
 {tipo:'acordeao',titulo:'Conceitos',itens:CONC.map(c=>[c[0],`<p><b>Definição.</b> ${c[1]}</p><p class="muted">${c[2]}</p><p><b>Analogia.</b> ${c[3]}</p>`])},
 {tipo:'tabela',titulo:'As três contas do palco',head:['Caso','double + truncar','BigDecimal por parte','Centavos + resto'],rows:RATEIOS.map(r=>[r.txt,r.por[0],r.por[1],r.por[2]]),nota:'Contas reais; diferença por evento: '+RATEIOS.map(r=>r.d.join(' / ')).join(' · ')+' centavos.'},
 {tipo:'tabela',titulo:'Confusões comuns',head:['Confusão','Como separar'],rows:[
  ['Precisão × regra','BigDecimal dá precisão; a regra de arredondamento e de alocação é decisão de negócio.'],
  ['Saldo × extrato','Saldo é derivado; extrato (lançamentos) é a fonte.'],
  ['Rollback × estorno','Rollback desfaz uma transação técnica não commitada. Estorno é fato de negócio novo, registrado.'],
  ['Autorizado × capturado','Autorização reserva (hold); captura efetiva o lançamento.'],
  ['Liquidação × conciliação','Liquidação move o dinheiro; conciliação prova que os registros dos dois lados batem.']]},
 {tipo:'tabela',titulo:'Como testar e observar',head:['Evidência','Como obter'],rows:[
  ['Property-based','jqwik: para qualquer total e N partes, soma(alocar(total, N)) == total e max−min ≤ 1 centavo.'],
  ['Invariante contábil','Teste e job: SELECT sum(D) − sum(C) = 0 por transação e global.'],
  ['Imutabilidade','Permissão de UPDATE/DELETE revogada no usuário da aplicação; teste que tenta e falha.'],
  ['Métricas','Divergências abertas por idade, valor total divergente, holds expirados, diferença saldo materializado × recalculado.']]}],

passosCfg:{crash:0,diverg:0},
passos:[
 {titulo:'Do valor ao lançamento',intro:'Quem calcula, quem registra, o que trafega.',passos:[
  {t:'Entrada em minor units',d:'A API recebe <code>{"valor":"10.00","moeda":"BRL"}</code> e converte para 1000 centavos com as casas da ISO 4217.',foco:['api'],code:'long centavos = new BigDecimal(valor)\n    .movePointRight(Currency.getInstance("BRL").getDefaultFractionDigits())\n    .longValueExact();   // falha se tiver casas a mais'},
  {t:'Rateio com resto',d:'1000 / 3 = 333, resto 1. O primeiro parceiro recebe 334. Soma 1000.',foco:['calc'],caminho:['api','calc'],code:'long[] alocar(long total, int n) {\n  long base = total / n, resto = total % n;\n  long[] p = new long[n];\n  for (int i = 0; i < n; i++) p[i] = base + (i < resto ? 1 : 0);\n  return p;\n}',hl:[4]},
  {t:'Tarifa fracionária',d:'1,5% de 3333 centavos = 49,995. Arredondamento do contrato (aqui HALF_EVEN) dá 50.',foco:['calc'],code:'BigDecimal tarifa = BigDecimal.valueOf(3333)\n  .multiply(new BigDecimal("0.015"))\n  .setScale(0, RoundingMode.HALF_EVEN);   // 50'},
  {t:'Lançamentos balanceados',d:'Uma transação: débito na conta do cliente, créditos nos parceiros e na receita de tarifa. Σ D = Σ C.',foco:['ledger'],caminho:['calc','ledger'],code:"INSERT INTO lancamento (transacao_id, conta_id, natureza, valor) VALUES\n (:t, 'cliente',  'D', 1000),\n (:t, 'parc_a',   'C', 334),\n (:t, 'parc_b',   'C', 333),\n (:t, 'parc_c',   'C', 333);"},
  {t:'Saldo materializado',d:'Na mesma transação, atualiza o cache de saldo. Se divergir, recalcula a partir dos lançamentos.',foco:['saldo'],caminho:['ledger','saldo']}]},
 {titulo:'Cartão: hold e captura',passos:[
  {t:'Autorização de R$ 70',d:'Disponível 100 → 30. Contábil continua 100.',foco:['hold'],caminho:['api','hold'],tipo:'mid',estado:['disp 100 · contábil 100','disp 30 · contábil 100']},
  {t:'Segunda autorização de R$ 70',d:'Disponível 30 &lt; 70: recusada.',foco:['hold'],caminho:['api','hold'],tipo:'blocked'},
  {t:'Captura',d:'O hold vira lançamento: contábil 100 → 30; hold liberado.',foco:['ledger','saldo'],caminho:['hold','ledger','saldo']},
  {t:'Expiração',d:'Hold não capturado expira (prazo do contrato) e devolve o disponível. Sem job de expiração, o cliente fica com dinheiro “preso”.',foco:['hold']}]},
 {titulo:'Estorno e conciliação',passos:[
  {t:'Estorno = lançamento novo',d:'Reverso referenciando o original e o motivo. O original fica intacto.',foco:['ledger','aud'],caminho:['api','ledger','aud'],tipo:'mid',code:"INSERT INTO lancamento (transacao_id, conta_id, natureza, valor, reverte_id, motivo)\nVALUES (:t2, 'cliente', 'C', 1000, :orig, 'estorno pedido 881'), ..."},
  {t:'Liquidação',d:'O parceiro paga o líquido do dia (vendas − tarifas − estornos) na data combinada.',foco:['saldo','parc'],caminho:['saldo','parc']},
  {t:'Arquivo do parceiro',d:'Lista item a item: id da transação, valor bruto, tarifa, líquido, data.',foco:['parc','conc'],caminho:['parc','conc']},
  {t:'Comparar',d:'Casar por id; depois por valor+data. Sobram: só nosso, só deles, valor diferente.',foco:['conc']},
  {t:'Ajuste com dono',d:'Cada divergência vira pendência; resolvida, gera lançamento de ajuste com referência ao item. Nada é editado.',foco:['conc','ledger'],caminho:['conc','ledger'],tipo:'mid'}]}],

cenarios:[
 Q('Rateio de R$ 10,00 em três com double e truncamento. A soma das partes é…',['R$ 10,00','R$ 9,99','R$ 10,01','Depende da JVM'],1,'3,333… truncado vira 3,33; três vezes dá 9,99.',
  {titulo:'Centavo sumido',situacao:'Representação double + truncar.',skill:'escala',setup:{num:0},rotulo:'double',ate:P=>(P.c.cent||0)>=2,tempo:12,resultado:P=>`${P.c.cent||0} centavo(s) divergentes em ${P.s.rateios} rateios.`,
   erros:['Achar que o problema é só “0,1 + 0,2”.','Arredondar no fim com Math.round sem regra.']}),
 Q('Trocando para BigDecimal com arredondamento por parte, R$ 20,00 / 3 soma…',['R$ 20,00','R$ 20,01','R$ 19,98','Exceção'],1,'6,666… HALF_UP vira 6,67; três vezes dá 20,01.',
  {titulo:'BigDecimal por parte',situacao:'BigDecimal com escala 2 em cada parcela.',skill:'escala',antes:{num:0},setup:{num:1},rotulo:'BigDecimal por parte',ate:P=>P.s.rateios>=3,tempo:14,resultado:P=>`${P.c.cent||0} centavo(s) divergentes em ${P.s.rateios} rateios.`,
   erros:['Achar que BigDecimal resolve sozinho.']}),
 Q('Transferência com dois UPDATEs e 30% de queda no meio. O que acontece com a soma das contas?',['Fica igual','Diminui','Aumenta','O banco desfaz sozinho'],1,'O débito foi commitado e o crédito nunca aconteceu.',
  {titulo:'Queda no meio',situacao:'Dois UPDATEs de saldo, falha em 30%.',skill:'dobradas',setup:{dobradas:false,crash:30},rotulo:'dois updates',ate:P=>(P.c.desq||0)>=1,tempo:14,resultado:P=>`${P.c.desq||0} transferência(s) sem crédito; soma = ${brl(P.s.bal.c1+P.s.bal.c2)}.`,
   erros:['Achar que @Transactional estava lá (cada UPDATE em método com REQUIRES_NEW).']}),
 Q('Duas autorizações de R$ 70 sobre R$ 100, sem hold. Quantas são aprovadas?',['1','2','0'],1,'Sem hold, o disponível só cai na captura.',
  {titulo:'Cartão sem hold',situacao:'Autorizações sem reduzir o disponível.',skill:'holds',setup:{holds:false},rotulo:'sem hold',ate:P=>(P.c.neg||0)>=1,tempo:14,resultado:P=>`${P.c.neg||0} saldo(s) negativo(s) após captura.`,
   erros:['Confundir saldo contábil com disponível.']}),
 Q('Estorno feito com UPDATE valor = 0 no lançamento original. O saldo fica certo. O que se perdeu?',['Nada','A prova do que aconteceu: auditoria e conciliação não explicam mais o dia','O índice','A moeda'],1,'Saldo certo com histórico errado não passa em auditoria.',
  {titulo:'Estorno por UPDATE',situacao:'Correções por UPDATE.',skill:'append',setup:{appendOnly:false},rotulo:'update',ate:P=>(P.c.hist||0)>=2,tempo:16,resultado:P=>`${P.c.hist||0} lançamento(s) sobrescrito(s).`,
   erros:['“O saldo bate, então está certo”.']}),
 Q('Sem conciliação e 30% de itens divergentes no arquivo do parceiro. Quem descobre?',['O ledger','Ninguém, até o cliente ou a auditoria','O parceiro avisa'],1,'Divergência não reportada não existe para o sistema.',
  {titulo:'Sem conciliação',situacao:'Conciliação desligada.',skill:'concilia',setup:{conciliar:false,diverg:30},rotulo:'sem conciliação',ate:P=>(P.c.ocu||0)>=2,tempo:22,resultado:P=>`${P.c.ocu||0} divergência(s) ocultas.`,
   erros:['Conciliar só o total do dia: erros se compensam.']}),
 Q('Conciliação ligada, mas correção por UPDATE. Divergências resolvidas, e…',['Tudo certo','Cada ajuste apaga a evidência do que estava errado','O parceiro reenviará'],1,'Ajuste precisa ser lançamento novo com referência ao item.',
  {titulo:'Conciliar sobrescrevendo',situacao:'Conciliação ligada, append-only desligado.',skill:'concilia',setup:{conciliar:true,diverg:30,appendOnly:false},rotulo:'ajuste por update',ate:P=>(P.c.res||0)>=1,tempo:22,resultado:P=>`${P.c.res||0} resolvidas; ${P.c.hist||0} sobrescritas.`,
   erros:['Tratar conciliação como “corrigir a base”.']})],

skills:[
 {id:'escala',nome:'Representação, escala e arredondamento',curto:'Escala',
  main:Q('Por que BigDecimal arredondando cada parcela ainda erra no rateio?',['Bug do Java','Arredondar partes independentes não garante que a soma seja o total','Escala 2 é pouca'],1,'Precisa de regra de alocação do resto.',
   {setup:{num:1},rotulo:'BigDecimal por parte',ate:P=>P.s.rateios>=3,tempo:14,resultado:P=>`${P.c.cent||0} centavo(s) divergentes.`}),
  nar:Q('Qual construtor evita herdar o erro do double?',['new BigDecimal(0.1)','new BigDecimal("0.10")','BigDecimal.ZERO.add(0.1)'],1,'String (ou valueOf).'),
  devil:Q('Então nunca use BigDecimal, só long?',['Isso','Não: long para guardar e somar; BigDecimal para cálculos fracionários com regra de arredondamento','Só double'],1,'Cada ferramenta tem seu lugar.'),
  explica:'Guarde e some em <b>minor units</b> (long). Calcule frações em <b>BigDecimal</b> com <code>setScale</code> e <code>RoundingMode</code> do contrato. Divida totais com <b>alocação do resto</b> para que a soma das partes seja exatamente o total. Compare com <code>compareTo</code>.',
  reteste:Q('new BigDecimal("2.0").equals(new BigDecimal("2.00")) retorna…',['true','false','exceção'],1,'equals considera a escala.'),
  tarefa:{texto:'Faça <b>6 rateios</b> sem <b>nenhum centavo divergente</b>.',setup:{num:0},check:P=>P.s.rateios>=6&&!(P.c.cent),
   dica:'Teste as três representações; só uma fecha as três contas. Reinicie o palco depois.',ok:'Soma das partes = total em todos os casos: alocação do resto, não só precisão.'}},
 {id:'dobradas',nome:'Partidas dobradas e transação',curto:'Dobradas',
  main:Q('Com partidas dobradas numa transação, o que acontece numa queda no meio?',['Débito fica, crédito some','Rollback dos dois lançamentos','O banco duplica'],1,'Atomicidade da transação local.',
   {setup:{crash:30},rotulo:'dobradas',ate:P=>P.s.trf>=4,tempo:14,resultado:P=>`Soma = ${brl(P.s.bal.c1+P.s.bal.c2)}, ${P.c.desq||0} desequilíbrio(s).`}),
  nar:Q('Qual invariante as partidas dobradas tornam verificável?',['Saldo positivo','Σ débitos = Σ créditos','Ordem dos eventos'],1,'Verificável por SQL, sem IA.'),
  devil:Q('E se origem e destino estiverem em serviços diferentes?',['Partidas dobradas resolvem','Não há transação local comum: use Saga com conta transitória e conciliação (lab 25)','Use 2PC sempre'],1,'A fronteira da transação define a garantia.'),
  explica:'Cada movimento gera lançamentos que somam zero (D = C), gravados <b>na mesma transação local</b>. Queda = rollback de tudo. Quando a transferência atravessa sistemas, a garantia vira Saga + conta transitória + conciliação.',
  reteste:Q('Σ D − C de uma transação deu 1 centavo. Diagnóstico?',['Normal','Bug de cálculo ou lançamento faltando: bloqueie o commit','Arredondamento aceitável'],1,'Validação antes do commit.'),
  tarefa:{texto:'Com <b>30% de queda</b> no meio, faça <b>6 transferências</b> sem <b>nenhum desequilíbrio</b>.',setup:{dobradas:false,crash:30},
   restricao:c=>c.crash>=30,check:P=>P.s.trf>=6&&!(P.c.desq),dica:'Não dá para evitar a queda. Dá para escolher o que ela desfaz.',ok:'Débito e crédito na mesma transação: queda vira rollback, a soma nunca muda.'}},
 {id:'holds',nome:'Saldo contábil × disponível (holds)',curto:'Holds',
  main:Q('Sem hold, por que a segunda compra de R$ 70 é aprovada?',['Bug do adquirente','O disponível só cai na captura','Limite de crédito'],1,'Autorização olha um saldo que ainda não refletiu a primeira.',
   {setup:{holds:false},rotulo:'sem hold',ate:P=>(P.c.neg||0)>=1,tempo:14,resultado:P=>`${P.c.neg||0} saldo(s) negativo(s).`}),
  nar:Q('Disponível =',['Contábil','Contábil − holds (+ limite)','Contábil + holds'],1,'Holds reduzem o que pode ser usado.'),
  devil:Q('Hold resolve tudo, certo?',['Sim','Precisa de expiração e de captura parcial; hold esquecido prende dinheiro do cliente','Sim, se for Redis'],1,'Ciclo de vida do hold é parte do desenho.'),
  explica:'Autorização cria <b>hold</b> e reduz o <b>disponível</b>; a <b>captura</b> efetiva o lançamento e libera o hold; holds não capturados <b>expiram</b>. Decisões de autorização usam o disponível; contabilidade usa o contábil.',
  reteste:Q('Captura parcial de R$ 50 sobre hold de R$ 70. O que acontece com R$ 20?',['Some','Volta ao disponível','Vira tarifa'],1,'Libere a diferença.'),
  tarefa:{texto:'Faça <b>4 capturas</b> de cartão sem <b>nenhum saldo negativo</b>.',setup:{holds:false},check:P=>P.s.capt>=4&&!(P.c.neg),
   dica:'O problema acontece antes da captura. Reinicie o palco depois.',ok:'O hold reduziu o disponível na autorização: a segunda compra foi recusada.'}},
 {id:'append',nome:'Ledger append-only e estorno',curto:'Append-only',
  main:Q('Estorno por UPDATE: o saldo fica certo?',['Não','Sim, mas o histórico deixa de explicar o que aconteceu','Só se houver trigger'],1,'Prova contábil depende do histórico.',
   {setup:{appendOnly:false},rotulo:'update',ate:P=>(P.c.hist||0)>=1,tempo:12,resultado:P=>`${P.c.hist||0} sobrescrito(s).`}),
  nar:Q('Como se corrige um lançamento errado?',['UPDATE','DELETE e INSERT','Lançamento reverso + novo correto'],2,'O original fica.'),
  devil:Q('Append-only não faz a tabela explodir?',['Sim, então use UPDATE','Cresce, e se gerencia com partição, arquivamento e saldo de abertura — não apagando fatos','Não cresce'],1,'Custo operacional conhecido e gerenciável.'),
  explica:'Lançamentos são <b>imutáveis</b>. Correção, estorno e ajuste são <b>novos lançamentos</b> com referência ao original e motivo. Garanta no banco: revogue UPDATE/DELETE do usuário da aplicação.',
  reteste:Q('Quem deve impedir o UPDATE no lançamento?',['Code review','Permissão no banco + teste','Comentário no código'],1,'Controle técnico, não só convenção.'),
  tarefa:{texto:'Faça <b>2 estornos</b> sem <b>nenhum histórico sobrescrito</b>.',setup:{appendOnly:false},check:P=>P.s.reversos>=2&&!(P.c.hist),
   dica:'Corrigir não precisa apagar. Reinicie o palco depois.',ok:'Estornos viraram lançamentos reversos; o original continua lá para auditoria.'}},
 {id:'concilia',nome:'Settlement e conciliação',curto:'Conciliação',
  main:Q('Para que serve a conciliação se o ledger está balanceado?',['Nada','Provar que nossos registros batem com os do parceiro: o ledger pode estar balanceado e errado em relação ao mundo','Gerar o arquivo'],1,'Balanceado ≠ correto.',
   {setup:{conciliar:false,diverg:30},rotulo:'sem conciliação',ate:P=>(P.c.ocu||0)>=1,tempo:14,resultado:P=>`${P.c.ocu||0} oculta(s).`}),
  nar:Q('Divergência encontrada. Como resolver?',['Editar o lançamento','Pendência com dono e lançamento de ajuste','Ignorar se for pequena'],1,'Mesmo pequena, tem dono.'),
  devil:Q('Conciliar só o total do dia é mais barato. Serve?',['Serve','Não: erros opostos se compensam; concilie item a item e depois totais','Serve se bater'],1,'Total bate por acaso.'),
  explica:'<b>Settlement</b> é a troca de dinheiro entre instituições; <b>conciliação</b> compara item a item nossos registros com os do parceiro. Divergência → pendência com dono → <b>lançamento de ajuste</b> referenciando o item. Nunca editar o original.',
  reteste:Q('Item “só deles”: pagamento que não está no nosso ledger. Causa provável?',['Fraude sempre','Timeout ambíguo que não registramos (lab 15)','Bug do parceiro sempre'],1,'Investigue e registre o ajuste.'),
  tarefa:{texto:'Com <b>30% de itens divergentes</b>, rode <b>2 ciclos</b> com <b>nenhuma divergência oculta</b>, pelo menos <b>1 resolvida</b> e <b>nenhum histórico sobrescrito</b>.',setup:{conciliar:false,diverg:30,appendOnly:false},
   restricao:c=>c.diverg>=30,check:P=>P.s.ciclos>=2&&!(P.c.ocu)&&(P.c.res||0)>=1&&!(P.c.hist),
   dica:'Encontrar e corrigir são duas decisões diferentes.',ok:'Divergências encontradas e resolvidas por lançamento de ajuste, com histórico intacto.'}}],

diagnostico:[
 Q('Melhor tipo para guardar valores monetários em Java?',['double','float','long em centavos (ou BigDecimal com escala)','String','Não sei'],2,'',{skill:'escala'}),
 Q('Numa transferência entre duas contas do mesmo banco, a soma dos lançamentos deve ser…',['O valor','Zero','O dobro','Depende','Não sei'],1,'',{skill:'dobradas'}),
 Q('Autorização de cartão deve reduzir…',['O saldo contábil','O saldo disponível (hold)','Nada até a captura','O limite do parceiro','Não sei'],1,'',{skill:'holds'}),
 Q('Para corrigir um lançamento errado, o ledger deve…',['UPDATE','DELETE','Registrar lançamento reverso/ajuste','Recalcular o saldo','Não sei'],2,'',{skill:'append'}),
 Q('Conciliação com parceiro serve para…',['Enviar o arquivo','Provar que os registros batem item a item','Calcular tarifas','Fazer backup','Não sei'],1,'',{skill:'concilia'})],

final:{pergunta:Q('Tudo desligado. Qual problema NÃO é resolvido por partidas dobradas numa transação?',['Queda entre débito e crédito','Divergência com o arquivo do parceiro','Desequilíbrio no razão','Débito sem crédito'],1,'O ledger pode estar perfeitamente balanceado e divergir do mundo externo; isso só a conciliação pega.',
  {setup:{num:0,dobradas:false,crash:30,holds:false,appendOnly:false,conciliar:false,diverg:30},rotulo:'tudo desligado',tempo:4}),
 tarefa:{texto:'Com <b>30% de queda</b> e <b>30% de divergência</b>: chegue a <b>6 rateios</b>, <b>6 transferências</b>, <b>4 capturas</b>, <b>2 estornos</b> e <b>2 ciclos de conciliação</b>, com <b>todos os contadores vermelhos em zero</b> e pelo menos 1 divergência resolvida.',
  setup:{num:0,dobradas:false,crash:30,holds:false,appendOnly:false,conciliar:false,diverg:30},
  restricao:c=>c.crash>=30&&c.diverg>=30,
  check:P=>P.s.rateios>=6&&P.s.trf>=6&&P.s.capt>=4&&P.s.reversos>=2&&P.s.ciclos>=2&&(P.c.res||0)>=1&&!(P.c.cent)&&!(P.c.desq)&&!(P.c.neg)&&!(P.c.hist)&&!(P.c.ocu),
  dica:'Cinco defesas: representação, transação, disponível, imutabilidade e comparação externa. Arrume e use “Reiniciar palco”.',ok:'Dinheiro exato, balanceado, sem negativo, com histórico íntegro e conciliado com o parceiro.'}},

casos:[
 {tipo:'grupo',titulo:'Casos (hipotéticos)',blocos:[{tipo:'percurso',intro:'Exemplos fictícios para treino.',itens:[
  {nome:'1. Split de marketplace (simples)',passos:[{fase:'Sintoma',d:'Relatório mensal com R$ 312,47 a menos que a soma das vendas (valor hipotético).'},{fase:'Causa',d:'Split por parceiro com double e truncamento.'},{fase:'Correção',d:'Centavos + alocação do resto; property-based test.'}],fim:'Diferença zero.',risco:'Esquecer de reprocessar os meses anteriores com ajuste.'},
  {nome:'2. Cartão com saldo negativo (profissional)',passos:[{fase:'Sintoma',d:'Contas de débito negativas após compras em sequência.'},{fase:'Causa',d:'Autorização consultava saldo contábil.'},{fase:'Decisão',d:'Holds com expiração; disponível = contábil − holds; captura parcial libera diferença.'},{fase:'Alternativa',d:'Debitar já na autorização: rejeitado (estornos em massa quando a captura não vem).'}],fim:'Zero negativos.',risco:'Holds órfãos sem job de expiração.'},
  {nome:'3. Fechamento com adquirente (complexo)',passos:[{fase:'Contexto',d:'Arquivo D+1 com 1 milhão de itens (hipótese).'},{fase:'Problema',d:'0,02% de divergência: timeouts ambíguos, tarifa com regra de arredondamento diferente, corte de data em fuso diferente.'},{fase:'Decisão',d:'Matching por id → por (valor, data, NSU); pendências com dono e SLA; ajustes como lançamentos.'},{fase:'Trade-off',d:'Matching aproximado pode casar errado: só com dupla checagem.'}],fim:'Divergências explicadas em D+2.',risco:'Ajustar em massa sem investigar causa raiz.'}]}]},
 {tipo:'tabela',titulo:'Fontes (consultadas em 06/12/2026)',head:['Fonte','O que sustenta'],rows:[
  [lnk('Java SE — BigDecimal','https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/math/BigDecimal.html'),'Construtores, equals × compareTo, setScale, RoundingMode.'],
  [lnk('ISO 4217 (lista de moedas, SIX)','https://www.six-group.com/en/products-services/financial-information/data-standards.html'),'Casas decimais por moeda (BRL 2, JPY 0, BHD 3).'],
  [lnk('Banco Central — Pix','https://www.bcb.gov.br/estabilidadefinanceira/pix'),'Liquidação em tempo real no SPI.'],
  ['Princípio das partidas dobradas (contabilidade geral)','Σ débitos = Σ créditos.']],nota:'Prazos de liquidação de cartão, volumes e valores de casos são hipotéticos. Regra de arredondamento real vem do contrato/norma.'}],
mapa:[
 {tipo:'lista',titulo:'Mapa de conhecimento',itens:['<b>Base:</b> Java moderno (tipos), JPA e transações (lab 5).','<b>Este lab:</b> minor units → arredondamento e alocação → partidas dobradas → append-only → holds → settlement e conciliação.','<b>Vizinhos:</b> Idempotência (lab 15), Concorrência no saldo (lab 16).','<b>Depois:</b> Sagas e Outbox (lab 25) para movimentos entre serviços; CQRS e Event Sourcing (lab 26); Batch (lab 33) para conciliação em lote.']}]
};
})();
