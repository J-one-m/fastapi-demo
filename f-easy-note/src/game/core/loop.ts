// ============================================================
// 主循环（game loop）
// 游戏和普通网页最大的区别：它需要「每帧」持续更新画面。
// 浏览器提供 requestAnimationFrame（rAF），它会在下次重绘前
// 调用你传入的回调，通常约 60 次/秒（高刷屏可能 120/144 次）。
// ============================================================

// 外部（角色、场景等）需要提供的两个行为
export interface LoopCallbacks {
    // 每帧调用：推进游戏状态。dt = 距离上一帧过去了多少【秒】
    update(dt: number): void
    // 每帧调用：将当前状态画到画布上
    render(): void
}

// dt 上限 50ms（0.05 秒）
// 原因：切到别的标签页时 rAF 会暂停，last 停在离开的那一刻；
// 回来后第一帧的 now 是「当前时间」，now - last 可能是几分钟。
// 不封顶的话角色会瞬间移动一大段距离（俗称「瞬移」）。
// 封顶相当于：最长只承认「过了 50ms」，剩下的时间当作不存在。
const MAX_DT = 0.05

export function createLoop(callbacks: LoopCallbacks) {
    let rafId = 0        // rAF 返回的 id，用来之后取消预约的下一帧
    let last = 0         // 上一帧的时间戳（毫秒）；0 表示还没有上一帧
    let running = false  // 运行标记：防止重复 start 导致同时跑多个循环

    // 每一帧执行的函数
    // 注意：不要手动调用 frame()，它只由 rAF 调度；now 也由 rAF 自动传入
    function frame(now: number) {
        if (!running) return // 已经 stop 了，就不再继续

        // now 是 rAF 自动传入的高精度时间戳（毫秒，相对于页面加载）
        // 第一帧 last 还是 0，没有「上一帧」，所以 dt 记为 0
        // 其余情况：(now - last) 毫秒 / 1000 得到秒，再和 MAX_DT 取较小值
        const dt = last === 0 ? 0 : Math.min((now - last) / 1000, MAX_DT)
        last = now

        callbacks.update(dt) // 1. 更新状态（角色、场景等）
        callbacks.render()   // 2. 绘制画面

        // 预约下一帧，从而形成循环；返回值要保存，stop 时才能取消
        rafId = requestAnimationFrame(frame)
    }

    // 启动
    function start() {
        if (running) return // 若已启动，则不再执行，避免出现两个并行的循环

        running = true
        last = 0 // 重置时间基准，避免第一帧 dt 异常（尤其 stop 后隔很久再 start）
        rafId = requestAnimationFrame(frame) // 启动循环
    }

    // 停止 / 暂停
    function stop() {
        running = false             // 当前帧结束后不再预约下一帧
        cancelAnimationFrame(rafId) // 取消已经预约但还没执行的那一帧
    }

    // 仅暴露 start / stop，外部不需要知道内部细节（rafId、last、running 都是私有的）
    return { start, stop }
}
