// ============================================================
// 处理用户键盘输入（当前阶段仅处理键盘）
// 设计要点：事件是「瞬时」的，游戏每帧需要的是「此刻按住了哪些键」，
// 所以用 keydown/keyup 维护一个 Set，再对外提供查询方法。
//
// 依赖方向：input 只依赖浏览器 DOM，不依赖 Vue、不依赖 player。
// ============================================================

// 输入模块对外的接口（契约）
// 外部只通过这些方法读取输入，不关心内部用 Set 还是别的方式实现
export interface InputI {
    axis(): number        // 角色移动方向：-1 左 / 0 不动 / 1 右
    running(): boolean    // 是否按住 Shift（跑）
    jump(): boolean       // 是否跳（当前未实现，恒为 false）
    // 其它行为状态后续再补充

    /** 移除事件监听，组件卸载时必须调用 */
    destroy(): void
}

/**
 * 创建输入对象
 * @param target 监听目标，默认是浏览器的 window
 *
 * 参数里的 `Window` 是 TypeScript 的 DOM 类型，表示「window 对象长什么样」；
 * 后面的 `window` 是浏览器提供的全局对象本身（运行时真实存在的对象）。
 * 写成默认参数的好处：
 *   1. 正常调用 createInputObj() 不用传参，自动用 window；
 *   2. 测试时可以传一个假的 target，避免真的绑定全局事件；
 *   3. 将来要监听 iframe 的 window 也能直接传进来。
 */
export function createInputObj(target: Window = window): InputI {
    // 调试用：确认当前监听的目标是谁（生产环境应删掉）
    console.log('当前触发的事件：', target)

    // 记录「当前按下的键」
    // 使用 e.code（物理键位）而不是 e.key：不受键盘布局、输入法影响，
    // 例如 AZERTY 布局下按物理 A 键，e.key 可能是 'q'，但 e.code 始终是 'KeyA'。
    const pressed = new Set<string>()

    // 键盘按下事件
    function onKeyDown(e: KeyboardEvent) {
        // 调试用：长按会重复触发 keydown，可观察 e.repeat
        // 对「按住持续生效」的移动逻辑来说，重复触发没影响（Set.add 幂等）；
        // 但对「按一次触发一次」的逻辑（如跳跃），需要用 if (e.repeat) return 过滤。
        console.log('用户按下了键：', e.code, '事件对象e：', e)

        // 方向键默认会滚动页面，这里阻止默认行为，避免按键时页面跟着动
        if (e.code.startsWith('Arrow')) e.preventDefault()

        // 记录按键（Set 自动去重，长按产生的重复 keydown 不会堆积）
        pressed.add(e.code)
    }

    // 键盘松开事件
    // keydown 加了什么，keyup 就删什么，保证状态集合与物理按键一致
    function onKeyUp(e: KeyboardEvent) {
        pressed.delete(e.code)
    }

    // 窗口失焦事件
    // 场景：按住方向键时 Alt+Tab 切走，keyup 可能在别的窗口触发，这里收不到，
    // 不清空的话切回来角色会一直走（俗称「粘键」）。失焦即视为所有键松开。
    function onBlur() {
        pressed.clear()
    }

    // 注册监听：add 与 remove 必须传同一个函数引用，否则卸载时移除不掉
    target.addEventListener('keydown', onKeyDown)
    target.addEventListener('keyup', onKeyUp)
    target.addEventListener('blur', onBlur)

    // 返回对象：方法内部通过闭包访问 pressed，外部拿不到原始集合，只能查询
    return {
        // 把「按住了哪些键」换算成方向值
        // 同时按左右时 (1 - 1) = 0，天然避免左右抖动
        axis: () => {
            const left = pressed.has('ArrowLeft') || pressed.has('KeyA')
            const right = pressed.has('ArrowRight') || pressed.has('KeyD')
            return (right ? 1 : 0) - (left ? 1 : 0)
        },

        // 左右 Shift 都算跑（ShiftLeft / ShiftRight 是两个不同的物理键）
        running: () => {
            return pressed.has('ShiftLeft') || pressed.has('ShiftRight')
        },

        // 跳跃暂未实现，先返回 false 占位，保证接口稳定
        jump: () => false,

        // 销毁：组件卸载时必须调用，否则监听器会残留并造成内存泄漏/重复响应
        destroy: () => {
            target.removeEventListener('keydown', onKeyDown)
            target.removeEventListener('keyup', onKeyUp)
            target.removeEventListener('blur', onBlur)
        },
    }
}
