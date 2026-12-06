# 角色移动实现方案（横版）

> 记录时间：2026-12-06
> 素材：`f-easy-note/src/assets/sprites/characters/male_hero_free`（已移动到前端，Vite 可直接引用）
> 目标：在前端（`f-easy-note`）实现可运行的角色横向移动 + 帧动画，作为 JS/TS 练习。

---

## 1. 素材现状

新素材是**雪碧图（sprite sheet）**，不是逐帧 PNG，和之前的 `female-hero-COMPLETE-ANIMATION-FIX`（逐帧 256×256、8 方向）完全不同，更适合横版。

| 文件 | 尺寸 | 帧数（128×128/帧） | 用途 |
|---|---|---|---|
| `individual_sheets/male_hero-idle.png` | 1280×128 | 10 | 待机 |
| `individual_sheets/male_hero-run.png` | 1280×128 | 10 | 奔跑 |
| `individual_sheets/male_hero-walk.png` | 1280×128 | 10 | 行走 |
| `individual_sheets/male_hero-jump.png` | 768×128 | 6 | 起跳 |
| `individual_sheets/male_hero-fall.png` | 512×128 | 4 | 下落 |
| `individual_sheets/male_hero-fall_loop.png` | 384×128 | 3 | 下落循环 |
| `individual_sheets/male_hero-combo_1.png` | 384×128 | 3 | 连击 |
| `individual_sheets/male_hero-combo_1_end.png` | 512×128 | 4 | 连击收招 |
| `male_hero.png` | 1280×1024 | 10×8 总表 | 参考，不建议直接用于程序 |

结论：**单方向（朝右）素材，天然适合横版**。向左时水平翻转即可，不需要 8 方向映射。

---

## 2. 设计论述

### 2.1 横版只需要"左右"

- 输入只有水平轴：`A/←` 向左，`D/→` 向右
- 朝右用原图，朝左用 `ctx.scale(-1, 1)` 镜像
- 上下移动、跳跃留到第二阶段（`jump/fall` 素材已具备）

### 2.2 雪碧图按"源矩形"裁剪

逐帧素材用"每帧一个 URL 数组"，雪碧图则是一次加载、按索引裁剪：

```text
sx = frameIndex * 128
drawImage(img, sx, 0, 128, 128, dx, dy, 显示宽, 显示高)
```

好处：只发 1 个请求，切帧零成本。

### 2.3 锚点必须是"脚底中心"

128×128 帧四周有透明留白。若按图片中心定位，角色会悬空、贴地位置随帧抖动。

- 以脚底为世界坐标 `(x, y)`
- 帧内锚点估计：`PIVOT_X = 64`、`PIVOT_Y = 128`（人物脚底一般在底边中部）
- **必须实际校准**：把某一帧按 1:1 画出来，量出脚底像素位置；或读取 alpha 包围盒确定

### 2.4 主循环三件事

1. 读输入 → 水平速度 `vx`
2. `x += vx * dt`，再 `clamp` 到场景边界
3. 根据是否移动切换 `idle/run`，用累加器推进帧号

### 2.5 关键参数建议

| 参数 | 建议值 | 说明 |
|---|---|---|
| 显示尺寸 | 128×128（缩放 1.0）或 1.5 倍 | 像素风放大用 `image-rendering: pixelated` |
| 移动速度 | 120–180 px/s | 跑；若接 walk 可设 80 |
| 动画帧率 | run 10–12 fps，idle 6–8 fps | 按手感微调，不用固定 60 |
| dt 上限 | 50ms | 防止切标签页回来瞬移 |
| 画布 | 960×540 起 | 背景先留空，后续接地图 |

---

## 3. 目录规划

素材已整体从前端目录移动到 `f-easy-note/src/assets/sprites`（后端 `b-easy-note/src/assets/sprites` 已不存在），Vite 可直接引用，无需再复制。

现有素材根目录：

```text
f-easy-note/src/assets/sprites/
├─ characters/male_hero_free/   # 角色雪碧图（本方案使用）
├─ ground/                      # 地面 tileset（Demo - Grass、Asset Pack、Wind & Wood）
├─ effects/
└─ ui/
```

建议新增的游戏代码结构：

