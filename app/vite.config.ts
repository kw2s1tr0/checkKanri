import devServer from '@hono/vite-dev-server'
import { defineConfig } from 'vite'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [devServer()],
  server: { host: '0.0.0.0', port: 3000, strictPort: true },
  resolve: { tsconfigPaths: true },
  build: isSsrBuild ? {
    outDir: 'dist/server',
  } : {
    outDir: 'dist/client',
    manifest: true,
    rolldownOptions: {
      input: ['src/assets/ts/app.ts', 'src/assets/css/app.css'],
    },
  },
}))
