import {scatter} from './model.js';

const purple='#c7a4ff', cyan='#74edff', gold='#ffc27c';
function plot(canvas) {
  const w=canvas.clientWidth, h=canvas.clientHeight;
  const scale=Math.min(devicePixelRatio,2);
  if (canvas.width!==Math.round(w*scale) || canvas.height!==Math.round(h*scale)) {
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,0);
  ctx.clearRect(0,0,w,h);
  ctx.font=(w<480?'11':'13')+'px sans-serif';
  function text(label,x,y,color='#b6b9d7',align='center') {
    ctx.fillStyle=color;
    ctx.textAlign=align;
    ctx.fillText(label,x,y);
  }
  function line(x1,y1,x2,y2,color,thickness=1) {
    ctx.strokeStyle=color;
    ctx.lineWidth=thickness;
    ctx.beginPath();
    ctx.moveTo(x1,y1);
    ctx.lineTo(x2,y2);
    ctx.stroke();
  }
  return {ctx,w,h,text,line};
}

export function drawPacket(canvas, model, config, time, showWave) {
  const {ctx:c,w,h,text,line}=plot(canvas);
  const {left,right}=model;
  const {height,width,energy}=config;
  const {density,real}=model.at(time);
  const padding=w<480?13:24;
  const length=w-padding*2;
  const pos=x=>padding+length*(x-left)/(right-left);
  const a=pos(0), b=pos(width);
  const end=w-padding;
  const floor=h*.29;
  const scale=(floor-22)/Math.max(height,energy);
  const top=floor-height*scale;
  const level=floor-energy*scale;
  const axis=h*.66;
  const bottom=h-25;
  const gradient=c.createLinearGradient(0,top,0,bottom);
  gradient.addColorStop(0,'#ffb45488');
  gradient.addColorStop(1,'#ffb45414');
  if(height>0) {
    c.fillStyle=gradient;
    c.fillRect(a,top,b-a,bottom-top);
    for (const x of [a,b]) line(x,top,x,bottom,'#ffc27c88');
    line(a,top,b,top,gold,2);
  }
  c.setLineDash([5,5]);
  line(padding,level,end,level,'#73def6a6');
  c.setLineDash([]);
  text('E = '+energy.toFixed(1)+' eV',padding,level-6,cyan,'left');
  text('V = '+height.toFixed(1)+' eV',w/2,top-6,gold);
  line(padding,floor,a,floor,gold);
  line(b,floor,end,floor,gold);
  line(padding,axis,end,axis,'#9495c166');
  for (let i=0;i<=8;i++) {
    const x=padding+i*length/8;
    line(x,floor+5,x,bottom,'#838ac919');
    if(i%4===0) {
      const value=(i/8-.5)*(right-left);
      text(value.toFixed(1)+' nm',x,h-6,'#999fbe',i===0?'left':i===8?'right':'center');
    }
  }
  // Scale both traces to the same incident-packet references over time.
  const dy=Math.min(axis-floor,bottom-axis);
  function trace(data,amplitude,color,fill) {
    c.beginPath();
    for (let i=0;i<data.length;i++) {
      c.lineTo(padding+i*length/(data.length-1),axis-data[i]*amplitude);
    }
    c.strokeStyle=color;
    c.lineWidth=w<480?1.65:2.3;
    c.shadowBlur=10;
    c.shadowColor=color;
    c.stroke();
    c.shadowBlur=0;
    c.lineTo(end,axis); c.lineTo(padding,axis); c.closePath();
    c.fillStyle=fill;
    c.fill();
  }
  const fill=c.createLinearGradient(0,floor,0,axis);
  fill.addColorStop(0,'#3bddffad');
  fill.addColorStop(1,'#3bddff13');
  const peak=Math.max(1.65,...density);
  if (showWave) trace(real,dy/Math.sqrt(peak),purple,'#ab6aff4d');
  trace(density,(axis-floor-4)/peak,cyan,fill);
  // Indicate amplitude rescaling during constructive overlap.
  if (peak>1.65) text('세로축 자동 조절',end,floor-6,'#b5b7d4','right');
}

export function drawCurve(canvas,config) {
  const {ctx:c,w,h,text,line}=plot(canvas);
  const pos=e=>39+(w-55)*e/5;
  const y=t=>h-26-(h-40)*t;
  for (const n of [0,.5,1]) {
    line(pos(0),y(n),pos(5),y(n),'#ffffff22');
    text(n*100+'%',32,y(n)+4,'#aaaeca','right');
  }
  for(let i=0;i<=5;i++) text(i===5?'5 eV':i,pos(i),h-6);
  line(pos(config.height),y(0),pos(config.height),y(1),gold);
  c.beginPath();
  for(let i=0;i<=500;i++) {
    const e=i/100;
    const t=e?scatter({...config,energy:e}).transmission:config.height?0:1;
    c.lineTo(pos(e),y(t));
  }
  c.strokeStyle=purple;
  c.lineWidth=2;
  c.stroke();
  c.beginPath();
  c.arc(pos(config.energy),y(scatter(config).transmission),5,0,2*Math.PI);
  c.fillStyle=cyan;
  c.fill();
}
