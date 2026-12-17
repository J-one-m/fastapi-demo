<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { onBeforeUnmount, onMounted, ref } from 'vue';








// 定义粒子类
class Particle{
    // 在ts中需要先声明属性，再赋值
    // 粒子坐标
    x: number;
    y: number;
    // 粒子速度
    vx: number;
    vy: number;
    // 粒子颜色
    color: string;
    // 粒子半径
    radius: number;


    constructor(x: number, y: number, vx: number, vy:number, color: string, radius: number){
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.color = color;
        this.radius = radius;
    }

    // 类方法：更新粒子位置，每一帧更新位置（每一帧调用一次），越界反弹出现（需传入两个参数：画布的宽高）
    update(dt: number, width: number, height: number) {
        this.x += this.vx * dt
        this.y += this.vy * dt
        // 处理边界问题
        if (this.x < this.radius || this.x > width - this.radius) {
            this.vx = -this.vx
            this.x = Math.min(Math.max(this.x, this.radius), width - this.radius)
        }
        if (this.y < this.radius || this.y > height - this.radius) {
            this.vy = -this.vy
            this.y = Math.min(Math.max(this.y, this.radius), height - this.radius)
        }
    }


    // 类方法，绘制粒子（此处采用传入上下文的方式）
    draw(ctx: CanvasRenderingContext2D){
        // 圆的绘制方式
        ctx.beginPath()
        // 每个参数的含义：
        // 1. 圆心x坐标
        // 2. 圆心y坐标
        // 3. 半径
        // 4. 起始角度（弧度制）
        // 5. 结束角度（弧度制）
        // 6. 是否顺时针绘制（true为顺时针，false为逆时针）默认值为false
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2, true);
        ctx.fillStyle = this.color;//填充色
        ctx.fill();// 填充圆
    }
}

const particleNum = 150;//定义粒子数量
const particleSpeed = 60;//粒子速度（px/s），配合 dt 使用，与刷新率无关
const linkBuckets = 8;//连线透明度分档数：分档后每档只 stroke 一次，避免逐条绘制
const maxLinkAlpha = 1;//连线最近时的最大透明度，远处按距离衰减到 0

// 获取画布元素的引用
const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0;// 定义requestAnimationFrame的返回值，用于取消动画
let resizeObserver: ResizeObserver | null = null;// 尺寸监听器，卸载时断开


// 分档缓存：每帧按透明度档位收集线段，最后每档统一 stroke 一次
// 每 4 个数表示一条线段：x1, y1, x2, y2；数组复用，避免每帧重新分配
const bucketSegments: number[][] = Array.from(
    { length: linkBuckets },
    () => [],
);

