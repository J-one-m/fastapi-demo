<script setup lang="ts">
import { createLoop } from '@/game/core/loop';
import { loadPlayerSprites } from '@/game/content/player';
import { createPlayer } from '@/game/player';
import { createInputObj } from '@/game/core/input';
import { onMounted, onUnmounted, ref } from 'vue';



// 获取canvas元素的引用
const canvas = ref<HTMLCanvasElement | null>(null)

// 保存循环实例，卸载时用它 stop()
let loop: ReturnType<typeof createLoop> | null = null;
// 保存输入实例，卸载时用其中的destory方法
let input: ReturnType<typeof createInputObj> | null = null;



// onMounted：组件挂载到页面后才执行，此时 canvas 元素才存在
onMounted(async ()=>{
    const el = canvas.value   //取到真实的 canvas DOM
    const ctx = el?.getContext('2d')//2D绘图上下文，所有绘制都靠它
    if(!el || !ctx) return          //元素或上下文不存在就直接放弃

    await loadPlayerSprites() // 等图加载完再起循环，避免首帧空白

    // 左右边界按脚底锚点算：半宽 + 半宽
    const player = createPlayer({
        x: el.width / 2,
        y: el.height - 40, // 临时地面线，后续换成平台顶面
        minX: 64,          // FRAME_W / 2
        maxX: el.width - 64,
    })

    // 创建输入实例（内部注册了window全局事件监听）
    const kb = createInputObj()
    console.log('kb值为：',kb)
    input = kb

    loop = createLoop({
        update(dt) {
            // 把原始输入组装成 Intent，动作判断交给 content/actions.ts
            player.update(dt, {
                axis: kb.axis(),
                running: kb.running(),
                jumpPressed: kb.jump(),
                attackPressed: false, // 预留：接入攻击键后再传真实值
                hurtTriggered: false, // 预留：由战斗系统写入
            })
        },
        render() {
            ctx.imageSmoothingEnabled = false // 像素风：禁止插值
            ctx.clearRect(0, 0, el.width, el.height) // 先擦干净
            player.render(ctx)
        },
    })

    loop?.start()//启动循环
})

// 页面卸载时，也应停止循环，负责会引起内存泄露
onUnmounted(()=>{
    loop?.stop()//停止循环
    loop = null
    input?.destroy()
    input = null
});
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
  image-rendering: pixelated;/* 硬化像素化，避免模糊（?） */
  
}
</style>