// Só uma tarefa ativa. Cada callback verifica o proprietário e o identificador.
export function createRunner(events){
  const element=document.getElementById('worker-code')
  const embeddedSource=element?.textContent
  element?.remove()
  let worker, blobURL, active, serial=0
  function revoke(){if(blobURL)URL.revokeObjectURL(blobURL);blobURL=null}
  function dispose(){worker?.terminate();worker=null;revoke()}
  function finish(status,reason){
    const job=active
    if(!job)return
    clearTimeout(job.timer)
    active=null
    if(status!=='completed'){
      dispose()
      if(job.plan){
        job.plan.runStatus=status
        for(const row of job.plan.rows)if(row.reason==='Aguardando execução')row.reason=reason
      }
    }
    events.end(job,status,reason)
  }
  function receive(data,owner){
    if(owner!==worker || !active || active.id!==data.jobId || data.version!==1)return
    const {type,payload}=data
    if(type==='started'){revoke();events.progress('Tarefa iniciada')}
    else if(type==='plan'){active.plan=payload;events.progress('Aquecimento · '+payload.rows.length+' fases previstas')}
    else if(type==='row'){
      active.plan.rows[payload.index]=payload.row
      events.progress((payload.index+1)+' / '+active.plan.rows.length+' fases registradas')
    }else if(type==='completed'){active.result=payload;finish('completed')}
    else if(type==='error'){finish('error',payload)}
  }
  return {
    get busy(){return !!active},
    start(type,payload={}){
      if(active)return
      active={id:++serial,type,payload}
      const deadline=type==='runExperiment'?120000:10000
      active.timer=setTimeout(()=>finish('limit','Prazo máximo atingido'),deadline)
      try{
        if(!worker){
          if(typeof Worker!=='function')throw Error('Worker indisponível')
          if(embeddedSource)blobURL=URL.createObjectURL(new Blob([embeddedSource],{type:'text/javascript'}))
          worker=embeddedSource?new Worker(blobURL):new Worker('./worker.js',{type:'module'})
          const owner=worker
          worker.onmessage=({data})=>receive(data,owner)
          worker.onerror=()=>{if(owner===worker)finish('error','Worker indisponível. As amostras locais continuam disponíveis.')}
        }
        worker.postMessage({version:1,jobId:active.id,type,payload})
      }catch(e){finish('error','Falha ao iniciar o Worker. As amostras reduzidas permanecem disponíveis. '+e.message)}
    },
    cancel(){finish('cancelled','Interrompido pelo usuário')}
  }
}
