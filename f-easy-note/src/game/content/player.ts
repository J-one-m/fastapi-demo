// ============================================================
// 玩家角色配置：动作 -> 雪碧图 + 播放帧率
// 只描述「玩家有哪些动作、每张图长什么样」，
// 不包含状态与逻辑（状态在 player.ts，绘制在 core/render.ts）。
//
// 敌人、地图等其它对象的配置各自建文件（如 content/enemies.ts），
// 不要往这里塞。
// ============================================================
import { loadSheets, type SheetDef } from '@/game/core/render'

// Vite 的静态资源导入：打包后得到可直接用于 Image.src 的 URL 字符串
import idleSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-idle.png'
import runSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-run.png'
import walkSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-walk.png'
import jumpSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-jump.png'

// 单帧尺寸（像素）：本项目角色所有动作的每一帧都是 128 × 128
// 必须和美术切图时约定的一致，否则 drawImage 会裁错位置
const FRAME_W = 128
const FRAME_H = 128

// 动作名 -> { 图片地址, 总帧数, 单帧尺寸 }
// 帧数 = 图片总宽度 / FRAME_W，例如 1280 / 128 = 10 帧
// satisfies 只校验结构，不改变推导出的字面量类型，所以 PlayerAction 依然精确
export const PLAYER_SHEETS = {
    idle: { url: idleSheet, frames: 10, frameW: FRAME_W, frameH: FRAME_H },
    run: { url: runSheet, frames: 10, frameW: FRAME_W, frameH: FRAME_H },
    walk: { url: walkSheet, frames: 10, frameW: FRAME_W, frameH: FRAME_H },
    jump: { url: jumpSheet, frames: 6, frameW: FRAME_W, frameH: FRAME_H },
} satisfies Record<string, SheetDef>

// 从 PLAYER_SHEETS 的键名推导出动作类型：'idle' | 'run' | 'walk' | 'jump'
// 以后加动作不用手改类型，keyof 会自动跟着扩展；写错动作名 TS 会直接报错
export type PlayerAction = keyof typeof PLAYER_SHEETS

// 每个动作的播放帧率（帧/秒）
// 用 Record<PlayerAction, number> 保证「有多少动作就必须配多少帧率」，漏配会类型报错
export const PLAYER_FPS: Record<PlayerAction, number> = { idle: 7, run: 11, walk: 9, jump: 6 }

/** 预加载玩家全部动作图，必须 await 后再启动主循环 */
export function loadPlayerSprites(): Promise<void> {
    return loadSheets(PLAYER_SHEETS)
}
