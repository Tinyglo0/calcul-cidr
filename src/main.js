import './styles.css';
import { calculateCidr, intToIp, parseIpv4, toggleBitInIp } from './network/cidr.js';
import { CidrBoard } from './ui/CidrBoard.js';
import { CHAPTERS } from './presentation/chapters.js';
import { initAccessibleFormValidation } from './ui/formValidation.js';
import { ICONS } from './ui/icons.js';

const DOM = {
  cidrStage: document.getElementById('cidr-stage'),
  stepper: document.getElementById('stepper'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  lessonPanel: document.getElementById('lesson-panel'),
  lessonTitle: document.getElementById('lesson-title'),
  lessonDesc: document.getElementById('lesson-desc'),
  lessonTip: document.getElementById('lesson-tip'),
  lessonCards: document.getElementById('lesson-cards'),
  btnAnimateCalc: document.getElementById('btn-animate-calc'),
  btnPrev: document.getElementById('btn-prev'),
  btnNext: document.getElementById('btn-next'),
  stepIndicator: document.getElementById('step-indicator'),
  simPanel: document.getElementById('simulator-panel'),
  btnSimBack: document.getElementById('btn-sim-back'),
  simForm: document.getElementById('sim-form'),
  simIp: document.getElementById('sim-ip'),
  simCidrNum: document.getElementById('sim-cidr-num'),
  simCidrRange: document.getElementById('sim-cidr-range'),
  simCards: document.getElementById('sim-cards'),
  simMeta: document.getElementById('sim-meta'),
  btnSimPlay: document.getElementById('btn-sim-play'),
  decompBody: document.getElementById('decomp-body'),
  decompTabs: [...document.querySelectorAll('.decomp-tab')],
  presetChips: [...document.querySelectorAll('.chip')]
};

const state = {
  chapterIndex: 0,
  displayMode: 'ip',
  lessonIp: CHAPTERS[0].ip,
  lessonCidr: CHAPTERS[0].cidr,
  simIp: '192.168.1.140',
  simCidr: 26,
  simDecompStep: 'binary',
  sequenceTimer: null,
  sequenceRunning: false
};

// Initialiser le plateau interactif HTML/CSS 3D
const board = new CidrBoard(DOM.cidrStage, {
  onBitClick: handleBitClick,
  onMaskBitClick: handleMaskBitClick,
  onSubnetBlockClick: handleSubnetBlockClick,
  onRecapSelect: handleRecapSelect,
  onResetExample: handleResetExample
});

// Validation accessible sur le formulaire du simulateur
const validation = initAccessibleFormValidation(DOM.simForm);

// Construction du stepper dans la barre supérieure
const stepButtons = CHAPTERS.map((ch, idx) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'step-btn' + (ch.id === 'simulator' ? ' is-sim' : '');
  btn.textContent = ch.shortLabel;
  btn.addEventListener('click', () => goToChapter(idx));
  DOM.stepper.appendChild(btn);
  return btn;
});

function setButtonContent(btn, iconSvg, label, iconAfter = false) {
  btn.innerHTML = iconAfter
    ? `<span>${escapeHtml(label)}</span>${iconSvg}`
    : `${iconSvg}<span>${escapeHtml(label)}</span>`;
}

function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (!meta || !DOM.btnThemeToggle) return;

  const getActiveScheme = () => (meta.content === 'dark' ? 'dark' : 'light');

  const applyScheme = (scheme, persist = false) => {
    const next = scheme === 'dark' ? 'dark' : 'light';
    meta.content = next;
    if (persist) {
      try {
        localStorage.setItem('color-scheme', next);
      } catch {
        // Ignorer si le stockage local est bloqué
      }
    }
  };

  DOM.btnThemeToggle.addEventListener('click', () => {
    const next = getActiveScheme() === 'dark' ? 'light' : 'dark';
    applyScheme(next, true);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme' && (e.newValue === 'light' || e.newValue === 'dark')) {
      applyScheme(e.newValue, false);
    }
  });
}

initThemeToggle();

function stopSequence() {
  if (state.sequenceTimer !== null) {
    clearTimeout(state.sequenceTimer);
    state.sequenceTimer = null;
  }
  state.sequenceRunning = false;
  setButtonContent(DOM.btnAnimateCalc, ICONS.play, 'Animer les 4 calculs');
  setButtonContent(DOM.btnSimPlay, ICONS.play, 'Jouer la décomposition');
}

function getDisplayedIpInt(data, displayMode) {
  switch (displayMode) {
    case 'network':
      return data.networkInt;
    case 'broadcast':
      return data.broadcastInt;
    case 'firstHost':
      return data.firstHostInt;
    case 'lastHost':
      return data.lastHostInt;
    case 'ip':
    default:
      return data.ipInt;
  }
}

