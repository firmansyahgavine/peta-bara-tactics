'use strict';
/* Peta Bara — rendering. Draws the grid, units, highlights, turn order,
   unit card and battle log from engine state. No rules live here. */

const el = id => document.getElementById(id);

function render(state, ui) {
  el('roundLabel').textContent = Math.min(state.round, MAX_ROUNDS) + ' / ' + MAX_ROUNDS;
  el('emberLabel').textContent = state.embers;
  el('phaseLabel').textContent =
    state.phase === 'player' ? 'Your move' :
    state.phase === 'enemy' ? 'Ash-raiders move…' :
    state.phase === 'won' ? 'Dawn — you held!' : 'The crossing went dark';

  renderBoard(state, ui);
  renderTurnOrder(state);
  renderUnitCard(state, ui);
  renderLog(state);
  renderBanner(state);
}

function renderBoard(state, ui) {
  const board = el('board');
  board.innerHTML = '';
  const selected = state.selectedId ? unitById(state, state.selectedId) : null;
  const moves = selected && !selected.spent && state.phase === 'player'
    ? reachableTiles(state, selected) : new Map();
  let targets = [], healTargets = [];
  if (selected && !selected.spent && state.phase === 'player') {
    if (selected.abilityArmed && selected.ability === 'rekindle') {
      healTargets = targetsInRange(state, selected, 'player')
        .filter(u => u.id !== selected.id && u.hp < u.maxHp);
    } else {
      targets = targetsInRange(state, selected, 'enemy');
    }
  }
  ui.moves = moves; ui.targets = targets; ui.healTargets = healTargets;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const terr = terrainAt(x, y);
      const tile = document.createElement('div');
      tile.className = 'tile ' + terr.key + ((x + y) % 2 ? ' alt' : '');
      tile.dataset.x = x; tile.dataset.y = y;
      tile.setAttribute('role', 'gridcell');
      tile.title = terr.name + (terr.cover ? ' — cover −' + terr.cover + ' damage' : '');
      if (moves.has(x + ',' + y)) tile.classList.add('move');
      if (targets.some(u => u.x === x && u.y === y)) tile.classList.add('target');
      if (healTargets.some(u => u.x === x && u.y === y)) tile.classList.add('heal-target');
      if (selected && selected.x === x && selected.y === y) tile.classList.add('selected');
      if (ui.cursor && ui.cursor.x === x && ui.cursor.y === y) tile.classList.add('cursor');

      if (terr.glyph) {
        const g = document.createElement('div');
        g.className = 'glyph'; g.textContent = terr.glyph;
        tile.appendChild(g);
      }
      const unit = unitAt(state, x, y);
      if (unit) {
        const tag = document.createElement('div');
        tag.className = 'unit-tag';
        tag.textContent = unit.side === 'player' ? unit.name.split(' ')[0] : 'Ash';
        tile.appendChild(tag);
        const face = document.createElement('div');
        face.className = 'unit ' + unit.side + (unit.spent && unit.side === 'player' ? ' spent' : '');
        if (ui.hitId === unit.id) face.classList.add('hit');
        face.textContent = unit.icon;
        face.title = unit.name + ' — ' + unit.hp + '/' + unit.maxHp + ' HP';
        tile.appendChild(face);
        const bar = document.createElement('div');
        bar.className = 'hpbar' + (unit.hp <= unit.maxHp * 0.35 ? ' low' : '');
        const fill = document.createElement('i');
        fill.style.width = Math.max(0, unit.hp / unit.maxHp * 100) + '%';
        bar.appendChild(fill);
        tile.appendChild(bar);
      }
      if (ui.float && ui.float.x === x && ui.float.y === y) {
        const f = document.createElement('div');
        f.className = 'float'; f.textContent = ui.float.text;
        tile.appendChild(f);
      }
      board.appendChild(tile);
    }
  }
}

