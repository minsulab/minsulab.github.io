// Fraunhofer diffraction in the paraxial approximation, all inputs in SI.
export function intensity(y, { wavelength, distance, width, spacing, slits, measured }) {
  const k = Math.PI * y / (wavelength * distance);
  const b = k * width;
  const envelope = Math.abs(b) < 1e-9 ? 1 : (Math.sin(b) / b) ** 2;
  // Equal illumination. For distinguishable paths, add intensities instead
  // of amplitudes. Constant factors cancel on conditioning on detection.
  return slits === 2 && !measured ? envelope * Math.cos(k * spacing) ** 2 : envelope;
}

// Conditional probabilities within the displayed detector. Oversample each
// histogram bin to integrate across narrow fringes, even at the shortest λ.
export function detector(config, bins = 160, samples = 32) {
  const n = bins * samples;
  const cdf = new Float64Array(n);
  const mass = new Float64Array(bins);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const y = ((i + .5) / n - .5) * 2 * config.half;
    const p = intensity(y, config);
    total += p;
    cdf[i] = total;
    mass[Math.floor(i / samples)] += p;
  }
  for (let i = 0; i < bins; i++) mass[i] /= total;
  function sample(random = Math.random) {
    const value = random() * total;
    let a = 0, b = n - 1;
    while (a < b) {
      const m = (a + b) >> 1;
      if (cdf[m] <= value) a = m + 1;
      else b = m;
    }
    return (a + random()) / n;
  }
  return { mass, sample };
}
