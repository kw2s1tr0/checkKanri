import { Layout } from '@/views/layouts/Layout'

type Link = { name: string; href: string }

type Props = {
  title: string
  breadcrumbs: Link[]
  next?: Link
  question?: string
}

export function CheckView({ title, breadcrumbs, next, question }: Props) {
  return (
    <Layout title={title + " | 閉店チェック"}>
      <main class="check">
        <nav class="breadcrumbs" aria-label="パンくず">
          {breadcrumbs.map(item => (
            <span><a href={item.href}>{item.name}</a> / </span>
          ))}
          <span aria-current="page">{title}</span>
        </nav>
        <header class="header">
          <h1>{title}</h1>
          <button type="button" data-print="">印刷</button>
        </header>
        {next && <a class="card" href={next.href}>{next.name}</a>}
        {question && <p class="card">{question}</p>}
      </main>
    </Layout>
  )
}
