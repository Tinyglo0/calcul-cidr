import { calculateCidr } from '../network/cidr.js';
import { ICONS } from './icons.js';

const BIT_WEIGHTS = [128, 64, 32, 16, 8, 4, 2, 1];

const RECAP_ROWS = [
  { cidr: 24, blocks: 1, label: '/24 • 1 bloc de 256 (254 hôtes)', color: 'net' },
  { cidr: 25, blocks: 2, label: '/25 • 2 blocs de 128 (126 hôtes)', color: 'netaddr' },
  { cidr: 26, blocks: 4, label: '/26 • 4 blocs de 64 (62 hôtes)', color: 'usable' }
];

const ROLE_LABELS = {
  neutral: 'Bit IPv4',
  network: 'Bit Réseau (fixe)',
  host: 'Bit Hôte (libre)',
  netAddr: 'Bit Hôte mis à 0 (Réseau)',
  broadcast: 'Bit Hôte mis à 1 (Diffusion)',
  usable: 'Bit Hôte (plage utilisable)'
};

function formatOctetPowersSum(octetValue) {
  const active = [];
  for (let i = 0; i < 8; i++) {
    if ((octetValue & BIT_WEIGHTS[i]) !== 0) {
      active.push(BIT_WEIGHTS[i]);
    }
  }
  if (active.length === 0) return '0';
  if (active.length === 1) return `${active[0]}`;
  return `${active.join(' + ')} = ${octetValue}`;
}

/**
 * Visualisation HTML/CSS 3D interactive des 32 bits IPv4, de la 2e ligne
 * binaire du masque, de la barrière CIDR et des sous-réseaux.
 */
export class CidrBoard {
  /**
   * @param {HTMLElement} container
   * @param {object} callbacks
   * @param {function} [callbacks.onBitClick]
   * @param {function} [callbacks.onMaskBitClick]
   * @param {function} [callbacks.onSubnetBlockClick]
   * @param {function} [callbacks.onRecapSelect]
   * @param {function} [callbacks.onResetExample]
   */
  constructor(container, callbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.hasRendered = false;
    this.currentState = null;
    this.inspectedTarget = null;
    this.pinState = null;

    this.bitNodes = [];
    this.maskNodes = [];
    this.maskContainers = [];
    this.dotMaskEls = [];
    this.octetGroups = [];
    this.octetPlates = [];
    this.recapButtons = [];

    this._buildDom();
    this._bindObservers();
  }

