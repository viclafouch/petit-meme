import type React from 'react'
import { ChevronLeftIcon, ChevronRightIcon, EllipsisIcon } from 'lucide-react'
import { Link, type LinkProps } from '@tanstack/react-router'
import type { Button } from '~/components/ui/button'
import { buttonVariants } from '~/components/ui/button-variants'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type PaginationProps = React.ComponentProps<'nav'>

const Pagination = ({ className, ...props }: PaginationProps) => {
  return (
    <nav
      role="navigation"
      aria-label={m.common_pagination()}
      data-slot="pagination"
      className={cn('mx-auto flex w-full justify-center', className)}
      {...props}
    />
  )
}

type PaginationContentProps = React.ComponentProps<'ul'>

const PaginationContent = ({ className, ...props }: PaginationContentProps) => {
  return (
    <ul
      data-slot="pagination-content"
      className={cn('flex flex-row items-center gap-1', className)}
      {...props}
    />
  )
}

type PaginationItemProps = React.ComponentProps<'li'>

const PaginationItem = ({ ...props }: PaginationItemProps) => {
  return <li data-slot="pagination-item" {...props} />
}

type PaginationLinkProps = {
  isActive?: boolean
  className?: string
  size: React.ComponentProps<typeof Button>['size']
} & LinkProps

const PaginationLink = ({
  isActive,
  size,
  className,
  ...props
}: PaginationLinkProps) => {
  return (
    <Link
      aria-current={isActive ? 'page' : undefined}
      data-slot="pagination-link"
      data-active={isActive}
      className={cn(
        buttonVariants({
          variant: isActive ? 'outline' : 'ghost',
          size
        }),
        className
      )}
      {...props}
    />
  )
}

type PaginationPreviousProps = React.ComponentProps<typeof PaginationLink>

const PaginationPrevious = ({
  className,
  ...props
}: PaginationPreviousProps) => {
  return (
    <PaginationLink
      aria-label={m.common_previous_page()}
      className={cn('gap-1 px-2.5 sm:pl-2.5', className)}
      {...props}
    >
      <ChevronLeftIcon />
      <span className="hidden sm:block">{m.common_previous()}</span>
    </PaginationLink>
  )
}

type PaginationNextProps = React.ComponentProps<typeof PaginationLink>

const PaginationNext = ({ className, ...props }: PaginationNextProps) => {
  return (
    <PaginationLink
      aria-label={m.common_next_page()}
      className={cn('gap-1 px-2.5 sm:pr-2.5', className)}
      {...props}
    >
      <span className="hidden sm:block">{m.common_next()}</span>
      <ChevronRightIcon />
    </PaginationLink>
  )
}

type PaginationEllipsisProps = React.ComponentProps<'span'>

const PaginationEllipsis = ({
  className,
  ...props
}: PaginationEllipsisProps) => {
  return (
    <span
      aria-hidden
      data-slot="pagination-ellipsis"
      className={cn('flex size-9 items-center justify-center', className)}
      {...props}
    >
      <EllipsisIcon className="size-4" />
      <span className="sr-only">{m.common_more_pages()}</span>
    </span>
  )
}

export {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious
}
