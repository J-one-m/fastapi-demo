// ============================================================
// 玩家动作系统：规则表 + 动作元数据
// 规则回答「这一帧想做什么」，元数据回答「这个动作有什么限制」。
// 新增动作时只需在 RULES 加一行、在 ACTION_META 加一条，
// player.ts 的动作判断不需要改分支。
// ============================================================

import type { PlayerAction } from './player'

// 这一帧的意图：由输入层 + 游戏事件汇合而成
export interface Intent {
    axis: number              // -1 左 / 0 不动 / 1 右
    running: boolean          // 是否按住 Shift
    jumpPressed: boolean      // 边沿触发：这一帧刚按下跳跃键
    attackPressed: boolean    // 边沿触发（预留：攻击）
    hurtTriggered: boolean    // 来自战斗系统，不是键盘（预留）
}

// 每个动作的行为约束
export interface ActionMeta {
    loop: boolean              // true 循环（idle/walk/run）；false 播完即止（jump）
    priority: number           // 越大越优先，用于判断能否抢占当前动作
    canBeInterrupted: boolean  // 播放中能否被更高优先级动作打断
    canMove: boolean           // 播放中能否水平移动
}

// Record<PlayerAction, ...> 保证「新增动作必须补元数据」，漏了会类型报错
export const ACTION_META: Record<PlayerAction, ActionMeta> = {
    idle: { loop: true, priority: 0, canBeInterrupted: true, canMove: true },
    walk: { loop: true, priority: 1, canBeInterrupted: true, canMove: true },
    run: { loop: true, priority: 2, canBeInterrupted: true, canMove: true },
    jump: { loop: false, priority: 3, canBeInterrupted: true, canMove: true },
    // 有对应雪碧图后再启用：
    // attack: { loop: false, priority: 4, canBeInterrupted: true, canMove: false },
    // hurt: { loop: false, priority: 5, canBeInterrupted: false, canMove: false },
}

interface Rule {
    action: PlayerAction
    when: (intent: Intent) => boolean
}

// 只写「条件 → 想做什么」，不写「能不能做」
const RULES: Rule[] = [
    // 有对应雪碧图与输入后再启用：
    // { action: 'hurt', when: (i) => i.hurtTriggered },
    // { action: 'attack', when: (i) => i.attackPressed },
    { action: 'jump', when: (i) => i.jumpPressed },
    { action: 'run', when: (i) => i.axis !== 0 && i.running },
    { action: 'walk', when: (i) => i.axis !== 0 },
    { action: 'idle', when: () => true }, // 兜底：永远成立
]

// 按 priority 排序，避免「数组顺序」和「priority 数值」两套优先级不一致
const ORDERED = [...RULES].sort(
    (a, b) => ACTION_META[b.action].priority - ACTION_META[a.action].priority,
)

/** 纯函数：这一帧「想」做什么动作（顺序即优先级，第一个命中的生效） */
export function desiredAction(intent: Intent): PlayerAction {
    return ORDERED.find((rule) => rule.when(intent))!.action
}

/**
 * 结合「当前动作是否播完、能否被打断」，决定这一帧真正切换到什么动作
 * @param current 当前动作
 * @param intent 这一帧的输入意图
 * @param finished 一次性动作是否已播完（循环动作传 false）
 */
export function nextAction(
    current: PlayerAction,
    intent: Intent,
    finished: boolean,
): PlayerAction {
    const desired = desiredAction(intent)
    const currentMeta = ACTION_META[current]

    // 一次性动作没播完：默认保持，只有更高优先级且允许打断时才切换
    if (!currentMeta.loop && !finished) {
        const canInterrupt =
            currentMeta.canBeInterrupted &&
            ACTION_META[desired].priority > currentMeta.priority
        return canInterrupt ? desired : current
    }

    // 循环动作，或一次性动作已播完：直接采用目标动作
    return desired
}
