<script setup lang="ts">
defineProps<{
  title: string
  subtitle: string
}>()
</script>

<template>
  <div class="auth">
    <aside class="auth__brand" aria-hidden="true">
      <div class="auth__seal">易</div>
      <h1 class="auth__wordmark">易记</h1>
      <p class="auth__tagline">把想到的事写下来，<br />剩下的交给时间。</p>
      <p class="auth__foot">Easy Note · 个人记事簿</p>
    </aside>

    <main class="auth__panel">
      <div class="auth__card card">
        <header class="auth__head">
          <h2 class="auth__title">{{ title }}</h2>
          <p class="auth__subtitle">{{ subtitle }}</p>
        </header>
        <slot />
      </div>
      <slot name="footer" />
    </main>
  </div>
</template>

<style scoped>
.auth {
  min-height: 100vh;
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
}

.auth__brand {
  position: relative;
  padding: 56px 48px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 18px;
  background: #211d18;
  background-image:
    repeating-linear-gradient(
      to bottom,
      rgba(255, 255, 255, 0.04) 0,
      rgba(255, 255, 255, 0.04) 1px,
      transparent 1px,
      transparent 32px
    );
  color: #f4f1e8;
}

.auth__seal {
  width: 44px;
  height: 44px;
  display: grid;
  place-items: center;
  border: 1px solid rgba(244, 241, 232, 0.55);
  border-radius: 4px;
  font-family: var(--font-display);
  font-size: 22px;
  color: #e8c9bd;
  letter-spacing: 0;
}

.auth__wordmark {
  font-size: clamp(40px, 5vw, 60px);
  letter-spacing: 0.12em;
  color: #fbf8f0;
}

.auth__tagline {
  font-family: var(--font-display);
  font-size: 17px;
  line-height: 1.9;
  color: rgba(244, 241, 232, 0.72);
}

.auth__foot {
  position: absolute;
  left: 48px;
  bottom: 40px;
  font-size: 12px;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: rgba(244, 241, 232, 0.4);
}

.auth__panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 48px 24px;
  gap: 20px;
}

.auth__card {
  width: min(420px, 100%);
  padding: 36px 32px 32px;
}

.auth__head {
  margin-bottom: 24px;
}

.auth__title {
  font-size: 26px;
}

.auth__subtitle {
  margin-top: 6px;
  font-size: 13.5px;
  color: var(--ink-soft);
}

@media (max-width: 860px) {
  .auth {
    grid-template-columns: 1fr;
  }

  .auth__brand {
    padding: 32px 24px;
    gap: 10px;
    justify-content: flex-start;
  }

  .auth__seal {
    width: 36px;
    height: 36px;
    font-size: 18px;
  }

  .auth__wordmark {
    font-size: 32px;
  }

  .auth__tagline {
    font-size: 14px;
  }

  .auth__foot {
    display: none;
  }

  .auth__panel {
    padding: 28px 20px 56px;
  }

  .auth__card {
    padding: 26px 22px 24px;
  }
}
</style>
