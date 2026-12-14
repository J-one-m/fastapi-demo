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

---

## 10. 键盘事件全景：只有 `keydown` / `keyup`

**是什么**：属于 `KeyboardEvent` 的现代键盘事件只有两个，`keypress` 已废弃。

| 事件 | 触发时机 | 特点 |
|---|---|---|
| `keydown` | 按下任意键 | 长按会重复触发，`e.repeat === true`；修饰键也触发 |
| `keyup` | 松开任意键 | 每次按下只触发一次 |
| `keypress` | 按下产生字符的键 | **已废弃**，只对可打印字符触发，行为不一致，不要用 |

输入字符时的典型顺序：

```text
keydown → beforeinput → input → keyup
```

（旧资料里的 `keypress` 位于 keydown 与 beforeinput 之间，当作不存在即可。）

没有"按住"事件：按住 = `keydown` 记录状态 + `keyup` 清除，中间由主循环或定时器读取。

### 字段状态：`key` 没有废弃

| 属性 | 状态 | 推荐场景 |
|---|---|---|
| `e.key` | 标准，现行 | 字符、功能键、快捷键（`'Enter'` / `'Escape'` / `'Shift'`） |
| `e.code` | 标准，现行 | 物理键位、游戏移动、左右区分 |
| `e.location` | 标准 | 左右修饰键、小键盘：`1` 左 / `2` 右 / `3` 小键盘 |
| `e.keyCode` | **deprecated** | 不要用 |
| `e.charCode` / `e.which` | **deprecated / 非标准** | 不要用 |

### 不区分左右 Shift 时怎么判断

不需要区分左右，就**不必用 `code`，更不要用 `keyCode`**：

```ts
// 1. 判断"刚按下 Shift"（一次性功能，过滤长按）
if (e.key === 'Shift' && !e.repeat) triggerShiftAction()

// 2. 判断"此刻 Shift 是否按住"（任意按键/鼠标事件都能读）
if (e.shiftKey) { /* ... */ }

// 3. 继续用 Set 记录按住状态
const shiftHeld = () => pressed.has('ShiftLeft') || pressed.has('ShiftRight')
```

`keyCode === 16` 虽然能判断 Shift，但已废弃、部分环境为 0、且本来就不分左右，没有任何优势。

### 易错点

- `e.shiftKey` 在"按下 Shift"和"按住 Shift 时按别的键"时都为 `true`，不能用来判断"刚刚按下 Shift"。
- 用 `key` 维护按住状态会粘键：按住 `A` 时 keydown 记 `'a'`，期间按下 Shift，keyup 变成 `'A'`，删不掉原来的 `'a'`。
- `key` 受布局、Shift、CapsLock、输入法影响；需要布局无关或严格配对 keydown/keyup 时用 `code`。

---

## 11. 文本输入与输入法组合事件

**是什么**：键盘事件只描述"按了哪个键"，不保证"输入了什么内容"。粘贴、语音、屏幕键盘不会走 `keydown`，必须监听输入事件。

| 事件 | 类型 | 触发时机 | 用途 |
|---|---|---|---|
| `beforeinput` | `InputEvent` | 内容写入 DOM **之前** | `preventDefault()` 拦截输入（限制数字等） |
| `input` | `InputEvent` | 内容已改变 | 实时读取 `e.target.value`，最常用 |
| `change` | `Event` | 值改变且失焦/回车 | 表单校验、提交 |
| `compositionstart` | `CompositionEvent` | 开始拼音/候选词组合 | 进入组合状态 |
| `compositionupdate` | `CompositionEvent` | 组合内容变化 | 观察候选内容 |
| `compositionend` | `CompositionEvent` | 选定上屏，组合结束 | 组合结束再处理最终值 |

中文输入的顺序：

```text
keydown(229/Process) → compositionstart → compositionupdate…
→ compositionend → input
```

组合期间 `KeyboardEvent.isComposing === true`，键盘快捷键也应据此过滤。

### 组合安全的输入处理

```ts
let composing = false

input.addEventListener('compositionstart', () => { composing = true })
input.addEventListener('compositionend', () => { composing = false })

input.addEventListener('input', (e) => {
  const ev = e as InputEvent
  if (composing || ev.isComposing) return // 拼音阶段先不处理
  doSearch((e.target as HTMLInputElement).value)
})
```

### 易错点

