import {laboratory} from './laboratory.js'
import {logarithm,cycles,precompute} from './lessons.js'
import {presets} from './presets.js'
import {createSession, exchange, demoExponents, sendMessage, publicSnapshot, observe, closeSession} from './dhm.js'
const $ = id => document.getElementById(id)
const d = exchange(presets.D1,demoExponents.D1)
const state = {chapter:0,mode:'Apresentação',session:null,draft:'Álgebra 🔐',direction:'A>B',publicView:false,sending:false,own:false,second:null}
const json = x => JSON.stringify(x,(_,v) => typeof v === 'bigint' ? String(v) : v,2)
function communication(){
  const record = state.session && publicSnapshot(state.session)
  if(state.publicView){
    $('content').innerHTML='<div class="box"><h2>Registro público de Eva</h2><pre id="record"></pre><button id="back">Voltar ao observador</button></div>'
    $('record').textContent = record ? json(record) : 'Aguardando sessão X.'
    $('back').onclick=()=>{state.publicView=false;render()}
    return
  }
  const lab = state.mode==='Laboratório'
  const direction = lab ? state.direction : 'A>B'
  const forward = direction==='A>B'
  const from = forward ? 'Alice' : 'Bob'
  const to = forward ? 'Bob' : 'Alice'
  const packet = record?.packets.filter(p=>p.direction===direction).at(-1)
  const incoming = state.session && observe(state.session,forward?'B':'A').messages.filter(m=>m.direction===direction).at(-1)
  $('content').innerHTML=`<article class="box"><div class="row spread"><h2>A troca à mão</h2><span class="muted">D1 · p = 23 · g = 5 · n = 22</span></div><div class="grid">
  <div class="cell"><span class="label">Alice · privado</span><div class="formula">a = ${d.alice.exponent}<br>${d.B}<sup>6</sup> mod 23 = ${d.alice.secret}</div></div>
  <div class="cell channel"><span class="label">Canal público</span><div class="formula">A = 5<sup>6</sup> mod 23 = ${d.A} →<br>B = 5<sup>15</sup> mod 23 = ${d.B} ←</div></div>
  <div class="cell bob"><span class="label">Bob · privado</span><div class="formula">b = ${d.bob.exponent}<br>${d.A}<sup>15</sup> mod 23 = ${d.bob.secret}</div></div></div></article>
  <article class="box"><div class="row spread"><h2>Uma mensagem em X</h2><button id="public">Visão pública de Eva</button></div><div class="grid"><div class="cell"><label class="label" for="draft">${from} · mensagem</label><input type="text" id="draft" maxlength="4096"></div><div class="cell channel"><span class="label">Canal · cifra e tag</span><code id="cipher"></code></div><div class="cell bob"><span class="label">${to} · texto recebido</span><div class="message" id="received"></div></div></div><button class="primary action" id="send">Enviar para ${to} →</button> ${lab?'<button id="direction">Inverter direção</button> <button id="renew">Nova sessão X</button>':''}
  ${record?'<details><summary>Transcrição e chaves direcionais</summary><pre id="protocol"></pre></details>':''}</article>`
  $('draft').value=state.draft
  $('draft').oninput=e=>{state.draft=e.target.value}
  $('cipher').textContent=packet?.ciphertextTagHex ?? 'Aguardando envio'
  $('received').textContent=incoming?.text ?? 'Aguardando envio'
  $('public').onclick=()=>{state.publicView=true;render()}
  if(record){
    const meta=observe(state.session,'A').keys
    $('protocol').textContent='DHM → HKDF-SHA-256 v'+record.version+' → AES-128-GCM\n'+
      'A = '+record.A+' · B = '+record.B+'\nSalt = '+record.saltHex+'\n'+
      meta.map(k=>k.direction+' · '+k.id+' · derivada').join('\n')+
      (packet?'\nSequência = '+packet.seqDec+' · nonce = '+packet.nonceHex+' · tag = '+packet.ciphertextTagHex.slice(-32):'')
  }
  if(lab){
    $('direction').onclick=()=>{state.direction=forward?'B>A':'A>B';render()}
    $('renew').disabled=state.sending
    $('renew').onclick=async()=>{
      if(state.sending || openingX)return
      if(record?.packets.length && !confirm('Encerrar a sessão X atual e iniciar outra?'))return
      if(state.session)closeSession(state.session)
      state.session=null
      $('session').textContent='Sessão X'
      try{await getX();$('session').textContent='Sessão X · '+state.session.id.slice(0,8);render()}
      catch(err){render();$('notice').textContent=err.message}
    }
  }
  $('draft').onkeydown=e=>{if(e.key==='Enter')$('send').click()}
  $('send').disabled=state.sending
  $('send').onclick=async e=>{
    if(state.sending)return
    const text=state.draft
    state.sending=true
    e.target.disabled=true
    try{
      if(!globalThis.crypto?.subtle)throw Error('Web Crypto indisponível. Abra em http://127.0.0.1:8000/src/index.html.')
      await getX()
      const {received}=await sendMessage(state.session,direction,text)
      if(observe(state.session,forward?'B':'A').messages.at(-1).text!==received)throw Error('Recebimento divergente')
      $('session').textContent='Sessão X · '+state.session.id.slice(0,8)
      state.sending=false
      render()
    }catch(err){state.sending=false;render();$('notice').textContent=err.message}
  }
}
const chapters=['Comunicação','Logaritmo discreto','Parâmetros','Pré-computação','Autenticação']
const titles=['O segredo compartilhado','Encontrar o expoente','O tamanho do subgrupo','Uma tabela, cinco alvos','Quem está do outro lado?']
const intros=['Como Alice e Bob chegam ao mesmo número por um canal público?',
  'Quanto trabalho custa resolver 5ˣ ≡ 17 (mod 23)?','Como a base e a escolha dos expoentes mudam a busca?',
  'Quanto trabalho pode ser aproveitado quando a base e o grupo se repetem?',
  'Que cálculo provou o nome do interlocutor?']
