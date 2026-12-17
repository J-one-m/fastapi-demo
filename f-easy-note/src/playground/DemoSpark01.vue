<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// 粒子数量：兼顾流畅度与画面密度
const particleNum = 700
// 调色板：粒子重生时随机取一种，绘制时按颜色分桶批量 stroke
const palette = ['#7dd3fc', '#a78bfa', '#f472b6', '#fbbf24', '#34d399', '#f87171']
// 拖尾衰减系数：越大拖尾越短（时间常数约 1/2.2 ≈ 0.45s）
const trailDecay = 2.2

// 流场：多层正弦/余弦叠加出平滑的“伪噪声”方向场
// 想更自然可换成 Perlin / Simplex 噪声，只要保持“输入坐标和时间、输出角度”的接口
function fieldAngle(x: number, y: number, time: number): number {
  const value =
    Math.sin(x * 0.0024 + time * 0.35) +
    Math.cos(y * 0.0028 - time * 0.24) +
    Math.sin((x + y) * 0.0016 + time * 0.18) +
    Math.cos((x - y) * 0.0021 - time * 0.3)
  return value * Math.PI * 0.75
}

// 流场粒子：只记录位置和上一帧位置，运动方向完全由流场决定
class FlowParticle {
  x = 0
  y = 0
  prevX = 0
  prevY = 0
  speed = 0
  colorIndex = 0
  age = 0
  life = 0

  constructor(width: number, height: number) {
    this.respawn(width, height)
  }

  respawn(width: number, height: number) {
    this.x = Math.random() * width
    this.y = Math.random() * height
    // 重生时让上一帧位置对齐，否则会从旧位置拉出一条横穿画布的长线
    this.prevX = this.x
    this.prevY = this.y
    this.speed = 30 + Math.random() * 70
    this.colorIndex = Math.floor(Math.random() * palette.length)
    this.age = 0
    this.life = 3 + Math.random() * 5
  }

  update(dt: number, width: number, height: number, time: number) {
    this.prevX = this.x
    this.prevY = this.y

    // 采样当前位置的流场方向，按速度前进（乘以 dt 保证帧率无关）
    const angle = fieldAngle(this.x, this.y, time)
    this.x += Math.cos(angle) * this.speed * dt
    this.y += Math.sin(angle) * this.speed * dt
    this.age += dt

    const outOfBounds =
      this.x < 0 || this.x > width || this.y < 0 || this.y > height
    if (outOfBounds || this.age > this.life) {
      this.respawn(width, height)
    }
  }
}

const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0
let resizeObserver: ResizeObserver | null = null

onMounted(() => {
  const el = canvas.value
  if (!el) return
  const context = el.getContext('2d')
  if (!context) return

  let width = 0
  let height = 0
  let time = 0
  const particles: FlowParticle[] = []
  // 每 4 个数表示一条线段：x1, y1, x2, y2；数组复用，避免每帧重新分配
  const bucketSegments: number[][] = palette.map(() => [])

  const applySize = () => {
    const dpr = window.devicePixelRatio || 1
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    // 位图尺寸 = CSS 尺寸 × DPR，再把绘制坐标换回 CSS 像素
    el.width = Math.round(rect.width * dpr)
    el.height = Math.round(rect.height * dpr)
    context.setTransform(dpr, 0, 0, dpr, 0, 0)

    width = rect.width
    height = rect.height

    if (particles.length === 0) {
      for (let i = 0; i < particleNum; i++) {
        particles.push(new FlowParticle(width, height))
      }
    } else {
      // 尺寸变化后把粒子夹回新范围，避免跑到画布外
      for (const p of particles) {
        p.x = Math.min(p.x, width)
        p.y = Math.min(p.y, height)
        p.prevX = p.x
        p.prevY = p.y
      }
    }
  }

  let last = performance.now()
  const frame = (now: number) => {
    const dt = Math.min((now - last) / 1000, 0.05)
    last = now
    time += dt

    if (width > 0 && height > 0) {
      // 拖尾：不清屏，用半透明背景色覆盖，旧轨迹按指数衰减
      const fade = 1 - Math.exp(-trailDecay * dt)
      context.fillStyle = `rgba(5, 8, 16, ${fade.toFixed(3)})`
      context.fillRect(0, 0, width, height)

      for (const segments of bucketSegments) segments.length = 0

      for (const p of particles) {
        p.update(dt, width, height, time)
        bucketSegments[p.colorIndex]!.push(p.prevX, p.prevY, p.x, p.y)
      }

      context.lineWidth = 1
      context.lineCap = 'round'
      context.globalAlpha = 0.55
      for (let i = 0; i < palette.length; i++) {
        const segments = bucketSegments[i]!
        if (segments.length === 0) continue

        context.beginPath()
        for (let s = 0; s < segments.length; s += 4) {
          context.moveTo(segments[s]!, segments[s + 1]!)
          context.lineTo(segments[s + 2]!, segments[s + 3]!)
        }
        context.strokeStyle = palette[i]!
        context.stroke()
      }
      context.globalAlpha = 1
    }

    raf = requestAnimationFrame(frame)
  }

  raf = requestAnimationFrame(frame)

  resizeObserver = new ResizeObserver(applySize)
  resizeObserver.observe(el)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  resizeObserver?.disconnect()
})
</script>

<template>
  <div class="flow-container">
    <canvas ref="canvas" class="flow-canvas" />
  </div>
</template>

<style scoped>
.flow-container {
  box-sizing: border-box;
  height: 100%;
  background: #050810;
  overflow: hidden;
}

.flow-canvas {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
