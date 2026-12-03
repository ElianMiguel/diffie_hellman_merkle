import {exportJSON,exportCSV,importJSON,importCSV} from './results.js'
import {createRunner} from './worker-client.js'
import {drawScientific} from './charts.js'

const $=id=>document.getElementById(id)
const labels={E1:'G1 · Crescimento',E2:'G2 · Ordem do subgrupo',E3:'G3 · Expoentes restritos',E4:'G4 · Pré-computação'}
const phases={one_power:'Uma potência',four_powers:'Quatro potências DHM',search:'Busca incremental',prepare:'Preparo BSGS',query:'Consulta BSGS',additional_power:'Potência adicional'}
const statuses={completed:'Concluído',solved:'Resolvido',not_run:'Ausente',invalid:'Inválido',limit:'Limite',cancelled:'Interrompido',partial:'Parcial',error:'Erro'}
const fmt=x=>x==null?'—':x.toLocaleString('pt-BR',{maximumFractionDigits:3})
function median(values){
  if(!values.length)return null
  const a=[...values].sort((x,y)=>x-y)
  const mid=Math.floor(a.length/2)
  return a.length%2?a[mid]:(a[mid]+a[mid-1])/2
}
function sum(rows){
  if(!rows.length || rows.some(r=>!['completed','solved'].includes(r.status)))return null
  const total=rows.reduce((s,r)=>s+BigInt(r.metrics.mul),0n)
  if(total>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Contagem além da escala do gráfico. Consulte o valor integral na tabela bruta.')
  return Number(total)
}
// Agrupa primeiro por instância para não contar três repetições como três casos.
export function graphData(m){
  const measure=r=>['solved','completed'].includes(r.status)
  const points=[]
  if(m.experimentId==='E4'){
    for(const n of [1,5,10,20,30].filter(n=>n<=m.config.count)){
      for(const strategy of ['independent','reused']){
        const rows=m.rows.filter(r=>r.repetition===1 && r.strategy===strategy && Number(r.caseId.split('/').at(-1))<=n)
        points.push({label:'N='+n+' · '+(strategy==='reused'?'reutilizado':'independente'),value:sum(rows)})
      }
    }
  }else{
    for(const id of m.config.groups){
      const subset=m.rows.filter(r=>r.groupId===id)
      for(const policy of [...new Set(subset.map(r=>r.policy))]){
        const rows=subset.filter(r=>r.policy===policy && r.repetition===1)
        const prefix=m.experimentId==='E3'?(policy==='restricted'?'Alice 1–255':'Alice 1–524.368'):id
        for(const phase of (m.experimentId==='E1'?['one_power','four_powers','search','bsgs']:m.experimentId==='E2'?['search','bsgs']:['search'])){
          const values=[]
          for(const caseId of new Set(rows.map(r=>r.caseId))){
            const used=rows.filter(r=>r.caseId===caseId && (phase==='bsgs'?['prepare','query'].includes(r.phase):r.phase===phase))
            if(used.length && used.every(measure))values.push(sum(used))
          }
          points.push({label:prefix+' · '+(phase==='bsgs'?'BSGS (P + Q)':phases[phase]),value:median(values)})
        }
      }
    }
  }
  return points
}

function download(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a')
  a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),3000)
}
export function laboratory(table){
  let study='E1',message='',progress='',frame,visible=false
  const runs=new Map(),selected=new Map(),loading=new Set(),samples=new Map()
  for(const id of Object.keys(labels)){
    const node=$('sample-'+id)
    if(node){samples.set(id,node.textContent);node.remove()}
  }
  function save(m,origin){
    if(!runs.has(m.experimentId))runs.set(m.experimentId,[])
    runs.get(m.experimentId).push({m,origin})
    selected.set(m.experimentId,runs.get(m.experimentId).length-1)
  }
  const runner=createRunner({
    progress(text){
      progress=text
      if(!frame)frame=requestAnimationFrame(()=>{frame=null;if($('progress'))$('progress').textContent=progress})
    },
    end(job,status,reason){
      progress=''
      if(job.type==='runExperiment' && (job.result || job.plan)){
        save(job.result ?? job.plan,status==='completed'?'Execução local':'Até o último progresso recebido')
      }
      if(status!=='completed')message=reason
      else if(job.type==='reference' && job.result.mathOnly){
        message='R · troca matemática com expoentes '+(job.result.fixed?'fixos':'sorteados')+
          ' · igualdade dos segredos: '+(job.result.equal?'confirmada':'divergente')+
          '. Mensageria indisponível. '+job.result.reason
      }else if(job.type==='reference')message='R · ffdhe2048 · sessão '+job.result.id.slice(0,8)+' · v'+job.result.version+' · Bob recebeu “'+job.result.received+'”.'
      else if(job.type==='table')message='Tabela D1 '+(job.result.reused?'reutilizada':'preparada com '+job.result.prep+' multiplicações')+' · consulta com '+job.result.query+' multiplicação · x = '+job.result.x+'.'
      else message='Execução concluída.'
      if(visible)draw()
    }
  })
  async function loadSample(id){
    if(loading.has(id) || runs.has(id))return
    loading.add(id)
    try{
      let raw=samples.get(id)
      if(!raw){
        const response=await fetch('../results/demo/'+id+'.json')
        if(!response.ok)throw Error('Amostra local '+id+' indisponível')
        raw=await response.text()
      }
      const {manifest}=importJSON(raw)
      if(!runs.has(id))save(manifest,'Integração reduzida · Node local')
    }catch(e){message=e.message}
    finally{if(visible && study===id)draw()}
  }
  function run(type){
    message='';progress='Iniciando…';runner.start(type,{study});draw()
  }
  function draw(){
    const root=$('lab')
    if(!visible){root.replaceChildren();return}
    root.innerHTML=`<article class="box"><div class="row spread"><h2>Laboratório de resultados</h2><label>Estudo <select id="study"></select></label></div>
    <div class="row action"><button id="run">Medir amostra reduzida</button><button id="cancel">Interromper</button><button id="ref">Testar ffdhe2048</button><button id="cache">Consultar tabela D1</button></div>
    <p id="progress" role="status"></p><p id="lab-message" role="status"></p>
    <div id="data"></div>
    <div class="row action"><label>Importar resultados <input type="file" id="import" accept=".json,.csv"></label></div></article>`
    for(const [id,title] of Object.entries(labels))$('study').add(new Option(title,id))
    $('study').value=study
    $('study').onchange=e=>{study=e.target.value;message='';draw()}
    for(const [id,type] of [['run','runExperiment'],['ref','reference'],['cache','table']]){
      $(id).disabled=runner.busy;$(id).onclick=()=>run(type)
    }
    $('cancel').disabled=!runner.busy;$('cancel').onclick=()=>runner.cancel()
    $('lab-message').textContent=message;$('progress').textContent=progress
    $('import').onchange=async e=>{
      const file=e.target.files[0];if(!file)return
      try{
        if(file.size>10*1024*1024)throw Error('Arquivo maior que 10 MiB')
        const text=await file.text()
        const {manifest,origin}=file.name.toLowerCase().endsWith('.csv')?importCSV(text):importJSON(text)
        save(manifest,origin);study=manifest.experimentId;message='Arquivo importado.'
      }catch(err){message='Importação rejeitada. '+err.message}
      if(visible)draw()
    }
    const entries=runs.get(study)
    if(!entries){loadSample(study);return}
    const {m,origin}=entries[selected.get(study)]
    $('data').innerHTML=`<div class="row action"><label>Medição <select id="run-id"></select></label><button id="json">Exportar JSON</button><button id="csv">Exportar CSV</button></div><p class="muted" id="meta"></p>
    <figure><figcaption id="caption"></figcaption><div id="bars"></div></figure>
    <details><summary>Valores, referência teórica e dados brutos</summary><div id="values"></div><p id="theory"></p><div class="scroll" id="raw"></div></details>`
    entries.forEach(({m,origin},i)=>$('run-id').add(new Option(origin+' · '+m.runId.slice(0,8),String(i))))
    $('run-id').value=String(selected.get(study))
    $('run-id').onchange=e=>{selected.set(study,Number(e.target.value));draw()}
    for(const ext of ['json','csv'])$(ext).onclick=()=>{
      try{download(m.experimentId+'-'+m.runId+'.'+ext,ext==='json'?exportJSON(m):exportCSV(m),ext==='json'?'application/json':'text/csv;charset=utf-8')}
      catch(e){$('lab-message').textContent=e.message}
    }
    $('meta').textContent=[origin,'DHM Lab '+m.appVersion,m.environment.runtime,m.createdAt,statuses[m.runStatus],m.rows.length+' linhas',m.config.repetitions+' repetição(ões)'].join(' · ')
    let points=[]
    try{points=graphData(m)}catch(e){$('lab-message').textContent=e.message}
    $('caption').textContent=labels[study]+' · '+(study==='E4'?'custo acumulado':'mediana das instâncias concluídas, repetição 1')+' em multiplicações · '+(study==='E1'?'escala logarítmica':'escala linear')
    const max=Math.max(1,...points.map(p=>p.value ?? 0))
    if(!drawScientific($('bars'),m,points))for(const p of points){
      const line=document.createElement('div');line.className='barrow'
      const name=document.createElement('span');name.textContent=p.label
      const axis=document.createElement('span');axis.className='axis'
      const bar=document.createElement('b');bar.style.width=(100*(p.value??0)/max)+'%';axis.append(bar)
      const num=document.createElement('span');num.textContent=p.value==null?'ausente':fmt(p.value)
      line.append(name,axis,num);$('bars').append(line)
    }
    $('values').append(table(['Série','Multiplicações'],points.map(p=>[p.label,fmt(p.value)])))
    const theory={E1:'Referências teóricas de crescimento em operações de grupo: exponenciação O(log n), busca O(n), BSGS O(√n).',
      E2:'Referência teórica: o pior caso da busca cresce com a ordem n; o tamanho da tabela BSGS é ⌈√n⌉.',
      E3:'Referência teórica: a busca incremental até x requer x multiplicações. Em ambas as políticas Bob usa o domínio completo.',
      E4:'Referência teórica: NP + ΣQᵢ e P + ΣQᵢ. A diferença prevista em multiplicações é (N−1)P.'}
    $('theory').textContent=theory[study]
    if(study==='E4'){
      const averages=points.map(p=>[p.label,p.value===null?'—':fmt(p.value/Number(p.label.split(' · ')[0].slice(2)))])
      $('values').append(table(['Prefixo e estratégia','Média por alvo (multiplicações)'],averages))
    }
    if(study==='E3'){
      const samples=m.rows.filter(r=>r.repetition===1).map(r=>[r.caseId,r.policy==='restricted'?'1–255':'Completo',fmt(r.metrics?.mul)])
      $('values').append(table(['Instância','Domínio de Alice','Multiplicações por alvo'],samples))
    }
    let page=0
    const raw=$('raw'), pageSize=40
    function showPage(){
      const start=page*pageSize
      const subset=m.rows.slice(start,start+pageSize)
      raw.replaceChildren(table(['Instância','Estratégia','Fase','Repetição','Estado','mul','ms','Motivo'],subset.map(r=>[r.caseId,
        ({individual:'Individual',reused:'Reutilizada',independent:'Independente'})[r.strategy],phases[r.phase],
        r.repetition,statuses[r.status],fmt(r.metrics?.mul),fmt(r.metrics?.elapsedMs),r.reason])))
      if(m.rows.length<=pageSize)return
      const controls=document.createElement('div');controls.className='row'
      const prev=document.createElement('button'),next=document.createElement('button'),label=document.createElement('span')
      prev.textContent='Anteriores';next.textContent='Seguintes'
      label.textContent=(start+1)+'–'+(start+subset.length)+' de '+m.rows.length+' linhas'
      prev.disabled=page===0;next.disabled=start+pageSize>=m.rows.length
      prev.onclick=()=>{page--;showPage()};next.onclick=()=>{page++;showPage()}
      controls.append(prev,label,next);raw.append(controls)
    }
    showPage()
  }
  return function show(on){visible=on;draw()}
}
