// ============================================================
// 把 core（渲染/动画）和 content（配置/规则）组装成「角色」
// 只保存状态、推进状态、调用绘制；
// 不依赖 Vue，也不自己绑定事件（输入由 core/input.ts 提供）。
// 依赖方向：player → core/render、core/animator、content/*，不反向依赖。
// ============================================================
import { createAnimator } from '@/game/core/animator'
import { drawSheetFrame } from '@/game/core/render'
import { ACTION_META, nextAction, type Intent } from '@/game/content/actions'
import { PLAYER_FPS, PLAYER_SHEETS, type PlayerAction } from '@/game/content/player'

const SCALE = 1.5        // 显示缩放：1 帧 128px → 画到屏幕 192px
const SPEED_WALK = 90    // 走路速度，单位 px/s（注意是「每秒」，不是「每帧」）
const SPEED_RUN = 160    // 跑步速度，单位 px/s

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

  let facing: 1 | -1 = 1              // 朝向：1 右 / -1 左
  let action: PlayerAction = 'idle'   // 当前动作
  let frame = 0                       // 当前动画帧号（由 animator 算出）
  let elapsed = 0                     // 当前动作已播放的秒数

  // 每个角色实例持有一个动画器：帧推进逻辑复用 core/animator.ts
  const animator = createAnimator(PLAYER_FPS)

  /**
   * 每帧更新状态
   * @param dt 距上一帧的秒数（主循环已做封顶）
   * @param intent 这一帧的输入意图（方向 / 是否跑 / 是否刚按下跳跃）
   */
  function update(dt: number, intent: Intent) {
    const meta = ACTION_META[action]
    const frames = PLAYER_SHEETS[action].frames

    // 1. 一次性动作是否播完：总时长 = 帧数 / 帧率；循环动作永远不算播完
    const finished = !meta.loop && elapsed >= frames / PLAYER_FPS[action]

    // 2. 规则表决定「想做什么」，再结合「当前动作能否被打断」得出真正动作
    const next = nextAction(action, intent, finished)
    if (next !== action) {
      action = next
      elapsed = 0
    } else {
      elapsed += dt
    }

    // 3. 帧推进：动作变化时 animator 内部会自动把帧号重置为 0
    frame = animator.play(action, dt)

    // 4. 位移：只由「当前动作是否允许移动」决定，与动作判断解耦
    if (ACTION_META[action].canMove) {
      // 用 dt 保证不同刷新率下速度一致
      const speed = intent.running ? SPEED_RUN : SPEED_WALK
      pos.x += intent.axis * speed * dt

      // 边界钳制：把 x 夹在 [minX, maxX] 区间内
      pos.x = Math.min(Math.max(pos.x, minX), maxX)

      // 朝向：只在有输入时改变，松开按键保持上一次朝向
      if (intent.axis !== 0) facing = intent.axis > 0 ? 1 : -1
    }
  }

  /** 每帧绘制 */
  function render(ctx: CanvasRenderingContext2D) {
    // 绘制层自己处理「图没加载好就不画」，这里只需传当前动作对应的 sheet
    drawSheetFrame(ctx, PLAYER_SHEETS[action], frame, pos.x, pos.y, SCALE, facing)
  }

  // 只暴露必要的东西：pos 只读（外部可读位置），状态修改必须走 update
  return { pos, update, render }
}
