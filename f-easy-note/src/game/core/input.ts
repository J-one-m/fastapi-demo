// 处理用户键盘输入（当前阶段仅处理键盘输入）

export interface InputI{
    axis(): number//角色移动方向
    running(): boolean//是否跑
    jump(): boolean//是否跳
    // 其它行为状态后续再补充


    /** 移除事件监听，组件卸载时必须调用 */
    destroy(): void
}

// 创建输入对象
// 其中的window是什么？
export function createInputObj(target: Window = window): InputI{


    console.log('当前触发的事件：', target);
    // 记录当前按下的键（用 e.code，和键盘布局无关，A/D 在任何输入法下都稳定）
    const pressed = new Set<string>()

    // 键盘按下事件
    function onKeyDown(e: KeyboardEvent){
        // 测试用：查看用户键盘事件
        // 如果长按，会重复触发，可用e.repeat来忽略长按的自动重复
        console.log('用户按下了键：', e.code, '事件对象e：', e);

        if(e.code.startsWith('Arrow')) e.preventDefault()
        
        pressed.add(e.code)
    }

    // 键盘松开事件（此时须移除键盘按下事件中添加的行为）
    function onKeyUp(e: KeyboardEvent){
        pressed.delete(e.code)
    }

    // 处理窗口失焦事件（清空所有记录）
    function onBlur(){
        pressed.clear()
    }

    // 为刚才的事件处理函数添加事件监听
    target.addEventListener('keydown', onKeyDown)    
    target.addEventListener('keyup', onKeyUp)
    target.addEventListener('blur', onBlur)



    return {
        axis: () => {
            const left = pressed.has('ArrowLeft') || pressed.has('KeyA')
            const right = pressed.has('ArrowRight') || pressed.has('KeyD')
            return (right ? 1 : 0) - (left ? 1 : 0) //取消同时按下左右导致的抖动
        },
        running: () => {
            return pressed.has('ShiftLeft') || pressed.has('ShiftRight') 
        },
        jump: () => false,
        destroy: () => {
            // 统一销毁监听的事件，避免内存泄漏
            target.removeEventListener('keydown', onKeyDown)
            target.removeEventListener('keyup', onKeyUp)
            target.removeEventListener('blur', onBlur)

        },
    }
}