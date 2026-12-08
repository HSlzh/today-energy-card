import { createApp } from 'vue'
import './style.css'
import './theme.css'
import App from './App.vue'

createApp(App).mount('#app')

// 生产构建下注册 Service Worker：可安装到桌面/主屏，断网也能打开
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {})
  })
}
