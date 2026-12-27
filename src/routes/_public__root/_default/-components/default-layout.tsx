import { Outlet } from '@tanstack/react-router'
import { Container } from '~/components/ui/container'

export const DefaultLayout = () => {
  return (
    <div className="flex flex-1 flex-col pt-10 pb-10 sm:pt-12">
      <Container className="flex flex-1 flex-col">
        <Outlet />
      </Container>
    </div>
  )
}
