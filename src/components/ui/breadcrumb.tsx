import type React from 'react'
import { ChevronRightIcon, EllipsisIcon } from 'lucide-react'
import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from '~/lib/utils'
import { m } from '~/paraglide/messages'

type BreadcrumbProps = React.ComponentProps<'nav'>

const Breadcrumb = ({ className, ...props }: BreadcrumbProps) => {
  return (
    <nav
      aria-label={m.common_breadcrumb()}
      data-slot="breadcrumb"
      className={cn(className)}
      {...props}
    />
  )
}

type BreadcrumbListProps = React.ComponentProps<'ol'>

const BreadcrumbList = ({ className, ...props }: BreadcrumbListProps) => {
  return (
    <ol
      data-slot="breadcrumb-list"
      className={cn(
        'flex items-center gap-1.5 text-sm wrap-break-word text-muted-foreground sm:gap-2.5',
        className
      )}
      {...props}
    />
  )
}

type BreadcrumbItemProps = React.ComponentProps<'li'>

const BreadcrumbItem = ({ className, ...props }: BreadcrumbItemProps) => {
  return (
    <li
      data-slot="breadcrumb-item"
      className={cn('inline-flex items-center gap-1.5 sm:gap-2.5', className)}
      {...props}
    />
  )
}

type BreadcrumbLinkProps = useRender.ComponentProps<'a'>

function BreadcrumbLink({ className, render, ...props }: BreadcrumbLinkProps) {
  return useRender({
    defaultTagName: 'a',
    props: mergeProps<'a'>(
      {
        className: cn('transition-colors hover:text-foreground', className)
      },
      props
    ),
    render,
    state: {
      slot: 'breadcrumb-link'
    }
  })
}

type BreadcrumbPageProps = useRender.ComponentProps<'a'>

function BreadcrumbPage({ className, render, ...props }: BreadcrumbPageProps) {
  return useRender({
    defaultTagName: 'a',
    props: mergeProps<'a'>(
      {
        'aria-current': 'page',
        className: cn('font-normal text-foreground', className)
      },
      props
    ),
    render,
    state: {
      slot: 'breadcrumb-page'
    }
  })
}

type BreadcrumbSeparatorProps = React.ComponentProps<'span'>

const BreadcrumbSeparator = ({
  children,
  className,
  ...props
}: BreadcrumbSeparatorProps) => {
  return (
    <span
      data-slot="breadcrumb-separator"
      aria-hidden="true"
      className={cn('[&>svg]:size-3.5', className)}
      {...props}
    >
      {children ?? <ChevronRightIcon />}
    </span>
  )
}

type BreadcrumbEllipsisProps = React.ComponentProps<'span'>

const BreadcrumbEllipsis = ({
  className,
  ...props
}: BreadcrumbEllipsisProps) => {
  return (
    <span
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      aria-hidden="true"
      className={cn(
        'flex size-5 items-center justify-center [&>svg]:size-4',
        className
      )}
      {...props}
    >
      <EllipsisIcon />
      <span className="sr-only">More</span>
    </span>
  )
}

export {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
}
