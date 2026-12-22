// Run from study root: node scripts/spring.mjs
import {spawnSync} from 'node:child_process'
const hz=44100, length=48, n=length*hz, mix=new Float32Array(n*2)
let seed=8436
const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296
const tau=2*Math.PI, sin=Math.sin, bell=x=>Math.exp(-x*x)
function layer(start,dur,pan,fn){
  const l=Math.sqrt(1-pan),r=Math.sqrt(1+pan)
  for(let i=0,k=Math.round(start*hz)*2;i<dur*hz && k<mix.length;i++,k+=2){
    let v=fn(i/hz)
    mix[k]+=l*v; mix[k+1]+=r*v
  }
}
function band(lo,hi){
  let a=0,b=0,c=0
  const L=1-Math.exp(-tau*lo/hz),H=1-Math.exp(-tau*hi/hz)
  return ()=>{a+=H*(2*rand()-1-a);b+=H*(a-b);c+=L*(b-c);return b-c}
}
const gust=t=>.85*bell((t-9)/2.8)+.52*bell((t-26)/4)+bell((t-40)/3.4)
for(let pan of [-.8,0,.8]){
  const air=band(62,290),leaf=band(900,3900),reed=band(320,1250)
  layer(0,length,pan,t=> {
    const s=t+pan*.34, g=gust(s)
    return air()*(.22+.065*sin(s*.89)+g*.39)+
      reed()*(.025+g*.047)+leaf()*(.004+g*.021)*(.85+.28*sin(8*s)+.2*sin(19*s))
  })
}
for(let j=0;j<950;j++){
  const t=rand()*length,noise=band(1350,3200+rand()*5000),d=.018+.28*rand(),v=rand()*.022*(.1+gust(t))
  layer(t,d,rand()*1.9-.95,x=>noise()*v*sin(Math.PI*x/d)**2)
}
// A two-step runnel on the left, with bubbles over a soft veil of turbulent water.
function bubble(t,pan,f,d,v){
  layer(t,d*6,pan,x=>v*(1-Math.exp(-x*2300))*Math.exp(-x/d)*sin(tau*f*x*(1+.055*x/d)))
}
for (let p of [-.8,-.28,.26]){
  const wash=band(310,2300)
  layer(0,length,p,t=>wash()*(.046-.022*p)*(.84+.1*sin(6*t+p)+.08*sin(13*t)+.14*sin(t*1.65)))
}
for(let j=0;j<38000;j++){
  const t=rand()*length, f=360*7**rand(),d=.006+5/f
  const flow=.6+.18*sin(4*t)+.13*sin(11.1*t)+.65*bell((t-15)/1.3)+.55*bell((t-34)/1.5)
  bubble(t,rand()*.85-.85,f,d,rand()**2*.018*flow)
}
function splash(t,p,size){
  const noise=band(480,4300)
  layer(t,.6,p,x=>noise()*.25*size*(1-Math.exp(-x*600))*Math.exp(-14*x))
  bubble(t+.012,p,280/size,.025,.14*size)
  bubble(t+.042,p,465/size,.013,.052*size)
  for(let j=0;j<100;j++)bubble(t+.45*rand()**3,p+.25*(rand()-.5),440+rand()*1950,.011,rand()*.026*size)
}
splash(5.8,-.24,.76)
splash(29.4,.31,.53)
splash(29.89,.26,1.14)
let peak=0
for(let k=0;k<mix.length;k++){
  mix[k]*=Math.min(1,k/(hz*3),(mix.length-k)/(hz*5))
  peak=Math.max(peak,Math.abs(mix[k]))
}
for(let i=0;i<mix.length;i++)mix[i]*=.68/peak
let result=spawnSync('ffmpeg',['-loglevel','error','-y','-f','f32le','-ar',String(hz),'-ac','2','-i','pipe:0','-b:a','192k','references/spring.mp3'],{input:Buffer.from(mix.buffer)})
if(result.status!==0) throw Error(result.stderr)
