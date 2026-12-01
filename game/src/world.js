// Emberfall Isle — the world: terrain, resources, wolves, buildings, and the rules that
// move them. Pure state plus one fixed step; drawing lives in render.js.
import { WORLD, DAY_LENGTH, PLAYER, WOLF, COSTS, BUILD, FOOD, NODE_HITS, NODE_REGROW, STEP } from './config.js';
import { createRandom } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_VENT = 'vent';
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_PICKUP = 4;
export const EVENT_BUILD = 8;

const RESOURCE_YIELD = { tree: 'wood', rock: 'stone', bush: 'berry' };
const RESOURCE_COUNT = { tree: 1, rock: 1, bush: 2 };

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh island from a seed: terrain patches, resource nodes, ember vents, one keeper. */
export function createWorld(random) {
  const state = {
    random,
    time: 0, // seconds since dawn of day 1
    day: 1,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2, vx: 0, vy: 0,
      facing: 0, moving: false, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      gatherTarget: null, gatherProgress: 0, attackCooldown: 0, hurtFlash: 0,
    },
    inventory: { wood: 0, stone: 0, berry: 0, meat: 0 },
    nodes: [],
    wolves: [],
    buildings: [],
    particles: [],
    toasts: [],
    floaters: [],
    gathered: 0,
    built: 0,
    wolvesSlain: 0,
    wolfSpawnTimer: 8,
    ashTimer: 0,
    over: false,
  };
  scatterNodes(state);
  return {
    state,
    reset() {
      const fresh = createWorld(state.random);
      Object.keys(state).forEach((key) => delete state[key]);
      Object.assign(state, fresh.state);
    },
    step(dt, input) {
      return step(state, dt, input);
    },
  };

  function scatterNodes(s) {
    const r = s.random;
    const spots = [];
    for (let i = 0; i < 260; i += 1) {
      spots.push({ x: r.range(90, WORLD.width - 90), y: r.range(90, WORLD.height - 90) });
    }
    let made = 0;
    for (const spot of spots) {
      if (made >= 64) break;
      if (spots.some((o) => o !== spot && distance(o.x, o.y, spot.x, spot.y) < 70)) continue;
      const roll = r.next();
      const kind = roll < 0.42 ? KIND_TREE : roll < 0.72 ? KIND_ROCK : roll < 0.94 ? KIND_BUSH : KIND_VENT;
      s.nodes.push({ kind, x: spot.x, y: spot.y, hits: NODE_HITS, regrow: 0, sway: r.range(0, Math.PI * 2) });
      made += 1;
    }
    // A starter cluster near the keeper so the first minute always has something to gather.
    const cx = WORLD.width / 2;
    const cy = WORLD.height / 2;
    s.nodes.push({ kind: KIND_TREE, x: cx - 120, y: cy - 80, hits: NODE_HITS, regrow: 0, sway: 0 });
    s.nodes.push({ kind: KIND_TREE, x: cx + 140, y: cy + 60, hits: NODE_HITS, regrow: 0, sway: 1 });
    s.nodes.push({ kind: KIND_ROCK, x: cx + 90, y: cy - 130, hits: NODE_HITS, regrow: 0, sway: 2 });
    s.nodes.push({ kind: KIND_BUSH, x: cx - 90, y: cy + 120, hits: NODE_HITS, regrow: 0, sway: 3 });
    s.nodes.push({ kind: KIND_BUSH, x: cx + 170, y: cy - 40, hits: NODE_HITS, regrow: 0, sway: 4 });
  }
}

/** 0 = high noon … 1 = deep night. Dawn starts the clock. */
export function daylight(time) {
  const t = (time / DAY_LENGTH) % 1;
  if (t < 0.42) return 1;
  if (t < 0.55) return 1 - (t - 0.42) / 0.13;
  if (t < 0.92) return 0;
  return (t - 0.92) / 0.08;
}

export function isNight(time) {
  return daylight(time) < 0.25;
}

function addToast(state, text) {
  state.toasts.push({ text, ttl: 3 });
  if (state.toasts.length > 4) state.toasts.shift();
}

function addFloater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, ttl: 1.1 });
}

function nearestNode(state, kind) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (node.hits <= 0) continue;
    if (kind && node.kind !== kind) continue;
    const d = distance(p.x, p.y, node.x, node.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best === null ? null : { node: best, d: bestD };
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const wolf of state.wolves) {
    const d = distance(p.x, p.y, wolf.x, wolf.y);
    if (d < bestD) { bestD = d; best = wolf; }
  }
  return best === null ? null : { wolf: best, d: bestD };
}

function nearFire(state, radius) {
  for (const b of state.buildings) {
    if (b.type !== 'campfire') continue;
    if (distance(state.player.x, state.player.y, b.x, b.y) < radius) return b;
  }
  return null;
}

function insideShelter(state) {
  for (const b of state.buildings) {
    if (b.type === 'shelter' && distance(state.player.x, state.player.y, b.x, b.y) < BUILD.shelterRadius) return true;
  }
  return false;
}

