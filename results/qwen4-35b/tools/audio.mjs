import { connect, sleep } from './cdp.mjs';
const p = await connect('http://localhost:8080/?v='+Date.now());
await sleep(3000);
await p.click('#btn-sound');            // init + unmute
await sleep(300);
await p.click('#btn-release');
await sleep(2500);
const st = await p.eval(`(()=>{const a=window.__garden.audio;
  return { hasCtx: !!a.ctx, state: a.ctx && a.ctx.state, muted: a.muted,
           sampleRate: a.ctx && a.ctx.sampleRate, hasNoise: !!a.noiseBuf };})()`);
console.log('audio:', JSON.stringify(st));
// exercise every sfx path
const r = await p.eval(`(()=>{const a=window.__garden.audio; const out=[];
  const tryIt=(n,f)=>{try{f();out.push(n+':ok');}catch(e){out.push(n+':ERR '+e.message);}};
  tryIt('roar',()=>a.roar(1)); tryIt('step',()=>a.step(1)); tryIt('boom',()=>a.boom(1));
  tryIt('crumble',()=>a.crumble(1)); tryIt('splash',()=>a.splash());
  tryIt('chargeStart',()=>a.chargeStart()); tryIt('chargeStop',()=>a.chargeStop());
  tryIt('beamStart',()=>a.beamStart()); tryIt('beamStop',()=>a.beamStop());
  return out;})()`);
console.log(r.join('\n'));
await sleep(1500);
const errs = p.logs.filter(l=>l.type==='error'||l.type==='exception');
console.log('ERRORS:', errs.length, errs.map(e=>String(e.text).slice(0,140)));
p.close();
