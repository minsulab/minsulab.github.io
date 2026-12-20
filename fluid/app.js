import { Flow } from './flow.js';
import { createInk } from './ink.js';

const $ = id => document.getElementById(id);
const canvas = $('water');
const image = new Image();
image.src = 'ink.webp';
const compact = matchMedia('(pointer:coarse)').matches;
const ratio = Math.max(innerWidth/innerHeight, innerHeight/innerWidth);
const cells = compact ? 148 : 192;
const flow = new Flow(cells, Math.max(48, Math.round(cells/ratio)));
const resolution = Math.min(compact ? 1350 : 2048, Math.round(Math.max(innerWidth,innerHeight)*devicePixelRatio));
let portrait, renderer, time = 0, previous = 0, idle = true;
let paused = matchMedia('(prefers-reduced-motion: reduce)').matches;
let selected = 0, hue = 0, timer;
const points = new Map(), pending = new Map();
const colors = [
  ['무지개','conic-gradient(#ff566d,#ffcc53,#68ff8d,#35eeff,#5680ff,#c063ff,#ff566d)'],
  ['민트','#3cecd6'], ['파랑','#438aff'], ['보라','#a46bff'],
  ['분홍','#ff549a'], ['주황','#ff974c']
];

function resize() {
  portrait = innerHeight > innerWidth;
  const scale = resolution/Math.max(innerWidth,innerHeight);
  canvas.width = Math.round(innerWidth*scale);
  canvas.height = Math.round(innerHeight*scale);
  points.clear();
  pending.clear();
  renderer?.display(portrait);
}
function announce(text) {
  clearTimeout(timer);
  $('notice').textContent = text;
  timer = setTimeout(() => $('notice').textContent = '', 1700);
}
function icon(id, second, name) {
  const button = $(id);
  button.children[0].toggleAttribute('hidden', second);
  button.children[1].toggleAttribute('hidden', !second);
  button.title = name;
  button.setAttribute('aria-label', name);
}
function setPaused(value) {
  paused = value;
  icon('play', value, value ? '재생' : '일시정지');
  $('hint').style.opacity = value || !idle ? 0 : 1;
}
function reset(blank) {
  idle = !blank;
  time = 0;
  points.clear();
  pending.clear();
  for (const field of [flow.u, flow.v, flow.pressure, flow.offset]) field.fill(0);
  if (blank) renderer.clear();
  else renderer.step(true, [], 1);
  renderer.display(portrait);
  setPaused(paused);
}

for (const [index, [name, color]] of colors.entries()) {
  const button = document.createElement('button');
  button.title = name;
  button.setAttribute('aria-label', name);
  button.setAttribute('aria-pressed', index === selected);
  button.style.setProperty('--ink', color);
  button.onclick = () => {
    $('palette').children[selected].setAttribute('aria-pressed', false);
    selected = index;
    button.setAttribute('aria-pressed', true);
  };
  $('palette').append(button);
}
function pigment() {
  if (selected) return colors[selected][1].slice(1).match(/../g).map(c => parseInt(c,16)/255);
  return [0,2,4].map(n => .08 + .92*Math.min(1,Math.max(0,Math.abs((hue+n)%6-3)-1)));
}

function settings(open) {
  $('settings').setAttribute('aria-expanded', open);
  $('panel').hidden = !open;
}
$('settings').onclick = () => settings($('panel').hidden);
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#panel, #settings')) settings(false);
});
const inputs = document.querySelectorAll('input');
function updateLabel(input) {
  let value = input.value;
  if (input.id === 'speed') value += '×';
  if (input.id === 'life') value = value === '31' ? '무제한' : value+'초';
  input.previousElementSibling.value = value;
  input.setAttribute('aria-valuetext',value);
}
for (const input of inputs) {
  input.oninput = () => updateLabel(input);
  updateLabel(input);
}
$('defaults').onclick = () => {
  for (const input of inputs) {
    input.value = input.defaultValue;
    updateLabel(input);
  }
};
$('play').onclick = () => setPaused(!paused);
$('restart').onclick = () => reset(false);
$('clear').onclick = () => reset(true);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') settings(false);
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    if (!e.repeat) setPaused(!paused);
  }
});
$('expand').hidden = !document.fullscreenEnabled;
$('expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch { announce('전체 화면을 사용할 수 없습니다'); }
};
document.onfullscreenchange = () => {
  const full = !!document.fullscreenElement;
  icon('expand',full,full ? '전체 화면 종료' : '전체 화면');
};
$('save').onclick = () => {
  renderer.display(portrait);
  canvas.toBlob(blob => {
    if (!blob) return announce('이미지를 저장할 수 없습니다');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Fluid-'+Date.now()+'.png';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),60000);
  });
};

function track(e) {
  const u = e.clientX/innerWidth, v = e.clientY/innerHeight;
  const x = (portrait ? 1-v : u)*flow.w, y = (portrait ? u : v)*flow.h;
  const last = points.get(e.pointerId) || {x,y};
  const dx = x-last.x, dy = y-last.y;
  hue = (hue + Math.hypot(dx,dy)*.034)%6;
  const prior = pending.get(e.pointerId);
  pending.set(e.pointerId, {
    x,y,dx:dx+(prior?.dx || 0),dy:dy+(prior?.dy || 0),
    radius: flow.h*(.013+Number($('radius').value)*.00105),color:pigment()
  });
  points.set(e.pointerId,{x,y});
}
canvas.onpointerdown = e => {
  if (e.button !== 0 || !renderer || points.size >= 8) return;
  canvas.setPointerCapture(e.pointerId);
  idle = false;
  setPaused(false);
  hue = (hue+1.35)%6;
  track(e);
};
canvas.onpointermove = e => { if (points.has(e.pointerId)) track(e); };
canvas.onlostpointercapture = e => points.delete(e.pointerId);
canvas.oncontextmenu = e => e.preventDefault();

function frame(now) {
  const dt = Math.min(.04,(now-previous)*.001*$('speed').value);
  previous = now;
  if (!paused && !document.hidden && dt > 0) {
    time += dt;
    const strokes = Array.from(pending.values()).slice(0,8);
    pending.clear();
    for (const stroke of strokes) flow.push(stroke);
    flow.step(dt,time,idle,$('viscosity').value/100,$('swirl').value*.16);
    const life = Number($('life').value);
    renderer.step(idle,strokes,idle || life === 31 ? 1 : Math.exp(-3*dt/life));
    renderer.display(portrait);
  }
  requestAnimationFrame(frame);
}

resize();
window.addEventListener('resize',resize);
canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', start);
function start() {
  renderer = createInk(canvas,image,flow,resolution,Math.round(resolution/ratio));
  reset(false);
}
try {
  await image.decode();
  start();
  requestAnimationFrame(frame);
} catch (error) {
  $('notice').textContent = '시작하지 못했습니다. 새로고침해 주세요.';
  console.error(error);
}