```text
f-easy-note/src/
├─ game/                     # 游戏层
│  ├─ core/                  # 内核：与具体关卡无关，可复用
│  │  ├─ loop.ts             # 主循环、dt 封顶
│  │  ├─ input.ts            # 键盘状态、失焦清空
│  │  ├─ render.ts           # drawImage 裁剪/翻转封装
│  │  └─ physics.ts          # 重力、AABB、clamp
│  ├─ content/               # 内容：数据驱动
│  │  ├─ sprites.ts          # 角色雪碧图 URL/帧数
│  │  ├─ tiles.ts            # 地面瓦片索引
│  │  └─ level.ts            # 平台矩形、出生点、背景层
│  └─ player.ts              # 把 core + content 组装成「角色」
├─ views/
│  └─ GameView.vue           # 只挂画布、转发生命周期
└─ assets/sprites/...        # 素材已就位
```

依赖只能单向：`views → game → assets`；`core` 不引用 `content`，`content` 不引用 `views`。

> 当前只创建了 `game/core`、`game/content` 目录，具体代码文件按第 5 节顺序逐个补。

路由挂到 `/game`，便于随时打开练习，不影响记事簿主流程。

---

## 4. 代码骨架（未落地，仅参考）

### 4.1 sprites.ts

```ts
import idleSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-idle.png';
import runSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-run.png';
import walkSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-walk.png';

export const FRAME_W = 128;
export const FRAME_H = 128;

export const SHEETS = {
  idle: { url: idleSheet, frames: 10 },
  run: { url: runSheet, frames: 10 },
  walk: { url: walkSheet, frames: 10 },
} as const;

export type ActionName = keyof typeof SHEETS;
```

### 4.2 useCharacter.ts

```ts
import { onMounted, onUnmounted, type Ref } from 'vue';
import { FRAME_H, FRAME_W, SHEETS, type ActionName } from './sprites';

const SCALE = 1.5;
const SPEED_RUN = 160;   // px/s
const SPEED_WALK = 90;
const FPS: Record<ActionName, number> = { idle: 7, run: 11, walk: 9 };

// 帧内锚点：脚底中心（需按素材校准）
const PIVOT_X = FRAME_W / 2;
const PIVOT_Y = FRAME_H;

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), max);

export function useCharacter(canvasRef: Ref<HTMLCanvasElement | null>) {
  const keys = new Set<string>();
  const images = new Map<ActionName, HTMLImageElement>();

  const pos = { x: 200, y: 460 };  // 脚底世界坐标
  let facing: 1 | -1 = 1;
  let action: ActionName = 'idle';
  let frame = 0;
  let acc = 0;
  let raf = 0;
  let last = 0;

  const onKeyDown = (e: KeyboardEvent) => keys.add(e.key.toLowerCase());
  const onKeyUp = (e: KeyboardEvent) => keys.delete(e.key.toLowerCase());
  const onBlur = () => keys.clear();

  function tick(now: number) {
    const canvas = canvasRef.value;
    if (!canvas) {
      raf = requestAnimationFrame(tick);
      return;
    }
    const ctx = canvas.getContext('2d')!;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;

    // 1. 输入：仅水平轴
    let vx = 0;
    if (keys.has('a') || keys.has('arrowleft')) vx -= 1;
    if (keys.has('d') || keys.has('arrowright')) vx += 1;

    const moving = vx !== 0;
    if (moving) facing = vx > 0 ? 1 : -1;

    // 2. 位移 + 边界
    const speed = keys.has('shift') ? SPEED_RUN : SPEED_WALK;
    pos.x += vx * speed * dt;

    const drawW = FRAME_W * SCALE;
    const minX = PIVOT_X * SCALE;
    const maxX = canvas.width - (FRAME_W - PIVOT_X) * SCALE;
    pos.x = clamp(pos.x, minX, maxX);

    // 3. 状态机
    action = moving ? (speed === SPEED_RUN ? 'run' : 'walk') : 'idle';

    const { frames, url } = SHEETS[action];
    acc += dt;
    frame = Math.floor(acc * FPS[action]) % frames;

    // 4. 绘制
    const img = images.get(action)!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = false;

    if (img?.complete) {
      ctx.save();
      ctx.translate(pos.x, pos.y);
      if (facing === -1) ctx.scale(-1, 1);
      ctx.drawImage(
        img,
        frame * FRAME_W, 0, FRAME_W, FRAME_H,          // 源矩形
        -PIVOT_X * SCALE, -PIVOT_Y * SCALE,            // 目标位置（相对脚底）
        FRAME_W * SCALE, FRAME_H * SCALE,
      );
      ctx.restore();
    }

    raf = requestAnimationFrame(tick);
  }

  onMounted(() => {
    (Object.keys(SHEETS) as ActionName[]).forEach((name) => {
      const img = new Image();
      img.src = SHEETS[name].url;
      images.set(name, img);
    });

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    last = performance.now();
    raf = requestAnimationFrame(tick);
  });

  onUnmounted(() => {
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
  });

  return { pos };
}
```

