<template>
  <div class="pixel-game">
    <div class="hud">
      <span>得分：{{ score }}</span>
      <span>生命：{{ lives }}</span>
      <span v-if="gameOver" class="over">游戏结束 — 按 R 重开</span>
    </div>
    <canvas ref="canvasRef" :width="WIDTH" :height="HEIGHT" class="game-canvas" />
    <p class="hint">← → 移动，空格跳跃，踩敌人得分，吃金币加分</p>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue';

// ==================== 常量 ====================
const WIDTH = 320;
const HEIGHT = 180;
const TILE = 16;
const GRAVITY = 900;
const JUMP_SPEED = -340;
const MOVE_SPEED = 130;
const FRAME_W = 16;
const FRAME_H = 16;

// ==================== 类型 ====================
interface Player {
  x: number; y: number; vx: number; vy: number;
  onGround: boolean; facing: 1 | -1;
  animTime: number; state: 'idle' | 'run' | 'jump';
}
interface Enemy {
  x: number; y: number; vx: number; alive: boolean; animTime: number;
}
interface Coin { x: number; y: number; collected: boolean; }
interface Camera { x: number; y: number; }
interface Spawn { row: number; col: number; }

// ==================== 瓦片地图 ====================
function tileAt(map: number[][], row: number, col: number): number {
  return map[row]?.[col] ?? 0;
}

function setTile(map: number[][], row: number, col: number, value: number): void {
  const line = map[row];
  if (line) line[col] = value;
}

function buildLevel(): { map: number[][]; coinSpawns: Spawn[]; enemySpawns: Spawn[] } {
  const rows = 16, cols = 80;
  const map: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  const coinSpawns: Spawn[] = [];
  const enemySpawns: Spawn[] = [];

  // 地面：第 14 行（y = 224）
  for (let x = 0; x < cols; x++) setTile(map, 14, x, 1);
  // 平台
  for (let x = 8; x < 12; x++) setTile(map, 11, x, 2);
  for (let x = 16; x < 20; x++) setTile(map, 10, x, 2);
  for (let x = 26; x < 30; x++) setTile(map, 12, x, 2);
  // 金币出生点（不写进地图，避免重开时被清掉）
  for (let x = 8; x < 12; x++) coinSpawns.push({ row: 10, col: x });
  for (let x = 16; x < 20; x++) coinSpawns.push({ row: 9, col: x });
  // 敌人出生点
  enemySpawns.push({ row: 13, col: 8 }, { row: 13, col: 20 }, { row: 13, col: 40 });
  // 终点
  setTile(map, 13, 75, 5);
  return { map, coinSpawns, enemySpawns };
}
const { map: level, coinSpawns, enemySpawns } = buildLevel();
const LEVEL_COLS = level[0]?.length ?? 0;
const LEVEL_ROWS = level.length;

// ==================== 游戏状态 ====================
const canvasRef = ref<HTMLCanvasElement | null>(null);
const score = ref(0);
const lives = ref(3);
const gameOver = ref(false);

let ctx: CanvasRenderingContext2D | null = null;
let spriteSheet: HTMLCanvasElement | null = null;
let enemySprite: HTMLCanvasElement | null = null;
let coinSprite: HTMLCanvasElement | null = null;
let rafId = 0;
let lastTime = 0;
let audioCtx: AudioContext | null = null;

// ⭐ 初始位置：地面顶部 = 14 * 16 - 16 = 208，人物高 16，所以 y = 192
const GROUND_TOP = 14 * TILE - FRAME_H;   // 208

const player: Player = {
  x: 40, y: GROUND_TOP, vx: 0, vy: 0,
  onGround: true, facing: 1, animTime: 0, state: 'idle',
};

let enemies: Enemy[] = [];
let coins: Coin[] = [];
const camera: Camera = { x: 0, y: 0 };

