const dialog = document.querySelector('dialog');
document.querySelector('#about').onclick = () => dialog.showModal();
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right ||
      event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

// The CSS preview and launch links also work without WebGL or JavaScript.
const canvas = document.querySelector('canvas');
const gl = canvas.getContext('webgl2', { antialias: false });
const image = new Image();
image.onload = () => { if (gl) start(); };
image.src = 'fluid/ink.webp';

function start() {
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
  const motion = document.querySelector('#motion');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = !preference.matches, elapsed = 0, last = 0, id;
  let x = 0, y = 0, targetX = 0, targetY = 0;

  function render() {
    gl.uniform1f(clock,elapsed);
    gl.uniform2f(pointer,x,y);
    gl.drawArrays(gl.TRIANGLES,0,3);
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
    gl.viewport(0,0,size,size);
    render();
  }).observe(canvas);
  update();
}