- 只监听 `keydown` 做搜索/校验，拼音阶段就会误触发，且屏幕键盘可能完全不触发 keydown。
- `beforeinput` 才是"拦截输入"的正确位置，`keydown` 里 `preventDefault()` 对粘贴无效。
- 可访问性和移动端场景，优先依赖 `input`，不要依赖物理键盘事件。

---

## 12. 鼠标与指针事件

### 点击类（`MouseEvent`）

| 事件 | 触发时机 | 说明 |
|---|---|---|
| `mousedown` / `mouseup` | 按下 / 松开 | 左右键都触发，用 `e.button` 区分 |
| `click` | 同一元素上按下并松开 | 主键（左键）触发，最常用 |
| `dblclick` | 短时间内两次 click | 之前会先触发两次 `click` |
| `auxclick` | 非主键点击（中键/右键） | 现代浏览器推荐用它判断非主键 |
| `contextmenu` | 右键或菜单键 | `preventDefault()` 可自定义右键菜单 |

```text
mousedown → mouseup → click → (第二次) mousedown → mouseup → click → dblclick
```

`e.button`：`0` 左键、`1` 中键、`2` 右键；`e.buttons` 是当前按住键的位掩码。

### 移动与进出

| 事件 | 是否冒泡 | 说明 |
|---|---|---|
| `mousemove` | 是 | 高频触发，拖拽/跟随需节流 |
| `mouseover` / `mouseout` | **是** | 进入/离开元素**或其子元素**都触发 |
| `mouseenter` / `mouseleave` | **否** | 只在进入/离开元素本身时触发 |

选择：悬停高亮用 `mouseenter/leave`；需要事件委托用会冒泡的 `mouseover/out`，配合 `e.relatedTarget` 判断来源。

### 滚轮（`WheelEvent`）

```ts
el.addEventListener('wheel', onWheel, { passive: false }) // 需要 preventDefault 时
// e.deltaY：正负表示方向，大小表示幅度
```

`mousewheel` 是非标准旧事件，不要用。默认 `passive: true` 时 `preventDefault()` 无效。

### 拖放（`DragEvent`）

| 事件 | 说明 |
|---|---|
| `dragstart` / `drag` / `dragend` | 源元素上触发，需 `draggable="true"` |
| `dragenter` / `dragover` / `dragleave` | 放置区上触发；**`dragover` 必须 `preventDefault()` 才能 drop** |
| `drop` | 放下，通过 `e.dataTransfer` 取数据 |

### 指针事件（`PointerEvent`，推荐跨设备）

| 事件 | 对应鼠标事件 |
|---|---|
| `pointerdown` / `pointerup` / `pointermove` | `mousedown` / `mouseup` / `mousemove` |
| `pointerover` / `pointerout` | `mouseover` / `mouseout` |
| `pointerenter` / `pointerleave` | `mouseenter` / `mouseleave` |
| `pointercancel` | 手势被系统打断 |

一套代码同时支持鼠标、触摸、手写笔；`e.pointerType`（`mouse` / `touch` / `pen`）区分来源，`setPointerCapture()` 保证拖拽不丢事件。新项目做拖拽、画布交互优先用 Pointer 事件。

### `MouseEvent` 常用属性

| 属性 | 含义 |
|---|---|
| `clientX/Y` | 相对视口 |
| `pageX/Y` | 相对整个文档（含滚动） |
| `offsetX/Y` | 相对目标元素内边距边缘 |
| `screenX/Y` | 相对屏幕 |
| `movementX/Y` | 与上次 `mousemove` 的位移 |
| `relatedTarget` | 移入/移出时相关的另一个元素 |
| `ctrlKey` / `shiftKey` / `altKey` / `metaKey` | 修饰键状态 |

### Vue 写法

```vue
<div
  @click="onClick"
  @dblclick="onDblClick"
  @contextmenu.prevent="onMenu"
  @mouseenter="onEnter"
  @mouseleave="onLeave"
  @wheel.passive="onWheel"
  draggable="true"
  @dragstart="onDragStart"
  @dragover.prevent
  @drop="onDrop"
/>
```

### 易错点

- `mouseenter/leave` 不冒泡，不能做事件委托。
- `dblclick` 前必然有两次 `click`，两者都绑逻辑会重复执行。
- `mousemove` 高频，更新位置/重绘用 `requestAnimationFrame` 节流。
- `dragover` 不 `preventDefault()` 是拖放失败最常见原因。
- 只做悬停样式时优先用 CSS `:hover`，不必用 JS 监听。

