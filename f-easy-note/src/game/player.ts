// 将core + content组装成「角色」

// 把 core（渲染）和 content（配置）组装成"角色"
// 只保存状态、推进状态、调用绘制，不依赖 Vue、不自己绑事件
import { SHEETS, type ActionName } from '@/game/content/sprites'
import { drawFrame, getImage } from '@/game/core/render'

const SCALE = 1.5            // 显示缩放
const SPEED_WALK = 90        // px/s
const SPEED_RUN = 160        // px/s

// 每个动作的播放帧率
const FPS: Record<ActionName, number> = { idle: 7, run: 11, walk: 9 }

export interface PlayerOptions {
  x?: number   // 脚底初始 x
  y?: number   // 脚底初始 y（等于地面顶面）
  minX?: number // 左边界（防止跑出画布）
  maxX?: number // 右边界
}

// 创建角色
export function createPlayer(options: PlayerOptions = {}) {
  // 脚底世界坐标；后面接地面时 y 要对齐平台顶面
  const pos = { x: options.x ?? 200, y: options.y ?? 460 }
  const minX = options.minX ?? -Infinity
  const maxX = options.maxX ?? Infinity

  let facing: 1 | -1 = 1 // 朝向
  let action: ActionName = 'idle' // 当前动作
  let frame = 0 // 当前帧索引
  let acc = 0 // 帧累加器（秒）

  /**
   * 每帧更新状态
   * @param dt 距上一帧的秒数（主循环已做封顶）
   * @param axis -1 左 / 0 不动 / 1 右（角色移动方向）
   * @param running 是否按住 Shift（跑）（后续可以改成短时间内点击两次右箭头或者左箭头自动进入跑running态）
   */
  // 角色状态更新函数
  function update(dt: number, axis: number, running: boolean) {
    // 1. 位移：用 dt 保证不同刷新率速度一致
    const speed = running ? SPEED_RUN : SPEED_WALK
    pos.x += axis * speed * dt
    // 2. 边界钳制：贴边不越界
    pos.x = Math.min(Math.max(pos.x, minX), maxX)

    // 3. 朝向：只在有输入时改变
    if (axis !== 0) facing = axis > 0 ? 1 : -1

    // 4. 动作切换：idle / walk / run
    const next: ActionName = axis === 0 ? 'idle' : running ? 'run' : 'walk'
    if (next !== action) {
      action = next
      acc = 0 // 切动作时重置，避免停在中途某一帧
      frame = 0
    }

    // 5. 帧推进：累加时间 × 帧率，再对帧数取模
    acc += dt
    frame = Math.floor(acc * FPS[action]) % SHEETS[action].frames
  }

  /** 每帧绘制 */
  function render(ctx: CanvasRenderingContext2D) {
    const img = getImage(action)
    if (!img?.complete) return // 图没加载好就先不画
    drawFrame(ctx, img, action, frame, pos.x, pos.y, SCALE, facing)
  }

  return { pos, update, render }
}
