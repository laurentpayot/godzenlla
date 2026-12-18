import './style.css';
import { GardenExperience } from './scene.js';
import { GardenAudio } from './audio.js';

const $ = (selector) => document.querySelector(selector);
const releaseButton = $('#release-button');
const resetButton = $('#reset-button');
const soundButton = $('#sound-toggle');
const idleContent = $('#idle-content');
const activeContent = $('#active-content');
const statusLabel = $('#status-label');
const statusTitle = $('#status-title');
const destructionCount = $('#destruction-count');
const meterFill = $('#meter-fill');
const phaseBanner = $('#phase-banner');
const phaseText = $('#phase-text');
const audio = new GardenAudio();
let toastTimer;
let experience;

function showToast(message) {
  const toast = $('#toast');
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

function showPhaseBanner(text) {
  phaseText.textContent = text;
  phaseBanner.hidden = false;
  phaseBanner.classList.remove('show');
  void phaseBanner.offsetWidth;
  phaseBanner.classList.add('show');
  setTimeout(() => { phaseBanner.hidden = true; }, 3000);
}

function updateDestruction(count, total) {
  destructionCount.textContent = `${String(count).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;
  meterFill.style.width = `${total ? count / total * 100 : 0}%`;
}

function handlePhase(phase, total) {
  if (phase === 'idle' || phase === 'approach') updateDestruction(0, total);
  if (phase === 'idle') {
    document.body.classList.remove('rampage');
    idleContent.hidden = false;
    activeContent.hidden = true;
    releaseButton.disabled = false;
    resetButton.disabled = true;
    phaseBanner.hidden = true;
    return;
  }
  document.body.classList.add('rampage');
  idleContent.hidden = true;
  activeContent.hidden = false;
  resetButton.disabled = false;
  if (phase === 'approach') {
    statusLabel.textContent = 'GODZILLA APPROACHING';
    statusTitle.innerHTML = 'The stillness<br>is over.';
    showPhaseBanner('SOMETHING STIRS BEYOND THE TREES');
  } else if (phase === 'rampage') {
    statusLabel.textContent = 'TOTAL RAMPAGE';
    statusTitle.innerHTML = 'Every branch.<br>Every stone.';
    showPhaseBanner('THE KING HAS ARRIVED');
  } else if (phase === 'aftermath') {
    statusLabel.textContent = 'GARDEN ERASED';
    statusTitle.innerHTML = 'Nothing left<br>but echoes.';
    showPhaseBanner('NOTHING LEFT BUT ECHOES');
  }
}

try {
  experience = new GardenExperience($('#scene'), {
    onPhase: handlePhase,
    onDestroy: (item, count, total) => updateDestruction(count, total),
    onComplete: () => { resetButton.disabled = false; },
    onRoar: () => audio.roar(),
    onStep: () => audio.step(),
    onReady: () => {}
  });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $('#loading').classList.add('loaded');
  }));
} catch (error) {
  console.error(error);
  $('#loading').innerHTML = '<div class="loading-mark">神</div><p>THE GARDEN COULD NOT OPEN</p><span>PLEASE ENABLE WEBGL AND RELOAD</span>';
}

releaseButton.addEventListener('click', async () => {
  if (!experience) return;
  releaseButton.disabled = true;
  await audio.resume();
  experience.start();
});

resetButton.addEventListener('click', () => {
  if (!experience) return;
  experience.reset();
  showToast('The garden has been restored.');
});

soundButton.addEventListener('click', async () => {
  try {
    const enabled = await audio.toggle();
    soundButton.setAttribute('aria-pressed', String(enabled));
    soundButton.querySelector('span').textContent = enabled ? 'SOUND ON' : 'SOUND OFF';
    if (enabled) showToast('Ambient sound enabled');
  } catch {
    showToast('Audio is not available in this browser');
  }
});

const infoDialog = $('#info-dialog');
$('#info-button').addEventListener('click', () => infoDialog.showModal());
$('#close-info').addEventListener('click', () => infoDialog.close());
infoDialog.addEventListener('click', (event) => {
  if (event.target === infoDialog) infoDialog.close();
});
$('.brand').addEventListener('click', (event) => {
  event.preventDefault();
  if (experience?.phase === 'idle') {
    experience.camera.position.copy(experience.initialCamera);
    experience.controls.target.copy(experience.initialTarget);
    experience.controls.update();
  }
});

// Expose a small read-only diagnostic surface for local-network health checks.
window.kokoro = Object.freeze({
  get phase() { return experience?.phase || 'unavailable'; },
  get godzillaHeight() { return experience?.godzilla.height || 10; },
  get gardenElements() { return experience?.garden.destructibles.length || 0; }
});