// 定义连线函数，距离小于maxDist的粒子之间连线（星座效果）
function drawLinks(
    ctx: CanvasRenderingContext2D,
    particles: Particle[],
    maxDist: number = 250,
){
    
    // 清空上一帧的分档缓存
    for (const segments of bucketSegments) segments.length = 0;

    // 遍历粒子数组（如果后续粒子数量上来了，可以采用格子划分的方式来优化，通过判断临近格子间的粒子来判断）
    for(let i = 0; i < particles.length; i++){
        const a = particles[i]!;
        for(let j = i + 1; j < particles.length; j++){
            const b = particles[j]!;
            // 计算两个粒子间的距离
            const dist = Math.hypot(a.x - b.x, a.y - b.y)
            if(dist >= maxDist) continue;

            // t 从 0（远）到 1（近）；smoothstep 两端变化率为 0，避免在阈值处闪断
            const t = 1 - dist / maxDist;
            const weight = t * t * (3 - 2 * t);
            // 按权重分档，相同档位的线段最后合并成一次 stroke
            const bucket = Math.min(linkBuckets - 1, Math.floor(weight * linkBuckets));
            bucketSegments[bucket]!.push(a.x, a.y, b.x, b.y);
        }
    }

    ctx.lineCap = 'round';
    for (let k = 0; k < linkBuckets; k++) {
        const segments = bucketSegments[k]!;
        if (segments.length === 0) continue;

        // 用档位中心代表该档权重：越近的档越亮、线越粗，最远的档接近透明
        const ratio = (k + 0.5) / linkBuckets;
        ctx.beginPath();
        for (let s = 0; s < segments.length; s += 4) {
            ctx.moveTo(segments[s]!, segments[s + 1]!);
            ctx.lineTo(segments[s + 2]!, segments[s + 3]!);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${(maxLinkAlpha * ratio).toFixed(3)})`;
        ctx.lineWidth = 0.5 + 0.7 * ratio;
        ctx.stroke();
    }
}



onMounted(()=>{
    const el = canvas.value;
    if(!el) return ElMessage.error('画布元素不存在');
    // 设置上下文
    const context = el.getContext('2d');
    if(!context) return ElMessage.error('上下文不存在');

    // 业务坐标统一使用CSS尺寸，由 applySize 维护（会随容器尺寸变化更新）
    let width = 0;
    let height = 0;

    // 粒子数组：窗口缩放时保留，只把越界粒子夹回新边界内
    const particles: Particle[] = [];

    /**
     * 尺寸适配：按 DPR 设置位图尺寸，并同步业务坐标范围。
     * 首次调用时初始化粒子；后续 resize 时只修正越界粒子，
     * 避免窗口缩放后粒子全部落在新边界之外。
     */
    const applySize = () => {
        // 设置像素
        const dpr = window.devicePixelRatio || 1;
        const rect = el.getBoundingClientRect();//获取canvas的显示尺寸
        // 容器暂时不可见（宽高为 0）时跳过，避免除零和无意义重绘
        if (rect.width === 0 || rect.height === 0) return;

        // 位图尺寸 = CSS 尺寸 × DPR（设备像素比）
        el.width = Math.round(rect.width * dpr);
        el.height = Math.round(rect.height * dpr);
        // 改位图尺寸会重置上下文状态，必须在设置尺寸之后重新应用变换
        context.setTransform(dpr, 0, 0, dpr, 0, 0);//让绘制坐标回到CSS像素

        width = rect.width;
        height = rect.height;

        if (particles.length === 0) {
            // 首次初始化粒子
            for(let i = 0; i < particleNum; i++){
                // 初始化粒子时，随机赋予粒子坐标
                const x = Math.random() * width;
                const y = Math.random() * height;
                // 颜色暂时用不上，故不设置，设置半径即可
                // 初始化粒子并将其添加到数组中，此时也需要赋予速度随机值
                // 速度单位是 px/s，乘以 dt 后位移与刷新率无关（公式：位移 = 速度(px/s) × dt(s)）
                const vx = (Math.random() - 0.5) * particleSpeed * 2
                const vy = (Math.random() - 0.5) * particleSpeed * 2
                particles.push(new Particle(x, y, vx, vy, '#fff', 3))
            }
        } else {
            // 尺寸变化：把可能越界的粒子夹回新的有效范围内
            for (const p of particles) {
                p.x = Math.min(Math.max(p.x, p.radius), width - p.radius);
                p.y = Math.min(Math.max(p.y, p.radius), height - p.radius);
            }
        }
    };

    // 先执行一次，保证首帧就有正确的尺寸和粒子
    applySize();

    let last = performance.now();
    // 点动起来，每帧：清屏 -> 更新 -> 连线 -> 绘制 -> 预约下一帧
    const frame = (now: number)=>{
        // 换算成秒；上限 0.05s，防止切后台回来后 dt 过大
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;

        // 尺寸尚未就绪（容器隐藏）时只维持循环，不绘制
        if (width > 0 && height > 0) {
            // 清屏：每帧完全清除上一帧，不做拖尾
            context.clearRect(0, 0, width, height);
            // 更新粒子位置
            particles.forEach(p => {
                // 更新
                p.update(dt, width, height);
            })
            drawLinks(context, particles);
            // 绘制粒子
            particles.forEach(p => {
                // 绘制
                p.draw(context);
            })
        }
        // 使用requestAnimationFrame来预约下一帧动画
        raf = requestAnimationFrame(frame);
    }
    // 调用第一帧动画
    raf = requestAnimationFrame(frame);

    // 监听尺寸变化：ResizeObserver 首次 observe 会立即回调一次，
    // 之后再变化时重新设置位图尺寸与 DPR 变换，并修正粒子位置
    resizeObserver = new ResizeObserver(applySize);
    resizeObserver.observe(el);
    
});

onBeforeUnmount(()=>{
    // 组件卸载时必须停掉循环，否则会导致内存泄露
    cancelAnimationFrame(raf);
    // 断开尺寸监听
    resizeObserver?.disconnect();
});

</script>

<template>

    <div class="canvas-container">
        <canvas ref="canvas" class="stage"/>
    </div>

</template>

<style scoped>
.canvas-container {
    box-sizing: border-box;
    height: 100%;      /* 占满动态视口高度 */
    display: grid;
    place-items: center; /* 画布水平垂直居中 */
    background: #8aacee;
    overflow: hidden;    /* 防止出现滚动条 */
}
.stage {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    background: black; /* 画布底色，与清屏色一致 */
}

</style>