function blockedByWall(state, x, y, radius) {
  for (const b of state.buildings) {
    if (b.type === 'wall' && distance(x, y, b.x, b.y) < BUILD.wallRadius + radius) return true;
  }
  return false;
}

function tryGather(state, input) {
  const p = state.player;
  const target = nearestNode(state, null);
  if (target === null || target.d > PLAYER.gatherRange) {
    p.gatherTarget = null;
    p.gatherProgress = 0;
    return 0;
  }
  const node = target.node;
  p.gatherTarget = node;
  p.gatherProgress += STEP;
  if (p.gatherProgress < PLAYER.gatherTime) return 0;
  p.gatherProgress = 0;
  node.hits -= 1;
  if (node.hits <= 0) node.regrow = NODE_REGROW;
  const item = RESOURCE_YIELD[node.kind];
  const count = RESOURCE_COUNT[node.kind];
  state.inventory[item] += count;
  state.gathered += count;
  addFloater(state, node.x, node.y - 24, `+${count} ${item}`, '#ffe9a8');
  addToast(state, `Gathered ${count} ${item}`);
  return EVENT_PICKUP;
}

function tryAttack(state) {
  const p = state.player;
  if (p.attackCooldown > 0) return 0;
  p.attackCooldown = PLAYER.attackCooldown;
  const near = nearestWolf(state);
  if (near === null || near.d > PLAYER.attackRange + WOLF.radius) return 0;
  const wolf = near.wolf;
  const angle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
  let diff = Math.abs(angle - p.facing);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  if (diff > PLAYER.swingArc) return 0;
  wolf.health -= PLAYER.attackDamage;
  addFloater(state, wolf.x, wolf.y - 20, `-${PLAYER.attackDamage}`, '#ff9d7a');
  if (wolf.health <= 0) {
    state.wolves = state.wolves.filter((w) => w !== wolf);
    state.wolvesSlain += 1;
    state.inventory.meat += 1;
    addFloater(state, wolf.x, wolf.y - 34, '+1 meat', '#ffb3a0');
    addToast(state, 'Wolf driven off — +1 meat');
  }
  return EVENT_HIT;
}

function tryEat(state) {
  const inv = state.inventory;
  const p = state.player;
  if (p.hunger >= PLAYER.maxHunger) return 0;
  if (inv.meat > 0) {
    inv.meat -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.meat);
    addFloater(state, p.x, p.y - 30, `+${FOOD.meat} hunger`, '#a8e6a1');
    return EVENT_PICKUP;
  }
  if (inv.berry > 0) {
    inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + FOOD.berry);
    addFloater(state, p.x, p.y - 30, `+${FOOD.berry} hunger`, '#a8e6a1');
    return EVENT_PICKUP;
  }
  addToast(state, 'Nothing to eat — gather berries');
  return 0;
}

function tryBuild(state, input) {
  const p = state.player;
  const type = input.buildType || 'campfire';
  const cost = COSTS[type];
  if (state.inventory.wood < cost.wood || state.inventory.stone < cost.stone) {
    addToast(state, `Need ${cost.wood} wood, ${cost.stone} stone for ${type}`);
    return 0;
  }
  const x = input.placeX ?? p.x + Math.cos(p.facing) * 52;
  const y = input.placeY ?? p.y + Math.sin(p.facing) * 52;
  if (x < 60 || x > WORLD.width - 60 || y < 60 || y > WORLD.height - 60) return 0;
  if (blockedByWall(state, x, y, 20)) return 0;
  if (state.buildings.some((b) => distance(x, y, b.x, b.y) < 46)) return 0;
  state.inventory.wood -= cost.wood;
  state.inventory.stone -= cost.stone;
  state.buildings.push({ type, x, y, lit: true });
  state.built += 1;
  const label = type === 'campfire' ? 'Campfire built — wolves keep their distance' : type === 'wall' ? 'Stake wall raised' : 'Shelter raised — a safe place to rest';
  addToast(state, label);
  addFloater(state, x, y - 30, label.split(' — ')[0], '#ffd27a');
  return EVENT_BUILD;
}

function spawnWolves(state, dt) {
  if (!isNight(state.time)) return;
  const want = Math.min(WOLF.maxAtOnce, 2 + state.day);
  if (state.wolves.length >= want) return;
  state.wolfSpawnTimer -= dt;
  if (state.wolfSpawnTimer > 0) return;
  state.wolfSpawnTimer = state.random.range(4, 8);
  const p = state.player;
  const angle = state.random.range(0, Math.PI * 2);
  const dist = 620;
  const x = Math.max(50, Math.min(WORLD.width - 50, p.x + Math.cos(angle) * dist));
  const y = Math.max(50, Math.min(WORLD.height - 50, p.y + Math.sin(angle) * dist));
  state.wolves.push({ x, y, health: WOLF.maxHealth, attackCooldown: 0, howl: 0 });
  addToast(state, 'Something howls in the dark…');
}

