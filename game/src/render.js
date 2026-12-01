// Emberfall Isle — everything the eye sees: terrain, island life, night light, and the HUD.
// The camera follows the keeper and shows danger before it arrives.
import { WORLD, VIEW, PLAYER, WOLF, COSTS, BUILD } from './config.js';
import { createRandom } from './random.js';
import { daylight, KIND_TREE, KIND_ROCK, KIND_BUSH, KIND_VENT } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const INVENTORY_LABELS = [
  { key: 'wood', name: 'Wood', color: '#b07a3f' },
  { key: 'stone', name: 'Stone', color: '#9aa3ad' },
  { key: 'berry', name: 'Berries', color: '#e05252' },
  { key: 'meat', name: 'Meat', color: '#d98a6a' },
];
const BUILD_LABELS = [
  { type: 'campfire', key: '1', name: 'Campfire' },
  { type: 'wall', key: '2', name: 'Wall' },
  { type: 'shelter', key: '3', name: 'Shelter' },
];

export function createRenderer(canvas, seed, nodes) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const terrain = document.createElement('canvas');
  terrain.width = WORLD.width;
  terrain.height = WORLD.height;
  paintTerrain(terrain.getContext('2d'), seed, nodes);
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lightCtx = lightCanvas.getContext('2d');

  function paintTerrain(tctx, terrainSeed, terrainNodes) {
    const r = createRandom(terrainSeed ^ 0x51ab);
    tctx.fillStyle = '#4d7a3d';
    tctx.fillRect(0, 0, WORLD.width, WORLD.height);
    // Grass variation: mottled patches so the ground reads as living land, not flat paint.
    for (let i = 0; i < 900; i += 1) {
      const x = r.range(0, WORLD.width);
      const y = r.range(0, WORLD.height);
      const rad = r.range(18, 70);
      tctx.fillStyle = r.pick(['#557f43', '#466f38', '#5d8a47', '#3f6b34']);
      tctx.globalAlpha = 0.5;
      tctx.beginPath();
      tctx.arc(x, y, rad, 0, Math.PI * 2);
      tctx.fill();
    }
    tctx.globalAlpha = 1;
    // Ashfields scorch the ground around every ember vent.
    for (const node of terrainNodes) {
      if (node.kind !== KIND_VENT) continue;
      const grad = tctx.createRadialGradient(node.x, node.y, 10, node.x, node.y, 130);
      grad.addColorStop(0, 'rgba(70,66,66,0.95)');
      grad.addColorStop(1, 'rgba(70,66,66,0)');
      tctx.fillStyle = grad;
      tctx.beginPath();
      tctx.arc(node.x, node.y, 130, 0, Math.PI * 2);
      tctx.fill();
    }
    // Sand rim and the dark water that hems the island in.
    tctx.strokeStyle = '#c9b078';
    tctx.lineWidth = 46;
    tctx.strokeRect(23, 23, WORLD.width - 46, WORLD.height - 46);
    tctx.strokeStyle = '#2d5a7a';
    tctx.lineWidth = 60;
    tctx.strokeRect(-8, -8, WORLD.width + 16, WORLD.height + 16);
    // A few pale stones and flowers for scale.
    for (let i = 0; i < 140; i += 1) {
      tctx.fillStyle = r.pick(['#c8c2b2', '#d8d2c0', '#e8d28a']);
      tctx.beginPath();
      tctx.arc(r.range(60, WORLD.width - 60), r.range(60, WORLD.height - 60), r.range(2, 5), 0, Math.PI * 2);
      tctx.fill();
    }
  }

  function drawNode(node, time) {
    const { x, y } = node;
    ctx.save();
    ctx.translate(x, y);
    if (node.kind === KIND_TREE) {
      const sway = Math.sin(time * 0.8 + node.sway) * 2;
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(-4, 0, 8, 16);
      ctx.fillStyle = node.hits > 0 ? '#2e6b34' : '#5a6b52';
      ctx.beginPath();
      ctx.moveTo(-20 + sway, 4);
      ctx.lineTo(sway, -34);
      ctx.lineTo(20 + sway, 4);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-15 + sway, -12);
      ctx.lineTo(sway, -44);
      ctx.lineTo(15 + sway, -12);
      ctx.closePath();
      ctx.fill();
      if (node.hits <= 0) {
        ctx.fillStyle = '#8a7a5a';
        ctx.fillRect(-5, -8, 10, 8);
      }
    } else if (node.kind === KIND_ROCK) {
      ctx.fillStyle = node.hits > 0 ? '#8d97a3' : '#6d7680';
      ctx.beginPath();
      ctx.moveTo(-18, 8);
      ctx.lineTo(-12, -14);
      ctx.lineTo(6, -18);
      ctx.lineTo(18, 0);
      ctx.lineTo(10, 10);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.moveTo(-12, -12);
      ctx.lineTo(-4, -16);
      ctx.lineTo(0, -6);
      ctx.closePath();
      ctx.fill();
    } else if (node.kind === KIND_BUSH) {
      ctx.fillStyle = node.hits > 0 ? '#3f7d3a' : '#5d7d55';
      ctx.beginPath();
      ctx.arc(-8, 0, 12, 0, Math.PI * 2);
      ctx.arc(8, -4, 13, 0, Math.PI * 2);
      ctx.arc(0, -10, 11, 0, Math.PI * 2);
      ctx.fill();
      if (node.hits > 0) {
        ctx.fillStyle = '#e05252';
        for (const [bx, by] of [[-10, -4], [6, -10], [10, 2], [-2, -14]]) {
          ctx.beginPath();
          ctx.arc(bx, by, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (node.kind === KIND_VENT) {
      ctx.fillStyle = '#3a3434';
      ctx.beginPath();
      ctx.ellipse(0, 0, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      const flicker = 0.6 + Math.sin(time * 6 + node.sway) * 0.4;
      ctx.fillStyle = `rgba(255,${Math.floor(110 + flicker * 60)},30,${0.5 + flicker * 0.4})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBuilding(b, time) {
    ctx.save();
    ctx.translate(b.x, b.y);
    if (b.type === 'campfire') {
      ctx.fillStyle = '#5a4632';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7a5a34';
      ctx.lineWidth = 4;
      for (const angle of [0.6, 2.2, 3.8, 5.3]) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * -12, Math.sin(angle) * -12);
        ctx.lineTo(Math.cos(angle) * 12, Math.sin(angle) * 12);
        ctx.stroke();
      }
      const flicker = 0.75 + Math.sin(time * 9) * 0.25;
      ctx.fillStyle = `rgba(255,150,40,${0.85 * flicker})`;
      ctx.beginPath();
      ctx.moveTo(0, -20 * flicker);
      ctx.quadraticCurveTo(10, -4, 0, 6);
      ctx.quadraticCurveTo(-10, -4, 0, -20 * flicker);
      ctx.fill();
      ctx.fillStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(0, -2, 4 * flicker, 0, Math.PI * 2);
      ctx.fill();
    } else if (b.type === 'wall') {
      ctx.fillStyle = '#7a5a34';
      for (let i = -2; i <= 2; i += 1) {
        ctx.beginPath();
        ctx.moveTo(i * 10 - 4, 16);
        ctx.lineTo(i * 10, -18 - (i % 2) * 4);
        ctx.lineTo(i * 10 + 4, 16);
        ctx.closePath();
        ctx.fill();
      }
    } else if (b.type === 'shelter') {
      ctx.fillStyle = '#8a6a42';
      ctx.beginPath();
      ctx.moveTo(-34, 14);
      ctx.lineTo(0, -26);
      ctx.lineTo(34, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#5d4630';
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.lineTo(0, -8);
      ctx.lineTo(12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#a8845a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-34, 14);
      ctx.lineTo(0, -26);
      ctx.lineTo(34, 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawWolf(wolf, time) {
    ctx.save();
    ctx.translate(wolf.x, wolf.y);
    const dir = Math.atan2(wolf.y - (wolf.py ?? wolf.y), wolf.x - (wolf.px ?? wolf.x));
    ctx.rotate(Number.isFinite(dir) ? dir : 0);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6d6d78';
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, -8);
    ctx.lineTo(18, -16);
    ctx.lineTo(20, -4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(12, 8);
    ctx.lineTo(18, 16);
    ctx.lineTo(20, 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a8a96';
    ctx.beginPath();
    ctx.ellipse(16, 0, 8, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a2a';
    ctx.beginPath();
    ctx.arc(20, -3, 3, 0, Math.PI * 2);
    ctx.arc(20, 3, 3, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.strokeStyle = '#6d6d78';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-16, 0);
    ctx.quadraticCurveTo(-26, -6 + Math.sin(time * 5) * 3, -28, 2);
    ctx.stroke();
    ctx.restore();
    // Health ticks above a hurt wolf.
    if (wolf.health < WOLF.maxHealth) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(wolf.x - 18, wolf.y - 30, 36, 5);
      ctx.fillStyle = '#ff5a4d';
      ctx.fillRect(wolf.x - 18, wolf.y - 30, 36 * (wolf.health / WOLF.maxHealth), 5);
    }
  }

  function drawPlayer(p, time) {
    const bob = p.moving ? Math.sin(time * 10) * 2 : 0;
    ctx.save();
    ctx.translate(p.x, p.y + bob * 0.4);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(p.facing);
    // Cloak and hood of the Emberkeeper.
    ctx.fillStyle = '#2f7d7a';
    ctx.beginPath();
    ctx.moveTo(-12, -10);
    ctx.quadraticCurveTo(0, -20, 14, -6);
    ctx.quadraticCurveTo(18, 6, 8, 12);
    ctx.quadraticCurveTo(-8, 14, -12, -10);
    ctx.fill();
    ctx.fillStyle = '#ffd27a';
    ctx.beginPath();
    ctx.arc(4, -2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1d5a58';
    ctx.beginPath();
    ctx.arc(-2, -8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.arc(3, -8, 3.4, 0, Math.PI * 2);
    ctx.fill();
    // A gathered branch in hand while chopping.
    if (p.gatherTarget) {
      ctx.strokeStyle = '#b07a3f';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(10, 6);
      ctx.lineTo(24, -6 + Math.sin(time * 14) * 4);
      ctx.stroke();
    }
    ctx.restore();
    // Swing arc just after an attack.
    if (p.attackCooldown > 0.25) {
      ctx.strokeStyle = 'rgba(255,233,168,0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.attackRange - 8, p.facing - 0.9, p.facing + 0.9);
      ctx.stroke();
    }
    // Gathering progress ring.
    if (p.gatherTarget && p.gatherProgress > 0) {
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 28, 12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#ffe9a8';
      ctx.beginPath();
      ctx.arc(p.x, p.y - 28, 12, -Math.PI / 2, -Math.PI / 2 + (p.gatherProgress / PLAYER.gatherTime) * Math.PI * 2);
      ctx.stroke();
    }
  }

  function drawParticles(state, cam) {
    for (const pt of state.particles) {
      if (pt.x < cam.x - 40 || pt.x > cam.x + VIEW.width + 40 || pt.y < cam.y - 40 || pt.y > cam.y + VIEW.height + 40) continue;
      ctx.globalAlpha = Math.min(1, pt.ttl);
      ctx.fillStyle = pt.kind === 'ember' ? '#ff9a30' : '#cfc8bd';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawLighting(state, cam, zoom) {
    const light = daylight(state.time);
    const darkness = Math.round((1 - light) * 235);
    lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.fillStyle = `rgba(7,10,28,${darkness / 255})`;
    lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    if (darkness > 8) {
      lightCtx.globalCompositeOperation = 'destination-out';
      const holes = [{ x: state.player.x, y: state.player.y, r: 130 }];
      for (const b of state.buildings) {
        if (b.type === 'campfire') holes.push({ x: b.x, y: b.y, r: BUILD.campfireLight + Math.sin(state.time * 7) * 10 });
      }
      for (const hole of holes) {
        const sx = (hole.x - cam.x) * zoom;
        const sy = (hole.y - cam.y) * zoom;
        const grad = lightCtx.createRadialGradient(sx, sy, 10, sx, sy, hole.r * zoom);
        grad.addColorStop(0, 'rgba(0,0,0,1)');
        grad.addColorStop(0.7, 'rgba(0,0,0,0.75)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lightCtx.fillStyle = grad;
        lightCtx.beginPath();
        lightCtx.arc(sx, sy, hole.r * zoom, 0, Math.PI * 2);
        lightCtx.fill();
      }
      lightCtx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(lightCanvas, 0, 0);
  }

  // Wolf eyes glow through the dark: drawn AFTER the lighting overlay, in screen space,
  // so the night threat stays readable even outside the fire-light. Same facing math as
  // drawWolf, so each glint sits exactly on the eye it belongs to.
  function drawWolfEyeGlow(state, cam, zoom) {
    if (daylight(state.time) >= 0.5) return;
    ctx.save();
    ctx.shadowColor = '#ff4d1a';
    ctx.shadowBlur = 14 * zoom;
    for (const wolf of state.wolves) {
      const dir = Math.atan2(wolf.y - (wolf.py ?? wolf.y), wolf.x - (wolf.px ?? wolf.x));
      const cos = Math.cos(Number.isFinite(dir) ? dir : 0);
      const sin = Math.sin(Number.isFinite(dir) ? dir : 0);
      for (const side of [-3, 3]) {
        const ex = wolf.x + 20 * cos - side * sin;
        const ey = wolf.y + 20 * sin + side * cos;
        const sx = (ex - cam.x) * zoom;
        const sy = (ey - cam.y) * zoom;
        if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
        ctx.fillStyle = '#ff6a2a';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5 * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffd27a';
    for (const wolf of state.wolves) {
      const dir = Math.atan2(wolf.y - (wolf.py ?? wolf.y), wolf.x - (wolf.px ?? wolf.x));
      const cos = Math.cos(Number.isFinite(dir) ? dir : 0);
      const sin = Math.sin(Number.isFinite(dir) ? dir : 0);
      for (const side of [-3, 3]) {
        const ex = wolf.x + 20 * cos - side * sin;
        const ey = wolf.y + 20 * sin + side * cos;
        const sx = (ex - cam.x) * zoom;
        const sy = (ey - cam.y) * zoom;
        if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
        ctx.beginPath();
        ctx.arc(sx, sy, 1.6 * zoom, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function bar(x, y, w, h, ratio, fill, label) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#20242c';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, Math.max(0, w * ratio), h);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 6, y + h / 2 + 0.5);
  }

  function drawHud(state, screen, buildSelect, ghost) {
    const p = state.player;
    ctx.textAlign = 'left';
    // Top-left: health, hunger, day and the sun/moon dial.
    bar(16, 16, 230, 20, p.health / PLAYER.maxHealth, '#d94f3d', `♥ ${Math.ceil(p.health)}`);
    bar(16, 42, 230, 20, p.hunger / PLAYER.maxHunger, '#e8963c', `🍖 ${Math.ceil(p.hunger)}`);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(16, 70, 230, 30);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`Day ${state.day}`, 26, 86);
    const light = daylight(state.time);
    const dialX = 92;
    ctx.fillStyle = '#2c3442';
    ctx.fillRect(dialX, 78, 70, 14);
    ctx.fillStyle = light > 0.5 ? '#ffd94d' : '#8fa8d8';
    ctx.fillRect(dialX, 78, 70 * light, 14);
    ctx.font = '15px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(light > 0.5 ? '☀ Day' : light > 0.15 ? '🌇 Dusk' : '🌙 Night', 170, 86);
    // Minimap, top-right: the island, the keeper, fire and the pack.
    const mapW = 168;
    const mapH = 126;
    const mapX = VIEW.width - mapW - 16;
    const mapY = 16;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(mapX - 2, mapY - 2, mapW + 4, mapH + 4);
    ctx.fillStyle = '#2d5a7a';
    ctx.fillRect(mapX, mapY, mapW, mapH);
    ctx.fillStyle = '#4d7a3d';
    ctx.fillRect(mapX + 6, mapY + 6, mapW - 12, mapH - 12);
    const sx = (mapW - 12) / WORLD.width;
    const sy = (mapH - 12) / WORLD.height;
    for (const b of state.buildings) {
      ctx.fillStyle = b.type === 'campfire' ? '#ff9a30' : '#ffd27a';
      ctx.beginPath();
      ctx.arc(mapX + 6 + b.x * sx, mapY + 6 + b.y * sy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const wolf of state.wolves) {
      ctx.fillStyle = '#ff4d3d';
      ctx.beginPath();
      ctx.arc(mapX + 6 + wolf.x * sx, mapY + 6 + wolf.y * sy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(mapX + 6 + p.x * sx, mapY + 6 + p.y * sy, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapX + 6 + p.x * sx - 6, mapY + 6 + p.y * sy - 6, 12, 12);
    // Bottom: inventory slots, then the build menu.
    const slotW = 118;
    const slotH = 46;
    const invY = VIEW.height - slotH - 14;
    let invX = 16;
    ctx.font = 'bold 15px sans-serif';
    for (const item of INVENTORY_LABELS) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(invX - 2, invY - 2, slotW + 4, slotH + 4);
      ctx.fillStyle = '#2c3442';
      ctx.fillRect(invX, invY, slotW, slotH);
      ctx.fillStyle = item.color;
      ctx.fillRect(invX + 8, invY + 8, 18, 18);
      ctx.fillStyle = '#fff';
      ctx.fillText(item.name, invX + 32, invY + 17);
      ctx.font = 'bold 18px sans-serif';
      ctx.fillText(`× ${state.inventory[item.key]}`, invX + 32, invY + 36);
      ctx.font = 'bold 15px sans-serif';
      invX += slotW + 8;
    }
    const menuX = invX + 12;
    ctx.font = 'bold 14px sans-serif';
    BUILD_LABELS.forEach((entry, index) => {
      const cost = COSTS[entry.type];
      const afford = state.inventory.wood >= cost.wood && state.inventory.stone >= cost.stone;
      const w = 190;
      const x = menuX + index * (w + 8);
      ctx.fillStyle = buildSelect === entry.type ? 'rgba(255,210,122,0.9)' : 'rgba(0,0,0,0.6)';
      ctx.fillRect(x - 2, invY - 2, w + 4, slotH + 4);
      ctx.fillStyle = buildSelect === entry.type ? '#3a2f1a' : '#2c3442';
      ctx.fillRect(x, invY, w, slotH);
      ctx.fillStyle = buildSelect === entry.type ? '#ffd27a' : (afford ? '#fff' : '#9aa3ad');
      ctx.fillText(`[${entry.key}] ${entry.name}`, x + 8, invY + 17);
      ctx.fillText(`${cost.wood} wood · ${cost.stone} stone`, x + 8, invY + 36);
    });
    // Toasts above the inventory.
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px sans-serif';
    state.toasts.forEach((toast, index) => {
      const y = invY - 16 - index * 26;
      ctx.globalAlpha = Math.min(1, toast.ttl);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const w = ctx.measureText(toast.text).width + 24;
      ctx.fillRect(VIEW.width / 2 - w / 2, y - 15, w, 26);
      ctx.fillStyle = '#ffe9a8';
      ctx.fillText(toast.text, VIEW.width / 2, y + 2);
      ctx.globalAlpha = 1;
    });
    ctx.textAlign = 'left';
    // Floating pickups and hits, in world space.
    ctx.textAlign = 'center';
    ctx.font = 'bold 15px sans-serif';
    for (const floater of state.floaters) {
      ctx.globalAlpha = Math.min(1, floater.ttl);
      ctx.fillStyle = floater.color;
      ctx.fillText(floater.text, floater.x, floater.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
    // Hurt flash.
    if (p.hurtFlash > 0) {
      ctx.fillStyle = `rgba(217,60,40,${p.hurtFlash * 0.55})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paused', VIEW.width / 2, VIEW.height / 2 - 10);
      ctx.font = '20px sans-serif';
      ctx.fillText('Press Esc to keep playing', VIEW.width / 2, VIEW.height / 2 + 28);
      ctx.textAlign = 'left';
    }
  }

  function drawTitle(state, best) {
    ctx.fillStyle = '#1d2b22';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('EMBERFALL ISLE', VIEW.width / 2, 190);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = '26px sans-serif';
    ctx.fillText('Keep the fire lit. Eat. Build. Survive the night.', VIEW.width / 2, 240);
    ctx.fillStyle = '#fff';
    ctx.font = '20px sans-serif';
    ctx.fillText('WASD / arrows — move      E — gather      Space — swing      Q — eat', VIEW.width / 2, 330);
    ctx.fillText('1 / 2 / 3 — choose campfire, wall, shelter      Click — build it', VIEW.width / 2, 362);
    ctx.fillText('Wolves hunt at night. Fire holds them back. Shelter heals you.', VIEW.width / 2, 394);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('Press Enter to begin', VIEW.width / 2, 470);
    if (best > 0) {
      ctx.fillStyle = '#fff';
      ctx.font = '20px sans-serif';
      ctx.fillText(`Best: ${best} day${best === 1 ? '' : 's'} survived`, VIEW.width / 2, 516);
    }
    ctx.textAlign = 'left';
  }

  function drawOver(state) {
    ctx.fillStyle = 'rgba(10,8,8,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = '#ff8a7a';
    ctx.font = 'bold 52px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('The embers went out…', VIEW.width / 2, 260);
    ctx.fillStyle = '#fff';
    ctx.font = '24px sans-serif';
    ctx.fillText(`You survived ${state.day} day${state.day === 1 ? '' : 's'} · gathered ${state.gathered} · built ${state.built} · wolves slain ${state.wolvesSlain}`, VIEW.width / 2, 320);
    ctx.fillStyle = '#ffd27a';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('Press R to try again', VIEW.width / 2, 380);
    ctx.textAlign = 'left';
  }

  return {
    draw(state, screen, best, options = {}) {
      const zoom = options.zoom ?? 1;
      const ghost = options.ghost ?? null;
      const buildSelect = options.buildSelect ?? 'campfire';
      ctx.clearRect(0, 0, VIEW.width, VIEW.height);
      if (screen === SCREEN_TITLE) {
        drawTitle(state, best);
        return;
      }
      const cam = {
        x: Math.max(0, Math.min(WORLD.width - VIEW.width / zoom, state.player.x - VIEW.width / 2 / zoom)),
        y: Math.max(0, Math.min(WORLD.height - VIEW.height / zoom, state.player.y - VIEW.height / 2 / zoom)),
      };
      ctx.save();
      ctx.scale(zoom, zoom);
      ctx.translate(-cam.x, -cam.y);
      ctx.drawImage(terrain, 0, 0);
      const sorted = [...state.nodes].sort((a, b) => a.y - b.y);
      for (const node of sorted) drawNode(node, state.time);
      for (const b of state.buildings) drawBuilding(b, state.time);
      for (const wolf of state.wolves) {
        wolf.px = wolf.x;
        wolf.py = wolf.y;
        drawWolf(wolf, state.time);
      }
      drawPlayer(state.player, state.time);
      drawParticles(state, cam);
      ctx.restore();
      drawLighting(state, cam, zoom);
      drawWolfEyeGlow(state, cam, zoom);
      // Build ghost in screen space.
      if (ghost && screen === SCREEN_PLAY) {
        const wx = (ghost.x - cam.x) * zoom;
        const wy = (ghost.y - cam.y) * zoom;
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = ghost.ok ? '#ffd27a' : '#ff5a4d';
        ctx.beginPath();
        ctx.arc(wx, wy, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${ghost.label} — ${ghost.cost}`, wx, wy - 26);
        ctx.textAlign = 'left';
      }
      drawHud(state, screen, buildSelect, ghost);
      if (screen === SCREEN_OVER) drawOver(state);
    },
  };
}
