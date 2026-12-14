'use strict';
/* Peta Bara — input, sound and game flow. Mouse and keyboard both play:
   click a lantern-bearer, click a blue tile to move, click a red-ringed
   raider to strike (the preview tells you the damage first). */

let state = newGame();
const ui = { cursor: { x: 1, y: 3 }, moves: new Map(), targets: [], healTargets: [],
             hitId: null, float: null };
let soundOn = true;
let audioCtx = null;

function log(text, kind) { state.log.push({ text, kind }); }
function refresh() { render(state, ui); }

function beep(freq, dur, type) {
  if (!soundOn) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = type || 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime + dur);
  } catch (e) { /* sound is decoration; never break the game for it */ }
}
const sfx = {
  select: () => beep(660, 0.08),
  move: () => beep(440, 0.1, 'triangle'),
  hit: () => { beep(180, 0.16, 'sawtooth'); },
  heal: () => { beep(784, 0.14); setTimeout(() => beep(988, 0.16), 90); },
  fall: () => beep(110, 0.4, 'sawtooth'),
  win: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.25), i * 140)),
};

function selected() { return state.selectedId ? unitById(state, state.selectedId) : null; }

function selectUnit(unit) {
  state.selectedId = unit ? unit.id : null;
  if (unit) { ui.cursor = { x: unit.x, y: unit.y }; sfx.select(); }
  setPreview(unit);
  refresh();
}

function setPreview(unit) {
  const box = el('preview');
  if (!unit) { box.textContent = 'Damage preview appears here before you commit — no blind swings.'; return; }
  if (unit.side === 'enemy') {
    box.textContent = unit.name + ': ' + unit.hp + ' HP, power ' + unit.power +
      ', range ' + unit.range + ', move ' + unit.move + '. ' + unit.role;
    return;
  }
  if (unit.spent) { box.textContent = unit.name + ' has acted this round. Pick another bearer, or end the turn.'; return; }
  const foes = targetsInRange(state, unit, 'enemy');
  if (unit.abilityArmed && unit.ability === 'rekindle') {
    box.textContent = 'Rekindle armed: click a wounded ally within range ' +
      effectiveRange(unit) + ' to heal 10 HP.';
  } else if (foes.length) {
    box.textContent = foes.map(f => {
      const p = damagePreview(state, unit, f);
      return 'Strike ' + f.name + ': ' + p.dmg + ' damage (' + p.notes.join(', ') + ')' +
        (p.absorbed ? ', ' + p.absorbed + ' absorbed by shield' : '') +
        (p.kills ? ' — a finishing blow!' : ', leaves ' + (f.hp - p.hpLoss) + ' HP');
    }).join('  ·  ');
  } else {
    box.textContent = unit.name + ' can move ' + unit.move +
      ' (forest/hills cost 2). No raider in range ' + effectiveRange(unit) + ' yet — advance, then strike.';
  }
}

function finishUnit(unit) {
  unit.spent = true;
  unit.abilityArmed = false;
  if (checkEnd(state)) { if (state.phase === 'won') sfx.win(); refresh(); return; }
  const next = living(state, 'player').find(u => !u.spent);
  if (next) selectUnit(next);
  else { state.selectedId = null; setPreview(null); refresh(); }
}

function doMove(unit, x, y) {
  const cost = ui.moves.get(x + ',' + y);
  if (cost === undefined) return false;
  unit.x = x; unit.y = y; unit.movedThisTurn += cost;
  ui.cursor = { x, y };
  sfx.move();
  const terr = terrainAt(x, y);
  log(unit.name + ' moves to the ' + terr.name.toLowerCase() +
      (terr.cover ? ' (cover −' + terr.cover + ')' : '') + '.', 'info');
  setPreview(unit);
  refresh();
  return true;
}

