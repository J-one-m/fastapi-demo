<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { onMounted, ref } from 'vue';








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

    // 类方法：更新粒子位置，每一帧更新位置（每一帧调用一次），越界后从另一侧出现（需传入两个参数：画布的宽高）
    update(width: number, height: number){
        this.x += this.vx;
        this.y += this.vy;
        // 处理边界问题
        if(this.x > width || this.x < 0){

        }
    }


    // 类方法，绘制粒子（此处采用传入上下文的方式）
    draw(ctx: CanvasRenderingContext2D | null){
        if(!ctx) return ElMessage.error('上下文不存在');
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

const particleNum = 100;//定义粒子数量

// 获取画布元素的引用
const canvas = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null;












onMounted(()=>{
    if(!canvas.value) return ElMessage.error('画布元素不存在');
    // 设置上下文
    ctx = canvas.value?.getContext('2d') ?? null;
    if(!ctx) return ElMessage.error('上下文不存在');
    // 设置像素
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.value?.getBoundingClientRect();
    // 位图尺寸 = CSS 尺寸 × DPR（设备像素比）
    canvas.value.width = Math.round(rect.width * dpr);
    canvas.value.height = Math.round(rect.height * dpr);
    



    console.log("canvas2d上下文对象：", ctx, "canvas元素：", canvas.value);

    // 初始化粒子数组
    const particles: Particle[] = [];
    for(let i = 0; i < particleNum; i++){
        // 初始化粒子时，随机赋予粒子坐标
        const x = Math.random() * canvas.value.width;
        const y = Math.random() * canvas.value.height;
        // 颜色暂时用不上，故不设置，设置半径即可
        // 初始化粒子并将其添加到数组中
        particles.push(new Particle(x, y, 5, 5,'#fff', 5));
        // 绘制粒子
        particles[i]?.draw(ctx);
    }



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