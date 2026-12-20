import {detector} from './model.js';
import {Experiment} from './view.js';

const $ = id => document.getElementById(id);
const view = new Experiment($('apparatus'));
const ranges = [...document.querySelectorAll('.sliders input[type=range]')];
let electron = false, slits = 2, running = false, fractional = 0;
let last = performance.now(), needsDraw = true;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');

function group(id, select) {
  [...$(id).children].forEach((button,i) => {
    button.onclick = () => {
      if (button.getAttribute('aria-pressed') === 'true') return;
      pressed(id,i);
      select(i);
    };
  });
}
function pressed(id,index) {
  [...$(id).children].forEach((b,i) => b.setAttribute('aria-pressed', i===index));
}
group('modes', i => {
  document.body.classList.toggle('research', !!i);
  needsDraw=true;
});
group('particles', i => { electron=!!i; $('lambda').value=electron?450:550; configure(); });
group('slits', i => { slits=i+1; configure(); });

function configure() {
  const lambda=+$('lambda').value, d=+$('spacing').value;
  const a=+$('width').value, distance=+$('distance').value;
  const wavelength=lambda*(electron?1e-13:1e-9);
  const unit=electron?1e-8:1e-6;
  const spacing=d*unit, width=a*unit;
  const half=electron?.0005:.05;
  const measured=slits===2 && $('measure').checked;
  $('measure').disabled=$('spacing').disabled=slits===1;
  if(slits===1) $('measure').checked=false;
  const outputs = [
    electron ? (lambda/10).toFixed(1)+' pm' : lambda+' nm',
    electron ? d*10+' nm' : d+' μm',
    electron ? a*10+' nm' : a+' μm',
    distance.toFixed(1)+' m'
  ];
  ranges.forEach((input,i) => {
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
    input.previousElementSibling.value=outputs[i];
    input.setAttribute('aria-valuetext',outputs[i]);
  });
  const config={electron,slits,measured,wavelength,spacing,width,distance,half,d,a,lambda};
  view.reset(config,detector(config));
  fractional=0;
  needsDraw=true;
  $('scale').textContent=electron?'스크린 ±500 μm':'스크린 ±50 mm';
  const interference=slits===2 && !measured;
  $('concept').textContent=interference?'두 경로가 만드는 간섭무늬':measured?'경로를 구별하면 간섭이 사라져요':'한 개의 슬릿에서도 파동은 퍼져요';
  $('explain').textContent=interference?
    '점이 쌓이면 밝고 어두운 띠가 나타나요. 경로 측정을 켜고 무늬가 어떻게 달라지는지 비교해 보세요.':
    measured?'두 경로의 확률을 더하면 촘촘한 간섭무늬가 사라지고 슬릿 하나의 회절 무늬가 남아요.':
    '가운데가 가장 밝고 양옆에는 약한 띠가 나타나요. 연구 모드에서 슬릿 폭을 줄이면 중앙의 띠가 넓어집니다.';
  const fringe = wavelength*distance/spacing;
  const length = y => electron?(y*1e6).toFixed(1)+' μm':(y*1e3).toFixed(2)+' mm';
  $('math').innerHTML = 'P(y) ∝ sinc²(πay / λL)' + (interference?' · cos²(πdy / λL)':'')+
    '<br>sinc(x) = sin(x) / x · y는 스크린 중심에서의 위치<br>'+
    (interference?'간섭 간격 ≈ λL / d = '+length(fringe):'첫 회절 최소 위치 ≈ ±λL / a = ±'+length(wavelength*distance/width))+
    '<br>원거리 · 작은 각도 근사 · 파동은 설명용 그림';
}
for(const input of [...ranges,$('measure')]) input.oninput=configure;
$('waves').oninput = () => { needsDraw=true; };
$('info').onclick=()=>document.querySelector('dialog').showModal();
function setRunning(value) {
  running=value;
  last=performance.now();
  $('play').querySelector('span').textContent=running?'일시정지':'연속 발사';
  $('play').querySelector('path').setAttribute('d',running?'M4 2h4v16H4zm8 0h4v16h-4z':'M4 2v16l14-8z');
}
$('play').onclick=()=>setRunning(!running);
$('single').onclick=()=>{
  setRunning(false);
  fractional=0;
  view.add(1);
  needsDraw=true;
};
$('clear').onclick=()=>{ setRunning(false); configure(); };
$('defaults').onclick=()=>{
  electron=false;
  slits=2;
  pressed('particles',0);
  pressed('slits',1);
  for(const range of ranges) range.value=range.defaultValue;
  $('measure').checked=false;
  $('waves').checked=true;
  $('rate').value=100;
  $('position').value=80;
  configure();
};
const position = $('position');
position.oninput = () => { needsDraw = true; };
$('apparatus').onclick = event => {
  if (!document.body.classList.contains('research')) return;
  const i = Math.floor((event.offsetY-view.top)/view.height*view.hits.length);
  position.value = Math.min(view.hits.length-1, Math.max(0,i));
  needsDraw = true;
};
function probe() {
  if (!document.body.classList.contains('research')) return null;
  const i = +position.value;
  const {electron,half} = view.config;
  const bin = half*2/view.hits.length*(electron ? 1e6 : 1e3);
  const y = (view.hits.length/2-i)*bin;
  const interval = (y-bin).toFixed(3)+' ~ '+y.toFixed(3)+(electron ? ' μm' : ' mm');
  $('coordinate').textContent = interval;
  position.setAttribute('aria-valuetext',interval);
  position.style.setProperty('--progress',100*i/position.max+'%');
  const observed = view.total ? (100*view.hits[i]/view.total).toFixed(2)+'%' : '—';
  const expected = (100*view.detector.mass[i]).toFixed(2)+'%';
  $('reading').textContent = '검출 '+view.hits[i].toLocaleString('ko-KR')+'개 ('+observed+') · 이론값 '+expected;
  return i;
}
function frame(now) {
  const elapsed=now-last;
  if (elapsed>=32) {
    last=now;
    if (running && !document.querySelector('dialog').open && !document.hidden) {
      const seconds=Math.min(.2,elapsed/1000);
      fractional+=seconds*$('rate').value;
      const n=Math.floor(fractional);
      fractional-=n;
      if(n) view.add(n);
      if (!reduce.matches) view.clock+=seconds*1.65;
      needsDraw=true;
    }
    if(needsDraw || view.pulses.length) {
      view.draw(now,$('waves').checked,probe());
      $('count').textContent=view.total.toLocaleString('ko-KR');
      needsDraw=false;
    }
  }
  requestAnimationFrame(frame);
}
new ResizeObserver(()=>{ view.resize(); needsDraw=true; }).observe($('apparatus'));
document.addEventListener('visibilitychange',()=>{last=performance.now();});
configure();
view.resize();
setRunning(!reduce.matches);
requestAnimationFrame(frame);