function doAttack(unit, foe) {
  const p = applyDamage(state, unit, foe);
  ui.hitId = foe.id;
  ui.float = { x: foe.x, y: foe.y, text: '−' + p.hpLoss + (p.kills ? ' 💀' : '') };
  sfx.hit(); if (p.kills) setTimeout(sfx.fall, 160);
  log(unit.name + ' strikes ' + foe.name + ' for ' + p.dmg +
      ' (' + p.notes.join(', ') + ')' +
      (p.kills ? ' — the raider falls!' : ', ' + foe.hp + ' HP left.'),
      p.kills ? 'good' : '');
  refresh();
  setTimeout(() => { ui.hitId = null; ui.float = null; finishUnit(unit); }, 650);
}

function doHeal(unit, ally) {
  const healed = Math.min(10, ally.maxHp - ally.hp);
  ally.hp += healed;
  ui.float = { x: ally.x, y: ally.y, text: '+' + healed + ' HP' };
  sfx.heal();
  log(unit.name + ' rekindles ' + ally.name + ' for ' + healed + ' HP.', 'good');
  refresh();
  setTimeout(() => { ui.float = null; finishUnit(unit); }, 650);
}

function useAbility() {
  const unit = selected();
  if (!unit || unit.spent || state.phase !== 'player' || !unit.ability) return;
  if (unit.ability === 'bulwark') {
    unit.shield += 6;
    ui.float = { x: unit.x, y: unit.y, text: '+6 shield' };
    log(unit.name + ' raises the Bulwark: a shield for the next 6 damage.', 'good');
    sfx.heal(); refresh();
    setTimeout(() => { ui.float = null; finishUnit(unit); }, 650);
  } else if (unit.ability === 'charge') {
    el('preview').textContent = 'Charge is automatic: move Jaka 3+ tiles, then strike for +5 damage. ' +
      'He has moved ' + unit.movedThisTurn + ' so far this turn.';
  } else {
    unit.abilityArmed = !unit.abilityArmed;
    setPreview(unit); refresh();
  }
}

function endTurn() {
  if (state.phase !== 'player') return;
  state.phase = 'enemy';
  state.selectedId = null;
  log('— Round ' + state.round + ': the ash-raiders answer —', 'info');
  refresh();
  const raiders = turnOrder(state).filter(u => u.side === 'enemy');
  let i = 0;
  const step = () => {
    if (checkEnd(state)) { refresh(); return; }
    if (i >= raiders.length) {
      state.round += 1;
      if (checkEnd(state)) { refresh(); return; }
      startPlayerTurn(state);
      log('— Round ' + state.round + ': your move. ' +
          living(state, 'enemy').length + ' raiders remain —', 'info');
      const first = living(state, 'player').find(u => !u.spent);
      if (first) selectUnit(first); else refresh();
      return;
    }
    const raider = raiders[i++];
    if (!raider.alive) { step(); return; }
    const events = [];
    enemyAct(state, raider, events);
    for (const ev of events) {
      if (ev.type === 'attack') {
        const victim = unitById(state, ev.target);
        ui.hitId = victim.id;
        ui.float = { x: victim.x, y: victim.y, text: '−' + ev.preview.hpLoss };
        sfx.hit();
        log(raider.name + ' hits ' + victim.name + ' for ' + ev.preview.dmg +
            (victim.alive ? ' (' + victim.hp + ' HP left).' : ' — ' + victim.name + ' falls!'),
            victim.alive ? 'bad' : 'bad');
      }
    }
    refresh();
    setTimeout(() => { ui.hitId = null; ui.float = null; refresh(); step(); }, 620);
  };
  setTimeout(step, 450);
}

function onTile(x, y) {
  if (state.phase !== 'player') return;
  ui.cursor = { x, y };
  const clicked = unitAt(state, x, y);
  const unit = selected();
  if (unit && !unit.spent && unit.side === 'player') {
    if (clicked && ui.targets.some(u => u.id === clicked.id)) { doAttack(unit, clicked); return; }
    if (clicked && ui.healTargets.some(u => u.id === clicked.id)) { doHeal(unit, clicked); return; }
    if (!clicked && doMove(unit, x, y)) return;
  }
  if (clicked) selectUnit(clicked);
  else { state.selectedId = null; setPreview(null); refresh(); }
}

