<script setup lang="ts">
import { computed, ref, type Component } from 'vue'
import { RouterLink } from 'vue-router'

interface DemoModule {
  default: Component
}

// 自动收集 src/playground 下所有 .vue 文件，新增文件无需改这里
const modules = import.meta.glob<DemoModule>('../playground/*.vue', { eager: true })

const demos = Object.entries(modules)
  .map(([path, mod]) => {
    const file = path.split('/').pop() ?? path
    return { name: file.replace(/\.vue$/, ''), component: mod.default }
  })
  .sort((a, b) => a.name.localeCompare(b.name))

const activeName = ref(demos[0]?.name ?? '')
const active = computed(() => demos.find((demo) => demo.name === activeName.value) ?? null)
</script>

<template>
  <div class="playground">
    <aside class="playground__aside">
      <p class="playground__eyebrow">Playground</p>
      <h1 class="playground__title">测试页</h1>
      <p class="playground__hint">
        把测试用的 <code>.vue</code> 文件放进 <code>src/playground/</code>，保存后会自动出现在左侧列表里。
      </p>

      <nav class="playground__nav" aria-label="测试组件列表">
        <button
          v-for="demo in demos"
          :key="demo.name"
          class="playground__item"
          :class="{ 'playground__item--active': demo.name === activeName }"
          type="button"
          @click="activeName = demo.name"
        >
          {{ demo.name }}
        </button>
      </nav>

      <p v-if="demos.length === 0" class="playground__empty">还没有测试组件</p>

      <RouterLink class="playground__back" to="/">← 返回记事簿</RouterLink>
    </aside>

    <main class="playground__stage">
      <component :is="active?.component" v-if="active" />
      <p v-else class="playground__empty">在左侧选择一个组件进行预览</p>
    </main>
  </div>
</template>

<style scoped>
.playground {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  min-height: 100vh;
  background: #f6f4ef;
  color: #2f2a24;
}

.playground__aside {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 32px 24px;
  border-right: 1px solid #e4dfd5;
  background: #fffdf8;
}

.playground__eyebrow {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.18em;
  text-transform: uppercase;
  color: #a89a85;
}

.playground__title {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.playground__hint {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: #7a6f60;
}

.playground__hint code {
  padding: 1px 5px;
  border-radius: 4px;
  background: #f0ebe1;
  font-size: 12px;
}

.playground__nav {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}

.playground__item {
  padding: 9px 12px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  text-align: left;
  font-size: 14px;
  color: #4a4238;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.playground__item:hover {
  background: #f4efe5;
}

.playground__item--active {
  border-color: #d9cbb4;
  background: #f8f2e6;
  font-weight: 600;
}

.playground__back {
  margin-top: auto;
  font-size: 13px;
  color: #8a7c68;
  text-decoration: none;
}

.playground__back:hover {
  color: #2f2a24;
}

.playground__stage {
  padding: 48px;
}

.playground__empty {
  font-size: 14px;
  color: #a89a85;
}

@media (max-width: 720px) {
  .playground {
    grid-template-columns: 1fr;
  }

  .playground__aside {
    border-right: none;
    border-bottom: 1px solid #e4dfd5;
  }

  .playground__stage {
    padding: 24px;
  }
}
</style>
