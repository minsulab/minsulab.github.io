const dialog = document.querySelector('dialog');
document.querySelector('#about').onclick = () => dialog.showModal();
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

// The CSS preview and launch links also work without WebGL or JavaScript.
const canvas = document.querySelector('.planet canvas');
const gl = canvas.getContext('webgl2', { antialias: false });
const image = new Image();
let renderFluid;
image.onload = () => {
  if (gl) {
    renderFluid = createFluid();
    render();
  }
};
image.src = 'fluid/ink.webp';

function createFluid() {
  const program = gl.createProgram();
  function shader(type, source) {
    const part = gl.createShader(type);
    gl.shaderSource(part, source);
    gl.compileShader(part);
    if (!gl.getShaderParameter(part, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(part));
    gl.attachShader(program, part);
  }
  shader(gl.VERTEX_SHADER, `#version 300 es
    out vec2 position;
    void main() {
      position = vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.;
      gl_Position = vec4(position, 0., 1.);
    }`);
  shader(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    in vec2 position;
    out vec4 pixel;
    uniform sampler2D dye;
    uniform float time;
    uniform vec2 pointer;

    void main() {
      vec2 p = position;
      float z = sqrt(max(0., 1.-dot(p,p)));
      vec3 normal = vec3(p,z);
      // Refract the original Fluid ink pattern through the sphere.
      vec2 uv = p * vec2(.45,-.48) / (.95+.18*z);
      float angle = .42*(1.-z) + .1*sin(.3*time);
      uv = mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*uv;
      uv += .026*z*vec2(sin(uv.y*13.+time*.65),cos(uv.x*12.-time*.5));
      uv += .015*z*vec2(cos(uv.y*23.+time*.7),sin(uv.x*19.+time*.6));
      uv += .5 + pointer*.04*z;
      vec3 color = texture(dye, uv).rgb;
      vec3 reflected = texture(dye, vec2(uv.y,1.-uv.x)*.85+.075).rgb;
      color += reflected*(.17+.24*(1.-z));
      color *= .68+.41*z+.13*p.y;

      // Cool and warm reflections on opposite edges of the glass.
      vec3 edge = mix(vec3(.15,.81,1.),vec3(1.,.23,.63),smoothstep(-.65,.65,p.x));
      float rim = pow(1.-z, 2.5);
      color += edge*(.07+.85*rim) + .25*pow(1.-z, 8.);
      vec3 light = normalize(vec3(-.56,.72,.42)+vec3(pointer*.16,0));
      float highlight = max(dot(normal,light),0.);
      color += vec3(.68,.89,1.)*(.55*pow(highlight,65.)+.22*pow(highlight,8.));
      color += .46*pow(max(dot(normal,normalize(vec3(.51,-.81,.29))),0.),80.);
      pixel = vec4(color,1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
  gl.generateMipmap(gl.TEXTURE_2D);
  const clock = gl.getUniformLocation(program,'time');
  const pointer = gl.getUniformLocation(program,'pointer');
  return (elapsed,x,y) => {
    gl.uniform1f(clock,elapsed);
    gl.uniform2f(pointer,x,y);
    gl.drawArrays(gl.TRIANGLES,0,3);
  };
}

// Draw the luminous orbital clouds once. Only the highlights and the
// orientation change each frame, even on high-DPI displays.
function atomPreview() {
  const surface = document.getElementById('atom');
  const c = surface.getContext('2d');
  const dust = document.createElement('canvas');
  const pen = dust.getContext('2d');
  surface.width = surface.height = dust.width = dust.height = 1024;
  c.translate(512,512);
  pen.translate(512,512);
  pen.globalCompositeOperation = 'lighter';
  const tau = Math.PI*2;
  const colors = ['#9854ff','#5c9aff','#b964ff'];
  const rotations = [.21, 1.21, 2.33];
  function light(ctx,x,y,size,color) {
    const gradient = ctx.createRadialGradient(x,y,0,x,y,size);
    gradient.addColorStop(0,color);
    gradient.addColorStop(1,color.slice(0,7)+'00');
    ctx.fillStyle=gradient;
    ctx.fillRect(x-size,y-size,size*2,size*2);
  }
  const scatter = () => Math.random()+Math.random()+Math.random()-1.5;
  for(const [i,angle] of rotations.entries()) {
    pen.save();
    pen.rotate(angle);
    const color=colors[i];
    for(let k=0;k<45;k++) {
      pen.strokeStyle=color+(k<8?'38':'13');
      pen.lineWidth=1.1+Math.random()*2;
      pen.beginPath();
      pen.ellipse(0,0,410+scatter()*24,134+scatter()*42,scatter()*.11,0,tau);
      pen.stroke();
    }
    for(let k=0;k<26000;k++) {
      const t=Math.random()*tau;
      const spread = 5+Math.random()**3*82;
      const x=410*Math.cos(t)+scatter()*spread, y=134*Math.sin(t)+scatter()*spread;
      pen.fillStyle=color+(k%8?'67':'bc');
      const size=.8+Math.random()**4*3.8;
      pen.fillRect(x,y,size,size);
    }
    for(const [radius,alpha] of [[38,'18'],[16,'30'],[3,'cc']]) {
      pen.strokeStyle=color+alpha;
      pen.lineWidth=radius;
      pen.beginPath();
      pen.ellipse(0,0,410,134,0,0,tau);
      pen.stroke();
    }
    pen.restore();
  }
  for(let i=0;i<6000;i++) {
    pen.fillStyle='#cc9aff70';
    pen.fillRect(scatter()*144,scatter()*144,2,2);
  }
  light(pen,0,0,186,'#762bff77');
  light(pen,0,0,112,'#8d40ff');
  light(pen,0,0,74,'#e198ff');
  light(pen,0,0,47,'#ffffff');
  return (time,x,y) => {
    c.clearRect(-512,-512,1024,1024);
    c.save();
    c.rotate(.07*Math.sin(time*.47)+x*.08+y*.04);
    c.drawImage(dust,-512,-512);
    c.globalCompositeOperation='lighter';
    for(const [i,angle] of rotations.entries()) {
      c.save();
      c.rotate(angle);
      const t = time*(.6+i*.13)+[.25,3.6,4.7][i];
      for(let k=0;k<80;k++) {
        const angle=t-.007*k;
        c.globalAlpha=1-k/80;
        light(c,410*Math.cos(angle),134*Math.sin(angle),7,colors[i]);
      }
      c.globalAlpha=1;
      const u=410*Math.cos(t),v=134*Math.sin(t);
      light(c,u,v,62,colors[i]);
      light(c,u,v,24,'#8bfeff');
      light(c,u,v,17,'#ffffff');
      c.restore();
    }
    c.restore();
  };
}

const renderAtom = atomPreview();

const motion = document.querySelector('#motion');
const preference = matchMedia('(prefers-reduced-motion: reduce)');
let moving = !preference.matches, elapsed = 0, last = 0, id;
let x = 0, y = 0, targetX = 0, targetY = 0;

function render() {
  renderFluid?.(elapsed,x,y);
  renderAtom(elapsed,x,y);
}
function frame(now) {
  if (now-last >= 32) {
    elapsed += Math.min(now-last,64)/1000;
    last = now;
    x += (targetX-x)*.09;
    y += (targetY-y)*.09;
    render();
  }
  id = requestAnimationFrame(frame);
}
function update() {
  cancelAnimationFrame(id);
  motion.hidden = false;
  motion.querySelector('path').setAttribute('d', moving ?
    'M4 2h2.5v12H4zm5.5 0H12v12H9.5z' : 'M3 1v14l12-7z');
  motion.querySelector('span').textContent = moving ? '모션 정지' : '모션 재생';
  if (moving && !document.hidden && !dialog.open) id = requestAnimationFrame(frame);
}
motion.onclick = () => { moving = !moving; update(); };
preference.onchange = () => { moving = !preference.matches; update(); };
document.addEventListener('visibilitychange', update);
new MutationObserver(update).observe(dialog,{attributes:true,attributeFilter:['open']});
document.addEventListener('pointermove', e => {
  targetX = e.clientX/innerWidth*2-1;
  targetY = e.clientY/innerHeight*2-1;
});
new ResizeObserver(() => {
  const size = Math.min(1200, Math.round(canvas.clientWidth*devicePixelRatio));
  canvas.width = canvas.height = size;
  gl?.viewport(0,0,size,size);
  render();
}).observe(canvas);
update();
