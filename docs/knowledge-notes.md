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