let openingX
async function getX(){
  if(state.session)return state.session
  if(!globalThis.crypto?.subtle)throw Error('Mensageria indisponível. Abra em localhost com Web Crypto.')
  openingX ??=createSession(presets.X)
  try{
    state.session=await openingX
    $('session').textContent='Sessão X · '+state.session.id.slice(0,8)
    return state.session
  }finally{openingX=null}
}
function table(head,rows){
  const tbl=document.createElement('table')
  const tr=tbl.createTHead().insertRow()
  for(const h of head){const th=document.createElement('th');th.scope='col';th.textContent=h;tr.append(th)}
  const body=tbl.createTBody()
  for(const row of rows){const r=body.insertRow();for(const v of row)r.insertCell().textContent=String(v ?? '—')}
  return tbl
}
function dlp(){
  const r=logarithm()
  $('content').innerHTML=`<article class="box"><h2>Dois caminhos até x</h2><div class="grid"><div class="cell"><span class="label">Busca incremental</span><div class="formula">${r.mul} multiplicações</div><p>${r.compare} comparações, desde 5⁰.</p></div>
  <div class="cell channel"><span class="label">Baby-step giant-step</span><div class="formula">${r.P} + ${r.Q} multiplicações</div><p>Preparo com ${r.inverse} inversão. Consulta com ${r.lookups} acessos.</p></div>
  <div class="cell bob"><span class="label">Colisão</span><div class="formula">i = ${r.hit.i}, j = ${r.hit.j}</div><p>Resíduo comum ${r.hit.value}. Passo m = ${r.m}.</p></div></div>
  <div class="note formula">x = ${r.hit.i} × ${r.m} + ${r.hit.j} = ${r.x} &nbsp; · &nbsp; 5<sup>${r.x}</sup> mod 23 = ${r.value}</div>
  <details><summary>Inspecionar a tabela de potências</summary><div id="baby"></div></details></article><p class="box">Em uma troca, conhecer o expoente de Alice permitiria elevar o valor público de Bob a esse expoente e obter o segredo.</p>`
  $('baby').append(table(['j','5ʲ mod 23'],r.babies.map(v=>[v.j,v.value])))
}
function parameters(){
  const {group,elements,next}=cycles(state.own)
  const other=cycles(!state.own)
  const full=presets.X,weak=presets['X-fraco']
  $('content').innerHTML=`<article class="box"><div class="row spread"><h2>Potências em módulo 13</h2><button id="cycle">Trocar para g = ${state.own?2:3}</button></div>
  <div class="formula">g = ${group.g} &nbsp; · &nbsp; ordem = ${group.n}</div>
  <div class="wheel">${elements.map(x=>'<b>'+x+'</b>').join('<i>→</i>')} <i>↺ ${next}</i></div><p class="muted">Para g = ${other.group.g}, o ciclo tem ordem ${other.order} · ${other.elements.join(' → ')} ↺ ${other.next}</p></article>
  <article class="box"><h2>Um primo, dois grupos</h2><div id="groups"></div>
  <p class="note">Razão entre ordens = ${(Number(full.n)/Number(weak.n)).toLocaleString('pt-BR',{maximumFractionDigits:5})}. Essa razão descreve os domínios. O laboratório mede o custo de cada algoritmo separadamente.</p></article>
  <details open><summary>Política de expoentes em X</summary><p>Alice pode sortear de 1 a 255 ou de 1 a 524.368. Bob sorteia de 1 a 524.368 nas duas políticas.</p></details>`
  $('groups').append(table(['Grupo','Primo p','Base g','Ordem n'],[full,weak].map(g=>[g.id,...[g.p,g.g,g.n].map(x=>x.toLocaleString('pt-BR'))])))
  $('cycle').onclick=()=>{state.own=!state.own;parameters()}
}
function amortized(){
  const r=precompute()
  $('content').innerHTML=`<article class="box"><h2>Custos em multiplicações modulares</h2><p class="muted">Exercício D1 · cinco alvos fixos · medição local</p><div class="scroll" id="cost"></div>
  <p class="note formula">${r.cold} − ${r.shared} = (5 − 1) × ${r.P} = ${r.saved}</p></article><p class="box">A coluna Q conta as multiplicações da consulta individual. Cada preparo também requer uma inversão. A identidade vale para operações, enquanto os tempos dependem do ambiente.</p>`
  $('cost').append(table(['N','Alvo','Preparo independente','Preparo reutilizado','Q por estratégia','Total independente','Total reutilizado'],r.rows))
}
let secondOpening
async function auth(){
  $('content').innerHTML='<article class="box"><h2 id="auth-title">Duas trocas independentes em X</h2><div id="identities">Calculando os estados dos participantes…</div></article><p class="note">Uma assinatura sobre a transcrição, verificada com uma chave pública cuja identidade já foi confirmada, pode vincular os participantes à troca.</p>'
  try{
    const first=await getX()
    secondOpening ??=createSession(presets.X)
    state.second=await secondOpening
    if(state.chapter!==4)return
    const rows=[[first,'Alice','Bob'],[state.second,'Clara','Davi']].map(([s,a,b])=>{
      const left=observe(s,'A'),right=observe(s,'B')
      return [s.id.slice(0,8),a+' · '+left.secret,b+' · '+right.secret,left.secret===right.secret?'Sim':'Divergência','Nenhuma']
    })
    $('identities').replaceChildren(table(['Sessão','Iniciador e segredo','Respondente e segredo','Segredos iguais','Identidade verificada'],rows))
    $('session').textContent='Sessão X · '+first.id.slice(0,8)
  }catch(err){
    secondOpening=null
    if(state.chapter!==4)return
    const examples=[['Alice','Bob',demoExponents.D1],['Clara','Davi',{a:3n,b:7n}]]
    const rows=examples.map(([a,b,options])=>{
      const x=exchange(presets.D1,options)
      return [a+' · '+x.alice.secret,b+' · '+x.bob.secret,x.alice.secret===x.bob.secret?'Sim':'Divergência','Nenhuma']
    })
    $('auth-title').textContent='Duas trocas matemáticas em D1'
    $('identities').textContent='Alternativa matemática D1 · expoentes de demonstração. '+err.message
    $('identities').append(table(['Iniciador e segredo','Respondente e segredo','Segredos iguais','Identidade verificada'],rows))
  }
}
const views=[communication,dlp,parameters,amortized,auth]
function render(){
  $('time').textContent=[75,75,55,55,40][state.chapter]+' s'
  $('notice').textContent=''
  $('chapter').textContent='Capítulo '+(state.chapter+1)+' de 5 · '+chapters[state.chapter]
  $('title').textContent=titles[state.chapter]
  $('intro').textContent=intros[state.chapter]
  $('nav').replaceChildren(...chapters.map((label,i)=>{
    const b=document.createElement('button')
    b.innerHTML='<small>0'+(i+1)+'</small>'+label
    if(state.chapter===i)b.setAttribute('aria-current','step')
    b.onclick=()=>{state.chapter=i;state.publicView=false;render()}
    return b
  }))
  $('next').textContent=state.chapter===4?'Voltar à comunicação':'Próximo · '+chapters[state.chapter+1]+' →'
  $('next').onclick=()=>{state.chapter=(state.chapter+1)%5;state.publicView=false;render()}
  views[state.chapter]()
  renderLab()
}
const showLaboratory=laboratory(table)
function renderLab(){showLaboratory(state.mode==='Laboratório' && !state.publicView)}
$('mode').onchange=e=>{state.mode=e.target.value;render()}
render()
