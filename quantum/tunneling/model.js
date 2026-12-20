// One-dimensional square barrier, zero potential on both sides.
// Energies in eV, lengths in nm, time in fs, mass in electron masses.
export const HBAR = 0.6582119569;
export const KINETIC = 0.03809982116; // ħ²/(2 m_e), eV nm²

// The matching conditions use cos(qs) and sin(qs)/q. Continue both
// through q=0 to imaginary q for energies below the barrier.
function basis(q2, s) {
  if (q2 === 0) return [1, s];
  const q = Math.sqrt(Math.abs(q2));
  if (q2 < 0) return [Math.cosh(q*s), Math.sinh(q*s)/q];
  return [Math.cos(q*s), Math.sin(q*s)/q];
}

export function scatter({energy, height, width, mass}) {
  const k = Math.sqrt(energy * mass / KINETIC);
  const q2 = (energy-height)*mass / KINETIC;
  const [c,s] = basis(q2,width);
  const b = (k*k+q2)*s/(2*k);
  const f = -height*mass*s/(2*k*KINETIC);
  const transmission = 1/(1+f*f);
  // Complex amplitudes referenced to the corresponding barrier faces.
  const tr = c*transmission, ti = b*transmission;
  const rr = -f*ti, ri = f*tr;
  function state(x) {
    if (x < 0) {
      const u = Math.cos(k*x), v = Math.sin(k*x);
      return [u+rr*u+ri*v, v+ri*u-rr*v];
    }
    if (x > width) {
      const phase = k*(x-width);
      const u = Math.cos(phase), v = Math.sin(phase);
      return [tr*u-ti*v, ti*u+tr*v];
    }
    const [u,v] = basis(q2,width-x);
    return [tr*u+ti*k*v, ti*u-tr*k*v];
  }
  return {k, transmission, state, reflection: rr*rr+ri*ri};
}

// Resolve narrow resonances of thick barriers on a finer grid than the
// animation uses. The spectral density is |A(k)|², not the amplitude A.
export function packetTransmission(config) {
  if (!config.height || !config.width) return 1;
  let total=0, transmitted=0;
  for (let i=-1000; i<=1000; i++) {
    const z = i/200;
    const weight = Math.exp(-z*z/2);
    const energy = config.energy*(1+.075*z)**2;
    total += weight;
    transmitted += weight*scatter({...config,energy}).transmission;
  }
  return transmitted/total;
}

// Gaussian distribution in wavenumber. Fixed spatial eigenstates are
// cached; only their relative phase changes from one frame to the next.
export function packet(config, size=801) {
  const {energy,width} = config;
  const central = scatter(config);
  const {k} = central;
  const start = -30/k;
  const left = -56/k, right = width-left;
  const duration = (66+k*width)*HBAR/(2*energy);
  const components = [];
  let norm=0;
  const resolution = Math.max(10, Math.ceil(1.3*k*width));
  for (let j=-5*resolution; j<=5*resolution; j++) {
    const z = j/resolution;
    const e = energy*(1+.075*z)**2;
    const wave = scatter({...config,energy:e});
    const a = Math.exp(-z*z/4);
    const real = new Float64Array(size), imag = new Float64Array(size);
    for (let i=0; i<size; i++) {
      const x = left+i*(right-left)/(size-1);
      const [u,v] = wave.state(x);
      real[i] = a*u;
      imag[i] = a*v;
    }
    components.push({real,imag,offset:-wave.k*start,omega:e/HBAR});
    norm+=a;
  }
  const real = new Float64Array(size), density = new Float64Array(size);
  function at(time) {
    real.fill(0);
    density.fill(0);
    for (const part of components) {
      const phase = part.offset-part.omega*time;
      const c = Math.cos(phase)/norm, s = Math.sin(phase)/norm;
      for (let i=0; i<size; i++) {
        real[i]+=part.real[i]*c-part.imag[i]*s;
        density[i]+=part.real[i]*s+part.imag[i]*c;
      }
    }
    for(let i=0;i<size;i++) density[i]=real[i]**2+density[i]**2;
    return {real,density};
  }
  return {at, left, right, duration, central, transmission:packetTransmission(config)};
}
