import { cn } from 'cn/vite'

export const classTables = () => {
  return cn({
    content: ['src/**/*.{ts,tsx}'],
    css: 'src/styles.css',
    out: 'src/lib/cn-tables.ts'
  })
}
