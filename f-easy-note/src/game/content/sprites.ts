
// 引入动画帧
import idleSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-idle.png'
import runSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-run.png'
import walkSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-walk.png'

// 设置动画帧宽度（角色）
export const FRAME_W = 128
export const FRAME_H = 128

// 每张雪碧图的地址和帧数（1280 / 128 = 10 帧）（每个动作对应的图和帧数，每帧128 * 128 像素）（后续如果有其它动画，可以在此处添加）
export const SHEETS = {
    idle: { url: idleSheet, frames: 10 },
    run: { url: runSheet, frames: 10 },
    walk: { url: walkSheet, frames: 10 },
} as const

export type ActionName = keyof typeof SHEETS
