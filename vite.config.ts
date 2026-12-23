import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Tauri 约定：固定端口 + 不清理终端输出
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // 忽略 Rust 编译产物目录，避免监视器与 cargo 写文件冲突（EBUSY）
      ignored: ['**/src-tauri/**'],
    },
  },
  build: {
    target: 'chrome105',
    outDir: 'dist',
  },
});
