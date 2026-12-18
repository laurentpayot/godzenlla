import { connect, sleep } from './cdp.mjs';
const p = await connect('http://localhost:8080/?v='+Date.now());
await sleep(3500);
// hero shot: intact garden, full quality
await p.eval(`(()=>{const a=window.__garden; a.controls.autoRotate=false;
  a.camera.position.set(40,20,48); a.controls.target.set(-2,4,2); a.controls.update(); return 1;})()`);
await sleep(2500);
await p.shot('/tmp/hero_garden.png');
// destroy a few things then shoot the rampage
await p.click('#btn-release');
await sleep(14000);
await p.eval(`(()=>{const a=window.__garden;
  a.camera.position.set(26,15,34); a.controls.target.set(2,5,14); a.controls.update(); return 1;})()`);
await sleep(3000);
await p.shot('/tmp/hero_rampage.png');
const errs = p.logs.filter(l=>l.type==='error'||l.type==='exception');
console.log('ERRORS:', errs.length, errs.map(e=>String(e.text).slice(0,120)));
p.close();
