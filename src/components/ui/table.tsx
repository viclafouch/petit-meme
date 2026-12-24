import type React from 'react'
import { cn } from '~/lib/utils'

type TableProps = React.ComponentProps<'table'> & {
  scrollRegionLabelledBy?: string
}

const Table = ({ className, scrollRegionLabelledBy, ...props }: TableProps) => {
  const scrollRegionProps = scrollRegionLabelledBy
    ? {
        role: 'region',
        tabIndex: 0,
        'aria-labelledby': scrollRegionLabelledBy
      }
    : {}

  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      {...scrollRegionProps}
    >
      <table
        data-slot="table"
        className={cn('w-full caption-bottom text-sm', className)}
        {...props}
      />
    </div>
  )
}

type TableHeaderProps = React.ComponentProps<'thead'>

const TableHeader = ({ className, ...props }: TableHeaderProps) => {
  return (
    <thead
      data-slot="table-header"
      className={cn('[&_tr]:border-b', className)}
      {...props}
    />
  )
}

type TableBodyProps = React.ComponentProps<'tbody'>

const TableBody = ({ className, ...props }: TableBodyProps) => {
  return (
    <tbody
      data-slot="table-body"
      className={cn('[&_tr:last-child]:border-0', className)}
      {...props}
    />
  )
}

type TableFooterProps = React.ComponentProps<'tfoot'>

const TableFooter = ({ className, ...props }: TableFooterProps) => {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        'bg-muted/50 border-t font-medium [&>tr]:last:border-b-0',
        className
      )}
      {...props}
    />
  )
}

type TableRowProps = React.ComponentProps<'tr'>

const TableRow = ({ className, ...props }: TableRowProps) => {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        'hover:bg-muted/50 data-[state=selected]:bg-muted border-b transition-colors',
        className
      )}
      {...props}
    />
  )
}

type TableHeadProps = React.ComponentProps<'th'>

const TableHead = ({ className, scope = 'col', ...props }: TableHeadProps) => {
  return (
    <th
      data-slot="table-head"
      scope={scope}
      className={cn(
        'text-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className
      )}
      {...props}
    />
  )
}

type TableCellProps = React.ComponentProps<'td'>

const TableCell = ({ className, ...props }: TableCellProps) => {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        'p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]',
        className
      )}
      {...props}
    />
  )
}

type TableCaptionProps = React.ComponentProps<'caption'>

const TableCaption = ({ className, ...props }: TableCaptionProps) => {
  return (
    <caption
      data-slot="table-caption"
      className={cn('text-muted-foreground mt-4 text-sm', className)}
      {...props}
    />
  )
}

export {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
}
