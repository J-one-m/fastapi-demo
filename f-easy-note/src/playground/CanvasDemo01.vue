<script setup lang="ts">
// 自写粒子动画
import { ElMessage } from 'element-plus';
import { onMounted, ref } from 'vue';



// 定义粒子类
class Particle{
    radius: number;
    color: string;
    x: number;
    y: number;
    vx: number;
    vy: number;

    constructor(radius: number, color: string, x:number, y: number, vx: number, vy: number){
        this.radius = radius;
        this.color = color;
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
    }

    // 粒子绘制
    draw(ctx: CanvasRenderingContext2D){
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2, true);
        ctx.fillStyle = this.color;
        ctx.fill();
    }

    // 粒子更新
    update(width: number, height: number){
        // 更新粒子位置
        this.x += this.vx;
        this.y += this.vy;
        if(this.x < this.radius || this.x > width - this.radius){
            this.vx = -this.vx;
            // 将粒子限制在canvas内
            this.x = Math.min(Math.max(this.x, this.radius), width - this.radius);
        }
        if(this.y < this.radius || this.y > height - this.radius){
            this.vy = -this.vy;
            this.y = Math.min(Math.max(this.y, this.radius), height - this.radius);
        }
    }

}


const canvas = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null;
const particles = ref<Particle[]>([]);//定义粒子数组，用于存储所有粒子实例
const particleNum = 200;//定义粒子数量
const dpr = window.devicePixelRatio || 1;//定义设备像素比



// ----- 函数方法 -----

// ----- 连线函数 -----
function drawLinks(){

}



onMounted(()=>{
    // 检查canvas元素是否存在
    if(!canvas.value){
        ElMessage.error('canvas元素不存在');
        return;
    }
    // 挂载后设置上下文
    ctx = canvas.value.getContext('2d');
    if(!ctx){
        ElMessage.error('获取上下文失败！');
        return;
    }
    // 将获取到的上下文设置为常量，便于后续引用
    const context = ctx;
    

    // 设置画布尺寸
    const rect = canvas.value?.getBoundingClientRect();//获取canvas的显示尺寸
    if(!rect){
        ElMessage.error('获取canvas尺寸失败');
        return;
    }
    // 设置画布尺寸



    
    
    //粒子实例化
    for(let i = 0; i < particleNum; i++){
        // const x = Math.random() * 
    }

})



</script>

<template>

<div class="canvas-container">
    <canvas ref="canvas" class="stage"></canvas>
</div>

</template>

<style scoped>
.canvas-container{
    position: relative;
    width: 100%;
    height: 100%;

}

.stage{
    height: 100%;
    width: 100%;
    background-color: #000;

}
</style>