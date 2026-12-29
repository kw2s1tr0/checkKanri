import { Hono } from 'hono'
import { CheckView } from '@/views/check'

// DB接続までのデモ用。先頭が実行、その下がセクション。
const hierarchy = [
  { id: '4cb5ae2d-2487-49de-a248-b63f0c9f46c0', name: '閉店チェック' },
  { id: '88c9fe16-b2c8-4a9d-9d30-34e622a2b646', name: '戸締まり' },
  { id: 'd8b6c765-d823-4003-823c-e4339c02c8fb', name: '入口' },
]

function pathTo(depth: number) {
  return '/check/' + hierarchy.slice(0, depth).map(item => item.id).join('/')
}

export const demoQuestionPath = pathTo(hierarchy.length)

export function checkController() {
  const app = new Hono()

  app.on('GET', ['/:runId', '/:runId/*'], (c) => {
    const ids = c.req.path.slice('/check/'.length).split('/')
    if (ids.some((id, index) => hierarchy[index]?.id !== id)) {
      return c.notFound()
    }

    const depth = ids.length
    const current = hierarchy[depth - 1]
    const next = hierarchy[depth]

    const breadcrumbs = hierarchy.slice(0, depth - 1).map((item, index) => ({
      name: item.name,
      href: pathTo(index + 1),
    }))

    return c.render(
      CheckView({
        title: current.name,
        breadcrumbs,
        next: next && { name: next.name, href: pathTo(depth + 1) },
        question: next ? undefined : '入口を施錠しましたか？',
      }),
      { title: current.name + ' | 閉店チェック' }
    )
  })

  return app
}