  _buildDom() {
    this.container.innerHTML = '';

    // 1. En-tête de scène : pill IP + pill Masque + bouton reset + inspecteur en ligne
    const header = document.createElement('div');
    header.className = 'stage-header';

    const modeGroup = document.createElement('div');
    modeGroup.className = 'stage-mode-group';

    this.modePill = document.createElement('div');
    this.modePill.className = 'mode-pill';
    this.modePillLabel = document.createElement('span');
    this.modePillLabel.className = 'mode-pill-label';
    this.modePillAddr = document.createElement('strong');
    this.modePillAddr.className = 'mode-pill-addr';
    this.modePill.append(this.modePillLabel, this.modePillAddr);

    this.maskPill = document.createElement('div');
    this.maskPill.className = 'mask-pill';
    this.maskPill.hidden = true;
    const maskPillLabel = document.createElement('span');
    maskPillLabel.className = 'mask-pill-label';
    maskPillLabel.textContent = 'Masque';
    this.maskPillAddr = document.createElement('strong');
    this.maskPillAddr.className = 'mask-pill-addr';
    this.maskPill.append(maskPillLabel, this.maskPillAddr);

    this.resetBtn = document.createElement('button');
    this.resetBtn.type = 'button';
    this.resetBtn.className = 'btn btn-ghost btn-sm';
    this.resetBtn.innerHTML = `${ICONS.rotateCcw}<span>Réinitialiser</span>`;
    this.resetBtn.hidden = true;
    this.resetBtn.addEventListener('click', () => {
      this.callbacks.onResetExample?.();
    });

    modeGroup.append(this.modePill, this.maskPill, this.resetBtn);

    this.bitInspector = document.createElement('div');
    this.bitInspector.className = 'bit-inspector';
    this.bitInspector.setAttribute('aria-live', 'polite');
    this._renderInspectorEmpty();

    header.append(modeGroup, this.bitInspector);
    this.container.appendChild(header);

    // 2. Ruban des 32 bits (ligne IP + ligne Masque) + Barrière CIDR
    this.ribbonWrap = document.createElement('div');
    this.ribbonWrap.className = 'bit-ribbon-wrap';

    this.ribbonEl = document.createElement('div');
    this.ribbonEl.className = 'bit-ribbon is-init';

    // Colonne d'étiquettes de lignes (IP / Masque)
    const rowLabelsCol = document.createElement('div');
    rowLabelsCol.className = 'ribbon-row-labels';
    rowLabelsCol.setAttribute('aria-hidden', 'true');

    const rowTagIp = document.createElement('span');
    rowTagIp.className = 'row-tag row-tag-ip';
    rowTagIp.textContent = 'IP';

    this.rowTagMask = document.createElement('span');
    this.rowTagMask.className = 'row-tag row-tag-mask';
    this.rowTagMask.textContent = 'Masque';
    this.rowTagMask.hidden = true;

    rowLabelsCol.append(rowTagIp, this.rowTagMask);
    this.ribbonEl.appendChild(rowLabelsCol);

    for (let o = 0; o < 4; o++) {
      if (o > 0) {
        const dotsCol = document.createElement('div');
        dotsCol.className = 'octet-dots-col';
        dotsCol.setAttribute('aria-hidden', 'true');

        const dotIp = document.createElement('span');
        dotIp.className = 'octet-dot dot-ip';
        dotIp.textContent = '.';

        const dotMask = document.createElement('span');
        dotMask.className = 'octet-dot dot-mask';
        dotMask.textContent = '.';
        dotMask.hidden = true;

        dotsCol.append(dotIp, dotMask);
        this.dotMaskEls.push(dotMask);
        this.ribbonEl.appendChild(dotsCol);
      }

      const octetGroup = document.createElement('div');
      octetGroup.className = 'octet-group';
      octetGroup.dataset.octet = String(o);

      // Ligne 1 : 8 cubes de l'adresse IP
      const octetBits = document.createElement('div');
      octetBits.className = 'octet-bits';

      for (let b = 0; b < 8; b++) {
        const bitIndex = o * 8 + b;
        const weight = BIT_WEIGHTS[b];

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'bit-cell';
        cell.dataset.bitIndex = String(bitIndex);

        const cube = document.createElement('span');
        cube.className = 'bit-cube';
        cube.setAttribute('aria-hidden', 'true');

        for (let f = 0; f < 4; f++) {
          const faceVal = f % 2;
          const face = document.createElement('span');
          face.className = `bit-face face-${f} is-val-${faceVal}`;

          const top = document.createElement('span');
          top.className = 'bit-face-top';

          const roleTag = document.createElement('span');
          roleTag.className = 'bit-role';
          top.appendChild(roleTag);

          const weightSpan = document.createElement('span');
          weightSpan.className = 'bit-weight';
          weightSpan.textContent = String(weight);
          top.appendChild(weightSpan);

          const digit = document.createElement('span');
          digit.className = 'bit-digit';
          digit.textContent = String(faceVal);

          face.append(top, digit);
          cube.appendChild(face);
        }

        cell.appendChild(cube);

        cell.addEventListener('pointerenter', () => this._inspectBit(bitIndex));
        cell.addEventListener('focus', () => this._inspectBit(bitIndex));
        cell.addEventListener('pointerleave', () => this._clearInspect('ip', bitIndex));
        cell.addEventListener('blur', () => this._clearInspect('ip', bitIndex));
        cell.addEventListener('click', () => {
          if (!this.currentState?.interactiveBits) return;
          this.callbacks.onBitClick?.(bitIndex);
        });

        octetBits.appendChild(cell);

        this.bitNodes.push({
          index: bitIndex,
          octetIndex: o,
          bitInOctet: b,
          weight,
          cell,
          cube,
          roleTags: [...cube.querySelectorAll('.bit-role')],
          value: 0,
          rotStep: 0,
          role: 'neutral',
          highlighted: false
        });
      }

      // Ligne 2 : 8 cubes du masque binaire (alignés bit à bit sous l'IP)
      const maskBitsRow = document.createElement('div');
      maskBitsRow.className = 'octet-mask-bits';
      maskBitsRow.hidden = true;
      this.maskContainers.push(maskBitsRow);

      for (let b = 0; b < 8; b++) {
        const bitIndex = o * 8 + b;
        const weight = BIT_WEIGHTS[b];

        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = 'bit-cell bit-cell-mask';
        cell.dataset.bitIndex = String(bitIndex);

        const cube = document.createElement('span');
        cube.className = 'bit-cube';
        cube.setAttribute('aria-hidden', 'true');

        for (let f = 0; f < 4; f++) {
          const faceVal = f % 2;
          const face = document.createElement('span');
          face.className = `bit-face face-${f} is-val-${faceVal}`;

          const top = document.createElement('span');
          top.className = 'bit-face-top';

          const roleTag = document.createElement('span');
          roleTag.className = 'bit-role';
          roleTag.textContent = faceVal === 1 ? 'R' : 'H';
          top.appendChild(roleTag);

          const digit = document.createElement('span');
          digit.className = 'bit-digit';
          digit.textContent = String(faceVal);

          face.append(top, digit);
          cube.appendChild(face);
        }

        cell.appendChild(cube);

        cell.addEventListener('pointerenter', () => this._inspectMaskBit(bitIndex));
        cell.addEventListener('focus', () => this._inspectMaskBit(bitIndex));
        cell.addEventListener('pointerleave', () => this._clearInspect('mask', bitIndex));
        cell.addEventListener('blur', () => this._clearInspect('mask', bitIndex));
        cell.addEventListener('click', () => {
          if (!this.currentState?.interactiveMask) return;
          this.callbacks.onMaskBitClick?.(bitIndex);
        });

        maskBitsRow.appendChild(cell);

        this.maskNodes.push({
          index: bitIndex,
          octetIndex: o,
          bitInOctet: b,
          weight,
          cell,
          cube,
          value: 0,
          rotStep: 0
        });
      }

      // Plaque décimale de l'octet
      const plate = document.createElement('div');
      plate.className = 'octet-plate';

      const plateValue = document.createElement('span');
      plateValue.className = 'octet-plate-val';
      plateValue.textContent = '0';

      const plateSub = document.createElement('span');
      plateSub.className = 'octet-plate-sub';
      plateSub.textContent = `Octet ${o + 1}`;

      const plateSum = document.createElement('span');
      plateSum.className = 'octet-plate-sum';
      plateSum.textContent = '0';

      const plateMask = document.createElement('span');
      plateMask.className = 'octet-plate-mask';
      plateMask.hidden = true;
      plateMask.textContent = 'Masque : 255';

      plate.append(plateValue, plateSub, plateSum, plateMask);

      octetGroup.append(octetBits, maskBitsRow, plate);
      this.ribbonEl.appendChild(octetGroup);

      this.octetGroups.push(octetGroup);
      this.octetPlates.push({
        group: octetGroup,
        plate,
        plateValue,
        plateSub,
        plateSum,
        plateMask
      });
    }

    // Barrière CIDR coulissante
    this.barrierEl = document.createElement('div');
    this.barrierEl.className = 'cidr-barrier';
    this.barrierEl.setAttribute('aria-hidden', 'true');

    this.barrierBadge = document.createElement('div');
    this.barrierBadge.className = 'barrier-badge';
    this.barrierCidr = document.createElement('strong');
    this.barrierSub = document.createElement('span');
    this.barrierBadge.append(this.barrierCidr, this.barrierSub);

    const barrierLine = document.createElement('div');
    barrierLine.className = 'barrier-line';

    this.barrierEl.append(this.barrierBadge, barrierLine);

    this.ribbonWrap.append(this.ribbonEl, this.barrierEl);
    this.container.appendChild(this.ribbonWrap);

    // 3. Visualiseur de sous-réseaux
    this.subnetSection = document.createElement('section');
    this.subnetSection.className = 'subnet-section';
    this.subnetSection.hidden = true;

    this.subnetHeader = document.createElement('div');
    this.subnetHeader.className = 'subnet-header';
    this.subnetTitle = document.createElement('h3');
    this.subnetHint = document.createElement('span');
    this.subnetHint.className = 'subnet-hint';
    this.subnetHeader.append(this.subnetTitle, this.subnetHint);

    this.subnetTrack = document.createElement('div');
    this.subnetTrack.className = 'subnet-track';

    this.subnetSection.append(this.subnetHeader, this.subnetTrack);
    this.container.appendChild(this.subnetSection);

    // 4. Comparatif Récapitulatif (/24 vs /25 vs /26)
    this.recapSection = document.createElement('section');
    this.recapSection.className = 'recap-section';
    this.recapSection.hidden = true;

    this.recapTitle = document.createElement('h3');
    this.recapTitle.className = 'recap-title';
    this.recapTitle.textContent = 'Découpage du 4e octet (0–255) — sélectionner un masque';
    this.recapSection.appendChild(this.recapTitle);

    const recapList = document.createElement('div');
    recapList.className = 'recap-list';

    for (const row of RECAP_ROWS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `recap-row is-${row.color}`;
      btn.dataset.cidr = String(row.cidr);

      const label = document.createElement('span');
      label.className = 'recap-row-label';
      label.textContent = row.label;

      const bars = document.createElement('span');
      bars.className = 'recap-row-bars';

      const step = 256 / row.blocks;
      const rowBlocks = [];
      for (let b = 0; b < row.blocks; b++) {
        const start = b * step;
        const end = start + step - 1;

        const blockEl = document.createElement('span');
        blockEl.className = 'recap-bar-block';
        blockEl.textContent = `${start}–${end}`;
        bars.appendChild(blockEl);
        rowBlocks.push({ el: blockEl, start, end });
      }

      btn.append(label, bars);
      btn.addEventListener('click', () => {
        this.callbacks.onRecapSelect?.(row.cidr);
      });

      recapList.appendChild(btn);
      this.recapButtons.push({ btn, cidr: row.cidr, blocks: rowBlocks });
    }

    this.recapSection.appendChild(recapList);
    this.container.appendChild(this.recapSection);
  }

