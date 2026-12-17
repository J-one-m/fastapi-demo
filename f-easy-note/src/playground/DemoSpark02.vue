<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// ============================================================================
// 全局参数
// 这里集中放置可调项，修改后无需动下面的逻辑，方便观察不同参数下的效果
// ============================================================================

// 雨滴数量：同时存在的雨滴个数，越多画面越"下雨"，但也意味着落点更频繁
const raindropCount = 160

// 水珠对象池上限：一次落水最多溅起十几颗水珠，池子够用即可；
// 超过上限时会复用"生命周期最靠后"的那个对象，避免运行中反复 new
const maxSplashDrops = 120

// 水雾对象池上限：水雾只是点缀，容量不需要大
const maxMist = 40

// 雨滴落点引发水面波动的概率：
// 并不是每个落点都激起涟漪，调低后水面只有零星几个波纹，便于观察单个涟漪
const splashChance = 0.12

// 水波阻尼：每推进一次波动方程，振幅乘以该系数。
// 越接近 1，能量衰减越慢、波纹传得越远；调小则涟漪更小、消失更快
const waveDamping = 0.95

// ============================================================================
// 雨滴
// 只负责"从上方落下 → 到达各自的撞击高度 → 通知外部"，
// 本身不画波纹，波纹由高度场负责
// ============================================================================
class Raindrop {
  // 当前坐标（屏幕 CSS 像素）
  x = 0
  y = 0

  // 雨丝长度（像素），由速度决定，速度越快拖得越长
  len = 0

  // 下落速度（像素/秒）
  speed = 0

  // 水平漂移速度（像素/秒），让雨丝倾斜而不是竖直
  drift = 0

  // 该雨滴的"撞击高度"：y 到达这个值就算落水
  impactY = 0

  constructor(width: number, height: number, randomY: boolean) {
    this.reset(width, height, randomY)
  }

  /**
   * 重置雨滴状态
   * @param width   画布宽度，决定水平随机范围
   * @param height  画布高度，决定初始 y 与撞击点范围
   * @param randomY true 表示初始位置可能落在画面中间（首次初始化用），
   *                false 表示从画面顶部之外重新进入（落水后重生用）
   */
  reset(width: number, height: number, randomY: boolean) {
    // 水平位置铺满整个宽度
    this.x = Math.random() * width

    // 初始 y：首次初始化时允许出现在上半屏，避免开场"空屏"；
    // 重生时从画面顶部以外进入，保证雨滴是"落下来"的
    this.y = randomY ? Math.random() * height * 0.5 : -Math.random() * height * 0.4

    // 速度 520~940 像素/秒，速度越快雨越大
    this.speed = 520 + Math.random() * 420

    // 雨丝长度与速度相关：10px 起步，速度每增加 1 约长 0.016px
    this.len = 10 + this.speed * 0.016

    // 水平漂移 40~110 像素/秒，形成斜雨
    this.drift = 40 + Math.random() * 70

    // 撞击点散布在画面的 15%~100% 高度：
    // 如果都集中在底部，涟漪会全挤在一条线上，缺乏"水面"的感觉
    this.impactY = height * (0.15 + Math.random() * 0.85)
  }

  /**
   * 每帧更新雨滴
   * @param dt       距上一帧的秒数，保证不同刷新率下速度一致
   * @param width    画布宽度（用于水平环绕）
   * @param height   画布高度（用于重置）
   * @param onImpact 落水回调：把落点坐标和强度交给外部处理
   */
  update(
    dt: number,
    width: number,
    height: number,
    onImpact: (x: number, y: number, power: number) => void,
  ) {
    // 匀速直线运动：水平漂移 + 垂直下落
    this.x += this.drift * dt
    this.y += this.speed * dt

    // 到达撞击高度：触发回调，然后从顶部重生
    if (this.y >= this.impactY) {
      // power 归一化到 0~1：速度 520 时为 0，940 时为 1，
      // 用于让"下得快的雨滴"溅起更大的水花
      const power = (this.speed - 520) / 420
      onImpact(this.x, this.impactY, power)
      this.reset(width, height, false)
      return
    }

    // 水平方向环绕：从右边飘出后从左边重新进入，避免雨滴越跑越少
    if (this.x > width + 20) {
      this.x = -20
    }
  }

