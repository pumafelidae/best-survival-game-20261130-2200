// Emberfall Isle — boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps, and the renderer paints what is there. Four screens: title, play,
// paused and game over.
//
// ?seed=N fixes the island. ?shot=day|night|build|dusk (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { WORLD, VIEW, STEP, COSTS } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_BUILD } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const BEST_KEY = 'emberfall-isle-best-days';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas, seed, world.state.nodes);
const audio = createAudio();
// Test hook: lets a screenshot/playtest driver read the live state, in shot mode too.
window.__emberfall = {
  get state() { return world.state; },
  get screen() { return currentScreen; },
};
let currentScreen = SCREEN_TITLE;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  currentScreen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, 0, { zoom: scene.zoom });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  currentScreen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let prevHealth = world.state.player.health;
  let restartPressed = false;
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyR') restartPressed = true;
    if (event.code === 'KeyM') audio.toggleMute();
    audio.unlock();
  });
  canvas.addEventListener('mousedown', () => audio.unlock());

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    prevHealth = world.state.player.health;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, build a campfire before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`The embers went out. You survived ${world.state.day} days.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (restartPressed) {
      restartPressed = false;
      if (screen === SCREEN_OVER || screen === SCREEN_TITLE) startGame();
    }
  }

  function camera() {
    return {
      x: Math.max(0, Math.min(WORLD.width - VIEW.width, world.state.player.x - VIEW.width / 2)),
      y: Math.max(0, Math.min(WORLD.height - VIEW.height, world.state.player.y - VIEW.height / 2)),
    };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0 });
      return;
    }
    const dir = input.direction();
    const mouse = input.mouse();
    const cam = camera();
    const buildSelect = input.buildSelect();
    const cost = COSTS[buildSelect];
    const ghost = {
      x: mouse.x + cam.x,
      y: mouse.y + cam.y,
      ok: world.state.inventory.wood >= cost.wood && world.state.inventory.stone >= cost.stone,
      label: buildSelect,
      cost: `${cost.wood} wood · ${cost.stone} stone`,
    };
    let build = false;
    if (input.takeMouseClick() && ghost.ok) build = true;
    const stepInput = {
      mx: dir.mx, my: dir.my,
      gather: input.gather(),
      attack: input.attack(),
      eat: input.eat(),
      build,
      buildType: buildSelect,
      placeX: ghost.x,
      placeY: ghost.y,
    };
    const events = world.step(STEP, stepInput);
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_BUILD) audio.build();
    if (events & EVENT_HIT) {
      if (world.state.player.health < prevHealth) {
        audio.hurt();
        announce(`Hit. Health ${Math.ceil(world.state.player.health)}.`);
      } else {
        audio.chop();
      }
    }
    prevHealth = world.state.player.health;
    if (events & EVENT_OVER) endGame();
    return ghost;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    currentScreen = screen;
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    let ghost = null;
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        ghost = step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, { ghost: screen === SCREEN_PLAY ? ghost : null, buildSelect: input.buildSelect() });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall Isle. Press Enter to begin.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
