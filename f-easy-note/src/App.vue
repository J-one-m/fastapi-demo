<script setup lang="ts">
import { RouterView } from 'vue-router'
// 语言包无法被组件解析器自动引入，这里手动引入中文
import zhCn from 'element-plus/es/locale/lang/zh-cn'
</script>

<template>
  <el-config-provider :locale="zhCn">
    <RouterView />
  </el-config-provider>
</template>