---

## 13. TS / JS 中定义类

**是什么**：`class` 是「构造函数 + 原型链」的语法糖。TS 在它之上增加类型、访问修饰符、抽象类等，**这些类型信息编译后会被擦除**，运行时仍是普通 JS 类。

### JS 基础写法

```js
class Player {
  x = 0
  y = 0
  #facing = 1              // # 开头：真正的运行时私有字段

  constructor(x, y) {      // new 时执行
    this.x = x
    this.y = y
  }

  update(dt, axis) {       // 实例方法（挂在 prototype 上）
    this.x += axis * 160 * dt
    if (axis !== 0) this.#facing = axis > 0 ? 1 : -1
  }

  get footX() {            // getter
    return this.x
  }

  static create(x, y) {    // 静态方法：挂在类上，不在实例上
    return new Player(x, y)
  }
}

const p = new Player(200, 460)
p.update(0.016, 1)
Player.create(0, 0)
```

### TS 扩展

```ts
class Player {
  x: number                         // 字段必须声明类型
  private speed = 160               // 编译期私有
  protected hp = 100                // 子类可访问
  readonly id: number               // 只能在构造函数里赋值
  #facing: 1 | -1 = 1               // 运行时私有

  constructor(x: number, y: number, id: number) {
    this.x = x
    this.id = id
  }

  update(dt: number, axis: number): void {
    this.x += axis * this.speed * dt
  }
}
```

### 参数属性：声明 + 赋值合一

```ts
class Player {
  constructor(
    public x: number,               // 自动生成 this.x = x
    public y: number,
    private readonly speed = 160,
  ) {}
}
```

### 继承 / 接口 / 抽象类

```ts
interface Updatable {
  update(dt: number): void
}

abstract class Entity {
  constructor(public x: number, public y: number) {}
  abstract update(dt: number): void   // 子类必须实现
}

class Hero extends Entity implements Updatable {
  constructor(x: number, y: number, private speed: number) {
    super(x, y)                       // 必须先调 super 才能用 this
  }
  update(dt: number): void {
    this.x += this.speed * dt
  }
}
```

### 能力对比

| 能力 | JS | TS |
|---|---|---|
| 字段类型注解 | ❌ | ✅ |
| `private` / `protected` / `public` | ❌ | ✅（仅编译期检查） |
| `#field` 运行时私有 | ✅ | ✅ |
| 参数属性 `constructor(public x: number)` | ❌ | ✅ |
| `interface` / `implements` / `abstract` | ❌ | ✅ |
| 泛型类 `class Box<T>` | ❌ | ✅ |

### `class` 与工厂函数（对比本项目 `player.ts`）

```ts
// 工厂函数 + 闭包：私有状态天然不可见
export function createPlayer(options: PlayerOptions = {}) {
  const pos = { x: options.x ?? 200, y: options.y ?? 460 }
  let facing: 1 | -1 = 1
  function update(dt: number, axis: number) { /* ... */ }
  function render(ctx: CanvasRenderingContext2D) { /* ... */ }
  return { pos, update, render }
}

// 等价类写法
export class Player {
  private facing: 1 | -1 = 1
  constructor(private pos = { x: 200, y: 460 }) {}
  update(dt: number, axis: number) { /* ... */ }
  render(ctx: CanvasRenderingContext2D) { /* ... */ }
}
```

| | 工厂函数 + 闭包 | `class` |
|---|---|---|
| 私有状态 | 天然私有 | 需 `private` / `#` |
| 多实例内存 | 每个实例各持一份函数 | 方法在原型上共享，更省 |
| 继承 / `instanceof` | 不支持 | 支持 |
| 适用 | 单实例、小模块 | 有类型层级、多实例 |

### 易错点：`this` 丢失

```ts
const player = new Player()

// ❌ 报错：Cannot read properties of undefined (reading 'x')
loop = createLoop({ update: player.update, render: player.render })

// ✅ 用箭头函数包一层（GameView 目前的写法）
loop = createLoop({
  update: (dt) => player.update(dt, 0, false),
  render: () => player.render(ctx),
})
```

原因：`player.update` 取出来只是函数，调用时是 `callbacks.update(dt)`，没有对象前缀，严格模式下 `this` 为 `undefined`。