function handleBitClick(bitIndex) {
  const currentChapter = CHAPTERS[state.chapterIndex];
  stopSequence();

  if (currentChapter.id !== 'simulator') {
    const data = calculateCidr(state.lessonIp, state.lessonCidr);
    const baseInt = getDisplayedIpInt(data, state.displayMode);
    state.lessonIp = intToIp(toggleBitInIp(baseInt, bitIndex));
    state.displayMode = 'ip';
    renderCurrentView();
    return;
  }

  const data = calculateCidr(state.simIp, state.simCidr);
  const baseInt = getDisplayedIpInt(data, state.displayMode);
  const nextIp = intToIp(toggleBitInIp(baseInt, bitIndex));
  state.simIp = nextIp;
  state.displayMode = 'ip';
  DOM.simIp.value = nextIp;
  validation.syncField(DOM.simIp);
  renderCurrentView();
}

function handleMaskBitClick(bitIndex) {
  const currentChapter = CHAPTERS[state.chapterIndex];
  stopSequence();

  if (currentChapter.id === 'simulator') {
    const nextCidr = bitIndex + 1 === state.simCidr ? bitIndex : bitIndex + 1;
    updateCidrFromControls(nextCidr);
    return;
  }

  if (!currentChapter.showMaskRow) return;
  state.lessonCidr = bitIndex + 1 === state.lessonCidr ? bitIndex : bitIndex + 1;
  renderCurrentView();
}

function handleSubnetBlockClick(block) {
  const currentChapter = CHAPTERS[state.chapterIndex];
  if (currentChapter.id !== 'simulator') return;

  stopSequence();
  const data = calculateCidr(state.simIp, state.simCidr);
  const sub = data.subnetsInOctet;
  const oldBlockStart = sub.activeBlockIndex * sub.step;
  const offset = data.octets[sub.octetIndex] - oldBlockStart;
  const nextOctetVal = block.startVal + Math.min(Math.max(offset, 0), sub.step - 1);

  const nextOctets = data.octets.slice();
  nextOctets[sub.octetIndex] = nextOctetVal;
  const nextIp = nextOctets.join('.');

  state.simIp = nextIp;
  state.displayMode = 'ip';
  DOM.simIp.value = nextIp;
  validation.syncField(DOM.simIp);
  renderCurrentView();
}

function handleRecapSelect(cidr) {
  const currentChapter = CHAPTERS[state.chapterIndex];
  if (currentChapter.id !== 'recap') return;
  state.lessonCidr = cidr;
  renderCurrentView();
}

function handleResetExample() {
  const currentChapter = CHAPTERS[state.chapterIndex];
  if (currentChapter.id !== 'simulator') {
    stopSequence();
    state.lessonIp = currentChapter.ip;
    state.lessonCidr = currentChapter.cidr;
    state.displayMode = currentChapter.defaultDisplayMode;
    renderCurrentView();
  }
}

function createAddressCards(container, data, activeMode, onSelect) {
  const cards = [
    { mode: 'ip', label: 'IP choisie', value: data.ip, cls: 'card-ip' },
    { mode: 'network', label: 'Adr. Réseau', value: data.network, cls: 'card-net' },
    { mode: 'firstHost', label: '1ère util.', value: data.firstHost, cls: 'card-first' },
    { mode: 'lastHost', label: 'Dernière util.', value: data.lastHost, cls: 'card-last' },
    { mode: 'broadcast', label: 'Diffusion', value: data.broadcast, cls: 'card-bcast' }
  ];

  container.innerHTML = '';
  for (const c of cards) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `addr-card ${c.cls}${activeMode === c.mode ? ' is-selected' : ''}`;
    btn.innerHTML = `<span class="addr-card-label">${c.label}</span><span class="addr-card-val">${c.value}</span>`;
    btn.addEventListener('click', () => {
      stopSequence();
      onSelect(c.mode);
    });
    container.appendChild(btn);
  }
}

