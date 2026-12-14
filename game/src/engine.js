'use strict';
/* Peta Bara — rules engine. Pure state transitions, no DOM:
   movement (Dijkstra over terrain costs), combat with cover and shields,
   abilities, the enemy AI, and win/lose detection. Deterministic:
   the same clicks always produce the same battle (no Math.random). */

function freshUnit(spec, side) {
  return Object.assign({}, spec, {
    side, maxHp: spec.hp, shield: 0, spent: false,
    movedThisTurn: 0, emberBonus: 0, abilityArmed: false, alive: true,
  });
}

function newGame() {
  return {
    round: 1,
    phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    units: PLAYER_UNITS.map(u => freshUnit(u, 'player'))
      .concat(ENEMY_UNITS.map(u => freshUnit(u, 'enemy'))),
    selectedId: null,
    embers: 0,
    log: [],
  };
}

function unitById(state, id) { return state.units.find(u => u.id === id) || null; }
function living(state, side) { return state.units.filter(u => u.alive && u.side === side); }
function unitAt(state, x, y) {
  return state.units.find(u => u.alive && u.x === x && u.y === y) || null;
}
function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

/* Turn order is by speed, fastest first; ties go to the player. */
function turnOrder(state) {
  return state.units.filter(u => u.alive).slice().sort((a, b) =>
    (b.speed - a.speed) || (a.side === b.side ? a.id.localeCompare(b.id) : a.side === 'player' ? -1 : 1));
}

/* Dijkstra from the unit's tile. Occupied tiles block passage and landing;
   forest and hills cost 2, the river is impassable. Returns Map "x,y" -> cost. */
function reachableTiles(state, unit) {
  const dist = new Map();
  const key = (x, y) => x + ',' + y;
  dist.set(key(unit.x, unit.y), 0);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > dist.get(key(cur.x, cur.y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      const terr = terrainAt(nx, ny);
      if (!terr || !terr.passable) continue;
      const occupant = unitAt(state, nx, ny);
      if (occupant && occupant.id !== unit.id) continue;
      const next = cur.cost + terr.moveCost;
      if (next > unit.move) continue;
      if (next < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), next);
        queue.push({ x: nx, y: ny, cost: next });
      }
    }
  }
  dist.delete(key(unit.x, unit.y));
  return dist;
}

/* Archers on a hill shoot one tile farther — positioning matters. */
function effectiveRange(unit) {
  const terr = terrainAt(unit.x, unit.y);
  return unit.range + (unit.range >= 3 && terr && terr.key === 'hill' ? 1 : 0);
}

function targetsInRange(state, unit, sideWanted) {
  return state.units.filter(u => u.alive && u.side === sideWanted &&
    manhattan(unit, u) <= effectiveRange(unit) && manhattan(unit, u) >= 1);
}

/* The exact damage a strike would deal, and why — shown before committing. */
function damagePreview(state, attacker, defender) {
  const terr = terrainAt(defender.x, defender.y);
  let dmg = attacker.power + (attacker.emberBonus || 0);
  const notes = [attacker.power + ' power'];
  if (attacker.emberBonus) notes.push('+' + attacker.emberBonus + ' shrine ember');
  if (attacker.abilityArmed && attacker.ability === 'ember-arrow') {
    dmg += 4; notes.push('+4 ember arrow, ignores cover');
  } else if (terr && terr.cover) {
    dmg -= terr.cover; notes.push('−' + terr.cover + ' ' + terr.name.toLowerCase() + ' cover');
  }
  if (attacker.ability === 'charge' && attacker.movedThisTurn >= 3) {
    dmg += 5; notes.push('+5 charge (moved ' + attacker.movedThisTurn + ')');
  }
  dmg = Math.max(1, dmg);
  const absorbed = Math.min(defender.shield, dmg);
  return { dmg, absorbed, hpLoss: dmg - absorbed, notes,
           kills: defender.hp - (dmg - absorbed) <= 0 };
}

function applyDamage(state, attacker, defender) {
  const p = damagePreview(state, attacker, defender);
  defender.shield -= p.absorbed;
  defender.hp -= p.hpLoss;
  if (defender.hp <= 0) { defender.hp = 0; defender.alive = false; }
  return p;
}

function checkEnd(state) {
  if (living(state, 'enemy').length === 0) state.phase = 'won';
  else if (living(state, 'player').length === 0) state.phase = 'lost';
  else if (state.round > MAX_ROUNDS) state.phase = 'lost';
  return state.phase === 'won' || state.phase === 'lost';
}

/* ---- enemy AI: advance toward the weakest reachable lantern-bearer,
   prefer finishing blows, keep archers at range, use cover when free. ---- */
function enemyAct(state, unit, events) {
  const foes = living(state, 'player');
  if (!foes.length) return;
  let targets = targetsInRange(state, unit, 'player');
  if (!targets.length) {
    const reach = reachableTiles(state, unit);
    let best = null;
    for (const [k, cost] of reach) {
      const [x, y] = k.split(',').map(Number);
      const terr = terrainAt(x, y);
      for (const foe of foes) {
        const d = Math.abs(x - foe.x) + Math.abs(y - foe.y);
        const inRange = d >= 1 && d <= unit.range + (unit.range >= 3 && terr.key === 'hill' ? 1 : 0);
        // score: can shoot > closer to a foe > cover > cheaper move
        const score = (inRange ? 1000 : 0) - d * 10 + terr.cover * 3 - cost;
        if (!best || score > best.score) best = { x, y, score, cost };
      }
    }
    if (best) {
      unit.x = best.x; unit.y = best.y; unit.movedThisTurn = best.cost;
      events.push({ type: 'move', unit: unit.id });
    }
    targets = targetsInRange(state, unit, 'player');
  }
  if (targets.length) {
    targets.sort((a, b) => {
      const pa = damagePreview(state, unit, a), pb = damagePreview(state, unit, b);
      return (pb.kills - pa.kills) || (a.hp - b.hp);
    });
    const victim = targets[0];
    const p = applyDamage(state, unit, victim);
    events.push({ type: 'attack', unit: unit.id, target: victim.id, preview: p });
  }
  unit.spent = true;
}

function startPlayerTurn(state) {
  state.phase = 'player';
  for (const u of living(state, 'player')) {
    u.spent = false; u.movedThisTurn = 0; u.abilityArmed = false;
    const terr = terrainAt(u.x, u.y);
    u.emberBonus = terr && terr.key === 'shrine' ? 2 : 0;
    if (u.emberBonus) state.embers += 1;
  }
}
