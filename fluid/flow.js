// Velocities are measured in grid cells per second. The grid always uses
// the long side as X, so rotating a phone doesn't discard the simulation.
export class Flow {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    const field = () => new Float32Array(w * h);
    this.u = field();
    this.v = field();
    this.nextU = field();
    this.nextV = field();
    this.pressure = field();
    this.div = field();
    this.curl = field();
    this.offset = new Float32Array(w * h * 2);
  }

  // Deposit momentum along an entire pointer segment, including fast swipes.
  push({x, y, dx, dy, radius}) {
    const { w, h, u, v } = this;
    const length = dx*dx + dy*dy;
    const force = Math.min(48, h * 2 / Math.sqrt(length + .01));
    const reach = 2 * radius;
    const left = Math.max(1, Math.floor(Math.min(x, x-dx) - reach));
    const right = Math.min(w-2, Math.ceil(Math.max(x, x-dx) + reach));
    const top = Math.max(1, Math.floor(Math.min(y, y-dy) - reach));
    const bottom = Math.min(h-2, Math.ceil(Math.max(y, y-dy) + reach));
    for (let j = top; j <= bottom; j++) {
      for (let i = left; i <= right; i++) {
        const a = i - x, b = j - y;
        const t = Math.min(1, Math.max(0, -(a*dx + b*dy)/(length + .001)));
        const r = a + t*dx, s = b + t*dy;
        const f = Math.exp(-(r*r + s*s)/(radius*radius));
        const k = j*w+i;
        u[k] += f * (dx*force - s*9);
        v[k] += f * (dy*force + r*9);
      }
    }
  }

  step(dt, time, idle, viscosity, swirl) {
    const { w, h, u, v, nextU, nextV, div, pressure, curl, offset } = this;
    const diff = Math.min(.23, dt * viscosity * 6);
    const drag = Math.exp(-dt * (.42 + 3 * viscosity));
    // Semi-Lagrangian advection and explicit momentum diffusion.
    for (let j=1; j<h-1; j++) {
      for (let i=1; i<w-1; i++) {
        const k = j*w+i;
        const x = Math.max(0, Math.min(w-1.001, i-dt*u[k]));
        const y = Math.max(0, Math.min(h-1.001, j-dt*v[k]));
        const a = Math.floor(x), b = Math.floor(y), m = b*w+a;
        const fx = x-a, fy = y-b;
        const l = (1-fx)*(1-fy), r = fx*(1-fy), p = (1-fx)*fy, q = fx*fy;
        nextU[k] = drag*((u[m]*l + u[m+1]*r + u[m+w]*p + u[m+w+1]*q)*(1-4*diff)
          + diff*(u[k-1]+u[k+1]+u[k-w]+u[k+w]));
        nextV[k] = drag*((v[m]*l + v[m+1]*r + v[m+w]*p + v[m+w+1]*q)*(1-4*diff)
          + diff*(v[k-1]+v[k+1]+v[k-w]+v[k+w]));
      }
    }

    // Gentle stirring in the opening scene.
    if (idle) {
      for (let n=0; n<12; n++) {
        const cx = w*(n+.5)/12, cy = h*(.5+.21*Math.sin(n*4.2+.54*time));
        const spin = Math.sin(time*.76+n*7)*.86;
        const radius = h*(.075+.036*(n%3));
        for (let j=Math.max(1, Math.floor(cy-2*radius)); j<Math.min(h-1, cy+2*radius); j++) {
          for (let i=Math.max(1, Math.floor(cx-2*radius)); i<Math.min(w-1, cx+2*radius); i++) {
            const dx = i-cx, dy = j-cy;
            const f = dt*spin*Math.exp(-(dx*dx+dy*dy)/(radius*radius));
            nextU[j*w+i] -= dy*f;
            nextV[j*w+i] += dx*f;
          }
        }
      }
    }

    for (let k=w+1; k<w*(h-1)-1; k++) {
      curl[k] = .5*(nextV[k+1]-nextV[k-1]-nextU[k+w]+nextU[k-w]);
    }
    // Vorticity confinement restores small swirls lost to interpolation.
    for (let j=1; j<h-1; j++) {
      for (let k=j*w+1; k<(j+1)*w-1; k++) {
        const x = Math.abs(curl[k+1])-Math.abs(curl[k-1]);
        const y = Math.abs(curl[k+w])-Math.abs(curl[k-w]);
        const f = dt*(idle ? swirl*.24 : swirl)*curl[k]/Math.sqrt(x*x+y*y+.001);
        u[k] = nextU[k]+y*f;
        v[k] = nextV[k]-x*f;
      }
    }
    // Solve the pressure Poisson equation with Gauss-Seidel relaxation.
    for (let j=1; j<h-1; j++) {
      for (let k=j*w+1; k<(j+1)*w-1; k++) {
        div[k] = .5*(u[k+1]-u[k-1]+v[k+w]-v[k-w]);
        pressure[k] *= .6;
      }
    }
    for (let pass=0; pass<12; pass++) {
      for (let j=1; j<h-1; j++) {
        for (let k=j*w+1; k<(j+1)*w-1; k++) {
          pressure[k] = .25*(pressure[k-1]+pressure[k+1]+pressure[k-w]+pressure[k+w]-div[k]);
        }
      }
    }
    // For the initial ink, integrate bounded offsets into the original
    // dye texture to avoid accumulating blur during long idle sessions.
    const retain = idle ? Math.exp(-1.2*dt) : 0;
    for (let j=1; j<h-1; j++) {
      for (let k=j*w+1; k<(j+1)*w-1; k++) {
        u[k] -= .5*(pressure[k+1]-pressure[k-1]);
        v[k] -= .5*(pressure[k+w]-pressure[k-w]);
        offset[2*k] = offset[2*k]*retain + dt*u[k]/w;
        offset[2*k+1] = offset[2*k+1]*retain + dt*v[k]/h;
      }
    }
  }
}
