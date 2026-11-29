import type React from 'react'
import { Container } from '~/components/ui/container'
import { PageHeader } from '~/routes/admin/-components/page-header'

type AdminListPageProps = {
  title: string
  children: React.ReactNode
}

export const AdminListPage = ({ title, children }: AdminListPageProps) => {
  return (
    <Container>
      <PageHeader title={title} />
      <div className="flex flex-col gap-6 py-6">{children}</div>
    </Container>
  )
}
