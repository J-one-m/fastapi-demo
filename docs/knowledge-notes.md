# 前端知识点收录

> 用途：记录第一次接触、或还不熟悉的知识点，按主题持续追加。
> 建议格式：**是什么 → 为什么 → 最小示例 → 易错点**。
> 和 `character-movement.md` 这类「方案文档」分开：这里只记通用知识，不记某个功能怎么实现。

---

## 1. `image-rendering: pixelated`

**是什么**：CSS 属性，控制浏览器在**缩放图片类元素**时用哪种采样算法。

| 取值 | 效果 |
|---|---|
| `auto`（默认） | 双线性插值，放大后边缘发虚 |
| `pixelated` | 最近邻采样，放大后保留硬边像素块 |
| `crisp-edges` | 类似目的，Firefox 支持更好 |

```css
.stage {
  image-rendering: pixelated;
}
```

**关键区分**：像素风模糊有两个来源，要分别处理。

| 来源 | 解决方案 |
|---|---|
| canvas **元素本身**被 CSS 拉伸（960 → 1920） | `image-rendering: pixelated`（CSS） |
| canvas **内部** `drawImage` 把小图放大（128 → 192） | `ctx.imageSmoothingEnabled = false`（JS） |

两者互不替代，通常都要设。

**易错点**：

- 修改 `canvas.width/height` 会**重置整个绘图上下文**，之前设的 `imageSmoothingEnabled`、`fillStyle`、`transform` 全部失效，必须重新设置。
- CSS 的 `width/height` 只改变显示尺寸，不改变画布像素分辨率；高清屏要做清晰度处理时需要 `devicePixelRatio`。

---

## 2. `requestAnimationFrame` 的生命周期

**是什么**：浏览器在下次重绘前调用回调，通常约 60 次/秒。**它不是定时器，会跟随页面可见性变化**。

| 场景 | rAF 行为 | 需要处理什么 |
|---|---|---|
| 组件卸载（路由切换） | 不会自动停止 | `cancelAnimationFrame` / `loop.stop()`，解绑事件监听 |
| 切到其它标签页 | 暂停或降到约 1fps | 建议显式暂停；恢复时重置时间基准 |
| 标签页被压栈、从 bfcache 返回 | 恢复执行，可能不触发 `load` | 监听 `pageshow`（`event.persisted`），重置 `last`、清空按键 |
| 浏览器窗口失焦但仍可见 | 通常继续跑 | 键盘事件收不到 → 必须监听 `window.blur` 清空按键集合 |
| 窗口被完全遮挡 / 最小化 | Chrome 可能暂停（occlusion） | 同"长时间暂停"，靠 dt 封顶兜底 |
| 系统休眠 / 锁屏 | 暂停，恢复后时间戳跳变 | dt 封顶 + 恢复时重置 `last` |
| 页面可见但闲置（无操作） | 正常跑 | 无需处理，保持低工作量即可 |

**相关 API**：

```ts
document.visibilityState            // 'visible' | 'hidden'
document.addEventListener('visibilitychange', () => {})
window.addEventListener('blur', ...)  // 切走应用但仍可见
window.addEventListener('pageshow', (e) => { if (e.persisted) ... })
```

**易错点**：

- 只靠 `dt` 封顶能防"瞬移"，但不能省电；后台标签页仍然可能被唤醒，显式 `stop()` 更可控。
- `keydown/keyup` 是成对的，窗口失焦时可能只收到 `keydown`，不清理会"粘键"。
- 用 `setInterval` 做游戏循环不会随标签页暂停，会出现后台狂跑。

---

## 3. 组合式函数（`useXxx`）与纯逻辑模块

**是什么**：两种组织代码的方式，区别在"谁依赖框架"。

| | 组合式函数 `useCharacter.ts` | 纯逻辑模块 `player.ts` |
|---|---|---|
| 导入 | `onMounted` / `onUnmounted` / `ref` | 不导入 Vue |
| 自己做的事 | 获取 canvas、绑事件、启动 rAF、管理生命周期 | 只保存状态、推进 `update(dt)`、绘制 `render(ctx)` |
| 可测试性 | 差（要模拟 Vue 生命周期和 DOM） | 好（给个模拟 ctx 就能测） |
| 复用 | 只能放在 Vue 组件里 | 任意环境可用 |
| 谁负责清理 | 组合式函数内部 | 调用方（`GameView` 的 `onUnmounted`） |

