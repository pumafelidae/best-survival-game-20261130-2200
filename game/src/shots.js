// Emberfall Isle — the screenshot scenes behind ?shot=day|night|build|dusk. Each one plays
// the real rules forward from a fresh island for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest thing worth gathering, chop it, light a fire before dark, stand
// by the fire when the wolves come), so every frame is what a real game looks like and the same
// seed always gives the same frame.
import { DAY_LENGTH, STEP, COSTS } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_PLAY } from './render.js';

const SAMPLE = STEP;

/** Steer one step: walk toward (tx, ty), gathering or swinging when close. */
function steerTo(state, tx, ty) {
  const p = state.player;
  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return { mx: 0, my: 0, gather: false, attack: false };
  return { mx: dx / d, my: dy / d, gather: false, attack: false };
}

function nearestNodeOf(state, kinds, anchor, maxDist) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const node of state.nodes) {
    if (node.hits <= 0) continue;
    if (kinds && !kinds.includes(node.kind)) continue;
    if (anchor && maxDist && Math.hypot(node.x - anchor.x, node.y - anchor.y) > maxDist) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) { bestD = d; best = node; }
  }
  return best === null ? null : { node: best, d: bestD };
}

function nearestWolf(state) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const wolf of state.wolves) {
    const d = Math.hypot(wolf.x - p.x, wolf.y - p.y);
    if (d < bestD) { bestD = d; best = wolf; }
  }
  return best === null ? null : { wolf: best, d: bestD };
}

function hasCampfire(state) {
  return state.buildings.some((b) => b.type === 'campfire');
}

function campfireSpot(state) {
  const fire = state.buildings.find((b) => b.type === 'campfire');
  return fire ?? null;
}

/**
 * The keeper's autopilot, one decision per step. It gathers until it can afford a fire, lights
 * one, keeps gathering, and at night stands by the fire and swings at any wolf that comes close.
 */
function autopilot(state, goal) {
  const p = state.player;
  const inv = state.inventory;
  // Eat when hungry and food is on hand.
  if (p.hunger < 55 && (inv.berry > 0 || inv.meat > 0)) return { mx: 0, my: 0, eat: true };
  // Night: stay by the fire and fight.
  const night = state.time / DAY_LENGTH % 1 > 0.55;
  if (night && hasCampfire(state)) {
    const fire = campfireSpot(state);
    const wolf = nearestWolf(state);
    if (wolf && wolf.d < 90) {
      p.facing = Math.atan2(wolf.wolf.y - p.y, wolf.wolf.x - p.x);
      return { mx: 0, my: 0, attack: true };
    }
    const d = Math.hypot(fire.x - p.x, fire.y - p.y);
    if (d > 70) return steerTo(state, fire.x, fire.y);
    return { mx: 0, my: 0 };
  }
  // Build a fire as soon as it can be afforded.
  if (!hasCampfire(state) && inv.wood >= COSTS.campfire.wood && inv.stone >= COSTS.campfire.stone) {
    return { mx: 0, my: 0, build: true, buildType: 'campfire', placeX: p.x + 60, placeY: p.y + 30 };
  }
  // Build the goal's extra piece once the fire is lit.
  if (goal === 'build' && hasCampfire(state)) {
    if (!state.buildings.some((b) => b.type === 'wall') && inv.wood >= COSTS.wall.wood) {
      return { mx: 0, my: 0, build: true, buildType: 'wall', placeX: p.x + 70, placeY: p.y - 50 };
    }
    if (!state.buildings.some((b) => b.type === 'shelter') && inv.wood >= COSTS.shelter.wood && inv.stone >= COSTS.shelter.stone) {
      return { mx: 0, my: 0, build: true, buildType: 'shelter', placeX: p.x - 80, placeY: p.y + 60 };
    }
  }
  // Otherwise gather near the fire when one is lit, so the keeper, the fire and the
  // fresh build stay in one frame; only roam before the first fire.
  const fire = hasCampfire(state) ? campfireSpot(state) : null;
  const target = nearestNodeOf(state, null, fire, fire ? 330 : 0);
  if (target === null) {
    if (fire) {
      const d = Math.hypot(fire.x - p.x, fire.y - p.y);
      if (d > 90) return steerTo(state, fire.x, fire.y);
    }
    return { mx: 0, my: 0 };
  }
  if (target.d < 50) {
    p.facing = Math.atan2(target.node.y - p.y, target.node.x - p.x);
    return { mx: 0, my: 0, gather: true };
  }
  return steerTo(state, target.node.x, target.node.y);
}

/** Play the world forward `seconds` with the autopilot, or until the game ends or `stopWhen` says stop. */
function playForward(world, seconds, goal, stopWhen) {
  const steps = Math.floor(seconds / SAMPLE);
  for (let index = 0; index < steps; index += 1) {
    const events = world.step(SAMPLE, autopilot(world.state, goal));
    if (events & EVENT_OVER) break;
    if (stopWhen && stopWhen(world.state)) break;
  }
}

/**
 * Set `world` to the named scene (day, night, build, dusk; anything else is day) and return
 * the screen to draw and a zoom for the shot (dusk pulls the camera back to show the island).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'night') {
    // Gather, light the fire, then live well into the first night so the pack arrives.
    playForward(world, 112, 'night');
    return { screen: SCREEN_PLAY, zoom: 1 };
  }
  if (name === 'build') {
    // Gather, light the fire, raise a wall and a shelter — and stop on the fresh build.
    const done = (s) => s.buildings.some((b) => b.type === 'wall') && s.buildings.some((b) => b.type === 'shelter');
    playForward(world, 85, 'build', done);
    return { screen: SCREEN_PLAY, zoom: 1.15 };
  }
  if (name === 'dusk') {
    // Reach the amber hour with a fire lit and the pack already circling.
    playForward(world, 74, 'night');
    return { screen: SCREEN_PLAY, zoom: 0.62 };
  }
  // Day: a few minutes in, mid-gather beside the fire, pockets filling.
  playForward(world, 42, 'day');
  return { screen: SCREEN_PLAY, zoom: 1.25 };
}
