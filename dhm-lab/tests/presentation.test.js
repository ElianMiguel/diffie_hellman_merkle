import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {runInNewContext} from 'node:vm'
import {Worker as Thread} from 'node:worker_threads'
import {resolveObjectURL} from 'node:buffer'
import {buildHTML} from '../scripts/build.mjs'
import {importJSON} from '../src/results.js'
import {logarithm,precompute,cycles} from '../src/lessons.js'
import {graphData} from '../src/laboratory.js'

const html=process.env.DHM_TEST_HTML ? await readFile(process.env.DHM_TEST_HTML,'utf8') : await buildHTML()
const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)]
test('exercícios fixos e quatro manifestos reduzidos incorporados',()=>{
  assert.ok(!/<script[^>]* src=|<link[^>]*stylesheet/.test(html))
  assert.deepEqual([logarithm().x,logarithm().hit.i,logarithm().hit.j],[7n,1n,2n])
  assert.deepEqual([cycles(false).order,cycles(true).order],[12n,3n])
  const {P,cold,shared,saved}=precompute()
  assert.deepEqual([P,cold,shared,saved],[5n,30n,10n,20n])
  for(const [tag,attrs,data] of scripts.filter(s=>s[1].includes('sample-'))){
    const {manifest}=importJSON(data)
    assert.ok(attrs.includes(manifest.experimentId))
    assert.ok(graphData(manifest).every(p=>Number.isFinite(p.value)))
  }
  assert.equal(scripts.filter(s=>s[1].includes('sample-')).length,4)
})

// Adaptador de eventos e elementos para testar o controlador sem motor de layout.
class Element {
  children=[];style={};attrs={};value='';ownText=''
  constructor(id){this.id=id}
  append(...nodes){for(const n of nodes){n.parent=this;this.children.push(n)}}
  remove(){if(this.parent)this.parent.children=this.parent.children.filter(n=>n!==this)}
  replaceChildren(...nodes){this.children=[];this.ownText='';this.append(...nodes)}
  setAttribute(k,v){this.attrs[k]=v}
  set innerHTML(value){
    this.replaceChildren()
    this.ownText=value
    for(const m of value.matchAll(/\bid="([^"]+)"/g))this.append(new Element(m[1]))
  }
  set textContent(v){this.replaceChildren();this.ownText=String(v)}
  get textContent(){return this.ownText+this.children.map(x=>x.textContent).join('')}
  find(id){if(this.id===id)return this;for(const c of this.children){const hit=c.find(id);if(hit)return hit}}
  child(){const e=new Element();this.append(e);return e}
  createTHead(){return this.child()} createTBody(){return this.child()}
  insertRow(){return this.child()} insertCell(){return this.child()}
  add(e){this.append(e)}
  click(){if(!this.disabled)return this.onclick?.({target:this})}
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function until(predicate){
  const end=performance.now()+5000
  while(!predicate()){if(performance.now()>end)throw Error('Condição de interface não atingida');await sleep(10)}
}
test('HTML autônomo · controles dos cinco capítulos, X persistente e Worker em thread Node',async t=>{
  const root=new Element()
  root.innerHTML=html.slice(0,html.indexOf('<script'))
  for(const [,attrs,body] of scripts){
    const id=attrs.match(/id="([^"]+)"/)?.[1]
    if(id){const node=new Element(id);node.textContent=body;root.append(node)}
  }
  const $=id=>root.find(id)
  let anchor
  const document={getElementById:$,createElement:tag=>{
    const el=new Element()
    if(tag==='a')anchor=el
    return el
  },createElementNS:()=>new Element()}
  // O Worker executa os mesmos bytes do Blob. Apenas a porta de mensagens é adaptada.
  const threads=[]
  class WorkerAdapter{
    constructor(url){
      const blob=resolveObjectURL(url)
      this.ready=blob.text().then(code=>{
        const bridge="const {parentPort}=require('node:worker_threads');globalThis.self={postMessage:m=>parentPort.postMessage(m)};parentPort.on('message',data=>self.onmessage({data}));"
        const thread=new Thread(bridge+code,{eval:true})
        threads.push(thread)
        thread.on('message',data=>this.onmessage?.({data}))
        thread.on('error',e=>this.onerror?.(e))
        return thread
      })
    }
    postMessage(m){this.ready.then(w=>w.postMessage(m))}
    terminate(){this.ready.then(w=>w.terminate())}
  }
  t.after(async()=>{await Promise.all(threads.map(w=>w.terminate()))})
  const ctx={document,Option:Element,crypto,TextEncoder,TextDecoder,structuredClone,performance,Blob,URL,
    Worker:WorkerAdapter,setTimeout,clearTimeout,requestAnimationFrame:f=>setTimeout(f,0),navigator:{userAgent:'teste Node'}}
  runInNewContext(scripts.at(-1)[2],ctx,{filename:'DHM-Lab.html'})
  const nav=i=>$('nav').children[i].click()
  $('draft').value='Álgebra 🔐 <img id="falso">'
  $('draft').oninput({target:$('draft')})
  await $('send').click()
  const session=$('session').textContent,wire=$('cipher').textContent
  assert.match(session,/Sessão X · [a-f0-9]{8}/)
  assert.match(wire,/^[0-9a-f]+$/)
  assert.equal($('received').textContent,'Álgebra 🔐 <img id="falso">')
  assert.equal($('falso'),undefined)
  await $('public').click()
  assert.ok(!root.textContent.includes('Álgebra 🔐 <img'))
  assert.equal(JSON.parse($('record').textContent).packets.length,1)
  await $('back').click()
  nav(1);assert.match($('content').textContent,/x = 1 × 5 \+ 2 = 7/)
  nav(2);assert.match($('content').textContent,/ordem = 12/)
  $('cycle').click();assert.match($('content').textContent,/ordem = 3/)
  nav(3);assert.match($('content').textContent,/30 − 10/)
  nav(4);await until(()=>$('identities').textContent.includes('Davi'))
  nav(0)
  assert.equal($('session').textContent,session)
  $('mode').value='Laboratório';$('mode').onchange({target:$('mode')})
  assert.equal($('cipher').textContent,wire)
  $('direction').click();await $('send').click()
  assert.equal($('received').textContent,'Álgebra 🔐 <img id="falso">')
  for(const study of ['E1','E2','E3','E4']){
    $('study').value=study;$('study').onchange({target:$('study')})
    assert.match($('meta').textContent,/Node.js/)
    assert.ok($('bars').children.length)
  }
  $('json').click()
  const exported=await resolveObjectURL(anchor.href).text()
  assert.equal(importJSON(exported).manifest.experimentId,'E4')
  $('csv').click()
  const csv=await resolveObjectURL(anchor.href).text()
  await $('import').onchange({target:{files:[new File([csv],'amostra.csv')]}})
  assert.match($('meta').textContent,/arquivo importado/)
  await $('import').onchange({target:{files:[new File(['{}'],'invalido.json')]}})
  assert.match($('lab-message').textContent,/Importação rejeitada/)
  $('cache').click()
  await until(()=>$('lab-message').textContent.includes('preparada com 5'))
  $('cache').click()
  await until(()=>$('lab-message').textContent.includes('reutilizada'))
  $('run').click()
  await until(()=>$('meta').textContent.startsWith('Execução local'))
  $('ref').click()
  await until(()=>$('lab-message').textContent.includes('Bob recebeu'))
  $('mode').value='Apresentação';$('mode').onchange({target:$('mode')})
  assert.equal($('session').textContent,session)
  assert.equal($('cipher').textContent,wire)
})

