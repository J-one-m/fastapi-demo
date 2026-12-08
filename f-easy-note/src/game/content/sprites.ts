// ============================================================
// 雪碧图（sprite sheet）配置
// 一张 PNG 里横向排列着某个动作的所有动画帧，
// 渲染时按「帧宽」切出一帧来画，因此必须知道三件事：
//   1. 图片从哪来（url）
//   2. 每帧多大（FRAME_W × FRAME_H）
//   3. 一共几帧（frames）
// ============================================================

// Vite 的静态资源导入：打包后这里得到的是一个可直接用于 <img src> 或 Image.src 的 URL 字符串
// 注意不是文件对象，也不是 base64（小图可能被内联，但使用方式不变）
import idleSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-idle.png'
import runSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-run.png'
import walkSheet from '@/assets/sprites/characters/male_hero_free/individual_sheets/male_hero-walk.png'

// 单帧尺寸（像素）：本项目角色所有动作的每一帧都是 128 × 128
// 这个值必须和美术切图时约定的一致，否则 drawImage 会裁错位置
export const FRAME_W = 128
export const FRAME_H = 128

// 动作名 -> { 图片地址, 总帧数 }
// 帧数 = 图片总宽度 / FRAME_W，例如 1280 / 128 = 10 帧
// 后续新增动作（跳、攻击等）只需在这里加一行
export const SHEETS = {
    idle: { url: idleSheet, frames: 10 },
    run: { url: runSheet, frames: 10 },
    walk: { url: walkSheet, frames: 10 },
} as const

// 从 SHEETS 的键名推导出动作类型：'idle' | 'run' | 'walk'
// 好处：以后加动作不用手改类型，keyof 会自动跟着扩展；
// 同时其它文件写错动作名（如 'jump'）时 TS 会直接报错
export type ActionName = keyof typeof SHEETS