三种解法：

```ts
update: (dt) => player.update(dt, 0, false)   // 1. 调用处包装（推荐）
player.update = player.update.bind(player)     // 2. 构造时绑定
update = (dt: number) => { /* ... */ }         // 3. 定义为箭头函数字段（每实例一份）
```

用闭包写工厂函数不存在这个问题，这是它的隐性优势。

---

## 14. Canvas 2D 绘图

**是什么**：Canvas 是**即时模式**（immediate mode）的位图画布。没有场景图、没有可检索的图形对象，画上去的内容立刻变成像素，无法单独移动或删除；所以动画的本质是“**每帧清空 → 重设状态 → 重画**”。

```ts
// 1. 获取画布元素与 2D 上下文
const canvas = document.querySelector<HTMLCanvasElement>('#cv')!
// getContext('2d') 返回绘图上下文；元素不存在或环境不支持时为 null
const ctx = canvas.getContext('2d')!
// 可选：{ alpha: false } 表示画布不透明，可减少一次透明合成
// const ctx = canvas.getContext('2d', { alpha: false })!
```

### 尺寸与坐标：四个概念别混用

Canvas 上同时存在三套尺寸和一个比例，各自服务不同用途；混用会导致画面发虚、变形、点击命中偏移。

| 概念 | 怎么读 | 谁来设置 | 本质 |
|---|---|---|---|
| 位图尺寸 | `canvas.width` / `canvas.height` | HTML 属性或 JS 赋值 | 像素缓冲区有多少个像素，默认 `300×150` |
| CSS 显示尺寸 | `getBoundingClientRect()` / `clientWidth` | CSS 的 `width` / `height` | 元素在页面上占多大 |
| 设备像素比 | `devicePixelRatio` | 系统 / 浏览器 | 1 个 CSS 像素对应几个物理像素，常见 1 / 2 / 3 |
| 逻辑坐标系 | 代码里写的 `x` / `y` | `ctx.setTransform(dpr, ...)` | 绘制时使用的坐标单位 |

```text
位图尺寸 = CSS 尺寸 × DPR
逻辑坐标 × DPR = 位图坐标（setTransform 自动完成）
```

#### 四种配置各自的作用

| 概念 | 用途 | 用错会怎样 |
|---|---|---|
| 位图尺寸 | 决定真实分辨率；`getImageData` / `putImageData` / `toDataURL` 的坐标与范围 | 设小了被放大发虚；设大了浪费内存 |
| CSS 尺寸 | 元素布局占位、最终显示大小，也是 DPR 换算的基准 | 与位图不一致时浏览器拉伸，画面变形 |
| DPR | 把 CSS 像素换算成物理像素，保证高分屏清晰 | 不乘 DPR 会发虚；乘了却忘 `setTransform` 会导致绘制坐标错位 |
| 逻辑坐标 | 写代码时统一使用 CSS 像素，不必手动乘 dpr | 与鼠标坐标混用会导致命中偏移 |

#### 场景：该用哪个尺寸

| 场景 | 用哪个 | 说明 |
|---|---|---|
| 清屏 `clearRect` | 设了 `setTransform` 用 CSS 尺寸，否则用位图尺寸 | 必须与当前 transform 对应 |
| 粒子 / 图形的随机坐标 | CSS 尺寸 | 与显示一致，不会只落在左上角 |
| 鼠标、触摸命中检测 | CSS 尺寸 | `clientX - rect.left` 后可直接使用 |
| `getImageData` / `putImageData` | 位图尺寸 | 坐标是位图像素，不受 transform 影响 |
| `toDataURL` 导出 | 位图尺寸决定导出图片的分辨率 | 需要高清导出就先按 DPR 放大位图 |
| 设置画布分辨率 | 位图 = CSS × DPR | 必须放在设置样式和 transform 之前 |

#### 初始化：按 DPR 对齐

```ts
/**
 * 按设备像素比（DPR）调整画布分辨率：
 * CSS 显示尺寸不变，位图分辨率放大，避免高分屏发虚
 */
function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
  const dpr = window.devicePixelRatio || 1        // 高分屏通常为 2 或 3
  const rect = canvas.getBoundingClientRect()     // 读取 CSS 显示尺寸
  canvas.width = Math.round(rect.width * dpr)     // 位图宽 = CSS 宽 × DPR
  canvas.height = Math.round(rect.height * dpr)   // 位图高 = CSS 高 × DPR
  // 把绘制坐标整体放大 DPR 倍，之后仍按 CSS 像素写坐标
  // 必须放在改 width/height 之后：改尺寸会重置上下文状态
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
}
```

