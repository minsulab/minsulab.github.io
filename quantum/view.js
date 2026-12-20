// The apparatus is schematic. The detector and histogram share an exact
// coordinate system independent of canvas size and device orientation.
const violet = '#ba96ff', cyan = '#6aeaff';
const limit = 30000;
const tau = Math.PI*2;
export class Experiment {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.points = document.createElement('canvas');
    this.points.width = 176;
    this.points.height = 1200;
    this.pen = this.points.getContext('2d');
    this.history = new Float64Array(limit*2);
    this.pen.fillStyle = '#a9faff';
    this.clock = 0;
    this.pulses = [];
  }
  reset(config, detector) {
    this.config = config;
    this.detector = detector;
    this.total = 0;
    this.density = new Uint16Array(44*600);
    this.hits = new Uint32Array(detector.mass.length);
    this.pulses.length = 0;
    this.pen.clearRect(0,0,180,1200);
  }
  add(n) {
    for (let i=0; i<n; i++) {
      const y = this.detector.sample(), x = Math.random();
      const index = this.total % limit;
      this.hits[Math.floor(y*this.hits.length)]++;
      if (this.total >= limit) {
        // Rebuild only the affected pixel counts when the oldest dot expires.
        const u = this.history[2*index], v = this.history[2*index+1];
        this.dot(u,v,-1);
      }
      this.history[2*index] = x;
      this.history[2*index+1] = y;
      this.dot(this.history[2*index],this.history[2*index+1],1);
      this.total++;
      if (i<4) this.pulses.push({x,y,birth:performance.now()});
    }
  }
  dot(u,v,sign) {
    const x = Math.floor(u*44), y = Math.floor(v*600);
    const k = y*44+x;
    this.density[k] += sign;
    if (this.density[k]) this.pen.fillRect(x*4,y*2,4,2);
    else this.pen.clearRect(x*4,y*2,4,2);
  }
  resize() {
    const {width,height} = this.canvas.getBoundingClientRect();
    const ratio = Math.min(2,devicePixelRatio);
    this.canvas.width = Math.round(width*ratio);
    this.canvas.height = Math.round(height*ratio);
    this.ctx.setTransform(ratio,0,0,ratio,0,0);
    this.w = width;
    this.h = height;
  }
  draw(now,waves,selected) {
    const {ctx:c,w,h,config:cfg} = this;
    const small = w<520;
    const top = small ? 10 : 22, height = h-top-(small?30:44);
    this.top = top;
    this.height = height;
    const center = top+height/2;
    const source = w*.066, wall = w*.288, screen = w*.733;
    const sheet = w*.081, axis = w*.837, graph = w*.131;
    const gap = height*(.10+.0015*cfg.d);
    const openings = cfg.slits===1 ? [center] : [center-gap/2,center+gap/2];
    const hole = height*(.014+.002*cfg.a);
    const thickness = small?6:10;
    const period = w*(.025+.00004*(cfg.lambda-400));
    const line = (x,y,X,Y,color,width=1) => {
      c.lineWidth=width; c.strokeStyle=color;
      c.beginPath(); c.moveTo(x,y); c.lineTo(X,Y); c.stroke();
    };
    const glow = (x,y,r,color) => {
      const g = c.createRadialGradient(x,y,0,x,y,r);
      g.addColorStop(0,color); g.addColorStop(1,color.slice(0,7)+'00');
      c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r);
    };
    c.clearRect(0,0,w,h);
    c.save();
    c.beginPath(); c.rect(0,top,w,height); c.clip();
    c.setLineDash([4,6]);
    line(source,center,screen,center,'#cacdff48');
    c.setLineDash([]);
    if (waves) {
      c.save();
      c.globalCompositeOperation='lighter';
      // An incident wave and secondary wavefronts from each open slit.
      function fronts(x,y,left,right,tint,phase) {
        c.save();
        c.beginPath(); c.rect(left,top,right-left,height); c.clip();
        const max = Math.hypot(right-x,height*.7);
        const field = c.createRadialGradient(x,y,0,x,y,max);
        for (let i=phase-1; i*period<max; i++) {
          for (const [offset,alpha] of [[0,.1],[.35,.25],[.64,.55],[.76,1],[.82,.92],[.94,.14]]) {
            const distance=(i+offset)*period;
            if(distance<0 || distance>max) continue;
            const fade = 1-.78*Math.min(1,distance/max);
            const opacity = Math.round(alpha*fade*180).toString(16).padStart(2,'0');
            field.addColorStop(distance/max,tint+opacity);
          }
        }
        c.fillStyle=field; c.fillRect(left,top,right-left,height);
        c.restore();
      }
      const phase = this.clock%1;
      fronts(source,center,0,wall,'#38cfff',phase);
      for (const [i,y] of openings.entries()) {
        const measured = cfg.measured && cfg.slits===2;
        fronts(wall,y,wall,screen,measured ? (i?'#25adc9':'#b457ff') : '#8454ff',
          (phase+100-(wall-source)/period+(i && measured ? this.clock*.53:0))%1);
        glow(wall,y,height*.22,'#9253ff88');
      }
      c.globalCompositeOperation='destination-in';
      for (const mask of [c.createLinearGradient(0,top,0,top+height),c.createLinearGradient(0,0,screen,0)]) {
        mask.addColorStop(0,'transparent');
        mask.addColorStop(.16,'black');
        mask.addColorStop(.84,'black');
        mask.addColorStop(1,'transparent');
        c.fillStyle=mask;
        c.fillRect(0,top,screen,height);
      }
      c.restore();
    }
    // Source aperture and the barrier.
    glow(source,center,small?24:49,'#32d7ffbb');
    line(source-4,center,source+6,center,cyan,small?10:16);
    line(source+5,center-2,source+5,center+2,'white',small?6:10);
    line(source-6,center-12,source-6,center+12,'#6f849a',4);
    let start = top;
    const metal = c.createLinearGradient(wall-thickness/2,0,wall+thickness/2,0);
    metal.addColorStop(0,'#696b9c'); metal.addColorStop(.32,'#a5a6d9'); metal.addColorStop(1,'#474769');
    for (const y of openings) {
      line(wall,start,wall,y-hole/2,metal,thickness);
      line(wall,y-hole/2,wall,y+hole/2,'#f0dfff',2);
      glow(wall,y,small?11:21,'#e2cfffdb');
      if (cfg.measured) {
        c.strokeStyle='#ffce78'; c.lineWidth=2;
        c.beginPath(); c.arc(wall+thickness,y,small?6:10,0,tau); c.stroke();
        glow(wall+thickness,y,10,'#ffce78');
      }
      start=y+hole/2;
    }
    line(wall,start,wall,top+height,metal,thickness);

    // Both series use the same probability scale, even for one detection.
    const {mass} = this.detector;
    const step = height/mass.length;
    const max = Math.max(Math.max(...mass), Math.max(...this.hits)/(this.total||1));
    c.fillStyle='#071626'; c.fillRect(screen,top,sheet,height);
    if (this.total <= 600) {
      c.fillStyle='#a9faff';
      const radius=Math.max(1,2.2-this.total/200);
      for(let i=0;i<this.total;i++) {
        c.beginPath();
        c.arc(screen+this.history[2*i]*sheet,top+this.history[2*i+1]*height,radius,0,tau);
        c.fill();
      }
    } else c.drawImage(this.points,screen,top,sheet,height);
    line(screen,top,screen,top+height,'#7ae7ff',2);
    line(screen+sheet,top,screen+sheet,top+height,'#66daff45');
    this.pulses=this.pulses.filter(p=>now-p.birth<400);
    for (const p of this.pulses) {
      const x=screen+p.x*sheet,y=top+p.y*height;
      c.globalAlpha = 1-(now-p.birth)/400;
      glow(x,y,small?5:9,'#61ecff');
      c.fillStyle='white'; c.fillRect(x-1.3,y-1.3,2.6,2.6);
    }
    c.globalAlpha=1;
    for(let i=0;i<=4;i++) line(axis+i*graph/4,top,axis+i*graph/4,top+height,'#dddfff18');
    c.fillStyle='#68e8ffac';
    c.beginPath();
    for(let i=0; i<mass.length; i++) {
      c.fillRect(axis,top+i*step,graph*this.hits[i]/((this.total||1)*max),step);
      c.lineTo(axis+graph*mass[i]/max,top+(i+.5)*step);
    }
    c.strokeStyle=violet; c.lineWidth=small?1.5:2; c.stroke();
    if (selected !== null) {
      const y=top+(selected+.5)*step;
      line(screen-5,y,axis+graph,y,'#ffdf91',1.5);
    }
    c.restore();
    c.fillStyle='#b9bdd5'; c.font=(small?'11':'13')+'px sans-serif'; c.textAlign='center';
    const baseline = top + height + (small?20:27);
    for(const [x,label] of [[source,cfg.electron?'전자원':'광원'],[wall,cfg.measured?'경로 측정':cfg.slits===2?'이중슬릿':'단일슬릿'],[screen+sheet/2,'스크린'],[axis+graph/2,'분포']]) {
      c.fillText(label,x,baseline);
    }
    if (!small) {
      c.font='12px sans-serif'; c.fillStyle='#9da1c6';
      c.fillText('L = '+cfg.distance.toFixed(1)+' m',(wall+screen)/2,baseline);
    }
  }
}
