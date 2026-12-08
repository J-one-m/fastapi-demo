// ============================================================
// 渲染工具：雪碧图加载 + 按帧裁剪绘制
// 只负责「怎么画」，不关心角色在哪、处于什么状态。
// 玩家、敌人、特效等任何帧动画都复用这里的 SheetDef 与 drawSheetFrame，
// 因此本文件不再认识任何具体动作名（idle / walk / ...）。
// ============================================================

/** 一张横向排列的动画雪碧图描述 */
export interface SheetDef {
    url: string    // 图片地址（Vite 导入得到的是可直接用的 URL 字符串）
    frames: number // 横向总帧数（= 图片总宽度 / frameW）
    frameW: number // 每帧宽度（像素）
    frameH: number // 每帧高度（像素）
}

// url -> 已创建的图片元素
// 放在模块级（函数外）作为缓存：同一张图被多个对象复用时只下载一次，
// 组件卸载再进入游戏时也不会重复请求。
const images = new Map<string, HTMLImageElement>()

// url -> 正在进行的加载任务
// 重复调用 loadSheet 时复用同一个 Promise，避免并发 decode 同一张图
const loading = new Map<string, Promise<void>>()

/**
 * 预加载一张雪碧图
 * 必须等它 resolve 再启动主循环，否则前几帧会画空白
 * （img.src 只是开始下载，并不代表能立即被 drawImage 使用）
 */
export function loadSheet(sheet: SheetDef): Promise<void> {
    const cached = loading.get(sheet.url)
    if (cached) return cached

    const img = new Image()
    img.src = sheet.url
    images.set(sheet.url, img)

    // decode() 返回 Promise，图片解码完成（真正可绘制）后才 resolve
    const task = img.decode()
    loading.set(sheet.url, task)
    return task
}

/**
 * 批量预加载
 * @param sheets 某个内容模块的动作表，例如 content/player.ts 里的 PLAYER_SHEETS
 */
export async function loadSheets(sheets: Record<string, SheetDef>): Promise<void> {
    await Promise.all(Object.values(sheets).map(loadSheet))
}

/** 按 sheet 取已加载的图片；没加载过则返回 undefined */
export function getSheetImage(sheet: SheetDef): HTMLImageElement | undefined {
    return images.get(sheet.url)
}

/**
 * 把某一帧画到画布上
 * @param sheet 该动作使用的雪碧图描述（帧尺寸、帧数都从它读，不再依赖全局常量）
 * @param frame 帧号，可无限累加，内部取模实现循环播放
 * @param footX/footY 脚底的世界坐标（不是图片左上角）
 * @param facing 1 朝右，-1 朝左（水平镜像）
 *
 * 为什么用「脚底坐标」而不是「左上角坐标」？
 * 角色贴地时，脚底才是稳定的参照点；用脚底定位，换动作/换帧都不会上下抖动。
 */
export function drawSheetFrame(
    ctx: CanvasRenderingContext2D,
    sheet: SheetDef,
    frame: number,
    footX: number,
    footY: number,
    scale: number,
    facing: 1 | -1,
): void {
    const img = getSheetImage(sheet)

    // 图还没加载/解码完就先不画（此时 drawImage 会抛错或画空白）
    if (!img?.complete) return

    // 取模防止帧号越界：不同动作帧数可能不同，且 frame 会持续累加
    const index = frame % sheet.frames

    // 目标绘制尺寸 = 单帧原始尺寸 × 缩放
    const dw = sheet.frameW * scale
    const dh = sheet.frameH * scale

    // save/restore 成对出现：把下面的变换限制在本次绘制内，
    // 不影响其它绘制（否则 translate/scale 会一直累积）
    ctx.save()

    // 把坐标原点移到脚底位置：后续以 (0,0) 为基准描述图片
    ctx.translate(footX, footY)

    // 朝左时对 x 轴取反，实现水平镜像。
    // 因为原点已在脚底，镜像后仍然以脚底为中心，位置不会跑偏。
    if (facing === -1) ctx.scale(-1, 1)

    // drawImage 九参数：
    //   前 5 个是「源矩形」——从原图 (index * frameW, 0) 开始裁 frameW × frameH
    //   后 4 个是「目标矩形」——画到画布的哪个位置、多大
    // 目标 x = -dw / 2：图片水平中心对准脚底
    // 目标 y = -dh   ：图片底边对准脚底（y 轴向下为正，所以向上偏移整张图高）
    ctx.drawImage(
        img,
        index * sheet.frameW, 0, sheet.frameW, sheet.frameH, // 源：第 index 帧
        -dw / 2, -dh,                                        // 目标：中心底边对齐脚底
        dw, dh,
    )

    // 恢复 save 之前的变换矩阵与绘图状态
    ctx.restore()
}
