<script setup lang="ts">
import { ElMessage } from 'element-plus';
import { onMounted, ref } from 'vue';








// 定义粒子类
class Particle{
    // 在ts中需要先声明属性，再赋值
    // 粒子坐标
    x: number;
    y: number;
    // 粒子颜色
    color: string;
    // 粒子半径
    radius: number;


    constructor(x: number, y: number, color: string, radius: number){
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = radius;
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
// 设置上下文
const ctx = canvas.value?.getContext('2d');






onMounted(()=>{
    // 初始化粒子数组
    const particles: Particle[] = [];
    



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