// ==================== 精灵图生成 ====================
function buildPlayerSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = FRAME_W * 4; c.height = FRAME_H;
  const g = c.getContext('2d')!;
  const SKIN = '#f8c090', RED = '#e52521', BLUE = '#4a6cf7', BROWN = '#8b4513';
  const draw = (ox: number, leg: number) => {
    g.fillStyle = SKIN; g.fillRect(ox + 5, 2, 6, 6);
    g.fillStyle = RED; g.fillRect(ox + 4, 1, 8, 3);
    g.fillStyle = BLUE; g.fillRect(ox + 4, 8, 8, 5);
    g.fillStyle = BROWN;
    g.fillRect(ox + 4, 13, 3, 3 + leg);
    g.fillRect(ox + 9, 13, 3, 3 - leg);
    g.fillStyle = '#000'; g.fillRect(ox + 8, 4, 1, 1);
  };
  draw(0, 0); draw(FRAME_W, 1); draw(FRAME_W * 2, 0); draw(FRAME_W * 3, -1);
  return c;
}

function buildEnemySprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 16;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8b0000'; g.fillRect(2, 4, 12, 8);
  g.fillStyle = '#fff'; g.fillRect(4, 6, 3, 3); g.fillRect(9, 6, 3, 3);
  g.fillStyle = '#000'; g.fillRect(5, 7, 1, 1); g.fillRect(10, 7, 1, 1);
  return c;
}

function buildCoinSprite(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 12; c.height = 12;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffd700';
  g.beginPath(); g.arc(6, 6, 5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffaa00';
  g.beginPath(); g.arc(6, 6, 3, 0, Math.PI * 2); g.fill();
  return c;
}

// ==================== 音效 ====================
function initAudio() {
  if (!audioCtx) audioCtx = new AudioContext();
}
function beep(freq: number, duration: number, type: OscillatorType = 'square') {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.05, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain); gain.connect(audioCtx.destination);
  osc.start(); osc.stop(audioCtx.currentTime + duration);
}

// ==================== 初始化 ====================
function initLevel() {
  // 每次都从出生点重建，重开游戏也能恢复敌人/金币
  enemies = enemySpawns.map((s) => ({
    x: s.col * TILE,
    y: s.row * TILE,
    vx: 40,
    alive: true,
    animTime: 0,
  }));
  coins = coinSpawns.map((s) => ({
    x: s.col * TILE + 2,
    y: s.row * TILE + 2,
    collected: false,
  }));
}

function resetGame() {
  player.x = 40;
  player.y = GROUND_TOP;   // ⭐ 关键：初始就在地面顶部
  player.vx = 0; player.vy = 0;
  player.onGround = true; player.facing = 1; player.animTime = 0; player.state = 'idle';
  score.value = 0; lives.value = 3; gameOver.value = false;
  camera.x = 0;
  // 垂直摄像机立即对齐到玩家，避免开局人物在画面外
  camera.y = Math.max(0, Math.min(LEVEL_ROWS * TILE - HEIGHT, GROUND_TOP - HEIGHT / 2 + FRAME_H / 2));
  initLevel();
}

// ==================== 碰撞 ====================
function getTileAt(x: number, y: number): number {
  const col = Math.floor(x / TILE);
  const row = Math.floor(y / TILE);
  if (row < 0 || row >= level.length || col < 0 || col >= LEVEL_COLS) return 1;
  return tileAt(level, row, col);
}

function isSolid(x: number, y: number): boolean {
  const t = getTileAt(x, y);
  return t === 1 || t === 2;
}

function aabb(ax: number, ay: number, aw: number, ah: number,
              bx: number, by: number, bw: number, bh: number): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