**结论**：游戏状态和绘制逻辑放 `game/player.ts`，Vue 生命周期、canvas 获取、事件绑定留在 `GameView.vue`。依赖方向保持 `views → game → assets`，`game` 不反向依赖 `views`。

**易错点**：把 `window.addEventListener` 写在模块顶层（而不是组件作用域），会导致热更新/多次进入页面时重复绑定，且无法清理。

---

## 4. 帧率无关与 dt 封顶

**是什么**：所有"随时间变化"的量都乘 `dt`（秒），而不是"每帧加固定值"。

```ts
pos.x += vx * speed * dt;   // 正确：120Hz 和 60Hz 下速度一致
pos.x += vx * 3;            // 错误：刷新率越高跑得越快
```

**dt 封顶**：`dt = Math.min((now - last) / 1000, 0.05)`，防止长时间暂停后一帧移动过远。

**易错点**：

- 第一帧 `last` 为 0，要特殊处理成 `dt = 0`。
- 恢复播放时把 `last` 重置，比依赖封顶更干净。
- 动画帧号不要直接用 `dt` 累加成浮点后当索引，应 `Math.floor(acc * fps) % frames`。

---

## 5. 键盘输入：事件流 → 状态集合（`Set`）

**是什么**：`keydown` / `keyup` 是**瞬时事件**，只在按键状态变化时触发；游戏每帧需要的是"此刻按住了哪些键"。中间用一个 `Set<string>` 保存持续状态。

```text
keydown / keyup（事件） → pressed: Set（状态） → 每帧 axis() / running() 查询
```

```ts
const pressed = new Set<string>()

function onKeyDown(e: KeyboardEvent) { pressed.add(e.code) }
function onKeyUp(e: KeyboardEvent) { pressed.delete(e.code) }
function onBlur() { pressed.clear() }

export function axis() {
  const left = pressed.has('ArrowLeft') || pressed.has('KeyA')
  const right = pressed.has('ArrowRight') || pressed.has('KeyD')
  return (right ? 1 : 0) - (left ? 1 : 0)
}
```

**为什么用 `Set`**：

| 原因 | 说明 |
|---|---|
| 自动去重 | 长按时系统会重复触发 `keydown`，`Set` 不会堆积重复键 |
| 查询/增删平均 O(1) | `has` / `add` / `delete` 都是常数时间 |
| `clear()` | 失焦时一键清空，避免"粘键" |
| 语义匹配 | "当前按下的键的集合"正是 `Set` 的语义 |

**易错点**：

- 不要在事件回调里直接改角色坐标：移动速度会取决于系统键盘重复率，而不是时间。
- 窗口失焦必须 `clear()`，否则切走再回来角色会继续走。
- 长按产生的重复 `keydown` 可用 `e.repeat` 过滤（只对"按一次触发一次"的逻辑需要）。

---

## 6. `KeyboardEvent`：`code` / `key` / `keyCode` / `location`

**是什么**：同一个按键事件有多个描述字段，含义不同。左右 Shift 是最好的例子。

| 字段 | 左 Shift | 右 Shift | 特点 |
|---|---|---|---|
| `e.code` | `"ShiftLeft"` | `"ShiftRight"` | **物理键位**，不受布局/输入法影响，推荐 |
| `e.key` | `"Shift"` | `"Shift"` | 字符/语义值，受 Shift、布局、IME 影响，**不区分左右** |
| `e.keyCode` | `16` | `16` | **已废弃**，不区分左右，新键可能为 `0` |
| `e.location` | `1` | `2` | 修饰键位置：`1` 左 / `2` 右 / `3` 小键盘 |

判断"任意 Shift 按住"：

```ts
pressed.has('ShiftLeft') || pressed.has('ShiftRight')
```

**为什么优先用 `code`**：

- 左右 Shift 是两个物理键，只有 `code` 能区分，`key` 和 `keyCode` 都不能。
- `key` 会随键盘布局变化（例如 AZERTY 布局的 `KeyA` 位置实际打出 `q`），`code` 始终代表物理位置。
- `keyCode` 是非标准且已废弃的字段，只应出现在旧代码里。

**关于"右 Shift 的 `code` 为空"**：

