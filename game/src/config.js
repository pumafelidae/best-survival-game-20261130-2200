// Emberfall Isle — tuning numbers for the whole game. One place, every knob.
export const WORLD = { width: 2400, height: 1800, tile: 60 };
export const DAY_LENGTH = 150; // seconds per full day/night cycle
export const STEP = 1 / 60;
export const PLAYER = {
  speed: 175,
  radius: 16,
  maxHealth: 100,
  maxHunger: 100,
  hungerDrain: 0.32, // per second; starving below 0 drains health
  starveDrain: 1.6,
  gatherRange: 56,
  gatherTime: 0.6, // seconds of chopping per hit
  attackRange: 62,
  attackDamage: 40,
  attackCooldown: 0.45,
  swingArc: 1.9,
};
export const WOLF = {
  speed: 96,
  radius: 14,
  maxHealth: 60,
  damage: 8,
  attackCooldown: 1.0,
  attackRange: 34,
  fireKeepOut: 150, // wolves will not come closer than this to a lit campfire
  maxAtOnce: 6,
};
export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  wall: { wood: 3, stone: 0 },
  shelter: { wood: 8, stone: 4 },
};
export const BUILD = {
  campfireLight: 175,
  campfireHeal: 1.2, // hp per second while standing near your fire
  shelterRadius: 95, // wolves will not enter this circle
  shelterHeal: 0.8,
  wallRadius: 26,
};
export const FOOD = { berry: 20, meat: 35 };
export const NODE_HITS = 3; // hits before a tree/rock/bush is spent
export const NODE_REGROW = 60; // seconds before a spent node grows back
export const VIEW = { width: 1280, height: 720 };