function renderDecomposition(data) {
  const stepData = data.decomposition[state.simDecompStep] || data.decomposition.binary;
  DOM.decompTabs.forEach((tab) => {
    const active = tab.dataset.step === state.simDecompStep;
    tab.classList.toggle('is-active', active);
    tab.setAttribute('aria-selected', String(active));
  });

  const listItems = stepData.details.map((d) => `<li>${escapeHtml(d)}</li>`).join('');
  DOM.decompBody.innerHTML = `
    <h4>${escapeHtml(stepData.title)}</h4>
    <p>${escapeHtml(stepData.summary)}</p>
    <ul>${listItems}</ul>
  `;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function renderCurrentView() {
  const ch = CHAPTERS[state.chapterIndex];
  const isSim = ch.id === 'simulator';

  stepButtons.forEach((btn, idx) => {
    btn.classList.toggle('is-active', idx === state.chapterIndex);
  });

  DOM.lessonPanel.hidden = isSim;
  DOM.simPanel.hidden = !isSim;

  if (!isSim) {
    const activeIp = state.lessonIp;
    const activeCidr = state.lessonCidr;
    const data = calculateCidr(activeIp, activeCidr);

    DOM.lessonTitle.textContent = ch.title;
    DOM.lessonDesc.textContent = ch.description;
    DOM.lessonTip.textContent = ch.tip;
    DOM.btnAnimateCalc.hidden = !ch.canAnimateSequence;
    DOM.lessonCards.hidden = !ch.showAddressCards;

    if (ch.showAddressCards) {
      createAddressCards(DOM.lessonCards, data, state.displayMode, (mode) => {
        state.displayMode = mode;
        renderCurrentView();
      });
    }

    DOM.stepIndicator.textContent = `Étape ${state.chapterIndex + 1} / ${CHAPTERS.length}`;
    DOM.btnPrev.disabled = state.chapterIndex === 0;
    const nextLabel = state.chapterIndex === CHAPTERS.length - 2 ? 'Ouvrir le simulateur' : 'Suivant';
    setButtonContent(DOM.btnNext, ICONS.chevronRight, nextLabel, true);

    board.applyState({
      data,
      displayMode: state.displayMode,
      showBarrier: ch.showBarrier,
      showMaskRow: ch.showMaskRow,
      showSubnets: ch.showSubnets,
      showRecap: ch.showRecap,
      focusCriticalOctet: ch.focusCriticalOctet,
      interactiveBits: ch.interactiveBits,
      interactiveMask: ch.showMaskRow,
      interactiveSubnets: false,
      canResetExample: state.lessonIp !== ch.ip || state.lessonCidr !== ch.cidr
    });
  } else {
    const data = calculateCidr(state.simIp, state.simCidr);

    createAddressCards(DOM.simCards, data, state.displayMode, (mode) => {
      state.displayMode = mode;
      if (mode === 'network') state.simDecompStep = 'network';
      else if (mode === 'broadcast') state.simDecompStep = 'broadcast';
      else if (mode === 'firstHost' || mode === 'lastHost') state.simDecompStep = 'hosts';
      else state.simDecompStep = 'binary';
      renderCurrentView();
    });

    const noteHtml = data.specialNote ? `<div class="sim-note">${escapeHtml(data.specialNote)}</div>` : '';
    DOM.simMeta.innerHTML = `
      <span>Masque : <strong>${data.mask}</strong></span>
      <span>Hôtes util. : <strong>${data.usableHosts.toLocaleString('fr-FR')}</strong> (${data.hostBitsCount} bits)</span>
      <span>Portée : <strong>${escapeHtml(data.ipScope)}</strong></span>
      ${noteHtml}
    `;

    renderDecomposition(data);

    board.applyState({
      data,
      displayMode: state.displayMode,
      showBarrier: true,
      showMaskRow: true,
      showSubnets: true,
      showRecap: false,
      focusCriticalOctet: false,
      interactiveBits: true,
      interactiveMask: true,
      interactiveSubnets: true,
      canResetExample: false
    });
  }
}

function goToChapter(index) {
  stopSequence();
  const clamped = Math.max(0, Math.min(CHAPTERS.length - 1, index));
  state.chapterIndex = clamped;
  const ch = CHAPTERS[clamped];
  state.displayMode = ch.defaultDisplayMode;

  if (ch.id !== 'simulator') {
    state.lessonIp = ch.ip;
    state.lessonCidr = ch.cidr;
  } else {
    DOM.simIp.value = state.simIp;
    DOM.simCidrNum.value = String(state.simCidr);
    DOM.simCidrRange.value = String(state.simCidr);
    validation.syncField(DOM.simIp);
    validation.syncField(DOM.simCidrNum);
  }
  renderCurrentView();
}

function playAddressSequence() {
  if (state.sequenceRunning) {
    stopSequence();
    return;
  }
  const modes = ['ip', 'network', 'firstHost', 'lastHost', 'broadcast'];
  let idx = 0;
  state.sequenceRunning = true;
  setButtonContent(DOM.btnAnimateCalc, ICONS.square, 'Arrêter l’animation');

  const tick = () => {
    if (!state.sequenceRunning) return;
    state.displayMode = modes[idx];
    renderCurrentView();
    idx++;
    if (idx < modes.length) {
      state.sequenceTimer = setTimeout(tick, 1600);
    } else {
      state.sequenceTimer = setTimeout(() => {
        stopSequence();
      }, 1400);
    }
  };
  tick();
}

function playSimDecomposition() {
  if (state.sequenceRunning) {
    stopSequence();
    return;
  }
  const steps = [
    { decomp: 'binary', mode: 'ip' },
    { decomp: 'network', mode: 'network' },
    { decomp: 'broadcast', mode: 'broadcast' },
    { decomp: 'hosts', mode: 'firstHost' },
    { decomp: 'hosts', mode: 'lastHost' },
    { decomp: 'capacity', mode: 'ip' }
  ];
  let idx = 0;
  state.sequenceRunning = true;
  setButtonContent(DOM.btnSimPlay, ICONS.square, 'Arrêter');

  const tick = () => {
    if (!state.sequenceRunning) return;
    state.simDecompStep = steps[idx].decomp;
    state.displayMode = steps[idx].mode;
    renderCurrentView();
    idx++;
    if (idx < steps.length) {
      state.sequenceTimer = setTimeout(tick, 1800);
    } else {
      state.sequenceTimer = setTimeout(() => {
        stopSequence();
      }, 1500);
    }
  };
  tick();
}

// Événements navigation
DOM.btnPrev.addEventListener('click', () => goToChapter(state.chapterIndex - 1));
DOM.btnNext.addEventListener('click', () => goToChapter(state.chapterIndex + 1));
DOM.btnSimBack.addEventListener('click', () => goToChapter(CHAPTERS.length - 2));
DOM.btnAnimateCalc.addEventListener('click', playAddressSequence);
DOM.btnSimPlay.addEventListener('click', playSimDecomposition);

// Événements formulaire simulateur
DOM.simForm.addEventListener('submit', (e) => e.preventDefault());

DOM.simIp.addEventListener('input', () => {
  stopSequence();
  let raw = DOM.simIp.value.trim();

  // Support du collage direct d'une notation "192.168.1.42/25"
  if (raw.includes('/')) {
    const [ipPart, cidrPart] = raw.split('/');
    const parsedCidr = Number.parseInt(cidrPart, 10);
    if (ipPart) {
      DOM.simIp.value = ipPart.trim();
      raw = ipPart.trim();
    }
    if (Number.isInteger(parsedCidr) && parsedCidr >= 0 && parsedCidr <= 32) {
      state.simCidr = parsedCidr;
      DOM.simCidrNum.value = String(parsedCidr);
      DOM.simCidrRange.value = String(parsedCidr);
      validation.syncField(DOM.simCidrNum);
    }
  }

  const parsed = parseIpv4(raw);
  if (parsed.valid) {
    state.simIp = parsed.octets.join('.');
    state.displayMode = 'ip';
    renderCurrentView();
  }
});

function updateCidrFromControls(val) {
  stopSequence();
  const num = Number(val);
  if (!Number.isInteger(num) || num < 0 || num > 32) return;
  state.simCidr = num;
  DOM.simCidrNum.value = String(num);
  DOM.simCidrRange.value = String(num);
  validation.syncField(DOM.simCidrNum);
  renderCurrentView();
}

DOM.simCidrRange.addEventListener('input', (e) => updateCidrFromControls(e.target.value));
DOM.simCidrNum.addEventListener('input', (e) => updateCidrFromControls(e.target.value));

DOM.presetChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    stopSequence();
    state.simIp = chip.dataset.ip;
    state.simCidr = Number(chip.dataset.cidr);
    state.displayMode = 'ip';
    DOM.simIp.value = state.simIp;
    DOM.simCidrNum.value = String(state.simCidr);
    DOM.simCidrRange.value = String(state.simCidr);
    validation.syncField(DOM.simIp);
    validation.syncField(DOM.simCidrNum);
    renderCurrentView();
  });
});

DOM.decompTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    stopSequence();
    state.simDecompStep = tab.dataset.step;
    if (state.simDecompStep === 'network') state.displayMode = 'network';
    else if (state.simDecompStep === 'broadcast') state.displayMode = 'broadcast';
    else if (state.simDecompStep === 'hosts') state.displayMode = 'firstHost';
    else state.displayMode = 'ip';
    renderCurrentView();
  });
});

// Raccourcis clavier (flèches gauche/droite hors champ de saisie)
window.addEventListener('keydown', (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.key === 'ArrowRight') {
    goToChapter(state.chapterIndex + 1);
  } else if (e.key === 'ArrowLeft') {
    goToChapter(state.chapterIndex - 1);
  }
});

// Démarrage sur le chapitre 1
goToChapter(0);