- 标准物理键盘上不会为空，右 Shift 固定是 `"ShiftRight"`。出现空值通常是虚拟键盘、旧 WebView、合成事件（`new KeyboardEvent()` 未传 `code`）或输入法/扩展干扰。
- 先打印四个字段确认，而不是直接断言：

```ts
function onKeyDown(e: KeyboardEvent) {
  console.log(e.code, e.key, e.keyCode, e.location)
}
```

- 如果确实需要兼容 `code` 为空的环境，用**兜底**而不是整体替换：

```ts
function keyId(e: KeyboardEvent): string {
  if (e.code) return e.code // 首选：物理键位
  if (e.key === 'Shift') return e.location === 2 ? 'ShiftRight' : 'ShiftLeft'
  return e.key // 其它键退化
}
```

**易错点**：

- 用 `e.key` 记录 Shift 时，左右两个键都会变成同一个 `"Shift"`：先按左再按右，松开左会把状态整体删掉，表现成"右 Shift 没反应"或"两个键互相干扰"。
- `keyCode` 不是可靠替代品：已废弃，左右 Shift 都是 `16`，且很多新键没有对应值。
- 可交叉验证：`e.shiftKey` / `e.getModifierState('Shift')` 只表示"任意 Shift 按住"，不能区分左右。

---

## 7. 行为变多后的动作解析：优先级状态机

**是什么**：状态少时嵌套三元够用；行为维度一多（跳、攻击、受击、攀爬），嵌套会膨胀且优先级不清。改为"按优先级从上到下匹配"。

```ts
type ActionState = {
  axis: number
  running: boolean
  jumping: boolean
  attacking: boolean
  hurt: boolean
}

const RULES: Array<{ when: (s: ActionState) => boolean; action: ActionName }> = [
  { when: s => s.hurt,                    action: 'hurt' },
  { when: s => s.attacking,               action: 'attack' },
  { when: s => s.jumping,                 action: 'jump' },
  { when: s => s.axis !== 0 && s.running, action: 'run' },
  { when: s => s.axis !== 0,              action: 'walk' },
  { when: () => true,                     action: 'idle' },
]

const next = RULES.find(r => r.when(state))!.action
```

**为什么**：

- 顺序即优先级，新增行为只插一行，不改其他分支。
- 有持续时间的动作（攻击、受击）还需要记录剩余时间和"能否被打断"，那才是真正的动画状态机。

**易错点**：

- 输入层只提供原始信号（`axis` / `running` / `jump`），动作映射和优先级留在 player 层。
- 规则表最后必须有兜底规则，否则 `find` 返回 `undefined`。

---

## 8. 控制台报错：`A listener indicated an asynchronous response...`

**是什么**：Chrome 扩展消息 API（`chrome.runtime`）的报错，不是页面业务代码产生的。

```text
Uncaught (in promise) Error: A listener indicated an asynchronous response by returning true,
but the message channel closed before a response was received
```

**为什么**：

- 页面中注入的扩展脚本（翻译、广告拦截、密码管理、Vue DevTools 等）向扩展后台发消息；监听器返回 `true` 表示会异步回复，但页面在回复前刷新/跳转，消息通道先关闭。
- Vite 开发时的热更新、手动刷新页面最容易触发。

**怎么判断**：

- 无痕窗口（默认禁用扩展）或换浏览器打开，报错消失 → 就是扩展引起的。
- 报错来源显示 `game:1` 之类，是注入脚本的虚拟位置，不代表业务代码。

**处理**：不影响游戏逻辑，可忽略；持续出现时更新或禁用对应扩展。

---

## 9. 页面级事件监听：`window` / `document` / 元素

**是什么**：模板里的 `@click` 只能绑定组件内元素；要监听整页事件（键盘、窗口尺寸、页面外点击），必须手动调用 `addEventListener`。

```ts
window.addEventListener('keydown', onKeyDown)
```

`addEventListener` **前面的对象是监听目标**，不是"事件触发对象"。三个概念要分清：

| 概念 | 含义 | 例子 |
|---|---|---|
| `e.target` | 真正触发事件的元素（事件源头） | 聚焦的 `<input>` |
| `e.currentTarget` | 当前处理函数绑定的对象 | `window` |
| `addEventListener` 前的对象 | 监听目标，等于 `currentTarget` | `window` / `document` / `div` |