### 4.3 GameView.vue

```vue
<script setup lang="ts">
import { ref } from 'vue';
import { useCharacter } from '@/game/useCharacter';

const canvas = ref<HTMLCanvasElement | null>(null);
useCharacter(canvas);
</script>

<template>
  <div class="game">
    <canvas ref="canvas" class="stage" width="960" height="540" />
  </div>
</template>

<style scoped>
.game {
  height: 100dvh;
  display: grid;
  place-items: center;
  background: #0f1115;
  overflow: hidden;
}
.stage {
  display: block;
  max-width: 100%;
  height: auto;
  image-rendering: pixelated;
  background: #1b1a17;
}
</style>
```

> 说明：上面的 `speed`、`SCALE`、`FPS`、锚点都是起始值，需要按实际画面调整。

---

## 5. 实现顺序（建议）

1. 确认素材已位于 `f-easy-note/src/assets/sprites/characters/male_hero_free`（已完成）
2. 新建 `/game` 路由与空画布，先把 `idle` 第一帧画在固定位置
3. 校准锚点：确认脚底贴地、左右不抖动
4. 接 `run` 雪碧图 + 帧累加器，确认 10 帧循环顺滑
5. 接键盘输入与水平边界
6. 加 `walk`（按住 `Shift` 切换跑/走）与朝向翻转
7. 第二阶段再考虑跳跃（`jump/fall/fall_loop`）与重力、平台碰撞

验证清单：

- [ ] 不同刷新率下速度一致（用 dt，不是"每帧固定位移"）
- [ ] 松开按键立刻停，且不残留"粘键"
- [ ] 切到别的窗口再回来不瞬移（dt 封顶）
- [ ] 角色贴左右边界时不抖动、不越界
- [ ] 切换 idle/run 时不卡在某一帧
- [ ] 放大后画面保持硬边像素，不模糊

---

## 6. 用游戏练 JS/TS 的取舍

**适合当沙盒，不适合当唯一路径。**

能练到的：

- 游戏主循环、状态机（idle/run/jump）、输入事件
- 时间抽象：dt、帧率独立、累加器
- 边界思维：钳制、碰撞、索引回绕
- 调试能力：画面异常只能靠拆解与日志定位

练不到的（而后端/业务更需要的）：

- 数据建模、CRUD、分页、鉴权、错误码
- 异步网络：超时、重试、竞态、乐观更新
- 工程规范：分层、提交粒度、测试

建议配比：游戏占 20% 时间做周末项目；主线仍是 `f-easy-note + b-easy-note` 的闭环功能。想用游戏反哺工程能力，第三个里程碑接"从后端接口拉地图数据"，把前后端串起来最有价值。

---

## 7. 边界问题清单

| 类别 | 典型问题 | 处理方式 |
|---|---|---|
| 空间边界 | 角色跑出画布 | 以脚底坐标 clamp 到 `[minX, maxX]` |
| 锚点边界 | 脚不贴地、贴边抖动 | 校准 `PIVOT_X/PIVOT_Y`，左右钳制值不对称 |
| 时间边界 | 切标签页回来瞬移 | `dt = min(dt, 0.05)` |
| 动画索引 | 切动作后帧号越界 | `frame % frames.length`，切动作时重置 `acc` 或保留均可 |
| 输入边界 | 左右同按、失焦粘键 | 按键集合 + `blur` 清空；取净方向 |
| 数值边界 | 斜向/浮点漂移 | 横版只有一维，暂不涉及；后续加跳跃时注意重力累加 |
| 渲染边界 | 高清屏模糊、resize 不同步 | `devicePixelRatio` 放大画布、`ResizeObserver` 同步 |
| 资产边界 | 图未加载完就绘制 | 检查 `img.complete`，或先 await 预加载 |

---

## 8. 旧素材处理

