import { globSync } from 'node:fs'
import devServer from '@hono/vite-dev-server'
import { defineConfig } from 'vite'

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [
    devServer(),
    // CSS modules used only by SSR must still be included in the client stylesheet.
    !isSsrBuild && {
      name: 'keep-css-modules',
      apply: 'build',
      enforce: 'post',
      transform(code, id) {
        if (id.endsWith('.module.css')) {
          return { code, map: null, moduleSideEffects: 'no-treeshake' }
        }
      },
    },
  ],
  server: { host: '0.0.0.0', port: 3000, strictPort: true },
  resolve: { tsconfigPaths: true },
  build: isSsrBuild ? {
    outDir: 'dist/server',
  } : {
    outDir: 'dist/client',
    manifest: true,
    cssCodeSplit: false,
    rolldownOptions: {
      input: [
        'src/views/css.ts',
        'src/views/app.ts',
        ...globSync('src/views/**/*.client.ts').map(path => path.replaceAll('\\', '/')).sort(),
      ],
    },
  },
}))
