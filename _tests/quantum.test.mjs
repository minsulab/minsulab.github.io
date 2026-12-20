// Run with node --test _tests/quantum.test.mjs (Node 22.7+).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {detector, intensity} from '../quantum/model.js';

const base = {wavelength:550e-9, distance:2, width:20e-6, spacing:100e-6,
  slits:2, measured:false, half:.05};

test('on-axis peak, interference minimum and diffraction zero', () => {
  assert.equal(intensity(0,base),1);
  const period=base.distance*base.wavelength/base.spacing;
  assert.ok(Math.abs(period-.011)<1e-12);
  assert.ok(intensity(period/2,base)<1e-24);
  assert.ok(intensity(base.distance*base.wavelength/base.width,base)<1e-24);
});

test('fully distinguishable paths retain only the single-slit envelope', () => {
  const measured={...base,measured:true};
  const single={...base,slits:1};
  assert.ok(intensity(.0055,measured)>.95);
  assert.deepEqual(detector(measured).mass,detector(single).mass);
});

test('detector probabilities normalize and mirror for both scales', () => {
  for (const factor of [1,.01]) {
    for (const measured of [true,false]) {
      const scaled={...base, measured, wavelength:base.wavelength*factor**2,
        width:base.width*factor, spacing:base.spacing*factor, half:base.half*factor};
      const {mass}=detector(scaled);
      assert.ok(Math.abs(mass.reduce((s,n)=>s+n,0)-1)<1e-12);
      mass.forEach((p,i)=>assert.ok(Math.abs(p-mass[mass.length-1-i])<1e-12));
    }
  }
});

test('sample frequencies follow integrated probability across the detector', () => {
  let seed=42;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const {mass,sample}=detector(base);
  const frequencies=new Uint32Array(mass.length);
  const n=200000;
  for (let i=0; i<n; i++) frequencies[Math.floor(sample(random)*mass.length)]++;
  const difference=mass.reduce((d,p,i)=>d+Math.abs(p-frequencies[i]/n),0);
  assert.ok(difference<.03);
});