// ==================== 更新 ====================
function update(dt: number) {
  if (gameOver.value) return;

  // 水平输入
  let inputX = 0;
  if (keys.has('ArrowLeft')) inputX -= 1;
  if (keys.has('ArrowRight')) inputX += 1;
  player.vx = inputX * MOVE_SPEED;
  if (inputX !== 0) {
    player.facing = inputX > 0 ? 1 : -1;
    player.state = player.onGround ? 'run' : 'jump';
  } else if (player.onGround) {
    player.state = 'idle';
  }

  // 跳跃
  if (keys.has(' ') && player.onGround) {
    player.vy = JUMP_SPEED;
    player.onGround = false;
    player.state = 'jump';
    beep(660, 0.1);
  }

  // 重力
  if (!player.onGround) player.vy += GRAVITY * dt;

  // 水平移动 + 瓦片碰撞
  const nextX = player.x + player.vx * dt;
  const checkX = nextX + (player.vx > 0 ? FRAME_W : 0);
  if (isSolid(checkX, player.y + 4) || isSolid(checkX, player.y + 12)) {
    // 撞墙，不动
  } else {
    player.x = nextX;
  }

  // 垂直移动 + 瓦片碰撞
  const nextY = player.y + player.vy * dt;

  if (player.vy >= 0) {
    // 下落
    if (isSolid(player.x + 4, nextY + FRAME_H) || isSolid(player.x + 12, nextY + FRAME_H)) {
      // ⭐ 正确落地：对齐到"地面顶部 - 人物高度"
      player.y = Math.floor((nextY + FRAME_H) / TILE) * TILE - FRAME_H;
      player.vy = 0;
      player.onGround = true;
      if (inputX === 0) player.state = 'idle';
    } else {
      player.y = nextY;
      player.onGround = false;
    }
  } else {
    // 上升
    if (isSolid(player.x + 4, nextY) || isSolid(player.x + 12, nextY)) {
      player.vy = 0;
    } else {
      player.y = nextY;
    }
  }

  // 边界
  if (player.x < 0) player.x = 0;
  if (player.y > HEIGHT + 100) {
    lives.value--;
    if (lives.value <= 0) gameOver.value = true;
    else { player.x = 40; player.y = GROUND_TOP; player.vy = 0; }
  }

  // 金币收集
  for (const coin of coins) {
    if (coin.collected) continue;
    if (aabb(player.x, player.y, FRAME_W, FRAME_H, coin.x, coin.y, 12, 12)) {
      coin.collected = true;
      score.value += 10;
      beep(880, 0.08);
    }
  }

  // 敌人巡逻 + 碰撞
  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    enemy.animTime += dt;
    enemy.x += enemy.vx * dt;
    if (isSolid(enemy.x + (enemy.vx > 0 ? 16 : 0), enemy.y + 8)) {
      enemy.vx *= -1;
    }
    if (aabb(player.x, player.y, FRAME_W, FRAME_H, enemy.x, enemy.y, 16, 16)) {
      if (player.vy > 0 && player.y + FRAME_H - player.vy * dt <= enemy.y + 8) {
        enemy.alive = false;
        player.vy = JUMP_SPEED * 0.6;
        score.value += 20;
        beep(440, 0.1);
      } else {
        lives.value--;
        if (lives.value <= 0) gameOver.value = true;
        else { player.x = 40; player.y = GROUND_TOP; player.vy = 0; }
        beep(220, 0.2, 'sawtooth');
      }
    }
  }

  // 相机跟随（水平 + 垂直）
  const targetCamX = player.x - WIDTH / 2 + FRAME_W / 2;
  const targetCamY = player.y - HEIGHT / 2 + FRAME_H / 2;
  camera.x += (targetCamX - camera.x) * 0.1;
  camera.y += (targetCamY - camera.y) * 0.1;
  camera.x = Math.max(0, Math.min(camera.x, LEVEL_COLS * TILE - WIDTH));
  camera.y = Math.max(0, Math.min(camera.y, LEVEL_ROWS * TILE - HEIGHT));

  player.animTime += dt;
}

