import { asset } from '@/views/asset'

type Props = {
  src: string
}

export function Script({ src }: Props) {
  return <script type="module" src={asset(src)}></script>
}
