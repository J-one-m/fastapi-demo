// ============================================================
// 把 core（渲染）和 content（配置）组装成「角色」
// 只保存状态、推进状态、调用绘制；
// 不依赖 Vue，也不自己绑定事件（输入由 core/input.ts 提供）。
// 依赖方向：player → core/render、content/sprites，不反向依赖。
// ============================================================
import { SHEETS, type ActionName } from '@/game/content/sprites'
import { drawFrame, getImage } from '@/game/core/render'

const SCALE = 1.5        // 显示缩放：1 帧 128px → 画到屏幕 192px
const SPEED_WALK = 90    // 走路速度，单位 px/s（注意是「每秒」，不是「每帧」）
const SPEED_RUN = 160    // 跑步速度，单位 px/s

// 每个动作的播放帧率（帧/秒）
// 用 Record<ActionName, number> 保证「有多少动作就必须配多少帧率」，
// 以后在 SHEETS 里新增动作，这里漏配会直接类型报错。
const FPS: Record<ActionName, number> = { idle: 7, run: 11, walk: 9 }

export interface PlayerOptions {
  x?: number    // 脚底初始 x
  y?: number    // 脚底初始 y（等于地面顶面）
  minX?: number // 左边界（防止跑出画布）
  maxX?: number // 右边界
}

// 创建角色
// 返回的对象持有角色状态，并通过闭包隐藏内部变量，外部只能 update/render 或读 pos
export function createPlayer(options: PlayerOptions = {}) {
  // 脚底世界坐标；后面接地面时 y 要对齐平台顶面
  // ?? 表示「只有 null/undefined 才用默认值」，0 是合法坐标，不会被 ?? 覆盖
  const pos = { x: options.x ?? 200, y: options.y ?? 460 }

  // 默认不设边界（±Infinity），避免调用方没传时把角色卡死
  const minX = options.minX ?? -Infinity
  const maxX = options.maxX ?? Infinity

  let facing: 1 | -1 = 1          // 朝向：1 右 / -1 左
  let action: ActionName = 'idle' // 当前动作
  let frame = 0                   // 当前动画帧索引
  let acc = 0                     // 帧累加器（秒），用来把「时间」换算成「第几帧」

  /**
   * 每帧更新状态
   * @param dt 距上一帧的秒数（主循环已做封顶）
   * @param axis -1 左 / 0 不动 / 1 右（角色移动方向）
   * @param running 是否按住 Shift（跑）
   *                （后续可改成短时间内双击左/右方向键自动进入跑步态）
   */
  function update(dt: number, axis: number, running: boolean) {
    // 1. 位移：用 dt 保证不同刷新率下速度一致
    //    60Hz：每帧 dt≈0.0167；120Hz：每帧 dt≈0.0083，但每秒总位移相同
    const speed = running ? SPEED_RUN : SPEED_WALK
    pos.x += axis * speed * dt

    // 2. 边界钳制：贴边不越界
    //    Math.min(Math.max(x, min), max) 等价于把 x 夹在 [min, max] 区间内
    pos.x = Math.min(Math.max(pos.x, minX), maxX)

    // 3. 朝向：只在有输入时改变
    //    松开按键（axis === 0）时保持上一次朝向，不会突然转身
    if (axis !== 0) facing = axis > 0 ? 1 : -1

    // 4. 动作切换：idle / walk / run
    //    注意「动作」由 axis 和 running 共同决定，不需要外部显式设置
    const next: ActionName = axis === 0 ? 'idle' : running ? 'run' : 'walk'

    // 只有动作真正变化时才重置帧，否则每帧都清零会导致动画卡在第一帧
    if (next !== action) {
      action = next
      acc = 0 // 切动作时重置累加器
      frame = 0 // 从新动作的第一帧开始，避免停在中途某一帧
    }

    // 5. 帧推进：累加时间 × 帧率，再对帧数取模
    //    例如 walk 9 FPS，acc 到 1/9 秒时 frame 前进一格；
    //    % SHEETS[action].frames 保证循环播放，不会越界
    acc += dt
    frame = Math.floor(acc * FPS[action]) % SHEETS[action].frames
  }

  /** 每帧绘制 */
  function render(ctx: CanvasRenderingContext2D) {
    const img = getImage(action)

    // 图还没加载/解码完就先不画（此时 drawImage 会抛错或画空白）
    // ?. 是可选链：img 为 undefined 时直接短路，不会访问 complete
    if (!img?.complete) return

    // 真正的绘制交给渲染层：传入当前动作、帧号、脚底坐标、缩放和朝向
    drawFrame(ctx, img, action, frame, pos.x, pos.y, SCALE, facing)
  }

  // 只暴露必要的东西：pos 只读（外部可读位置），状态修改必须走 update
  return { pos, update, render }
}
