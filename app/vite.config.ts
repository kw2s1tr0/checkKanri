import { globSync } from 'node:fs'
import devServer from '@hono/vite-dev-server'
import { type ConfigEnv, defineConfig, normalizePath, type Rolldown, type UserConfig } from 'vite'

export default defineConfig(({ isSsrBuild }: ConfigEnv): UserConfig => {
  const config: UserConfig = {
    plugins: [
      devServer(),
      // CSS modules used only by SSR must still be included in the client stylesheet.
      !isSsrBuild && {
        name: 'keep-css-modules',
        apply: 'build',
        enforce: 'post',
        transform(code: string, id: string): Rolldown.TransformResult {
          if (id.endsWith('.module.css')) {
            const result: Rolldown.TransformResult = {
              code,
              map: null,
              moduleSideEffects: 'no-treeshake',
            }
            return result
          }
        },
      },
    ],
    server: { host: '0.0.0.0', port: 3000, strictPort: true },
    resolve: { tsconfigPaths: true },
    build: isSsrBuild
      ? {
          outDir: 'dist/server',
        }
      : {
          outDir: 'dist/client',
          manifest: true,
          cssCodeSplit: false,
          rolldownOptions: {
            /** HTMXの配布済みESMに含まれるeval警告だけを省略する。 */
            onLog(level, log, defaultHandler): void {
              if (
                level === 'warn' &&
                log.code === 'EVAL' &&
                log.id &&
                normalizePath(log.id).endsWith('/node_modules/htmx.org/dist/htmx.esm.js')
              ) {
                return
              }
              defaultHandler(level, log)
            },
            input: [
              'src/views/css.ts',
              'src/views/app.ts',
              ...globSync('src/views/**/*.client.ts')
                .map((path) => path.replaceAll('\\', '/'))
                .sort(),
            ],
          },
        },
  }

  return config
})