改 `canvas.width/height` 会**清空画布并重置全部上下文状态**（样式、transform、裁剪都失效），这一点与第 1 节像素风模糊的两个来源要区分处理。

#### 常见误区

- 只写 CSS `width/height: 100%`、没设 `canvas.width/height`：位图仍是 `300×150`，被拉伸到容器大小，粒子按位图尺寸生成会全挤在左上角。
- 改 `canvas.width/height` 会清空画布并重置上下文状态，所以顺序必须是“先设尺寸 → 再 `setTransform` → 再设样式”。
- 鼠标坐标永远用 `getBoundingClientRect()` 换算，不要用位图尺寸。
- 做了 `setTransform(dpr)` 之后，清屏和业务坐标都用 CSS 尺寸，不要混用 `ctx.canvas.width`。

### 上下文对象 `ctx` 能做什么

先区分两个对象：

| 对象 | 负责 |
|---|---|
| `canvas` 元素 | 尺寸（`width` / `height`）、布局（CSS）、导出（`toDataURL` / `toBlob`） |
| `ctx`（`CanvasRenderingContext2D`） | 画什么、怎么画：路径、样式、变换、文本、图片、像素 |

能力一览：

| 能力 | 常用 API |
|---|---|
| 状态保存 / 恢复 | `save()` / `restore()` |
| 坐标变换 | `translate` / `rotate` / `scale` / `setTransform` |
| 清屏 | `clearRect(x, y, w, h)` |
| 矩形 | `fillRect` / `strokeRect` / `roundRect` |
| 路径与图形 | `beginPath` / `moveTo` / `lineTo` / `arc` / `ellipse` / `bezierCurveTo` / `closePath` / `fill` / `stroke` / `clip` |
| 样式 | `fillStyle` / `strokeStyle` / `lineWidth` / `lineCap` / `lineJoin` / `globalAlpha` / `setLineDash` / `shadowBlur` |
| 文本 | `font` / `fillText` / `strokeText` / `measureText` / `textAlign` / `textBaseline` |
| 图片 | `drawImage`（支持裁剪、缩放） |
| 渐变 / 图案 | `createLinearGradient` / `createRadialGradient` / `createPattern` |
| 像素级操作 | `getImageData` / `putImageData` / `createImageData` |
| 混合模式 | `globalCompositeOperation`（`multiply` / `screen` / `lighter` 等） |
| 命中检测 | `isPointInPath` / `isPointInStroke` |
| 反查元素 | `ctx.canvas` |

获取宽高：

```ts
const ctx = canvasRef.value?.getContext('2d') ?? null
if (!ctx) return

const el = ctx.canvas                    // 等价于 canvasRef.value，且非空
el.width                                 // 位图宽
el.height                                // 位图高
el.getBoundingClientRect().width         // CSS 显示宽度
el.clientWidth                           // 布局宽度（整数）
```

#### `ctx.canvas` 还是 `canvas.value`

两者指向同一个元素，区别在使用场景：

- `if (!ctx) return` 之后，`ctx.canvas` 的类型确定为 `HTMLCanvasElement`，省一次判空；
- 把 `ctx` 传进类或函数时，不必额外再传 canvas；
- ref 被替换、元素重建时，`ctx.canvas` 仍指向上下文所属的那个元素，能避免“新尺寸 + 旧上下文”的错配；
- ref 就在作用域内且已判空时，直接用 `canvas.value` 完全等价。

```ts
class Particle {
  draw(ctx: CanvasRenderingContext2D) {
    const { width, height } = ctx.canvas   // 不用额外传 canvas
    // ...
  }
}
```

注意：`ctx.canvas.width/height` 和元素属性一样是**位图尺寸**，不是 CSS 显示尺寸；CSS 尺寸仍要 `getBoundingClientRect()` 或 `clientWidth`。

### 坐标系与状态栈

原点在**左上角**，x 向右、y 向下，单位是像素。上下文是状态机，`save()` / `restore()` 用来隔离样式与变换：

