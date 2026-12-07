// 用于封装drawSprite方法
// 渲染工具：图片预加载 + 按帧裁剪绘制
// 这里只关心"怎么画"，不关心角色在哪、是什么状态
import { FRAME_W, FRAME_H, type ActionName, SHEETS } from '@/game/content/sprites'

// 动作名 -> 已加载的图片元素；模块级缓存，整个应用只加载一次
const images = new Map<ActionName, HTMLImageElement>()

/**
 * 预加载所有雪碧图
 * 必须等它完成再启动主循环，否则前几帧会画空白
 */
export async function loadSprites(): Promise<void>{
    const tasks = (Object.keys(SHEETS) as ActionName[]).map((name)=> {
        const img = new Image()
        img.src = SHEETS[name].url  //vite已将导入的图片转成可访问的URL
        images.set(name, img)//?

        return img.decode()         // decode 完成才真正可用于 drawImage
    })

    await Promise.all(tasks)
}

// 按动作取已加载的图片
export function getImage(action: ActionName): HTMLImageElement | undefined{
    return images.get(action)
}

/**
 * 把某一帧画到画布上
 * @param footX/footY 脚底的世界坐标（不是图片左上角）
 * @param facing 1 朝右，-1 朝左（水平镜像）
 */
export function drawFrame(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    action: ActionName,
    frame: number,
    footX: number,
    footY: number,
    scale: number,
    facing: 1 | -1,
):void{
    // 取模防止帧号越界（各种动作帧数可能不同）
    const index = frame % SHEETS[action].frames
    const dw = FRAME_W * scale
    const dh = FRAME_H * scale

    ctx.save()
    ctx.translate(footX, footY) //原点移到到脚底
    if(facing === -1) ctx.scale(-1, 1) // 朝左：水平翻转，坐标不受影响

    // 九参数：源矩形(裁剪某一帧) + 目标矩形(画在哪、多大)
    ctx.drawImage(
        img,
        index * FRAME_W, 0, FRAME_W, FRAME_H, // 源：第 index 帧
        -dw / 2, -dh,                          // 目标：中心底边对齐脚底
        dw, dh,
    )

    ctx.restore()
}













