import { connect, sleep } from './cdp.mjs';
const p = await connect('http://localhost:8080/?v='+Date.now());
await sleep(3000);
await p.eval(`(()=>{const a=window.__garden; a.renderer.setPixelRatio(0.3); a.renderer.setSize(innerWidth,innerHeight,false); a.renderer.shadowMap.enabled=false; return 1;})()`);
await p.click('#btn-release');
await sleep(9000);
console.log('after release:', JSON.stringify(await p.eval(`(()=>{const a=window.__garden;return{state:a.state,alive:a.garden.stats().alive,debris:a.debris.activeCount,gz:a.godzilla.group.visible};})()`)));
await p.click('#btn-reset');
await sleep(2500);
console.log('after reset :', JSON.stringify(await p.eval(`(()=>{const a=window.__garden;return{state:a.state,alive:a.garden.stats().alive,debris:a.debris.activeCount,gz:a.godzilla.group.visible,decals:a.fx.decals.length,destructibles:a.garden.destructibles.length,water:!!a.garden.water,calls:a.renderer.info.render.calls};})()`)));
// release again to prove the rebuild is usable
await p.click('#btn-release');
await sleep(9000);
console.log('re-release  :', JSON.stringify(await p.eval(`(()=>{const a=window.__garden;return{state:a.state,alive:a.garden.stats().alive,gz:a.godzilla.group.visible};})()`)));
const errs = p.logs.filter(l=>l.type==='error'||l.type==='exception');
console.log('ERRORS:', errs.length); errs.slice(0,6).forEach(e=>console.log(' -',String(e.text).slice(0,200)));
p.close();