  /**
   * 把雨丝追加到当前路径中（所有雨滴共用一条路径、一次 stroke）
   * 雨丝是从"尾部"到"头部"的一条线段，尾部位置由速度方向反推
   */
  addToPath(ctx: CanvasRenderingContext2D) {
    // 尾部 = 头部沿运动方向后退 len 像素；
    // 水平方向的偏移量按 drift / speed 的比例计算，保证雨丝方向与运动方向一致
    const tailX = this.x - (this.drift / this.speed) * this.len
    const tailY = this.y - this.len
    ctx.moveTo(tailX, tailY)
    ctx.lineTo(this.x, this.y)
  }
}

// ============================================================================
// 水珠（皇冠水花）
// 屏幕空间粒子，与高度场无关；受重力作用，落回水面时上报"二次落水"
// ============================================================================
class SplashDrop {
  // 是否处于活跃状态（对象池复用）
  active = false

  // 是否在本帧落回水面：主循环据此决定是否激起二次涟漪
  landed = false

  // 位置与速度（像素、像素/秒）
  x = 0
  y = 0
  vx = 0
  vy = 0

  // 已存活时间与总寿命（秒）
  age = 0
  life = 0.3

  // 绘制半径：快速阶段作为拖尾线宽，慢速阶段作为圆点半径
  radius = 1

  // 出生时的 y（即水面高度），用于判断"是否落回水面"
  landY = 0

  /**
   * 发射一颗水珠
   * @param x          落点 x（屏幕坐标）
   * @param y          落点 y（屏幕坐标，也是水面高度）
   * @param power      雨滴强度 0~1，影响初速
   * @param angle      发射角度（弧度，-PI/2 表示竖直向上）
   * @param speedScale 速度倍率，用来区分"两翼"和"中心水柱"
   */
  spawn(
    x: number,
    y: number,
    power: number,
    angle: number,
    speedScale: number,
  ) {
    this.active = true
    this.landed = false
    this.x = x
    this.y = y
    this.landY = y
    this.age = 0

    // 半径 0.6~1.8px，让水珠大小有层次，而不是完全一致
    this.radius = 0.6 + Math.random() * 1.2

    // 寿命 0.28~0.5 秒：短促，符合"溅起后很快回落"的观感
    this.life = 0.28 + Math.random() * 0.22

    // 初速 60~120 像素/秒，再乘倍率和雨滴强度；
    // 速度控制在较低区间，水花只窜起十几像素，不会像烟花
    const speed = (60 + Math.random() * 60) * speedScale * (0.9 + 0.25 * power)

    // 把速度分解到 x / y 两个方向
    this.vx = Math.cos(angle) * speed
    this.vy = Math.sin(angle) * speed
  }

  /**
   * 每帧更新：重力加速度 + 位移，并检测是否落回水面
   * @param dt 距上一帧的秒数
   */
  update(dt: number) {
    if (!this.active) return

    // 重力：520 像素/秒²，让水珠做抛物线运动
    this.vy += 520 * dt
    this.x += this.vx * dt
    this.y += this.vy * dt
    this.age += dt

    // vy > 0 表示已经过了最高点、正在下落；
    // y 回到出生高度即视为落回水面，标记 landed 交给主循环处理二次涟漪
    if (this.vy > 0 && this.y >= this.landY) {
      this.active = false
      this.landed = true
      return
    }

    // 寿命耗尽：直接回收，不再触发二次落水
    if (this.age >= this.life) {
      this.active = false
      this.landed = false
    }
  }