```ts
ctx.save()                     // 入栈：保存样式、变换、裁剪等状态
ctx.translate(100, 100)        // 平移坐标原点
ctx.rotate(Math.PI / 4)        // 绕新原点旋转 45°（弧度制）
ctx.fillStyle = 'tomato'       // 设置填充色
ctx.fillRect(-20, -20, 40, 40) // 以新原点为中心画 40×40 方块
ctx.restore()                  // 出栈：上面的变换和样式全部还原
```

`save/restore` 必须成对，尤其在循环、递归和组件封装里。

### 矩形与路径

```ts
ctx.fillStyle = '#42b883'              // 填充色
ctx.fillRect(10, 10, 120, 80)          // 填充矩形：x, y, 宽, 高
ctx.strokeStyle = '#333'               // 描边色
ctx.lineWidth = 2                      // 线宽（像素）
ctx.strokeRect(10, 10, 120, 80)        // 只描边，不填充
ctx.clearRect(0, 0, 120, 80)           // 清除区域，变成透明

ctx.beginPath()                        // 开始新路径；不调用会重复画旧路径
ctx.moveTo(20, 20)                     // 抬笔移动到起点
ctx.lineTo(200, 20)                    // 落笔画直线到 (200, 20)
ctx.lineTo(110, 140)                   // 再画一条直线
ctx.closePath()                        // 自动连回起点，形成闭合三角形
ctx.fill()                             // 填充当前路径
ctx.stroke()                           // 描边当前路径

ctx.beginPath()
// arc(x, y, 半径, 起始弧度, 结束弧度, 是否逆时针)
ctx.arc(100, 100, 40, 0, Math.PI * 2)  // 画整圆
ctx.fill()

ctx.beginPath()
// ellipse(x, y, 横半径, 纵半径, 旋转角, 起始弧度, 结束弧度)
ctx.ellipse(200, 100, 60, 30, 0, 0, Math.PI * 2)
ctx.stroke()

ctx.beginPath()
ctx.roundRect(10, 10, 120, 80, 8)      // 圆角矩形，最后一个是圆角半径
ctx.fill()
```

曲线：

```ts
ctx.beginPath()                                 // 二次贝塞尔：一个控制点
ctx.moveTo(20, 120)                             // 起点
ctx.quadraticCurveTo(100, 20, 180, 120)         // 控制点(100,20) → 终点(180,120)
ctx.stroke()                                    // 描边曲线

ctx.beginPath()                                 // 三次贝塞尔：两个控制点
ctx.moveTo(20, 160)                             // 起点
ctx.bezierCurveTo(60, 80, 140, 240, 180, 160)   // 控制点1、控制点2、终点
ctx.stroke()
```

路径可缓存复用，并支持命中检测：

```ts
const circle = new Path2D()              // 创建可复用的路径对象
circle.arc(100, 100, 40, 0, Math.PI * 2) // 定义圆形路径
ctx.fill(circle)                         // 复用路径绘制，无需每帧重拼
ctx.isPointInPath(circle, x, y)          // 命中检测：点 (x,y) 是否在路径内
```

### 样式、文本与图片

```ts
ctx.fillStyle = '#f60'             // 填充色：颜色、渐变、图案均可
ctx.lineCap = 'round'              // 线端形状：butt 平头 / round 圆头 / square 方头
ctx.lineJoin = 'round'             // 拐角形状：miter 尖角 / round 圆角 / bevel 斜角
ctx.globalAlpha = 0.7              // 全局透明度，作用于之后所有绘制
ctx.setLineDash([10, 5])           // 虚线：实线 10px、间隔 5px
ctx.lineDashOffset = 0             // 虚线偏移，改它可做“蚂蚁线”流动动画
ctx.shadowBlur = 8                 // 阴影模糊半径
ctx.shadowColor = 'rgba(0,0,0,.3)' // 阴影颜色

ctx.font = 'bold 16px system-ui'        // 字体：粗细 字号 字族
ctx.textAlign = 'center'                // 水平对齐：以给定 x 为中心
ctx.textBaseline = 'middle'             // 垂直对齐：以给定 y 为中线
ctx.fillText('Hello Canvas', 150, 80)   // 实心文字
ctx.strokeText('描边文字', 150, 110)     // 空心（描边）文字
const width = ctx.measureText('Hello Canvas').width // 量文字宽度，用于居中/换行
```

