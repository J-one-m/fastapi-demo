<script setup lang="ts">
import { ref } from 'vue';






// 定义粒子类
class Particle{
    // 粒子坐标
    x: number;
    y: number;
    // 粒子颜色
    color: string;
    // 粒子半径
    radius: number;


    constructor(ctx: CanvasRenderingContext2D, x: number, y: number, color: string, radius: number){
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = radius;
    }

    // 类方法，绘制粒子
    draw(){
        ctx?.beginPath()
    }
}




// 获取画布元素的引用
const canvas = ref<HTMLCanvasElement | null>(null)
// 设置上下文
const ctx = canvas.value?.getContext('2d');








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