// Headless verification harness for the garden (needs Chrome on :9333 with swiftshader).
// Usage: node tools/verify.mjs [scenario]
import { connect, sleep } from './cdp.mjs';

const scenario = process.argv[2] || 'full';
const URL = 'http://localhost:8080/?v=' + Date.now();

const p = await connect(URL);
await sleep(3200);

const boot = await p.eval(`(() => {
  const a = window.__garden;
  if (!a) return { boot: 'FAILED' };
  return {
    boot: 'ok',
    destructibles: a.garden.destructibles.length,
    chunks: a.garden.destructibles.reduce((s, d) => s + d.chunks.length, 0),
    waterSize: (() => { a.garden.water.geometry.computeBoundingBox();
      const b = a.garden.water.geometry.boundingBox;
      return [+(b.max.x - b.min.x).toFixed(1), +(b.max.z - b.min.z).toFixed(1)]; })(),
    godzillaHeight: (() => { const T = window.__THREE;
      const bb = new T.Box3().setFromObject(a.godzilla.group);
      return +bb.max.y.toFixed(2); })(),
  };
})()`);
console.log('BOOT', JSON.stringify(boot));

// software rendering is slow -> cut fill rate so the sim runs at a realistic pace
await p.eval(`(() => { const a = window.__garden; a.controls.autoRotate = false;
  a.renderer.setPixelRatio(0.3); a.renderer.setSize(innerWidth, innerHeight, false);
  a.renderer.shadowMap.enabled = false; return 1; })()`);
await sleep(600);

if (scenario === 'full' || scenario === 'destroy') {
  await p.click('#btn-release');
  let prev = 0;
  for (const s of [3, 6, 10, 15, 22, 32, 45]) {
    await sleep((s - prev) * 1000); prev = s;
    const st = await p.eval(`(() => { const a = window.__garden; return {
      t: a.state, act: a.godzilla.action,
      pos: [+a.godzilla.group.position.x.toFixed(0), +a.godzilla.group.position.z.toFixed(0)],
      alive: a.garden.stats().alive, debris: a.debris.activeCount,
      top: a.destroy.toppling.length, fps: Math.round(a.fps) }; })()`);
    console.log(`t=${s}s`, JSON.stringify(st));
  }
}

if (scenario === 'beam') {
  await p.eval(`(() => { const a = window.__garden, T = window.__THREE;
    a.godzilla.spawn(new T.Vector3(0, 0, 40), Math.PI);
    a.godzilla.group.position.y = a.garden.heightAt(0, 40);
    a.state = 'rampage'; a.director = { state: 'wait', t: 0, target: null, attack: null, cooldown: 99 };
    return 1; })()`);
  await sleep(500);
  await p.eval(`window.__garden.doBreath()`);
  // poll until the beam actually fires (software rendering runs the sim slowly)
  let act = '';
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    act = await p.eval(`window.__garden.godzilla.action`);
    if (act === 'breath') break;
  }
  console.log('action after charge =', act, 'after', (i => i)(0), 'polls');
  await sleep(1200);
  console.log('mid-beam', JSON.stringify(await p.eval(`(() => { const a = window.__garden; return {
    alive: a.garden.stats().alive, beam: a.destroy.beam.active, debris: a.debris.activeCount,
    beamLen: +a.destroy.beam.len.toFixed(1) }; })()`)));
  await p.eval(`(() => { const a = window.__garden; a.renderer.setPixelRatio(1);
    a.renderer.setSize(innerWidth, innerHeight); a.renderer.shadowMap.enabled = true;
    a.camera.position.set(26, 14, 62); a.controls.target.set(0, 6, 10); a.controls.update(); return 1; })()`);
  await sleep(1200);
  await p.shot('/tmp/beam.png');
}

const errs = p.logs.filter((l) => l.type === 'error' || l.type === 'exception');
console.log('CONSOLE ERRORS:', errs.length);
errs.slice(0, 8).forEach((e) => console.log('  -', String(e.text).slice(0, 240)));

if (scenario !== 'beam') {
  console.log('pre-shot', JSON.stringify(await p.eval(`(() => { const a = window.__garden; return {
    debris: a.debris.activeCount, alive: a.garden.stats().alive, decals: a.fx.decals.length }; })()`)));
  await p.eval(`(() => { const a = window.__garden; a.renderer.setPixelRatio(1);
    a.renderer.setSize(innerWidth, innerHeight); a.renderer.shadowMap.enabled = true;
    a.camera.position.set(36, 25, 46); a.controls.target.set(0, 4, 2); a.controls.update(); return 1; })()`);
  await sleep(2200);
  await p.shot('/tmp/after.png');
}
console.log('DONE');
p.close();