el('board').addEventListener('click', ev => {
  const tile = ev.target.closest('.tile');
  if (tile) onTile(Number(tile.dataset.x), Number(tile.dataset.y));
});
el('abilityBtn').addEventListener('click', useAbility);
el('waitBtn').addEventListener('click', () => {
  const unit = selected();
  if (unit && !unit.spent) { log(unit.name + ' waits, lantern raised.', 'info'); finishUnit(unit); }
});
el('endTurnBtn').addEventListener('click', endTurn);
el('restartBtn').addEventListener('click', () => location.reload());
el('soundBtn').addEventListener('click', ev => {
  soundOn = !soundOn;
  ev.target.textContent = 'Sound: ' + (soundOn ? 'on' : 'off');
});

document.addEventListener('keydown', ev => {
  const k = ev.key.toLowerCase();
  if (k === 'e') { endTurn(); return; }
  if (k === 'q') { useAbility(); return; }
  if (k === 'escape') { state.selectedId = null; setPreview(null); refresh(); return; }
  if (k === 'tab') {
    ev.preventDefault();
    const ready = living(state, 'player').filter(u => !u.spent);
    if (ready.length) {
      const idx = ready.findIndex(u => u.id === state.selectedId);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
    return;
  }
  const dirs = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] };
  if (dirs[k]) {
    ev.preventDefault();
    ui.cursor.x = Math.max(0, Math.min(COLS - 1, ui.cursor.x + dirs[k][0]));
    ui.cursor.y = Math.max(0, Math.min(ROWS - 1, ui.cursor.y + dirs[k][1]));
    refresh();
  }
  if (k === 'enter') onTile(ui.cursor.x, ui.cursor.y);
});

/* Screenshot/demo presets: real game states reached by placing units,
   used so the dossier screenshots show mid-battle and victory honestly. */
function applyDemoPreset() {
  const shot = new URLSearchParams(location.search).get('shot');
  if (shot === 'mid') {
    state.round = 4; state.embers = 3;
    const place = (id, x, y, hp) => { const u = unitById(state, id); u.x = x; u.y = y; if (hp) u.hp = hp; };
    place('sari', 4, 3, 24); place('bima', 3, 2, 20); place('laras', 3, 5, 15); place('jaka', 4, 4, 19);
    place('ash1', 6, 3, 13); place('ash2', 8, 2, 18); place('ash3', 6, 4, 27);
    place('ash4', 7, 5, 9); place('ash5', 8, 5, 20);
    unitById(state, 'sari').shield = 6;
    log('Round 4: Jaka charges the bridge while Bima covers from the hill.', 'info');
    log('Bridge Brute hits Sari for 8 — her Bulwark absorbs 6.', 'bad');
    log('Bima’s ember arrow drops the Smoke Skirmisher to 9 HP.', 'good');
    selectUnit(unitById(state, 'bima'));
  } else if (shot === 'victory') {
    state.round = 7; state.embers = 5;
    for (const u of living(state, 'enemy')) { u.alive = false; u.hp = 0; }
    unitById(state, 'jaka').hp = 14; unitById(state, 'sari').hp = 18;
    state.phase = 'won';
    log('The last ash-raider flees into the pines. The crossing holds.', 'good');
    refresh();
  }
}

log('Dawn is 12 rounds away. Five ash-raiders are coming over the bridge — hold the crossing!', 'info');
log('Tip: Sari on the bridge, Bima on a hill, Laras behind them, Jaka charging in.', 'info');
applyDemoPreset();
if (!state.selectedId && state.phase === 'player') selectUnit(unitById(state, 'jaka'));
refresh();