```ts
// drawImage 三种重载
ctx.drawImage(img, 20, 20)                          // 原尺寸画到 (20, 20)
ctx.drawImage(img, 20, 20, 100, 60)                 // 缩放到 100×60 再画
// 九参数：从源图 (0,0) 取 50×50，画到目标区域 (200,20) 的 100×100
ctx.drawImage(img, 0, 0, 50, 50, 200, 20, 100, 100)
```

- 图源支持 `HTMLImageElement`、`ImageBitmap`、`HTMLVideoElement`、`OffscreenCanvas`；
- `ctx.imageSmoothingEnabled = false` 关闭缩放平滑（像素风），与 CSS 的 `image-rendering` 配合使用；
- 跨域图片需服务端 CORS 且 `img.crossOrigin = 'anonymous'`，否则画布被污染，`getImageData` 会抛异常。

### 变换

```ts
ctx.translate(200, 150)            // 平移坐标原点
ctx.rotate(angle)                  // 绕当前原点旋转（弧度）
ctx.scale(2, 1)                    // 横向放大 2 倍、纵向不变
ctx.setTransform(1, 0, 0, 1, 0, 0) // 重置为默认变换矩阵
```

变换是**右乘**，顺序影响结果。让图形绕自身中心旋转的标准写法：

```ts
ctx.save()                          // 保存状态，避免影响外部绘制
ctx.translate(cx, cy)               // 原点移到图形中心
ctx.rotate(theta)                   // 绕中心旋转
ctx.fillRect(-w / 2, -h / 2, w, h)  // 以中心为基准画矩形
ctx.restore()                       // 恢复变换
```

### 裁剪、混合与渐变

```ts
ctx.save()                              // 保存状态
ctx.beginPath()
ctx.arc(150, 150, 100, 0, Math.PI * 2)  // 定义圆形区域
ctx.clip()                              // 之后的绘制只保留圆内部分
ctx.drawImage(img, 0, 0)                // 画图片，超出圆的部分被裁掉
ctx.restore()                           // 必须恢复，否则整块画布都被裁剪

// 混合模式：默认 source-over；multiply 为正片叠底
ctx.globalCompositeOperation = 'multiply'

// 线性渐变：从左 (0,0) 到右 (200,0)
const g = ctx.createLinearGradient(0, 0, 200, 0)
g.addColorStop(0, '#42b883')            // 起点颜色
g.addColorStop(1, '#347474')            // 终点颜色
ctx.fillStyle = g                       // 渐变可直接作为填充样式
ctx.fillRect(0, 0, 200, 100)

// 径向渐变：内圆 (100,100,0) → 外圆 (100,100,80)
const rg = ctx.createRadialGradient(100, 100, 0, 100, 100, 80)
rg.addColorStop(0, 'white')
rg.addColorStop(1, 'transparent')
```

### 像素操作

```ts
// 读取指定区域的像素：每像素 4 字节，依次为 R、G、B、A
const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
for (let i = 0; i < data.data.length; i += 4) {
  // 把绿色通道反相；i+3 是 alpha，可按需修改
  data.data[i + 1] = 255 - data.data[i + 1]
}
// 把修改后的像素写回画布
ctx.putImageData(data, 0, 0)
```

`data.data` 是 `Uint8ClampedArray`。全画布像素操作很慢，不适合放进每帧循环；跨域图片会让画布被污染。

### 动画循环

```ts
let last = 0
let raf = 0

function frame(now: number) {
  // 两帧间隔换算为秒；封顶 0.05s，防止暂停后物体瞬移
  const dt = Math.min((now - last) / 1000, 0.05)
  last = now

  ctx.clearRect(0, 0, canvas.width, canvas.height) // 1. 清空上一帧
  ctx.beginPath()                                   // 2. 重绘本帧
  ctx.arc(x, 100, 20, 0, Math.PI * 2)
  ctx.fill()

  raf = requestAnimationFrame(frame)                // 3. 预约下一帧
}

last = performance.now()           // 初始化时间基准
raf = requestAnimationFrame(frame) // 启动循环
// 停止：cancelAnimationFrame(raf)
```

用 `requestAnimationFrame` 而不是 `setInterval`；位移乘 `dt`，保证不同刷新率速度一致（详见第 2、4 节）。

### 交互与命中检测

