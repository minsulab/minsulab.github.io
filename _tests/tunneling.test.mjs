import {test} from 'node:test';
import assert from 'node:assert/strict';
import {KINETIC, scatter, packet, packetTransmission} from '../quantum/tunneling/model.js';

const base={energy:1,height:2,width:.25,mass:1};
function close(actual,expected,tolerance=1e-10) {
  assert.ok(Math.abs(actual-expected)<tolerance, actual+' vs '+expected);
}

test('equal leads conserve probability below, at and above the barrier',()=>{
  for(const energy of [.3,1,1.999999,2,2.000001,4]) {
    const {reflection,transmission,state}=scatter({...base,energy});
    close(reflection+transmission,1);
    for(const boundary of [0,base.width]) {
      const [l,m]=state(boundary-1e-9);
      const [r,n]=state(boundary+1e-9);
      close(l,r,1e-7);
      close(m,n,1e-7);
    }
  }
});

test('analytic sub-barrier, threshold and resonant transmission',()=>{
  close(scatter(base).transmission,1/Math.cosh(base.width/Math.sqrt(KINETIC))**2);
  close(scatter({...base,energy:2}).transmission,1/(1+2*base.width**2/(4*KINETIC)));
  close(scatter({...base,energy:3,width:Math.PI*Math.sqrt(KINETIC)}).transmission,1);
  close(packetTransmission({...base,height:0}),1);
});

test('increased width or mass suppresses tunneling at default energy',()=>{
  const t=packetTransmission(base);
  assert.ok(t>.26 && t<.27);
  assert.ok(packetTransmission({...base,width:.5})<t/5);
  assert.ok(packetTransmission({...base,mass:2})<t);
});

test('spectral integration resolves resonances at the upper mass and width bounds',()=>{
  close(packetTransmission({energy:4,height:3.5,width:1.2,mass:3}),.5181626166,1e-6);
});

test('late-time spatial probability agrees with asymptotic packet transmission',()=>{
  const model=packet(base);
  const sum=d=>d.reduce((s,x)=>s+x,0);
  const initial=sum(model.at(0).density);
  close(sum(model.at(model.duration*.45).density)/initial,1,.001);
  const final=model.at(model.duration).density;
  close(sum(final.slice(405))/sum(final),model.transmission,.002);
});
