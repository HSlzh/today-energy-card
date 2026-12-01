import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

// https://vite.dev/config/
// base 设为 GitHub Pages 子路径，部署到 https://hslzh.github.io/today-energy-card/
export default defineConfig({
  plugins: [vue()],
  base: './',  // 相对路径，确保在任何子路径下都能加载
})
