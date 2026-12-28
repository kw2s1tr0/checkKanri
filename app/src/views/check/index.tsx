import { Layout } from '@/views/layouts/Layout'
import { Script } from '@/views/components/Script'
import styles from './index.module.css'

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
      <main class={styles.check}>
        <nav class={styles.breadcrumbs} aria-label="パンくず">
          {breadcrumbs.map(item => (
            <span><a href={item.href}>{item.name}</a> / </span>
          ))}
          <span aria-current="page">{title}</span>
        </nav>
        <header class={styles.header}>
          <h1>{title}</h1>
          <button type="button" data-check-print="">印刷</button>
        </header>
        {next && <a class={styles.card} href={next.href}>{next.name}</a>}
        {question && <p class={styles.card}>{question}</p>}
      </main>
      <Script src="src/views/check/index.client.ts" />
    </Layout>
  )
}
