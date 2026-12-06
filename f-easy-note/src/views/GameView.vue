<script setup lang="ts">
import { createLoop } from '@/game/core/loop';
import { onMounted, ref } from 'vue';



// 获取canvas元素的引用
const canvas = ref<HTMLCanvasElement | null>(null)

// 保存循环实例，卸载时用它 stop()
let loop: ReturnType<typeof createLoop> | null = null;

// onMounted：组件挂载到页面后才执行，此时 canvas 元素才存在
onMounted(()=>{
    const el = canvas.value   //取到真实的 canvas DOM
    const ctx = el?.getContext('2d')//2D绘图上下文，所有绘制都靠它
    if(!el || !ctx) return          //元素或上下文不存在就直接放弃

    let frames = 0; //累计帧数，用来验证循环是否在跑
    let lastDt = 0; //记录最近一帧的 dt，用来显示

    // 创建主循环，传入「更新」和「绘制」两个行为
    loop = createLoop({
        // 每帧调用：仅做状态更新，不涉及画面绘制
        update(dt){
            frames++    //帧数+1
            lastDt = dt //存下dt，render里显示
        },
        // 每帧调用：擦干净画面再画新页面
        render(){
            // 1.清屏
            ctx.fillStyle = '#1b1a17'
            ctx.fillRect(0,0,el.width,el.height)

            // 2.画验证信息（左上角帧数和dt）
            ctx.fillStyle = '#e5e5e5'
            ctx.font = '14px monospace'
            ctx.fillText(`frame ${frames} dt ${(lastDt * 1000).toFixed(1)}ms`, 16, 28)
        },
    })

    loop?.start()//启动循环
})
</script>


<template>
    <!-- 外层容器：占满视口，将画布居中 -->
    <div class="game">
        <!-- 画布固定逻辑分辨率 960×540；ref 让脚本能拿到它 -->
        <canvas ref="canvas" class="stage" width="960" height="540"/>
    </div>
</template>


<style scoped>
.game {
  height: 100dvh;      /* 占满动态视口高度 */
  display: grid;
  place-items: center; /* 画布水平垂直居中 */
  background: #0f1115;
  overflow: hidden;    /* 防止出现滚动条 */
}
.stage {
  display: block;
  max-width: 100%;     /* 小屏幕时按比例缩小 */
  height: auto;
  background: #1b1a17; /* 画布底色，与清屏色一致 */
}
</style>