/** Advance the world one fixed step. `input` is {mx, my, gather, attack, eat, build, buildType, placeX, placeY}. */
export function step(state, dt, input) {
  if (state.over) return EVENT_OVER;
  let events = 0;
  state.time += dt;
  state.day = Math.floor(state.time / DAY_LENGTH) + 1;
  const p = state.player;

  // Movement, blocked by walls and the island edge.
  const len = Math.hypot(input.mx || 0, input.my || 0);
  if (len > 0.01) {
    const nx = p.x + (input.mx / len) * PLAYER.speed * dt;
    const ny = p.y + (input.my / len) * PLAYER.speed * dt;
    p.facing = Math.atan2(input.my, input.mx);
    p.moving = true;
    if (!blockedByWall(state, nx, p.y, PLAYER.radius)) p.x = Math.max(40, Math.min(WORLD.width - 40, nx));
    if (!blockedByWall(state, p.x, ny, PLAYER.radius)) p.y = Math.max(40, Math.min(WORLD.height - 40, ny));
  } else {
    p.moving = false;
  }

  if (input.gather) events |= tryGather(state, input);
  else { p.gatherTarget = null; p.gatherProgress = 0; }
  if (input.attack) events |= tryAttack(state);
  if (input.eat) events |= tryEat(state);
  if (input.build) events |= tryBuild(state, input);
  if (p.attackCooldown > 0) p.attackCooldown -= dt;
  if (p.hurtFlash > 0) p.hurtFlash -= dt;

  // Hunger drains; an empty belly eats health. Food and fire keep the keeper going.
  p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
  if (p.hunger <= 0) p.health -= PLAYER.starveDrain * dt;
  if (nearFire(state, BUILD.campfireLight)) p.health = Math.min(PLAYER.maxHealth, p.health + BUILD.campfireHeal * dt);
  if (insideShelter(state)) p.health = Math.min(PLAYER.maxHealth, p.health + BUILD.shelterHeal * dt);

  // Nodes grow back; wolves hunt; the night is when they come.
  for (const node of state.nodes) {
    if (node.hits <= 0) {
      node.regrow -= dt;
      if (node.regrow <= 0) node.hits = NODE_HITS;
    }
  }
  spawnWolves(state, dt);
  for (const wolf of state.wolves) {
    const d = distance(wolf.x, wolf.y, p.x, p.y);
    const fire = nearFire(state, WOLF.fireKeepOut + 40);
    let tx = p.x;
    let ty = p.y;
    if (fire && d < WOLF.fireKeepOut) {
      // A lit fire holds the pack back: circle it at a wary distance.
      const away = Math.atan2(wolf.y - fire.y, wolf.x - fire.x);
      tx = fire.x + Math.cos(away) * WOLF.fireKeepOut;
      ty = fire.y + Math.sin(away) * WOLF.fireKeepOut;
    }
    const dx = tx - wolf.x;
    const dy = ty - wolf.y;
    const dl = Math.hypot(dx, dy) || 1;
    const speed = d < 240 ? WOLF.speed * 1.25 : WOLF.speed;
    const nx = wolf.x + (dx / dl) * speed * dt;
    const ny = wolf.y + (dy / dl) * speed * dt;
    if (!blockedByWall(state, nx, wolf.y, WOLF.radius)) wolf.x = nx;
    if (!blockedByWall(state, wolf.x, ny, WOLF.radius)) wolf.y = ny;
    if (wolf.attackCooldown > 0) wolf.attackCooldown -= dt;
    if (d < WOLF.attackRange && wolf.attackCooldown <= 0 && !insideShelter(state)) {
      wolf.attackCooldown = WOLF.attackCooldown;
      p.health -= WOLF.damage;
      p.hurtFlash = 0.35;
      addFloater(state, p.x, p.y - 30, `-${WOLF.damage}`, '#ff6b5e');
      events |= EVENT_HIT;
    }
  }

  // Ash drifts down across the island; embers rise from the vents.
  state.ashTimer -= dt;
  if (state.ashTimer <= 0) {
    state.ashTimer = 0.08;
    state.particles.push({
      x: p.x + state.random.range(-640, 640), y: p.y + state.random.range(-360, 360),
      vx: state.random.range(-14, 6), vy: state.random.range(12, 34),
      size: state.random.range(1, 2.6), ttl: state.random.range(2, 4), kind: 'ash',
    });
  }
  for (const node of state.nodes) {
    if (node.kind === KIND_VENT && state.random.next() < 0.12) {
      state.particles.push({
        x: node.x + state.random.range(-8, 8), y: node.y,
        vx: state.random.range(-6, 6), vy: state.random.range(-46, -22),
        size: state.random.range(1.5, 3), ttl: state.random.range(0.5, 1.1), kind: 'ember',
      });
    }
  }
  state.particles = state.particles.filter((pt) => {
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.ttl -= dt;
    return pt.ttl > 0;
  });
  for (const toast of state.toasts) toast.ttl -= dt;
  state.toasts = state.toasts.filter((t) => t.ttl > 0);
  for (const floater of state.floaters) {
    floater.y -= 26 * dt;
    floater.ttl -= dt;
  }
  state.floaters = state.floaters.filter((f) => f.ttl > 0);

  if (p.health <= 0) {
    p.health = 0;
    state.over = true;
    return events | EVENT_OVER;
  }
  return events;
}