`female-hero-COMPLETE-ANIMATION-FIX` 是 8 方向逐帧素材，不适合横版，保留在 `f-easy-note/src/assets/sprites/characters/` 下作为俯视角或后续参考；`__MACOSX` 残留已清理。

这些素材目前都未被 Git 跟踪，如需纳入仓库再 `git add`。注意 `Demo - Grass` 的 ReadMe 只允许个人/商用，**禁止再分发或转售素材本身（含改版）**，对外发布前需确认不会连带分发该素材包。

---

## 9. 地面 tileset 与平台搭建

地面素材位于 `f-easy-note/src/assets/sprites/ground/Demo - Grass`，是 **16×16 像素 tileset**（作者 anariga，可个人/商用，禁止再分发或转售素材本身）。

### 9.1 关键文件

| 文件（相对 `Grass/`） | 尺寸 | 瓦片数（16×16） | 用途 |
|---|---|---|---|
| `Tileset/Tileset_Grass.png` | 336×256 | 21×16 | 主 tileset：草地、泥土、斜坡、平台边缘 |
| `Tileset/Tileset_Grass-Sheet.png` | 96×80 | 6×5 | 精简切片表，快速挑瓦片 |
| `Tileset/Tileset_Background.png` | 272×96 | 17×6 | 远景 tileset，可做视差 |
| `Tileset/Tileset_Background-Sheet.png` | 64×64 | 4×4 | 远景精简表 |
| `Background/Background.png`、`BG1~BG3.png` | 480×270 | — | 整张背景，直接铺底 |
| `Decorations/*` | 见第 1、2 节尺寸记录 | — | 非碰撞装饰，叠在平台上方 |

### 9.2 瓦片索引

tileset 按行列切分，第 `(col, row)` 块瓦片的源矩形：

```text
sx = col * 16
sy = row * 16
drawImage(tileset, sx, sy, 16, 16, dx, dy, 16*SCALE, 16*SCALE)
```

「平台顶面 / 纯内部填充 / 左边缘 / 右边缘」具体是第几格，需要打开 `Tileset_Grass.png` 逐格确认后写进 `ground.ts`（下例 col/row 为占位，需按实际图替换）：

```ts
// ground.ts
export const TILE = 16;

export const TILE_IDX = {
  top:      { col: 0, row: 0 }, // 平台顶面（草皮）
  fill:     { col: 0, row: 1 }, // 平台内部（泥土）
  topLeft:  { col: 1, row: 0 },
  topRight: { col: 2, row: 0 },
} as const;
```

### 9.3 用「矩形平台」描述关卡

不要逐像素碰撞，先用矩形描述每块平台，绘制与碰撞共用同一份数据：

```ts
// ground.ts
export interface Platform { x: number; y: number; w: number; h: number }

// 世界坐标，y 取瓦片行号 ×16 的整数倍以保证像素对齐
export const platforms: Platform[] = [
  { x: 0,   y: 456, w: 480, h: 84 }, // 地面
  { x: 300, y: 344, w: 160, h: 16 }, // 悬浮平台
];
```

- 绘制：遍历每个平台，用 `TILE_IDX` 的瓦片按 16px 网格铺满；
- 碰撞：角色脚底 `pos.y` 落在平台顶面 `p.y`、且 `pos.x ∈ [p.x, p.x + p.w]` 视为站上去。

### 9.4 角色与平台对齐

- 角色脚底世界坐标 `y` 应等于平台顶面 `p.y`（或重力落地后钳到 `p.y`），否则悬空/陷入；
- 平台顶面 `p.y = 瓦片行号 × 16`，保证像素对齐，避免半像素模糊；
- 跳跃落地：`velY > 0` 且脚底从 `p.y` 上方穿过时，把 `pos.y` 钳回 `p.y`、`velY = 0`，动画切回 `idle/run`。

### 9.5 背景视差（可选）

`Background.png`（480×270）可放大 2 倍铺满 960×540 画布；`BG1~BG3` 用不同速率叠加实现视差，公式 `layerX -= cameraX * factor`，`factor` 取 0.2 / 0.5 / 0.8（远景慢、近景快）。

### 9.6 实现顺序

1. 空画布上先铺一层地面平台（矩形 + 瓦片），确认瓦片索引正确；
2. 把角色脚底锚点对到 `p.y`，确认贴地不抖；
3. 加悬浮平台，验证跳跃落地逻辑；
4. 最后叠加背景视差与装饰物（装饰物不参与碰撞）。
