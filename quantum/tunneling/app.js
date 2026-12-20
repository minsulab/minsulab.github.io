import {packet} from './model.js';
import {drawPacket,drawCurve} from './view.js';

const $=id=>document.getElementById(id);
const sliders=[...document.querySelectorAll('.sliders input')];
const presets=[...$('presets').children];
const dialog=document.querySelector('dialog');
const units={energy:'eV',height:'eV',width:'nm',mass:'mₑ'};
let config, model, progress=0, playing=false, research=false;
let last=performance.now(), pending=false, dirty=true;

function percent(n) {
  if (n>0 && n<.00005) return '<0.01%';
  if (n<1 && n>.99995) return '>99.99%';
  return (n*100).toFixed(2)+'%';
}
function slider(input,label) {
  input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
  input.setAttribute('aria-valuetext',label);
}
function play(value) {
  playing=value;
  last=performance.now();
  $('play').querySelector('span').textContent=value?'일시정지':'재생';
  $('play').querySelector('path').setAttribute('d',value?'M4 2h4v16H4zm8 0h4v16h-4z':'M4 2v16l14-8z');
}
function selectPreset(index) {
  presets.forEach((b,i)=>b.setAttribute('aria-pressed',i===index));
}
function configure() {
  pending=false;
  config={};
  for(const input of sliders) {
    const value=Number(input.value);
    config[input.id]=value;
    const label=value.toFixed(input.id==='width'?2:1)+' '+units[input.id];
    input.previousElementSibling.value=label;
    slider(input,label);
  }
  model=packet(config,Math.min(801,Math.max(481,$('wave').clientWidth)));
  const {transmission,central}=model;
  $('reflected').textContent=percent(1-transmission);
  $('transmitted').textContent=percent(transmission);
  document.querySelector('.bar').style.setProperty('--t',transmission*100+'%');
  const {energy,height}=config;
  let title,explanation;
  if (!height) {
    title='장벽이 없으면 그대로 지나가요';
    explanation='자유롭게 움직이는 파동묶음은 시간이 지나며 폭이 넓어집니다. 반사되는 성분은 없습니다.';
  } else if (energy<height) {
    title='장벽보다 에너지가 낮아도 통과할 수 있어요';
    explanation='장벽 안에서 파동이 약해지지만 반대편까지 이어집니다. 장벽을 두껍게 만들면 투과 확률이 얼마나 줄어드는지 살펴보세요.';
  } else if (energy===height) {
    title='중심 에너지가 장벽 높이와 같아요';
    explanation='장벽 안에서 중심 에너지 성분의 파동함수는 위치에 따라 직선으로 변합니다. 장벽 두께에 따라 일부는 반사됩니다.';
  } else {
    title='장벽보다 에너지가 높아도 일부가 반사돼요';
    explanation='장벽의 두 경계에서 반사되는 파동이 서로 간섭합니다. 두께를 바꾸면 특정 조건에서 투과율이 다시 높아질 수 있어요.';
  }
  $('concept').textContent=title;
  $('explain').textContent=explanation;
  const formula=energy===height?'1 / (1 + mVa² / 2ħ²)':
    energy<height?'[1 + V² sinh²(κa) / (4E(V−E))]⁻¹<br>κ = √(2m(V−E)) / ħ':
    '[1 + V² sin²(qa) / (4E(E−V))]⁻¹<br>q = √(2m(E−V)) / ħ';
  $('math').innerHTML='중심 에너지 투과율 T(E) = '+percent(central.transmission)+
    ' · 파장 λ = '+(2*Math.PI/central.k).toFixed(3)+' nm<br>T(E) = '+formula;
  if (research) drawCurve($('curve'),config);
  dirty=true;
}
for (const input of sliders) {
  input.oninput=()=>{
    selectPreset(-1);
    pending=true;
  };
}
function preset(index) {
  sliders.forEach(input=>input.value=input.defaultValue);
  if(index===1) $('energy').value=3;
  if(index===2) $('height').value=0;
  selectPreset(index);
  progress=0;
  configure();
}
presets.forEach((b,i)=>b.onclick=()=>preset(i));
$('defaults').onclick=()=>{
  $('showWave').checked=$('loop').checked=true;
  $('rate').selectedIndex=2;
  preset(0);
};
$('play').onclick=()=>{
  if(progress>=1) progress=0;
  play(!playing);
};
$('restart').onclick=()=>{progress=0; play(true); dirty=true;};
$('showWave').oninput=()=>{dirty=true;};
$('seek').oninput=()=>{
  play(false);
  progress=$('seek').value/1000;
  dirty=true;
};
$('info').onclick=()=>dialog.showModal();
const modes=[...$('modes').children];
modes.forEach((b,i)=>b.onclick=()=>{
  research=i===1;
  modes.forEach((button,j)=>button.setAttribute('aria-pressed',j===i));
  document.body.classList.toggle('research',research);
});
new ResizeObserver(()=>{dirty=true;}).observe($('wave'));
new ResizeObserver(()=>{if(research) drawCurve($('curve'),config);}).observe($('curve'));

function frame(now) {
  if(pending) configure();
  const dt=now-last;
  if(dt>=32 || dirty) {
    last=now;
    if(playing && !dialog.open && !document.hidden) {
      progress+=Math.max(0,Math.min(dt,100))*parseFloat($('rate').value)/7000;
      if(progress>=1) {
        if($('loop').checked) progress%=1;
        else { progress=1; play(false); }
      }
      dirty=true;
    }
    if(dirty) {
      const time=progress*model.duration;
      drawPacket($('wave'),model,config,time,$('showWave').checked);
      $('time').textContent=time.toFixed(2);
      $('seek').value=Math.round(progress*1000);
      slider($('seek'),time.toFixed(2)+' fs');
      dirty=false;
    }
  }
  requestAnimationFrame(frame);
}
configure();
play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
requestAnimationFrame(frame);
