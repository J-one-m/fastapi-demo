// ============================================================
// 通用帧动画推进器
// 只负责把「时间」换算成「帧号」：
//   - 不知道这张图有几帧（由绘制层取模）
//   - 不知道有哪些动作（由调用方传入自己的 fps 表）
// 玩家和每个敌人各持有一个实例，帧推进逻辑只写这一份。
// ============================================================

export interface Animator<A extends string> {
    /**
     * 切换到 next 动作并推进 dt 秒，返回当前帧号（未取模，可无限累加）
     * 动作发生变化时会自动重置累加器与帧号，避免停在中途某一帧
     */
    play(next: A, dt: number): number
}

export function createAnimator<A extends string>(fps: Record<A, number>): Animator<A> {
    let action: A | null = null
    let frame = 0
    let acc = 0 // 帧累加器（秒），用来把「时间」换算成「第几帧」

    return {
        play(next: A, dt: number): number {
            if (next !== action) {
                action = next
                acc = 0
                frame = 0
            }

            // 例：walk 9 FPS，acc 到 1/9 秒时 frame 前进一格
            acc += dt
            frame = Math.floor(acc * fps[next])
            return frame
        },
    }
}
