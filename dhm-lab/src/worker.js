import {runExperiment} from './experiments.js'
import {presets} from './presets.js'
import {createBsgsCache,solveBsgs} from './attacks.js'
import {createSession,exchange,sendMessage,publicSnapshot,closeSession} from './dhm.js'

const cache=createBsgsCache()
self.onmessage=async({data})=>{
  const {version,jobId,type,payload}=data
  const notify=(type,payload)=>self.postMessage({version:1,jobId,type,payload})
  try{
    if(version!==1 || !Number.isSafeInteger(jobId))throw Error('Tarefa incompatível')
    notify('started',null)
    if(type==='runExperiment'){
      const {study}=payload
      const options={groups:study==='E1'?['E1-12','E1-16','E1-20']:undefined,
        count:study==='E4'?5:2,repetitions:3,onPlan:p=>notify('plan',p),onRow:(index,row)=>notify('row',{index,row})}
      const {manifest}=await runExperiment(study,options)
      notify('completed',manifest)
    }else if(type==='reference'){
      let session
      try{
        session=await createSession(presets.R)
        const {received}=await sendMessage(session,'A>B','Referência 🔐')
        notify('completed',{id:session.id,version:publicSnapshot(session).version,received})
      }catch(e){
        const fixed=!globalThis.crypto?.getRandomValues
        const math=exchange(presets.R,fixed?{a:6n,b:15n}:undefined)
        notify('completed',{mathOnly:true,fixed,equal:math.alice.secret===math.bob.secret,reason:e.message})
      }finally{if(session)closeSession(session)}
    }else if(type==='table'){
      const ready=cache.prepare(presets.D1)
      const solved=solveBsgs(ready.prepared,17n)
      if(!solved.recoveredValid)throw Error('Resultado matemático inválido')
      notify('completed',{reused:ready.reused,prep:ready.metrics?.mul ?? null,query:solved.metrics.mul,x:solved.x})
    }else throw Error('Exercício desconhecido')
  }catch(e){notify('error',e.message)}
}