test('encerramento do Worker conserva linha medida e ignora respostas antigas',async t=>{
  const {runExperiment}=await import('../src/experiments.js')
  const {exportJSON}=await import('../src/results.js')
  const {createRunner}=await import('../src/worker-client.js')
  let plan
  const {manifest}=await runExperiment('E1',{groups:['E1-12'],count:1,repetitions:1,onPlan:m=>{plan=structuredClone(m)}})
  const workers=[]
  class Port{
    constructor(){workers.push(this)}
    postMessage(m){this.jobId=m.jobId}
    terminate(){this.stopped=true}
    deliver(type,payload){this.onmessage({data:{version:1,jobId:this.jobId,type,payload}})}
  }
  const oldDocument=globalThis.document,oldWorker=globalThis.Worker
  globalThis.document={getElementById:()=>null};globalThis.Worker=Port
  t.after(()=>{globalThis.document=oldDocument;globalThis.Worker=oldWorker})
  const ends=[]
  const runner=createRunner({progress(){},end:(...args)=>ends.push(args)})
  runner.start('runExperiment',{study:'E1'})
  const first=workers[0]
  first.deliver('plan',plan)
  first.deliver('row',{index:0,row:manifest.rows[0]})
  runner.cancel()
  assert.ok(first.stopped)
  assert.equal(ends[0][1],'cancelled')
  const saved=importJSON(exportJSON(ends[0][0].plan)).manifest
  assert.deepEqual(saved.rows[0],manifest.rows[0])
  assert.ok(saved.rows.slice(1).every(r=>r.status==='not_run' && r.metrics===null))
  runner.start('table')
  first.deliver('completed',manifest)
  assert.equal(ends.length,1)
  workers[1].deliver('completed',{x:7n})
  assert.equal(ends[1][0].result.x,7n)
})

test('entrada modular, abertura das amostras locais e alternativas sem Worker ou Web Crypto',async t=>{
  const root=new Element()
  root.innerHTML=await readFile(new URL('../src/index.html',import.meta.url),'utf8')
  const $=id=>root.find(id)
  const replacements={
    document:{getElementById:$,createElement:()=>new Element(),createElementNS:()=>new Element()},
    Option:Element,Worker:undefined,requestAnimationFrame:f=>setTimeout(f,0),
    fetch:async path=>{
      assert.match(path,/^\.\.\/results\/demo\/E[1-4]\.json$/)
      const body=await readFile(new URL(path,new URL('../src/',import.meta.url)),'utf8')
      return {ok:true,text:async()=>body}
    }
  }
  const originals=new Map()
  function temporarily(key,value){
    if(!originals.has(key))originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key))
    Object.defineProperty(globalThis,key,{configurable:true,writable:true,value})
  }
  t.after(()=>{for(const [key,desc] of originals){if(desc)Object.defineProperty(globalThis,key,desc);else delete globalThis[key]}})
  for(const [key,value] of Object.entries(replacements))temporarily(key,value)
  await import('../src/app.js')
  await $('send').click()
  assert.equal($('received').textContent,'Álgebra 🔐')
  $('mode').value='Laboratório';$('mode').onchange({target:$('mode')})
  await until(()=>$('meta')?.textContent.includes('Integração reduzida'))
  $('run').click()
  assert.match($('lab-message').textContent,/Worker indisponível/)
  assert.ok($('bars').children.length>0)
  temporarily('crypto',undefined)
  await $('send').click()
  assert.match($('notice').textContent,/127\.0\.0\.1:8000/)
  $('nav').children[4].click()
  await until(()=>$('identities').textContent.includes('Alternativa matemática D1'))
  assert.match($('identities').textContent,/Nenhuma/)
})
