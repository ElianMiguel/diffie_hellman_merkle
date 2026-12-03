// Coordenadas usam apenas os grupos de E1 (até 40 bits) e contagens limitadas.
import {presets} from './presets.js'
const ns='http://www.w3.org/2000/svg'
const palette=['#1d4ed8','#047857','#92400e','#523e76']
function svgNode(tag,attrs,content){
  const el=document.createElementNS(ns,tag)
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,v)
  if(content!=null)el.textContent=content
  return el
}
function plot(container,series,xLabel,yLabel,logY=false){
  const all=series.flatMap(s=>s.points).filter(p=>p.y!==null && (!logY || p.y>0))
  if(!all.length){container.textContent='Sem pontos medidos nesta escala.';return}
  const minX=Math.min(...all.map(p=>p.x)),maxX=Math.max(...all.map(p=>p.x))
  const yValue=y=>logY?Math.log2(y):y
  const maxY=Math.max(1,...all.map(p=>yValue(p.y)))
  const X=x=>64+586*(x-minX)/(maxX-minX||1)
  const Y=y=>170-143*yValue(y)/maxY
  const svg=svgNode('svg',{viewBox:'0 0 700 214',role:'img','aria-label':yLabel+' por '+xLabel})
  for(let tick=0;tick<=4;tick++){
    const v=maxY*tick/4,y=170-143*tick/4
    svg.append(svgNode('line',{x1:64,x2:650,y1:y,y2:y,stroke:'#d1d8da'}))
    const shown=logY?2**v:v
    svg.append(svgNode('text',{x:58,y:y+4,'text-anchor':'end'},Math.round(shown).toLocaleString('pt-BR')))
  }
  for(const value of [...new Set(all.map(p=>p.x))]){
    svg.append(svgNode('text',{x:X(value),y:188,'text-anchor':'middle'},value.toLocaleString('pt-BR',{maximumFractionDigits:1})))
  }
  svg.append(svgNode('text',{x:64,y:15},yLabel),svgNode('text',{x:355,y:210,'text-anchor':'middle'},xLabel))
  const legend=document.createElement('div');legend.className='legend'
  for(const [index,s] of series.entries()){
    const color=palette[index%palette.length]
    let coords=''
    for(const p of s.points){
      if(p.y===null || (logY && p.y<=0)){coords+='|';continue}
      coords+=X(p.x)+','+Y(p.y)+' '
    }
    for(const part of coords.split('|').filter(s=>s.trim())){
      svg.append(svgNode('polyline',{points:part,fill:'none',stroke:color,'stroke-width':s.theory?1.5:2.5,'stroke-dasharray':s.theory?'5 4':'none'}))
    }
    for(const p of s.points.filter(p=>p.y!==null && (!logY||p.y>0))){
      if(s.theory)continue
      const x=X(p.x),y=Y(p.y)
      const dot=index%2?svgNode('rect',{x:x-3,y:y-3,width:6,height:6,fill:color}):svgNode('circle',{cx:x,cy:y,r:4,fill:color})
      dot.append(svgNode('title',{},s.label+' · '+p.y));svg.append(dot)
    }
    const label=document.createElement('span');label.textContent=(s.theory?'┄ ':index%2?'■ ':'● ')+s.label
    label.style.color=color;legend.append(label)
  }
  container.append(svg,legend)
}

export function drawScientific(container,m,points){
  if(m.experimentId==='E1'){
    const groups=m.config.groups.map(id=>presets[id]).sort((a,b)=>Number(a.n-b.n))
    const series=['Uma potência','Busca incremental','BSGS (P + Q)'].map(label=>({label,points:groups.map(g=>({
      x:Math.log2(Number(g.n)),y:points.find(p=>p.label===g.id+' · '+label)?.value ?? null}))}))
    for(const [label,fn] of [['log₂ n',Math.log2],['√n',Math.sqrt],['n',n=>n]]){
      series.push({label:'Teoria · '+label,theory:true,points:groups.map(g=>({x:Math.log2(Number(g.n)),y:fn(Number(g.n))}))})
    }
    plot(container,series,'log₂ da ordem n','Multiplicações · escala logarítmica',true)
    return true
  }
  if(m.experimentId==='E4'){
    const series=['independente','reutilizado'].map(label=>({label,points:points.filter(p=>p.label.endsWith(label)).map(p=>({
      x:Number(p.label.split(' · ')[0].slice(2)),y:p.value}))}))
    plot(container,series,'Número de alvos','Multiplicações acumuladas')
    return true
  }
  return false
}