// ==================== 渲染 ====================
function render() {
  if (!ctx || !spriteSheet || !enemySprite || !coinSprite) return;

  ctx.fillStyle = '#87ceeb';
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  ctx.save();
  ctx.translate(-Math.round(camera.x), -Math.round(camera.y));

  const startCol = Math.floor(camera.x / TILE);
  const endCol = Math.min(startCol + Math.ceil(WIDTH / TILE) + 1, LEVEL_COLS);
  for (let row = 0; row < level.length; row++) {
    for (let col = startCol; col < endCol; col++) {
      const v = tileAt(level, row, col);
      if (v === 1) {
        ctx.fillStyle = '#8b4513';
        ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
        ctx.fillStyle = '#5c8a3a';
        ctx.fillRect(col * TILE, row * TILE, TILE, 4);
      } else if (v === 2) {
        ctx.fillStyle = '#a0522d';
        ctx.fillRect(col * TILE, row * TILE, TILE, TILE);
        ctx.fillStyle = '#d2b48c';
        ctx.fillRect(col * TILE, row * TILE, TILE, 3);
      } else if (v === 5) {
        ctx.fillStyle = '#fff';
        ctx.fillRect(col * TILE + 6, row * TILE - 8, 4, 24);
        ctx.fillStyle = '#e52521';
        ctx.fillRect(col * TILE + 10, row * TILE - 8, 10, 6);
      }
    }
  }

  for (const coin of coins) {
    if (coin.collected) continue;
    const bob = Math.sin(performance.now() / 300 + coin.x) * 2;
    ctx.drawImage(coinSprite, coin.x, coin.y + bob);
  }

  for (const enemy of enemies) {
    if (!enemy.alive) continue;
    ctx.drawImage(enemySprite, enemy.x, enemy.y);
  }

  let frameIndex = 0;
  if (player.state === 'run') frameIndex = 1 + Math.floor(player.animTime / 0.12) % 3;
  else if (player.state === 'idle') frameIndex = 0;
  else if (player.state === 'jump') frameIndex = 0;

  ctx.save();
  if (player.facing === -1) {
    ctx.translate(player.x + FRAME_W, player.y);
    ctx.scale(-1, 1);
    ctx.drawImage(spriteSheet, frameIndex * FRAME_W, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H);
  } else {
    ctx.drawImage(spriteSheet, frameIndex * FRAME_W, 0, FRAME_W, FRAME_H,
      Math.round(player.x), Math.round(player.y), FRAME_W, FRAME_H);
  }
  ctx.restore();

  ctx.restore();
}

// ==================== 输入 ====================
const keys = new Set<string>();
const onKeyDown = (e: KeyboardEvent) => {
  if (['ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
    initAudio();
  }
  if (e.key === 'r' || e.key === 'R') {
    if (gameOver.value) resetGame();
  }
};
const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key);

// ==================== 循环 ====================
function gameLoop(time: number) {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  update(dt);
  render();
  rafId = requestAnimationFrame(gameLoop);
}

// ==================== 生命周期 ====================
onMounted(() => {
  const canvas = canvasRef.value!;
  ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  spriteSheet = buildPlayerSprite();
  enemySprite = buildEnemySprite();
  coinSprite = buildCoinSprite();

  resetGame();

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  lastTime = performance.now();
  rafId = requestAnimationFrame(gameLoop);
});

onBeforeUnmount(() => {
  cancelAnimationFrame(rafId);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  audioCtx?.close();
  audioCtx = null;
});
</script>

<style scoped>
.pixel-game {
  display: flex; flex-direction: column; align-items: center;
  padding: 20px; background: #1a1a2e; min-height: 100vh;
  color: #fff; font-family: monospace;
}
.hud {
  display: flex; gap: 24px; margin-bottom: 12px;
  font-size: 18px; font-weight: bold;
}
.hud .over { color: #e52521; }
.game-canvas {
  image-rendering: pixelated; image-rendering: crisp-edges;
  width: 960px; height: 540px;
  border: 4px solid #333; border-radius: 4px;
  background: #87ceeb;
}
.hint { margin-top: 16px; color: #aaa; font-size: 14px; }
</style>