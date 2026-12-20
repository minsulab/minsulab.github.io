// Two dye buffers exchange roles after each advection pass. The initial
// pattern stays available as a separate texture for a lossless restart.
export function createInk(canvas, image, flow, width, height) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false });
  if (!gl) return softwareInk(canvas, image, flow);

  const vertex = `#version 300 es
    out vec2 uv;
    void main() {
      uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
      gl_Position = vec4(2.*uv-1., 0., 1.);
    }`;
  const program = gl.createProgram();
  function compile(type, code) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  compile(gl.VERTEX_SHADER, vertex);
  compile(gl.FRAGMENT_SHADER, `#version 300 es
    precision highp float;
    precision highp sampler2D;
    in vec2 uv;
    out vec4 pixel;
    uniform sampler2D source, field;
    uniform vec2 grid;
    uniform int mode, count;
    uniform vec4 segment[8], ink[8];
    uniform float fade, clock;

    vec2 displacement() {
      vec2 p = uv*grid-.5;
      ivec2 a = ivec2(clamp(floor(p), vec2(0), grid-2.));
      vec2 f = fract(p);
      return mix(mix(texelFetch(field,a,0).rg,texelFetch(field,a+ivec2(1,0),0).rg,f.x),
                 mix(texelFetch(field,a+ivec2(0,1),0).rg,texelFetch(field,a+ivec2(1),0).rg,f.x), f.y);
    }

    void main(){
      if (mode > 0) {
        pixel = texture(source, mode==1 ? vec2(uv.x,1.-uv.y) : uv.yx);
        return;
      }
      vec2 pos = uv - displacement();
      vec3 base = vec3(4.,6.,11.)/255.;
      vec3 color = texture(source, pos).rgb;
      if (fade < 1.) {
        // Stochastic rounding avoids a permanent residue in 8-bit buffers.
        float noise = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))+clock));
        color = base+(color-base)*fade+(noise-.5)/255.;
      }
      for(int i=0; i<count; ++i){
        vec2 p = uv*grid-segment[i].xy;
        vec2 d = segment[i].zw;
        float t = clamp(-dot(p,d)/(dot(d,d)+.001),0.,1.);
        vec2 r = (p+t*d)/ink[i].w;
        float weight = exp(-2.*dot(r,r));
        vec3 dye = ink[i].rgb;
        color = mix(color, dye, weight*.8) + (dye*.19+.12)*weight*weight;
      }
      pixel = vec4(color, 1.);
    }`);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const loc = {};
  for (const key of ['grid','field','source','mode','count','segment','ink','fade','clock']) {
    loc[key] = gl.getUniformLocation(program, key);
  }
  gl.uniform2f(loc.grid, flow.w, flow.h);
  gl.uniform1i(loc.field, 1);

  function texture(filter) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }
  const seed = texture(gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  function buffer() {
    const tex = texture(gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width,height,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    return {tex, target};
  }
  let src = buffer(), dst = buffer();
  gl.activeTexture(gl.TEXTURE1);
  texture(gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, flow.w, flow.h, 0, gl.RG, gl.FLOAT, null);
  gl.activeTexture(gl.TEXTURE0);
  gl.disable(gl.DITHER);
  function draw(target, tex, mode, w, h) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0,0,w,h);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc.mode, mode);
    gl.drawArrays(gl.TRIANGLES,0,3);
  }
  return {
    clear() {
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.target);
      gl.clearColor(4/255,6/255,11/255,1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    },
    step(idle, strokes, fade) {
      gl.activeTexture(gl.TEXTURE1);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0,0,flow.w,flow.h,gl.RG,gl.FLOAT,flow.offset);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(loc.fade, fade);
      gl.uniform1f(loc.clock, Math.random());
      gl.uniform1i(loc.count, strokes.length);
      if (strokes.length) {
        gl.uniform4fv(loc.segment, strokes.flatMap(s => [s.x,s.y,s.dx,s.dy]));
        gl.uniform4fv(loc.ink, strokes.flatMap(s => [...s.color,s.radius]));
      }
      draw(dst.target, idle ? seed : src.tex, 0, width,height);
      [src,dst] = [dst,src];
    },
    display(portrait) {
      draw(null, src.tex, portrait ? 2 : 1, canvas.width,canvas.height);
    }
  };
}

// Smaller Canvas 2D transport grid for browsers with WebGL disabled.
function softwareInk(canvas, image, flow) {
  const ctx = canvas.getContext('2d');
  const plane = document.createElement('canvas');
  const w = plane.width = flow.w*4, h = plane.height = flow.h*4;
  const pen = plane.getContext('2d', {willReadFrequently:true});
  pen.drawImage(image,0,0,w,h);
  const seed = pen.getImageData(0,0,w,h);
  let src = seed, dst = pen.createImageData(w,h);
  const base = [4,6,11];
  return {
    clear() {
      pen.fillStyle = '#04060b';
      pen.fillRect(0,0,w,h);
      src = pen.getImageData(0,0,w,h);
    },
    step(idle, strokes, fade) {
      const data = (idle ? seed : src).data;
      for (let y=0; y<h; y++) {
        for (let x=0; x<w; x++) {
          const k = ((y>>2)*flow.w+(x>>2))*2;
          const a = Math.max(0,Math.min(w-1.001,x-flow.offset[k]*w));
          const b = Math.max(0,Math.min(h-1.001,y-flow.offset[k+1]*h));
          const i = 4*((b|0)*w+(a|0)), j = (y*w+x)*4;
          const u = a%1, v = b%1;
          for (let c=0; c<3; c++) {
            const t = i+c, r = t+w*4;
            const color = (data[t]*(1-u)+data[t+4]*u)*(1-v)+(data[r]*(1-u)+data[r+4]*u)*v;
            dst.data[j+c] = base[c]+(color-base[c])*fade+(fade<1 ? Math.random()-.5 : 0);
          }
          dst.data[j+3] = 255;
        }
      }
      pen.putImageData(dst,0,0);
      for (const {x,y,dx,dy,radius,color} of strokes) {
        pen.strokeStyle = 'rgb('+color.map(c=>c*255).join(',')+')';
        pen.lineWidth = 4*radius;
        pen.lineCap = 'round';
        pen.beginPath();
        pen.moveTo((x-dx)*4,(y-dy)*4);
        pen.lineTo(x*4+.01,y*4);
        pen.stroke();
      }
      const result = strokes.length ? pen.getImageData(0,0,w,h) : dst;
      dst = src === seed ? pen.createImageData(w,h) : src;
      src = result;
    },
    display(portrait) {
      const {width,height} = canvas;
      if (portrait) ctx.setTransform(0,-height/w,width/h,0,0,height);
      else ctx.setTransform(width/w,0,0,height/h,0,0);
      ctx.drawImage(plane,0,0);
    }
  };
}