function renderTurnOrder(state) {
  const list = el('turnOrder');
  list.innerHTML = '';
  const selected = state.selectedId;
  for (const u of turnOrder(state)) {
    const li = document.createElement('li');
    if (u.id === selected) li.className = 'now';
    else if (u.side === 'player' && u.spent) li.className = 'done';
    li.innerHTML = '';
    const left = document.createElement('span');
    left.textContent = u.icon + ' ' + u.name;
    const right = document.createElement('span');
    right.className = 'side-tag';
    right.textContent = (u.side === 'player' ? 'YOU' : 'ASH') +
      ' · SPD ' + u.speed + ' · ' + u.hp + ' HP' +
      (u.side === 'player' && u.spent ? ' · done' : '');
    li.append(left, right);
    list.appendChild(li);
  }
  for (const u of state.units.filter(u => !u.alive)) {
    const li = document.createElement('li');
    li.className = 'dead';
    li.textContent = u.icon + ' ' + u.name + ' — fallen';
    list.appendChild(li);
  }
}

function renderUnitCard(state, ui) {
  const u = state.selectedId ? unitById(state, state.selectedId) : null;
  const abilityBtn = el('abilityBtn'), waitBtn = el('waitBtn');
  if (!u) {
    el('unitName').textContent = 'Choose a lantern-bearer';
    el('unitRole').textContent =
      'Click a blue unit. Blue tiles are moves, red rings are targets in range. Terrain changes both.';
    el('unitStats').innerHTML = '';
    abilityBtn.disabled = true; waitBtn.disabled = true;
    return;
  }
  el('unitName').textContent = u.icon + ' ' + u.name;
  el('unitRole').textContent = u.role;
  const terr = terrainAt(u.x, u.y);
  const stats = [
    ['HP', u.hp + ' / ' + u.maxHp + (u.shield ? ' (+' + u.shield + '🛡️)' : '')],
    ['Move', u.move], ['Range', effectiveRange(u)],
    ['Power', u.power + (u.emberBonus ? ' +' + u.emberBonus : '')],
    ['Speed', u.speed], ['Terrain', terr.name],
  ];
  el('unitStats').innerHTML = stats.map(([k, v]) =>
    '<div><label>' + k + '</label><strong>' + v + '</strong></div>').join('');
  const usable = state.phase === 'player' && u.side === 'player' && !u.spent;
  abilityBtn.disabled = !usable || !u.ability;
  abilityBtn.textContent = u.abilityArmed ? 'Ability armed ✓' :
    ({ 'bulwark': 'Bulwark (Q)', 'ember-arrow': 'Ember Arrow (Q)',
       'rekindle': 'Rekindle (Q)', 'charge': 'Charge is automatic' }[u.ability] || 'Ability');
  waitBtn.disabled = !usable;
  el('endTurnBtn').disabled = state.phase !== 'player';
}

function renderLog(state) {
  const log = el('log');
  log.innerHTML = '';
  for (const entry of state.log.slice(-14).reverse()) {
    const li = document.createElement('li');
    li.className = entry.kind || '';
    li.textContent = entry.text;
    log.appendChild(li);
  }
}

function renderBanner(state) {
  const banner = el('banner');
  if (state.phase === 'won') {
    banner.className = 'banner';
    banner.innerHTML = '<div><h2>🌅 DAWN BREAKS</h2><p>Every ash-raider is driven from the crossing. ' +
      'The lanterns still burn — ' + living(state, 'player').length + ' of 4 bearers standing, ' +
      state.embers + ' embers gathered, victory in round ' + state.round + '.</p>' +
      '<button onclick="location.reload()">Play again</button></div>';
  } else if (state.phase === 'lost') {
    banner.className = 'banner';
    banner.innerHTML = '<div><h2>🌑 THE CROSSING WENT DARK</h2><p>' +
      (state.round > MAX_ROUNDS
        ? 'Twelve rounds passed and the raiders still hold the far bank.'
        : 'The last lantern-bearer fell in round ' + state.round + '.') +
      ' Use the forest for cover, the hills for range, and the bridge as a choke point.</p>' +
      '<button onclick="location.reload()">Try again</button></div>';
  } else {
    banner.className = 'banner hidden';
    banner.innerHTML = '';
  }
}
