// Empacotamento estático dos módulos locais deste laboratório.
// Gramática aceita: imports nomeados, import JSON e exports de declarações.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {resolve,dirname,extname,relative} from 'node:path'
import {fileURLToPath} from 'node:url'
import {Script} from 'node:vm'
const root=fileURLToPath(new URL('../',import.meta.url))
const read=file=>readFile(resolve(root,file),'utf8')
const escapeScript=text=>text.replace(/<\/script/gi,'<\\/script')

async function bundle(entry){
  const modules=new Map(),blocks=[]
  async function visit(path){
    if(modules.has(path))return modules.get(path)
    const variable='module'+modules.size
    modules.set(path,variable)
    let source=await readFile(path,'utf8')
    if(extname(path)==='.json'){
      blocks.push('const '+variable+' = '+JSON.stringify(JSON.parse(source))+';')
      return variable
    }
    const imports=[...source.matchAll(/^import (\{[^}\n]+\}|\w+) from ['"]([^'"]+)['"](?: with \{type:'json'\})?$/gm)]
    for(const [line,names,specifier] of imports){
      if(!specifier.startsWith('.'))throw Error('Dependência externa '+specifier)
      const dependency=await visit(resolve(dirname(path),specifier))
      source=source.replace(line,()=> 'const '+names+' = '+dependency+';')
    }
    const names=[]
    source=source.replace(/^export ((?:async )?function|const) (\w+)/gm,(_,kind,name)=>{
      names.push(name)
      return kind+' '+name
    })
    if(/^(?:import|export)\s/m.test(source))throw Error('Sintaxe de módulo imprevista em '+relative(root,path))
    blocks.push('const '+variable+' = (() => {\n'+source+'\nreturn {'+names.join(',')+'};\n})();')
    return variable
  }
  await visit(resolve(root,entry))
  const result='(() => {\n"use strict";\n'+blocks.join('\n')+'\n})();'
  new Script(result,{filename:entry})
  return result
}
export async function buildHTML(){
  const [app,worker,css,template]=await Promise.all([bundle('src/app.js'),bundle('src/worker.js'),read('src/styles.css'),read('src/index.html')])
  const samples=await Promise.all(['E1','E2','E3','E4'].map(async id=>
    '<script type="application/json" id="sample-'+id+'">'+escapeScript(await read('results/demo/'+id+'.json'))+'</script>'))
  const html=template.replace('<link rel="stylesheet" href="./styles.css">',()=>'<style>'+css+'</style>')
    .replace('<script type="module" src="./app.js"></script>',()=>samples.join('\n')+'\n<script type="text/plain" id="worker-code">'+escapeScript(worker)+'</script>\n<script>'+escapeScript(app)+'\ndocument.currentScript?.remove();</script>')
  return html
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const html=await buildHTML()
  await mkdir(resolve(root,'dist'),{recursive:true})
  await writeFile(resolve(root,'dist/DHM-Lab.html'),html)
  console.log('dist/DHM-Lab.html · '+Buffer.byteLength(html)+' bytes · aplicação, Worker e quatro amostras incorporados')
}
