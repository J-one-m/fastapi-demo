<script setup lang="ts">
import { ref } from 'vue'

const count = ref(0)
</script>

<template>
  <section class="demo">
    <h2 class="demo__title">DemoCard</h2>
    <p class="demo__desc">
      一个最小可交互示例：用来确认 Playground 能正常渲染组件、响应事件。
      新建测试组件时，直接复制这个文件改名字即可。
    </p>

    <button class="demo__btn" type="button" @click="count += 1">
      点我 +1（{{ count }}）
    </button>
  </section>
</template>

<style scoped>
.demo {
  max-width: 520px;
  padding: 28px;
  border: 1px solid #e4dfd5;
  border-radius: 14px;
  background: #fffdf8;
}

.demo__title {
  margin: 0 0 12px;
  font-size: 18px;
  font-weight: 600;
}

.demo__desc {
  margin: 0 0 20px;
  font-size: 14px;
  line-height: 1.7;
  color: #7a6f60;
}

.demo__btn {
  padding: 10px 18px;
  border: none;
  border-radius: 8px;
  background: #2f2a24;
  color: #fffdf8;
  font-size: 14px;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.demo__btn:hover {
  opacity: 0.85;
}
</style>