```ts
window.addEventListener('keydown', (e) => {
  console.log(e.target)        // 实际按键盘时聚焦的元素
  console.log(e.currentTarget) // window
})
```

### 目标怎么选

| 事件 | 推荐目标 | 原因 |
|---|---|---|
| `keydown` / `keyup` | `window` | 键盘事件冒泡到 window，`document` 也能收到 |
| `resize` | `window` | `document` 不触发 resize |
| 整页 `scroll` | `window`（或 `document`） | 取决于谁在滚动 |
| 容器内部 `scroll` | **该容器元素** | 内部滚动不冒泡到 window |
| `click`（点击空白关闭弹层） | `document` | 需要捕获页面任意位置 |
| `visibilitychange` | `document` | 切标签页 |
| `online` / `offline` | `window` | |
| `hashchange` / `popstate` | `window` | |

**为什么绑 window 能收到子元素的事件**：DOM 事件有**捕获 → 目标 → 冒泡**三个阶段，键盘事件从输入框一路冒泡到 `document`、`window`。但不是所有事件都冒泡：`scroll`、`focus`/`blur`、`load`、`mouseenter` 等不冒泡，需要直接绑元素或用捕获阶段：

```ts
window.addEventListener('scroll', onScroll, { capture: true, passive: true })
```

### `window` 是内置对象

`window` 是**浏览器宿主提供的全局对象**（BOM），不属于 ECMAScript 语言本身：

- 浏览器里 `window === globalThis`，且 `window.window === window`；
- 全局 `var` 和函数声明实际挂在 `window` 上，`window.setTimeout === setTimeout`；
- `document` 也是内置对象（DOM 入口），`window.document === document`；
- TypeScript 能用这两个名字，是因为 `tsconfig` 的 `lib` 包含 `DOM`；
- Node / SSR 环境没有 `window`、`document`，所以放到 `onMounted` 里或先判断 `typeof window !== 'undefined'`。

### Vue 中的正确写法

```ts
function onKeyDown(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
  if (e.isComposing) return // 中文输入法组合中
  if (e.key === 'Escape') { /* ... */ }
}

onMounted(() => window.addEventListener('keydown', onKeyDown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeyDown))
```

三条铁律：**同一个函数引用、同一个 `capture` 选项、卸载时移除**。

### 事件委托

点击页面任意位置时，不必给每个元素单独绑定，靠 `closest` 判断来源：

```ts
function onClick(e: MouseEvent) {
  const actionEl = (e.target as HTMLElement | null)?.closest('[data-action]') as HTMLElement | null
  if (!actionEl) return
  if (actionEl.dataset.action === 'close') { /* ... */ }
}
```

### VueUse 封装（需显式安装 `pnpm add @vueuse/core`）

```ts
import { useEventListener, onClickOutside, onKeyStroke } from '@vueuse/core'

useEventListener(window, 'keydown', onKeyDown)          // 自动挂载/卸载
onClickOutside(panelRef, () => { /* ... */ })           // 点击元素外部
onKeyStroke('Enter', handler, { target: window })       // 全局快捷键
```

### 易错点

- **内部滚动容器收不到**：本项目布局是整页不滚动、`.sheet` 与 `.el-tabs__content` 各自滚动，监听 `window` 的 `scroll` 无效，要绑容器本身。
- **匿名函数移除不掉**：`removeEventListener('keydown', (e) => {})` 无效，必须用具名函数；`add` 与 `remove` 的 `capture` 不一致也移除失败。
- **重复绑定**：路由来回切换、热更新时若没清理，处理器越积越多，表现为一次按键触发多次；也不要把 `addEventListener` 写在模块顶层。
- **KeepAlive**：被缓存的组件不会触发 `onUnmounted`，应改用 `onActivated` 注册、`onDeactivated` 移除。
- **性能**：`scroll` / `wheel` / `touchmove` 加 `{ passive: true }`，并用 `requestAnimationFrame` 或节流，避免每次事件都改状态。
- **作用域**：只影响本组件时，监听目标尽量换成组件根节点（用 `ref` 获取），不要一律绑 `window`。
- **输入框干扰**：全局键盘监听要过滤 `INPUT` / `TEXTAREA` / `contentEditable`，并检查 `e.isComposing`，否则打字会误触快捷键。