  /**
   * 绘制水珠：
   * 速度快时画短拖尾（有速度感），慢时画小圆点（接近顶点/回落阶段）
   */
  draw(ctx: CanvasRenderingContext2D) {
    if (!this.active) return

    const t = this.age / this.life

    // 整体透明度按 (1-t)^1.5 平滑衰减，避免寿命结束时"啪"地消失
    let alpha = Math.pow(1 - t, 1.5)

    // 回落阶段的额外渐隐：
    // 距离水面 10px 以内时，透明度线性降到 0，
    // 视觉上表现为水珠"融回水面"，随后由二次涟漪接管
    if (this.vy > 0) {
      const nearWater = (this.landY - this.y) / 10
      if (nearWater < 1) alpha *= Math.max(0, nearWater)
    }

    // 已经几乎透明就不再绘制，省一次路径构建
    if (alpha <= 0.01) return

    // 合速度用于判断当前处于"快速飞行"还是"顶点附近"
    const speed = Math.hypot(this.vx, this.vy)
    if (speed > 45) {
      // 快速阶段：沿速度反方向画一小段线作为运动拖尾。
      // 系数 0.008 控制拖尾长度（约 8ms 的位移），越小拖尾越短
      ctx.beginPath()
      ctx.moveTo(this.x, this.y)
      ctx.lineTo(this.x - this.vx * 0.008, this.y - this.vy * 0.008)
      ctx.strokeStyle = `rgba(205, 232, 255, ${(alpha * 0.6).toFixed(3)})`
      ctx.lineWidth = this.radius * 0.9
      ctx.stroke()
    } else {
      // 接近顶点或回落：速度小，画成小圆点更自然
      ctx.beginPath()
      ctx.arc(this.x, this.y, this.radius * 0.85, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(205, 232, 255, ${(alpha * 0.55).toFixed(3)})`
      ctx.fill()
    }
  }
}

// ============================================================================
// 水雾
// 落点溅起的细小水汽：缓慢上浮、扩大、淡出，用来柔化水花和涟漪中心
// ============================================================================
class Mist {
  active = false
  x = 0
  y = 0
  // 漂移速度（像素/秒）
  vx = 0
  vy = 0
  // 存活时间与寿命（秒）
  age = 0
  life = 0.4
  // 初始半径，绘制时会随进度扩大
  radius = 1

  /**
   * 在落点附近随机生成一团水雾
   * @param x 落点 x
   * @param y 落点 y
   */
  spawn(x: number, y: number) {
    this.active = true

    // 起点在落点附近小幅随机，避免所有水雾完全重叠
    this.x = x + (Math.random() - 0.5) * 6
    this.y = y - Math.random() * 3

    // 水平缓慢散开，垂直略微上浮（负值表示向上）
    this.vx = (Math.random() - 0.5) * 18
    this.vy = -6 - Math.random() * 12

    this.age = 0
    this.life = 0.35 + Math.random() * 0.25
    this.radius = 1 + Math.random() * 1
  }

  /** 每帧更新：匀速漂移 + 速度阻尼 + 寿命判断 */
  update(dt: number) {
    if (!this.active) return
    this.age += dt
    this.x += this.vx * dt
    this.y += this.vy * dt

    // 每秒衰减约 2%，让水雾逐渐停住，而不是一直飘
    this.vx *= 0.98
    this.vy *= 0.98

    if (this.age >= this.life) this.active = false
  }

  /** 绘制：半径随进度扩大、透明度线性衰减，形成"散开的雾团" */
  draw(ctx: CanvasRenderingContext2D) {
    if (!this.active) return
    const t = this.age / this.life
    const alpha = (1 - t) * 0.14 // 0.14 是很低的亮度，避免水雾看起来像脏点
    ctx.beginPath()
    ctx.arc(this.x, this.y, this.radius * (1 + t * 1.2), 0, Math.PI * 2)
    ctx.fillStyle = `rgba(190, 220, 255, ${alpha.toFixed(3)})`
    ctx.fill()
  }
}

// ============================================================================
// 组件级引用与状态
// ============================================================================

// 画布元素引用（模板 ref="canvas" 绑定）
const canvas = ref<HTMLCanvasElement | null>(null)

// requestAnimationFrame 的句柄，卸载时用于取消循环
let raf = 0

// 尺寸监听器，卸载时断开
let resizeObserver: ResizeObserver | null = null

// 点击水面生成涟漪的函数：在 onMounted 里赋值（依赖内部的 simW/simH 等状态）
let splashAt: ((x: number, y: number) => void) | null = null

/**
 * 画布点击处理：把"相对视口的坐标"换算成"相对画布的坐标"后交给 splashAt
 * 注意要用 getBoundingClientRect 的 left/top 做偏移，不能直接用 clientX/clientY
 */
function onPointerDown(event: PointerEvent) {
  const el = canvas.value
  if (!el || !splashAt) return
  const rect = el.getBoundingClientRect()
  splashAt(event.clientX - rect.left, event.clientY - rect.top)
}

onMounted(() => {
  const el = canvas.value
  if (!el) return

  // 屏幕画布上下文：最终把水面、雨丝、水花都画到这里
  const context = el.getContext('2d')
  if (!context) return

  // 低分辨率水面缓冲：
  // 高度场和折射在这里按小尺寸模拟/渲染，最后整体放大到屏幕。
  // 这样做可以把逐像素循环的开销控制在可接受范围
  const simCanvas = document.createElement('canvas')
  const simCtx = simCanvas.getContext('2d')
  if (!simCtx) return

  // 画布的 CSS 尺寸（逻辑像素），所有业务坐标都基于它
  let width = 0
  let height = 0

  // 累计时间（秒），用于驱动背景光带、水面明暗等随时间变化的量
  let time = 0

  // ---- 水面模拟相关的缓冲区 ----
  // 模拟分辨率（比屏幕小，约 1/3）
  let simW = 0
  let simH = 0
  // 高度场：双缓冲交替读写，这是波动方程迭代的要求
  let heightCurr: Float32Array | null = null // 当前帧高度
  let heightPrev: Float32Array | null = null // 上一帧高度
  // 逐像素输出用的 ImageData（RGBA）
  let imageData: ImageData | null = null
  // 每行的基础水色（RGB 三个分量），预计算以减少内层循环计算量
  let rowColor = new Float32Array(0)
  // 每列的细微明暗系数，让水面横向不至于完全均匀
  let colTint = new Float32Array(0)

  // 雨滴数组
  const raindrops: Raindrop[] = []
  // 水珠 / 水雾对象池：运行中只复用，不反复创建对象，避免 GC 抖动
  const splashDropPool: SplashDrop[] = []
  const mistPool: Mist[] = []

  /**
   * 从池中取一个可用的水珠：
   * 1. 优先找空闲对象；
   * 2. 池未满则新建；
   * 3. 池满则复用"生命周期进度最靠后"的那个（最接近消失，视觉损失最小）
   */
  const acquireSplashDrop = (): SplashDrop => {
    for (const drop of splashDropPool) {
      if (!drop.active) return drop
    }
    if (splashDropPool.length < maxSplashDrops) {
      const drop = new SplashDrop()
      splashDropPool.push(drop)
      return drop
    }
    let oldest = splashDropPool[0]!
    for (const drop of splashDropPool) {
      if (drop.age / drop.life > oldest.age / oldest.life) oldest = drop
    }
    return oldest
  }

  /** 与水珠相同的对象池策略，用于水雾 */
  const acquireMist = (): Mist => {
    for (const mist of mistPool) {
      if (!mist.active) return mist
    }
    if (mistPool.length < maxMist) {
      const mist = new Mist()
      mistPool.push(mist)
      return mist
    }
    let oldest = mistPool[0]!
    for (const mist of mistPool) {
      if (mist.age / mist.life > oldest.age / oldest.life) oldest = mist
    }
    return oldest
  }

  /**
   * 生成一次皇冠水花
   * @param x     落点 x（屏幕坐标）
   * @param y     落点 y（屏幕坐标）
   * @param power 雨滴强度 0~1，越大水珠越多、初速越快
   *
   * 形态由三部分组成：
   * - 两翼：向左右斜上方溅射，越靠外越接近水平，形成皇冠展开的形状；
   * - 中柱：接近竖直向上的高速水珠；
   * - 水雾：底部少量水汽，柔化落点。
   * 这样比"从一点均匀扇形发射"更像真实的溅落。
   */
  const spawnSplash = (x: number, y: number, power: number) => {
    // 每侧 2~3 颗：power 越大，水珠越多
    const wingCount = 2 + Math.round(power)
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i < wingCount; i++) {
        // spread 从 0 到 1，表示这一颗在"翼"上的位置（内 → 外）
        const spread = (i + 0.5) / wingCount
        // 相对竖直方向的偏转角：0.9~1.4 弧度（约 52°~80°），越靠外越平
        const tilt = 0.9 + spread * 0.5
        // side=0 向左翼（-PI/2 - tilt），side=1 向右翼（-PI/2 + tilt）
        const angle = side === 0 ? -Math.PI / 2 - tilt : -Math.PI / 2 + tilt
        acquireSplashDrop().spawn(
          x,
          y,
          power,
          angle,
          0.9 + Math.random() * 0.25,
        )
      }
    }

    // 中心水柱：1~2 颗，角度几乎竖直，速度略慢，形成向上窜起的一束
    const centerCount = 1 + Math.round(power)
    for (let i = 0; i < centerCount; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.24
      acquireSplashDrop().spawn(
        x,
        y,
        power,
        angle,
        0.85 + Math.random() * 0.25,
      )
    }

    // 水雾：80% 概率生成 1 团，数量克制，避免画面发脏
    if (Math.random() < 0.8) {
      acquireMist().spawn(x, y)
    }
  }

  /**
   * 在高度场某个位置写入一个凹陷（冲量）
   * @param sx       模拟坐标 x
   * @param sy       模拟坐标 y
   * @param strength 冲量强度：越大凹陷越深，激起的波越高
   *
   * 这里只是"按一个坑"，真正的扩散由 simulate() 的波动方程完成。
   * 凹陷形状用 1 - d²（d 为归一化距离），中心最深、边缘平滑归零。
   */
  const addImpulse = (sx: number, sy: number, strength: number) => {
    if (!heightCurr) return

    // 取整到像素格子，避免插值带来的额外开销
    const cx = Math.round(sx)
    const cy = Math.round(sy)

    // 冲量半径：当前固定为 2 个模拟像素（screen px 的 2 * simScale）
    const radius = 2

    // 遍历半径内的正方形区域，只处理落在圆内的格子
    for (let dy = -radius; dy <= radius; dy++) {
      const y = cy + dy
      // 跳过边界：波动方程需要读取上下左右邻居，边界一圈保持为 0 更稳定
      if (y <= 0 || y >= simH - 1) continue
      for (let dx = -radius; dx <= radius; dx++) {
        const x = cx + dx
        if (x <= 0 || x >= simW - 1) continue

        // 归一化距离：0 表示圆心，1 表示圆边
        const d = Math.hypot(dx, dy) / radius
        if (d > 1) continue

        const index = y * simW + x
        // 向下凹陷：减去强度，中心减得最多（1 - d² 在 d=0 时为 1）
        heightCurr[index] =
          heightCurr[index]! - strength * (1 - d * d)
      }
    }
  }

  /**
   * 推进一次波动方程（固定 1/60 秒一步）
   *
   * 经典的水面高度场迭代：
   *   next = (上 + 下 + 左 + 右) / 2 - 上一轮
   * 再乘以阻尼让能量逐渐衰减。
   *
   * 迭代后交换两个缓冲区：prev 里存的是"最新高度"，
   * 下一次迭代时它就是新的 curr。
   */
  const simulate = () => {
    if (!heightCurr || !heightPrev) return
    const curr = heightCurr
    const prev = heightPrev
    for (let y = 1; y < simH - 1; y++) {
      const row = y * simW
      for (let x = 1; x < simW - 1; x++) {
        const i = row + x
        // 四邻域平均的两倍 减去 上一轮高度，是波动方程的离散形式
        const next =
          (curr[i - 1]! + curr[i + 1]! + curr[i - simW]! + curr[i + simW]!) *
            0.5 -
          prev[i]!
        // 乘阻尼：0.95 表示每一步损失 5% 振幅，波纹扩散范围因此受限
        prev[i] = next * waveDamping
      }
    }
    // 交换缓冲：之后的 curr 才是最新高度
    heightCurr = prev
    heightPrev = curr
  }

  /**
   * 逐像素渲染水面：
   * 1. 预计算每行基础水色（垂直渐变 + 两道移动光带）和每列明暗；
   * 2. 对每个像素取高度梯度，用梯度偏移采样坐标（折射）；
   * 3. 再用梯度与固定光方向做点积得到高光；
   * 4. 写入 ImageData，最后 putImageData 到低分辨率画布。
   */
  const renderWater = () => {
    if (!imageData || !heightCurr) return
    const field = heightCurr
    const data = imageData.data

    // ---- 第 1 步：每行水色 ----
    // 背景是"越往下越亮的深蓝"，再叠加两道随时间缓慢移动的高斯光带，
    // 光带被折射扭曲后就会形成水面上流动的反光
    for (let y = 0; y < simH; y++) {
      const depth = y / simH

      // 光带 1：中心在 55% 高度附近，上下浮动 ±12%，高斯宽度 0.1
      const band1 = Math.exp(
        -Math.pow((depth - (0.55 + 0.12 * Math.sin(time * 0.35))) / 0.1, 2),
      )
      // 光带 2：中心在 82% 高度附近，相位不同，避免两条光带同步移动
      const band2 = Math.exp(
        -Math.pow((depth - (0.82 + 0.08 * Math.sin(time * 0.22 + 1.7))) / 0.07, 2),
      )
      // 两条光带的叠加亮度
      const glow = band1 * 0.14 + band2 * 0.1

      // 基础水色：R 很低、G 中等、B 最高，越往下越亮（模拟深水）
      rowColor[y * 3] = 6 + 10 * depth + 46 * glow
      rowColor[y * 3 + 1] = 17 + 30 * depth + 92 * glow
      rowColor[y * 3 + 2] = 32 + 50 * depth + 150 * glow
    }

    // ---- 第 2 步：每列明暗 ----
    // 用一个很慢的正弦，让左右方向也有轻微冷暖变化，避免"塑料平面"
    for (let x = 0; x < simW; x++) {
      colTint[x] = 0.94 + 0.06 * Math.sin(x * 0.05 + time * 0.4)
    }

    // 折射强度：梯度乘以该系数作为采样偏移量。
    // 调大 → 水面扭曲更夸张；调小 → 更平静
    const refract = 0.06

    // p 是 ImageData 的字节索引，每个像素占 4 个字节（RGBA）
    let p = 0
    for (let y = 0; y < simH; y++) {
      const rowStart = y * simW
      for (let x = 0; x < simW; x++, p += 4) {
        const i = rowStart + x
        const h = field[i]!

        // 取上下左右的高度，用于计算梯度；
        // 边界外直接用当前高度，相当于"边缘无扰动"
        const hL = x > 0 ? field[i - 1]! : h
        const hR = x < simW - 1 ? field[i + 1]! : h
        const hU = y > 0 ? field[i - simW]! : h
        const hD = y < simH - 1 ? field[i + simW]! : h

        // 中心差分梯度：gx 表示"横向坡度"，gy 表示"纵向坡度"
        const gx = hR - hL
        const gy = hD - hU

        // ---- 折射 ----
        // 采样坐标沿梯度方向偏移：坡越陡，偏移越大，
        // 于是背景光带/渐变在波峰附近被"掰弯"，形成水面的折射感
        let sx = (x + gx * refract) | 0
        let sy = (y + gy * refract) | 0

        // 偏移后可能越界，夹回有效范围（这是边缘拉伸而不是镜像，足够廉价）
        if (sx < 0) sx = 0
        else if (sx >= simW) sx = simW - 1
        if (sy < 0) sy = 0
        else if (sy >= simH) sy = simH - 1

        const row = sy * 3
        const tint = colTint[sx]!

        // 高度本身带来的明暗：波峰变亮、凹陷变暗，限制在 ±20% 以内避免过曝
        const lift = 1 + Math.max(-0.2, Math.min(0.2, h * 0.002))

        // ---- 高光 ----
        // 梯度与固定光方向（右上方）的点积：坡面朝向光源时为正，
        // 平方后形成尖锐的高光带，再乘 70 得到一个较亮的偏移量
        const glint = Math.max(0, gx * 0.02 + gy * 0.016)
        const spec = Math.min(1, glint * glint) * 70

        // 写入 RGB：基础水色 × 列明暗 × 高度明暗，再叠加高光；
        // 蓝色通道高光再乘 1.1，让反光偏冷
        data[p] = rowColor[row]! * tint * lift + spec
        data[p + 1] = rowColor[row + 1]! * tint * lift + spec
        data[p + 2] = rowColor[row + 2]! * tint * lift + spec * 1.1
        data[p + 3] = 255 // 不透明
      }
    }

    // 把整张低分辨率水面贴到模拟画布上
    simCtx.putImageData(imageData, 0, 0)
  }

  /**
   * 点击水面：写入一个强冲量，并生成一次较大的水花
   * 坐标是屏幕 CSS 像素，需要按比例换算到模拟坐标
   */
  splashAt = (x, y) => {
    if (width <= 0 || height <= 0) return
    // 260 远大于雨滴的 90~180，所以点击会激起明显的大涟漪
    addImpulse((x / width) * simW, (y / height) * simH, 260)
    spawnSplash(x, y, 1)
  }

  /**
   * 尺寸适配：
   * - 按 DPR 设置位图尺寸，保证高分屏清晰；
   * - setTransform 让后续绘制继续使用 CSS 像素坐标；
   * - 按约 1/3 分辨率重建水面模拟缓冲；
   * - 首次创建雨滴，或尺寸变化后修正已有雨滴。
   */
  const applySize = () => {
    const dpr = window.devicePixelRatio || 1
    const rect = el.getBoundingClientRect()
    // 元素可能暂时不可见（宽高为 0），此时跳过，避免除零和空缓冲
    if (rect.width === 0 || rect.height === 0) return

    el.width = Math.round(rect.width * dpr)
    el.height = Math.round(rect.height * dpr)
    // 之后所有绘制坐标都按 CSS 像素理解，由变换矩阵自动乘 DPR
    context.setTransform(dpr, 0, 0, dpr, 0, 0)
    // 放大低分辨率水面时使用平滑插值，边缘更柔和
    context.imageSmoothingEnabled = true

    width = rect.width
    height = rect.height

    // 模拟分辨率：屏幕宽度 / 360，至少 2 倍压缩。
    // 压缩越多性能越好、水面越柔；压缩越少细节越多、越吃 CPU
    const simScale = Math.max(2, Math.ceil(width / 360))
    simW = Math.max(64, Math.floor(width / simScale))
    simH = Math.max(64, Math.floor(height / simScale))
    simCanvas.width = simW
    simCanvas.height = simH

    // 重建所有与分辨率相关的缓冲
    imageData = simCtx.createImageData(simW, simH)
    heightCurr = new Float32Array(simW * simH)
    heightPrev = new Float32Array(simW * simH)
    rowColor = new Float32Array(simH * 3)
    colTint = new Float32Array(simW)

    if (raindrops.length === 0) {
      // 首次初始化：随机撒入 160 颗雨滴，randomY=true 让开场就有雨
      for (let i = 0; i < raindropCount; i++) {
        raindrops.push(new Raindrop(width, height, true))
      }
    } else {
      // 尺寸变化：保留已有雨滴，只把越界位置夹回画布内，
      // 并重新分配撞击高度，避免旧坐标落在新画布之外
      for (const drop of raindrops) {
        drop.x = Math.min(drop.x, width)
        drop.impactY = height * (0.15 + Math.random() * 0.85)
      }
    }
  }

  // 固定步长累加器：把真实时间切成 1/60 秒的整数步，
  // 保证不同刷新率下波动方程的推进速度一致
  let accum = 0

  // 上一帧时间戳（高精度毫秒）
  let last = performance.now()

  const frame = (now: number) => {
    // dt 换算成秒并限制上限 0.05s：
    // 切后台/断点回来时 dt 可能很大，限制后避免水波和粒子"瞬移"
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt

    // 尺寸还没准备好时（首次挂载、容器隐藏）只维持循环，不绘制
    if (width > 0 && height > 0 && imageData && heightCurr && heightPrev) {
      // ---- 1. 雨滴更新 ----
      // 落到撞击高度的雨滴会：写入高度场冲量 + 生成皇冠水花
      for (const drop of raindrops) {
        drop.update(dt, width, height, (x, y, power) => {
          // 按概率过滤，避免每个落点都激起涟漪导致水面过密
          if (Math.random() > splashChance) return

          // 屏幕坐标 → 模拟坐标；强度随雨滴速度变化
          addImpulse(
            (x / width) * simW,
            (y / height) * simH,
            90 + 90 * power,
          )
          spawnSplash(x, y, power)
        })
      }

      // ---- 2. 水珠与水雾更新 ----
      for (const drop of splashDropPool) {
        drop.update(dt)
        // 水珠落回水面：35% 概率激起一圈很小的二次涟漪。
        // 这一步放在模拟之前，冲量能在本帧就参与波动方程
        if (drop.landed) {
          drop.landed = false
          if (Math.random() < 0.35) {
            addImpulse(
              (drop.x / width) * simW,
              (drop.y / height) * simH,
              12,
            )
          }
        }
      }
      for (const mist of mistPool) mist.update(dt)

      // ---- 3. 推进水波 ----
      // 累加真实时间，每满 1/60 秒执行一次迭代；
      // 最多补 3 步，防止卡顿后一次性补太多步导致雪崩
      accum = Math.min(accum + dt, 0.1)
      let steps = 0
      while (accum >= 1 / 60 && steps < 3) {
        simulate()
        accum -= 1 / 60
        steps++
      }

      // ---- 4. 渲染水面 ----
      // 先在小画布上逐像素生成，再平滑放大到整屏
      renderWater()
      context.drawImage(simCanvas, 0, 0, width, height)

      // ---- 5. 雨丝 ----
      // 所有雨滴共用一条路径，只 stroke 一次，比逐条绘制省调用
      context.beginPath()
      for (const drop of raindrops) drop.addToPath(context)
      context.strokeStyle = 'rgba(165, 195, 235, 0.34)'
      context.lineWidth = 1
      context.lineCap = 'round'
      context.stroke()

      // ---- 6. 水花与水雾 ----
      // 加法混合让水珠叠在水面上发亮；
      // 绘制完必须恢复 source-over，否则下一帧整块画布会越来越亮
      context.globalCompositeOperation = 'lighter'
      for (const drop of splashDropPool) drop.draw(context)
      for (const mist of mistPool) mist.draw(context)
      context.globalCompositeOperation = 'source-over'
    }

    // 预约下一帧
    raf = requestAnimationFrame(frame)
  }

  // 启动动画循环
  raf = requestAnimationFrame(frame)

  // 监听尺寸变化：ResizeObserver 首次 observe 会立即回调一次，
  // 因此初始的尺寸设置也由它完成
  resizeObserver = new ResizeObserver(applySize)
  resizeObserver.observe(el)
})

onBeforeUnmount(() => {
  // 卸载时必须停止循环，否则回调会一直持有组件引用造成泄漏
  cancelAnimationFrame(raf)
  // 断开尺寸监听
  resizeObserver?.disconnect()
  // 释放外部可调用的函数引用
  splashAt = null
})
</script>

<template>
  <div class="rain-container">
    <!--
      canvas 占满容器；pointerdown 用于点击水面生成涟漪。
      注意：canvas 的 width/height 属性（位图尺寸）由 JS 按 DPR 设置，
      这里只负责 CSS 显示尺寸
    -->
    <canvas ref="canvas" class="rain-canvas" @pointerdown="onPointerDown" />
  </div>
</template>

<style scoped>
/* 容器：铺满父级，深色底作为画面的"空气"背景 */
.rain-container {
  box-sizing: border-box;
  height: 100%;
  background: #050a14;
  overflow: hidden;
}

/*
  画布：display:block 消除行内元素底部空隙；
  touch-action:none 阻止移动端下拉/缩放手势，保证 pointerdown 正常触发；
  cursor: crosshair 提示这里可以点击
*/
.rain-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: crosshair;
  touch-action: none;
}
</style>