```ts
canvas.addEventListener('pointerdown', (e) => {
  const rect = canvas.getBoundingClientRect() // 画布在视口中的位置与尺寸
  // 视口坐标 → 画布内坐标（DPR 缩放后坐标空间仍是 CSS 像素）
  const x = e.clientX - rect.left
  const y = e.clientY - rect.top
  // 判断点击点是否落在 Path2D 路径内
  if (ctx.isPointInPath(circle, x, y)) {
    // 命中后的处理
  }
})
```

复杂交互优先用 Pointer 事件（第 12 节），拖拽时配合 `setPointerCapture()`。

### Vue 3 中的接入

```vue
<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

// 用 ref 拿到真实的 canvas DOM 元素
const canvasRef = ref<HTMLCanvasElement | null>(null)
let ctx: CanvasRenderingContext2D | null = null
let raf = 0

onMounted(() => {
  const el = canvasRef.value
  if (!el) return

  // 挂载后才能拿到 DOM，也才能获取绘图上下文
  const ctx2d = el.getContext('2d')
  if (!ctx2d) return
  ctx = ctx2d

  // 按 DPR 对齐位图尺寸与逻辑坐标
  fitCanvas(el, ctx2d)

  // 启动动画循环
  raf = requestAnimationFrame(function frame(now) {
    // ... 在这里清屏、更新、绘制 ...
    raf = requestAnimationFrame(frame) // 预约下一帧
  })
})

onBeforeUnmount(() => {
  // 卸载时必须停止循环，否则组件销毁后仍在绘制
  cancelAnimationFrame(raf)
})
</script>

<template>
  <!-- CSS 控制显示尺寸；位图分辨率在 fitCanvas 里按 DPR 设置 -->
  <canvas ref="canvasRef" style="width: 100%; height: 240px; display: block" />
</template>
```

#### 模板 ref 为什么必须定义在 setup 顶层

`<script setup>` 编译后只有**顶层绑定**会暴露给模板渲染作用域，`ref="canvasRef"` 是按**变量名**匹配，不是按 id 或选择器查询。

挂载顺序：

```text
setup() → beforeMount → 创建真实 DOM → 写入 canvasRef.value → onMounted
```

- `setup()` 同步阶段 `canvasRef.value` 必为 `null`；
- `onMounted` 里读才安全；
- 在 `onMounted` 内部再 `ref(null)` 是无效的：那是新建的 ref，模板不会往里写元素；
- `v-if` 切换后元素重建，ref 先变 `null` 再变为新元素，需要 `nextTick()` 后再读；
- 变量名必须与 `ref="..."` 一致；Vue 3.5+ 可用 `useTemplateRef('canvasRef')` 更显式地获取。

获取上下文时写成：

```ts
const ctx = canvasRef.value?.getContext('2d') ?? null
```

`?.` 在 `canvasRef.value` 为 `null` 时短路返回 `undefined`，`?? null` 把它统一成 `null`，类型就是 `CanvasRenderingContext2D | null`，后面 `if (!ctx)` 即可；`??` 只对 `null` / `undefined` 生效，不会把 `0`、`''`、`false` 当成空值。

要点：绘制是命令式的，不靠响应式驱动；canvas 元素用 `ref` 拿即可，不必塞进深层响应式对象；卸载时必须 `cancelAnimationFrame` 并解绑监听；父容器尺寸变化用 `ResizeObserver` 而不是只听 `window.resize`。

### 易错点

- **忘记 `beginPath()`**：新图形会重复填充旧路径，表现为“越画越多”。
- **`save` / `restore` 不配对**：样式、变换、裁剪泄漏到后续绘制；`clip()` 后不恢复会影响整块画布。
- **改 `canvas.width` 后没重设状态**：所有上下文状态被重置，需要重新设置 transform、样式。
- **高分屏未按 DPR 放大**：画面发虚；放大后鼠标坐标与绘制坐标不一致（除非用 `setTransform(dpr,...)` 统一到 CSS 像素）。
- **用 `setInterval` 做动画**：后台标签页仍在跑，且帧率与刷新率不同步。
- **每帧重建渐变 / 路径 / 字体字符串**：CPU 开销大，应缓存或复用 `Path2D`。
- **静态内容每帧重画**：应缓存到离屏 canvas，每帧只 `drawImage` 一次。
- **在 `getImageData` 里读跨域图**：画布被污染直接抛 `SecurityError`。
- **高频 `pointermove` 直接重绘**：用 rAF 合并更新，避免一帧内多次绘制。
