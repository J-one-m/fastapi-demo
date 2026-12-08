// ============================================================
// 渲染工具：图片预加载 + 按帧裁剪绘制
// 这里只负责「怎么画」，不关心角色在哪、处于什么状态。
// 状态由 player.ts 管，配置由 content/sprites.ts 提供。
// ============================================================
import { FRAME_W, FRAME_H, type ActionName, SHEETS } from '@/game/content/sprites'

// 动作名 -> 已加载的图片元素
// 放在模块级（函数外）作为缓存：整个应用只加载一次，
// 组件卸载再进入游戏时不会重复请求图片，直接复用。
const images = new Map<ActionName, HTMLImageElement>()

/**
 * 预加载所有雪碧图
 * 必须等它完成再启动主循环，否则前几帧会画空白
 * （img 元素创建后 src 只是开始下载，并不代表能立即绘制）
 */
export async function loadSprites(): Promise<void> {
    // Object.keys 拿到的是 string[]，这里断言成 ActionName[] 才能安全索引 SHEETS
    const tasks = (Object.keys(SHEETS) as ActionName[]).map((name) => {
        const img = new Image()
        img.src = SHEETS[name].url  // Vite 已将导入的图片转成可访问的 URL

        // 立刻放进缓存：getImage() 在加载期间也能拿到同一个 img 对象
        images.set(name, img)

        // decode() 返回 Promise，图片解码完成（真正可被 drawImage 使用）后才 resolve
        // 注意：这里返回 Promise，而不是 loading 事件，写法更现代
        return img.decode()
    })

    // 并行等待所有图片就绪；任意一张失败都会 reject，调用方需要处理
    await Promise.all(tasks)
}

// 按动作取已加载的图片
// 返回 undefined 表示该动作还没开始加载（正常流程下 loadSprites 完成后不会出现）
export function getImage(action: ActionName): HTMLImageElement | undefined {
    return images.get(action)
}

/**
 * 把某一帧画到画布上
 * @param footX/footY 脚底的世界坐标（不是图片左上角）
 * @param facing 1 朝右，-1 朝左（水平镜像）
 *
 * 为什么用「脚底坐标」而不是「左上角坐标」？
 * 角色贴地时，脚底才是稳定的参照点；用脚底定位，换动作/换帧都不会上下抖动。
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
): void {
    // 取模防止帧号越界：不同动作帧数可能不同，且 frame 会持续累加
    const index = frame % SHEETS[action].frames

    // 目标绘制尺寸 = 单帧原始尺寸 × 缩放
    const dw = FRAME_W * scale
    const dh = FRAME_H * scale

    // save/restore 成对出现：把下面这些变换限制在本次绘制内，
    // 不影响其它绘制（否则 translate/scale 会一直累积）
    ctx.save()

    // 把坐标原点移到脚底位置：后续以 (0,0) 为基准描述图片
    ctx.translate(footX, footY)

    // 朝左时对 x 轴取反，实现水平镜像。
    // 因为原点已在脚底，镜像后仍然以脚底为中心，位置不会跑偏。
    if (facing === -1) ctx.scale(-1, 1)

    // drawImage 九参数：
    //   前 5 个是「源矩形」——从原图 (index * FRAME_W, 0) 开始裁 FRAME_W × FRAME_H
    //   后 4 个是「目标矩形」——画到画布的哪个位置、多大
    //
    // 目标 x = -dw / 2：让图片水平中心对准脚底
    // 目标 y = -dh    ：让图片底边对准脚底（y 轴向下为正，所以向上偏移整张图高）
    ctx.drawImage(
        img,
        index * FRAME_W, 0, FRAME_W, FRAME_H, // 源：第 index 帧
        -dw / 2, -dh,                          // 目标：中心底边对齐脚底
        dw, dh,
    )

    // 恢复 save 之前的变换矩阵与绘图状态
    ctx.restore()
}
