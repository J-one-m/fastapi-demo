// ============================================================
// 主循环（game loop）
// 游戏和普通网页最大的区别：它需要「每帧」持续更新画面。
// 浏览器提供 requestAnimationFrame（rAF），它会在下次重绘前
// 调用你传入的回调，通常约 60 次/秒。
// ============================================================


// 外部（角色、场景等）需要提供的两个行为
export interface LoopCallbacks {
    //每帧调用：推进游戏状态。dt = 距离上一帧过去了多少【秒】 
    update(dt: number): void
    // 每帧调用：将当前状态画到画布上
    render(): void
}

// dt上限 50ms（0.05秒）
// 原因：切到别的标签页时 rAF会暂停，回来时now - last可能很大（为什么？）
// 不封顶的话角色会瞬间【移动】一大段距离。
const MAX_DT = 0.05


export function createLoop(callbacks: LoopCallbacks){
    let rafId = 0   // rAF返回的id，用来之后取消
    let last = 0    // 上一帧的时间戳（毫秒）（后续使用需进行换算） 
    let running = false   //防止重复start导致吞噬跑多个循环

    // 每一帧执行的函数
    function frame(now: number){
        if(!running) return //已经stop了，就不再继续

        // now 是 rAF 自动传入的高精度时间戳（毫秒）
        // 第一帧 last 还是 0，没有「上一帧」，所以 dt 记为 0
        // 其余情况：间隔毫秒 / 1000 得到秒，再和 MAX_DT 取较小值
        const dt = last === 0 ? 0 : Math.min((now - last) / 1000, MAX_DT)
        last = now

        callbacks.update(dt)    //1. 更新状态（角色、场景等）
        callbacks.render()      //2. 绘制画面

        // 预约下一帧，从而形成循环
        rafId = requestAnimationFrame(frame)
    }

    // 启动
    function start(){
        if(running) return      //若已启动，则不再执行

        running = true
        last = 0                //重置时间基准，避免第一帧dt异常
        rafId = requestAnimationFrame(frame)    //启动循环
    }

    // 停止 / 暂停
    function stop(){
        running = false             //当前帧结束后不再预约下一帧
        cancelAnimationFrame(rafId) //取消已预约的下一帧
    }

    // 仅暴露 start / stop，外部不需要知道内部细节
    return { start, stop }
}