  _bindObservers() {
    this._rafLayoutId = null;
    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(() => {
        this._scheduleGeometrySync();
      });
      this._resizeObserver.observe(this.ribbonWrap);
    }

    this._onWindowResize = () => this._scheduleGeometrySync();
    window.addEventListener('resize', this._onWindowResize);
  }

  _scheduleGeometrySync() {
    if (this._rafLayoutId !== null) cancelAnimationFrame(this._rafLayoutId);
    this._rafLayoutId = requestAnimationFrame(() => {
      this._rafLayoutId = null;
      this._syncBarrierPosition();
      this._syncPinPosition();
    });
  }

  _renderInspectorEmpty() {
    const interactive = this.currentState?.interactiveBits;
    const interactiveMask = this.currentState?.interactiveMask;
    const showMaskRow = this.currentState?.showMaskRow;
    this.bitInspector.classList.remove('has-bit');
    if (interactive && interactiveMask && showMaskRow) {
      this.bitInspector.textContent =
        'Survolez ou sélectionnez un cube (Tab / clic) pour modifier l’IP ou déplacer le masque';
    } else {
      this.bitInspector.textContent = interactive
        ? 'Survolez ou sélectionnez un cube (Tab / clic) pour voir son poids ou inverser le bit'
        : 'Survolez ou sélectionnez un cube avec Tab pour inspecter son poids binaire et son rôle';
    }
  }

  _inspectBit(bitIndex) {
    this.inspectedTarget = { type: 'ip', index: bitIndex };
    const node = this.bitNodes[bitIndex];
    if (!node || !this.currentState) return;

    const { data, showBarrier, interactiveBits } = this.currentState;
    const isNetwork = showBarrier ? bitIndex < data.cidr : false;
    const roleText = showBarrier
      ? isNetwork
        ? 'Bit Réseau (fixe)'
        : 'Bit Hôte (libre)'
      : 'Bit IPv4';

    this.bitInspector.classList.add('has-bit');
    this.bitInspector.innerHTML = '';

    const strongPos = document.createElement('strong');
    strongPos.textContent = `IP • Octet ${node.octetIndex + 1} • Bit ${node.bitInOctet + 1}`;

    const weightSpan = document.createElement('span');
    weightSpan.textContent = ` (poids ${node.weight}) — Valeur `;

    const strongVal = document.createElement('strong');
    strongVal.textContent = String(node.value);

    const roleSpan = document.createElement('span');
    roleSpan.textContent = ` — ${roleText}`;

    this.bitInspector.append(strongPos, weightSpan, strongVal, roleSpan);

    if (interactiveBits) {
      const hintSpan = document.createElement('span');
      hintSpan.className = 'inspector-action';
      hintSpan.textContent = ' • Clic pour inverser';
      this.bitInspector.appendChild(hintSpan);
    }
  }

  _inspectMaskBit(bitIndex) {
    this.inspectedTarget = { type: 'mask', index: bitIndex };
    const node = this.maskNodes[bitIndex];
    if (!node || !this.currentState) return;

    const { interactiveMask } = this.currentState;
    const roleText =
      node.value === 1 ? '1 (garde le bit Réseau)' : '0 (bit Hôte libre)';

    this.bitInspector.classList.add('has-bit');
    this.bitInspector.innerHTML = '';

    const strongPos = document.createElement('strong');
    strongPos.textContent = `Masque • Octet ${node.octetIndex + 1} • Bit ${node.bitInOctet + 1}`;

    const weightSpan = document.createElement('span');
    weightSpan.textContent = ` (poids ${node.weight}) — `;

    const strongRole = document.createElement('strong');
    strongRole.textContent = roleText;

    this.bitInspector.append(strongPos, weightSpan, strongRole);

    if (interactiveMask) {
      const hintSpan = document.createElement('span');
      hintSpan.className = 'inspector-action';
      hintSpan.textContent = ' • Clic pour placer le masque ici';
      this.bitInspector.appendChild(hintSpan);
    }
  }

  _clearInspect(type, bitIndex) {
    if (this.inspectedTarget?.type === type && this.inspectedTarget.index === bitIndex) {
      this.inspectedTarget = null;
      this._renderInspectorEmpty();
    }
  }

  /**
   * Met à jour l'ensemble de la visualisation HTML/CSS 3D à partir de l'état courant.
   */
  applyState({
    data,
    displayMode = 'ip',
    showBarrier = true,
    showMaskRow = false,
    showSubnets = true,
    showRecap = false,
    focusCriticalOctet = false,
    interactiveBits = false,
    interactiveMask = false,
    interactiveSubnets = false,
    canResetExample = false
  }) {
    const safeData = data || calculateCidr('192.168.1.42', 24);
    const prevState = this.currentState;
    this.currentState = {
      data: safeData,
      displayMode,
      showBarrier,
      showMaskRow,
      showSubnets,
      showRecap,
      focusCriticalOctet,
      interactiveBits,
      interactiveMask,
      interactiveSubnets,
      canResetExample
    };

    // Sélection du vecteur de 32 bits et des octets à afficher
    let bits;
    let octets;
    let modeLabel = 'IP choisie';
    let modeTone = 'ip';

    switch (displayMode) {
      case 'network':
        bits = safeData.networkBits;
        octets = safeData.netOctets;
        modeLabel = 'Adr. Réseau';
        modeTone = 'netaddr';
        break;
      case 'broadcast':
        bits = safeData.broadcastBits;
        octets = safeData.bcastOctets;
        modeLabel = 'Diffusion';
        modeTone = 'bcast';
        break;
      case 'firstHost':
        bits = safeData.firstHostBits;
        octets = safeData.firstHost.split('.').map(Number);
        modeLabel = '1ère util.';
        modeTone = 'usable';
        break;
      case 'lastHost':
        bits = safeData.lastHostBits;
        octets = safeData.lastHost.split('.').map(Number);
        modeLabel = 'Dernière util.';
        modeTone = 'usable';
        break;
      case 'ip':
      default:
        bits = safeData.ipBits;
        octets = safeData.octets;
        modeLabel = 'IP choisie';
        modeTone = 'ip';
        break;
    }

    // 0. Mode pill, mask pill & reset button
    this.modePill.dataset.tone = modeTone;
    this.modePillLabel.textContent = modeLabel;
    this.modePillAddr.textContent = `${octets.join('.')} /${safeData.cidr}`;

    this.maskPill.hidden = !showMaskRow;
    this.maskPillAddr.textContent = safeData.mask;

    this.rowTagMask.hidden = !showMaskRow;
    for (const dotMask of this.dotMaskEls) {
      dotMask.hidden = !showMaskRow;
    }

    this.resetBtn.hidden = !canResetExample;

    // 1. Calculer combien de bits changent pour adapter le décalage domino
    const changedIndices = [];
    const changedMaskIndices = [];
    if (this.hasRendered) {
      for (let i = 0; i < 32; i++) {
        if (this.bitNodes[i].value !== bits[i]) {
          changedIndices.push(i);
        }
        if (this.maskNodes[i].value !== safeData.maskBits[i]) {
          changedMaskIndices.push(i);
        }
      }
    }

    const useStagger = changedIndices.length > 1;
    const changeOrderMap = new Map();
    changedIndices.forEach((bitIdx, order) => changeOrderMap.set(bitIdx, order));

    const useMaskStagger = changedMaskIndices.length > 1;
    const maskOrderMap = new Map();
    changedMaskIndices.forEach((bitIdx, order) => maskOrderMap.set(bitIdx, order));

    // 2. Mise à jour des 32 cubes IP
    for (let i = 0; i < 32; i++) {
      const node = this.bitNodes[i];
      const nextVal = bits[i];
      const isNetworkBit = i < safeData.cidr;

      let role;
      if (!showBarrier) {
        role = 'neutral';
      } else if (isNetworkBit) {
        role = 'network';
      } else if (displayMode === 'network') {
        role = 'netAddr';
      } else if (displayMode === 'broadcast') {
        role = 'broadcast';
      } else if (displayMode === 'firstHost' || displayMode === 'lastHost') {
        role = 'usable';
      } else {
        role = 'host';
      }

      const highlighted =
        showBarrier &&
        ((displayMode === 'network' && !isNetworkBit) ||
          (displayMode === 'broadcast' && !isNetworkBit) ||
          ((displayMode === 'firstHost' || displayMode === 'lastHost') && i === 31));

      if (!this.hasRendered) {
        node.rotStep = nextVal;
      } else if (node.value !== nextVal) {
        node.rotStep += 1;
      }

      const delayMs = useStagger && changeOrderMap.has(i) ? Math.min(changeOrderMap.get(i) * 28, 280) : 0;

      node.value = nextVal;
      node.role = role;
      node.highlighted = highlighted;

      node.cell.dataset.role = role;
      node.cell.classList.toggle('is-one', nextVal === 1);
      node.cell.classList.toggle('is-highlighted', highlighted);
      node.cell.classList.toggle('is-interactive', interactiveBits);

      if (interactiveBits) {
        node.cell.removeAttribute('aria-disabled');
      } else {
        node.cell.setAttribute('aria-disabled', 'true');
      }

      node.cube.style.setProperty('--rot-step', String(node.rotStep));
      node.cube.style.setProperty('--flip-delay', `${delayMs}ms`);

      const roleTagText = role === 'neutral' ? '' : role === 'network' || role === 'netAddr' ? 'R' : 'H';
      for (const tag of node.roleTags) {
        tag.textContent = roleTagText;
      }

      const roleDesc = ROLE_LABELS[role] || 'Bit';
      const actionDesc = interactiveBits ? ', cliquer pour inverser' : '';
      node.cell.setAttribute(
        'aria-label',
        `IP, octet ${node.octetIndex + 1}, bit ${node.bitInOctet + 1}, poids ${node.weight}, valeur ${nextVal}, ${roleDesc}${actionDesc}`
      );
    }

    // 3. Mise à jour des 32 cubes Masque
    for (let i = 0; i < 32; i++) {
      const mNode = this.maskNodes[i];
      const nextMaskVal = safeData.maskBits[i];

      if (!this.hasRendered) {
        mNode.rotStep = nextMaskVal;
      } else if (mNode.value !== nextMaskVal) {
        mNode.rotStep += 1;
      }

      const delayMs = useMaskStagger && maskOrderMap.has(i) ? Math.min(maskOrderMap.get(i) * 24, 240) : 0;

      mNode.value = nextMaskVal;
      mNode.cell.dataset.role = nextMaskVal === 1 ? 'network' : 'neutral';
      mNode.cell.classList.toggle('is-one', nextMaskVal === 1);
      mNode.cell.classList.toggle('is-interactive', interactiveMask);

      if (interactiveMask) {
        mNode.cell.removeAttribute('aria-disabled');
      } else {
        mNode.cell.setAttribute('aria-disabled', 'true');
      }

      mNode.cube.style.setProperty('--rot-step', String(mNode.rotStep));
      mNode.cube.style.setProperty('--flip-delay', `${delayMs}ms`);

      const maskRoleDesc = nextMaskVal === 1 ? 'bit Réseau (1)' : 'bit Hôte (0)';
      const actionDesc = interactiveMask ? ', cliquer pour placer le masque ici' : '';
      mNode.cell.setAttribute(
        'aria-label',
        `Masque, octet ${mNode.octetIndex + 1}, bit ${mNode.bitInOctet + 1}, poids ${mNode.weight}, valeur ${nextMaskVal}, ${maskRoleDesc}${actionDesc}`
      );
    }

    // 4. Octets : visibilité ligne masque + plaques décimales + mise en valeur de l'octet critique
    const crit = safeData.criticalOctetIndex;
    for (let o = 0; o < 4; o++) {
      const entry = this.octetPlates[o];
      const isCrit = o === crit;

      entry.group.classList.toggle('is-critical', focusCriticalOctet && isCrit);
      entry.group.classList.toggle('is-dimmed', focusCriticalOctet && !isCrit);

      this.maskContainers[o].hidden = !showMaskRow;
      entry.plateMask.hidden = !showMaskRow;
      if (showMaskRow) {
        entry.plateMask.textContent = `Masque : ${safeData.maskOctets[o]}`;
      }

      let plateTone = 'neutral';
      if (showBarrier) {
        if (o < crit) plateTone = 'network';
        else if (isCrit) plateTone = modeTone;
        else plateTone = 'host';
      }

      entry.plate.dataset.tone = plateTone;
      entry.plateValue.textContent = String(octets[o]);
      entry.plateSub.textContent = isCrit && showBarrier ? `Octet ${o + 1} • ${modeLabel}` : `Octet ${o + 1}`;
      entry.plateSum.textContent = `= ${formatOctetPowersSum(octets[o])}`;
    }

    // 5. Barrière CIDR
    this.barrierEl.classList.toggle('is-visible', showBarrier);
    this.barrierCidr.textContent = `/${safeData.cidr}`;
    this.barrierSub.textContent = `${safeData.hostBitsCount} bit${safeData.hostBitsCount > 1 ? 's' : ''} hôte`;

    // 6. Visualiseur de sous-réseaux
    const showSubnetPanel = showSubnets && !showRecap;
    this.subnetSection.hidden = !showSubnetPanel;
    if (showSubnetPanel) {
      this._renderSubnets(safeData, displayMode, interactiveSubnets);
    } else {
      this.pinState = null;
    }

    // 7. Vue récapitulatif /24 vs /25 vs /26
    this.recapSection.hidden = !showRecap;
    if (showRecap) {
      const fourthOctet = octets[3];
      this.recapTitle.textContent = `Découpage du 4e octet (0–255) pour .${fourthOctet} — sélectionner un masque`;
      for (const rowEntry of this.recapButtons) {
        const isSel = rowEntry.cidr === safeData.cidr;
        rowEntry.btn.classList.toggle('is-selected', isSel);
        rowEntry.btn.setAttribute('aria-pressed', String(isSel));
        for (const block of rowEntry.blocks) {
          block.el.classList.toggle('is-target', fourthOctet >= block.start && fourthOctet <= block.end);
        }
      }
    }

    // Mettre à jour l'inspecteur si un bit est actuellement survolé/focus
    if (this.inspectedTarget?.type === 'ip') {
      this._inspectBit(this.inspectedTarget.index);
    } else if (this.inspectedTarget?.type === 'mask' && showMaskRow) {
      this._inspectMaskBit(this.inspectedTarget.index);
    } else if (
      !prevState ||
      prevState.interactiveBits !== interactiveBits ||
      prevState.interactiveMask !== interactiveMask ||
      prevState.showMaskRow !== showMaskRow
    ) {
      this._renderInspectorEmpty();
    }

    // Retirer .is-init après le premier rendu pour activer les transitions suivantes
    if (!this.hasRendered) {
      this.hasRendered = true;
      requestAnimationFrame(() => {
        this.ribbonEl.classList.remove('is-init');
      });
    }

    this._scheduleGeometrySync();
  }

  _renderSubnets(data, displayMode, interactiveSubnets) {
    const sub = data.subnetsInOctet;
    const blocks = sub.blocks;

    this.subnetTitle.textContent = `Découpage de l’octet n°${sub.octetNumber} (0–255) — ${sub.totalBlocks} bloc${sub.totalBlocks > 1 ? 's' : ''} de ${sub.step}`;
    this.subnetHint.textContent = sub.isWindowed
      ? 'Fenêtre centrée autour du bloc actif'
      : interactiveSubnets
        ? 'Cliquez sur un bloc pour y déplacer l’IP'
        : '';

    this.subnetTrack.innerHTML = '';
    this.pinState = null;

    const criticalOctetVal =
      displayMode === 'network'
        ? data.netOctets[sub.octetIndex]
        : displayMode === 'broadcast'
          ? data.bcastOctets[sub.octetIndex]
          : displayMode === 'firstHost'
            ? Number(data.firstHost.split('.')[sub.octetIndex])
            : displayMode === 'lastHost'
              ? Number(data.lastHost.split('.')[sub.octetIndex])
              : data.octets[sub.octetIndex];

    const pinTitle =
      displayMode === 'network'
        ? `Réseau .${criticalOctetVal}`
        : displayMode === 'broadcast'
          ? `Diff .${criticalOctetVal}`
          : displayMode === 'firstHost'
            ? `1ère .${criticalOctetVal}`
            : displayMode === 'lastHost'
              ? `Dern. .${criticalOctetVal}`
              : `IP .${criticalOctetVal}`;

    const pinTone =
      displayMode === 'network'
        ? 'netaddr'
        : displayMode === 'broadcast'
          ? 'bcast'
          : displayMode === 'firstHost' || displayMode === 'lastHost'
            ? 'usable'
            : 'ip';

    for (const block of blocks) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'subnet-block' + (block.isActive ? ' is-active' : '');
      if (interactiveSubnets) {
        btn.classList.add('is-interactive');
      } else {
        btn.setAttribute('aria-disabled', 'true');
      }
      btn.dataset.tone = pinTone;

      const rangeEl = document.createElement('span');
      rangeEl.className = 'subnet-range';
      rangeEl.textContent = block.label;

      const subEl = document.createElement('span');
      subEl.className = 'subnet-sub';
      subEl.textContent = block.isActive ? `Bloc actif (pas ${sub.step})` : 'Autre sous-réseau';

      btn.append(rangeEl, subEl);

      if (block.isActive) {
        const capNet = document.createElement('span');
        capNet.className = 'cap-net';
        capNet.setAttribute('aria-hidden', 'true');

        const capBcast = document.createElement('span');
        capBcast.className = 'cap-bcast';
        capBcast.setAttribute('aria-hidden', 'true');

        const pin = document.createElement('span');
        pin.className = 'ip-pin';
        pin.dataset.tone = pinTone;

        const pinBadge = document.createElement('span');
        pinBadge.className = 'ip-pin-badge';
        pinBadge.textContent = pinTitle;

        const pinStem = document.createElement('span');
        pinStem.className = 'ip-pin-stem';

        pin.append(pinBadge, pinStem);
        btn.append(capNet, capBcast, pin);

        const rel = sub.step > 1 ? (criticalOctetVal - block.startVal) / (sub.step - 1) : 0.5;
        this.pinState = {
          blockEl: btn,
          pinEl: pin,
          badgeEl: pinBadge,
          rel: Math.max(0, Math.min(1, rel)),
          displayMode,
          step: sub.step
        };
      }

      btn.addEventListener('click', () => {
        if (!interactiveSubnets) return;
        this.callbacks.onSubnetBlockClick?.(block);
      });

      this.subnetTrack.appendChild(btn);
    }
  }

  _syncBarrierPosition() {
    if (!this.currentState) return;
    const { data, showMaskRow } = this.currentState;
    const cidr = data.cidr;
    const wrapRect = this.ribbonWrap.getBoundingClientRect();
    if (wrapRect.width === 0) return;

    let x = 0;
    let y = 0;
    let refIdx = 0;

    if (cidr <= 0) {
      refIdx = 0;
      const firstRect = this.bitNodes[0].cell.getBoundingClientRect();
      x = firstRect.left - wrapRect.left - 4;
      y = firstRect.top - wrapRect.top;
    } else if (cidr >= 32) {
      refIdx = 31;
      const lastRect = this.bitNodes[31].cell.getBoundingClientRect();
      x = lastRect.right - wrapRect.left + 4;
      y = lastRect.top - wrapRect.top;
    } else {
      refIdx = cidr - 1;
      const prevRect = this.bitNodes[cidr - 1].cell.getBoundingClientRect();
      const nextRect = this.bitNodes[cidr].cell.getBoundingClientRect();
      const sameRow = Math.abs(prevRect.top - nextRect.top) < prevRect.height * 0.6;
      if (sameRow) {
        x = (prevRect.right + nextRect.left) / 2 - wrapRect.left;
        y = prevRect.top - wrapRect.top;
      } else {
        x = prevRect.right - wrapRect.left + 4;
        y = prevRect.top - wrapRect.top;
      }
    }

    const ipRect = this.bitNodes[refIdx].cell.getBoundingClientRect();
    let h = ipRect.height + 20;
    if (showMaskRow) {
      const maskRect = this.maskNodes[refIdx].cell.getBoundingClientRect();
      if (maskRect.height > 0) {
        h = maskRect.bottom - ipRect.top + 14;
      }
    }

    this.barrierEl.style.setProperty('--barrier-x', `${Math.round(x)}px`);
    this.barrierEl.style.setProperty('--barrier-y', `${Math.round(y)}px`);
    this.barrierEl.style.setProperty('--barrier-h', `${Math.round(h)}px`);
  }

  _syncPinPosition() {
    if (!this.pinState) return;
    const { blockEl, pinEl, badgeEl, rel, displayMode, step } = this.pinState;
    const width = blockEl.clientWidth;
    if (width <= 0) return;

    let px;
    if (displayMode === 'network') {
      px = 6;
    } else if (displayMode === 'broadcast') {
      px = width - 6;
    } else if (displayMode === 'firstHost' && step > 2) {
      px = Math.max(20, 6 + rel * Math.max(0, width - 12));
    } else if (displayMode === 'lastHost' && step > 2) {
      px = Math.min(width - 20, 6 + rel * Math.max(0, width - 12));
    } else {
      px = 6 + rel * Math.max(0, width - 12);
    }

    let shift = 0;
    const trackRect = this.subnetTrack.getBoundingClientRect();
    const blockRect = blockEl.getBoundingClientRect();
    const badgeW = badgeEl.offsetWidth;
    if (trackRect.width > 0 && badgeW > 0) {
      const pinXViewport = blockRect.left + px;
      const halfBadge = badgeW / 2;
      if (pinXViewport - halfBadge < trackRect.left) {
        shift = trackRect.left - (pinXViewport - halfBadge);
      } else if (pinXViewport + halfBadge > trackRect.right) {
        shift = trackRect.right - (pinXViewport + halfBadge);
      }
      const maxShift = Math.max(0, halfBadge - 6);
      shift = Math.max(-maxShift, Math.min(maxShift, shift));
    }

    pinEl.style.setProperty('--pin-x', `${Math.round(px)}px`);
    badgeEl.style.setProperty('--badge-shift', `${Math.round(shift)}px`);
  }

  dispose() {
    if (this._rafLayoutId !== null) {
      cancelAnimationFrame(this._rafLayoutId);
      this._rafLayoutId = null;
    }
    this._resizeObserver?.disconnect();
    window.removeEventListener('resize', this._onWindowResize);
    this.container.innerHTML = '';
  }
}
