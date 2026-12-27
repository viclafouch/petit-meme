import React from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import {
  type Column,
  type Header,
  type ReactTable,
  type RowData,
  type SortDirection,
  FlexRender
} from '@tanstack/react-table'
import { Button } from '~/components/ui/button'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow
} from '~/components/ui/table'
import type { AdminTableFeatures } from '~/routes/admin/-lib/table'

type SortIconProps = {
  direction: SortDirection | false
}

const SortIcon = ({ direction }: SortIconProps) => {
  if (direction === 'asc') {
    return <ArrowUp className="size-4" />
  }

  if (direction === 'desc') {
    return <ArrowDown className="size-4" />
  }

  return <ArrowUpDown className="size-4 opacity-50" />
}

const SORT_ARIA_MAP = {
  asc: 'ascending',
  desc: 'descending'
} as const satisfies Record<SortDirection, string>

const SORT_ANNOUNCEMENT_MAP = {
  asc: 'croissant',
  desc: 'décroissant'
} as const satisfies Record<SortDirection, string>

const getColumnLabel = <TData extends RowData>(
  column: Column<AdminTableFeatures, TData>
) => {
  const { header } = column.columnDef

  return typeof header === 'string' ? header : column.id
}

const getAriaSortValue = <TData extends RowData>(
  header: Header<AdminTableFeatures, TData>
) => {
  const sortDirection = header.column.getIsSorted()

  return sortDirection === false ? undefined : SORT_ARIA_MAP[sortDirection]
}

const getSortAnnouncement = <TData extends RowData>(
  table: ReactTable<AdminTableFeatures, TData>
) => {
  const [sorting] = table.state.sorting

  if (!sorting) {
    return ''
  }

  const column = table.getColumn(sorting.id)

  if (!column) {
    return ''
  }

  const direction = sorting.desc ? 'desc' : 'asc'

  return `Trié par ${getColumnLabel(column)}, ${SORT_ANNOUNCEMENT_MAP[direction]}`
}

type SortableHeaderProps<TData extends RowData> = {
  header: Header<AdminTableFeatures, TData>
  sortDirection: SortDirection | false
}

const SortableHeader = <TData extends RowData>({
  header,
  sortDirection
}: SortableHeaderProps<TData>) => {
  const canSort = header.column.getCanSort()

  if (!canSort) {
    return <FlexRender header={header} />
  }

  return (
    <button
      type="button"
      className="flex min-h-11 items-center gap-1 py-2 transition-colors hover:text-foreground"
      onClick={header.column.getToggleSortingHandler()}
    >
      <FlexRender header={header} />
      <SortIcon direction={sortDirection} />
    </button>
  )
}

type PaginationFooterProps<TData extends RowData> = {
  table: ReactTable<AdminTableFeatures, TData>
}

const PaginationFooter = <TData extends RowData>({
  table
}: PaginationFooterProps<TData>) => {
  const currentPage = table.state.pagination.pageIndex + 1
  const totalPages = table.getPageCount()

  return (
    <TableFooter>
      <TableRow>
        <TableCell colSpan={table.getAllColumns().length}>
          <div className="flex items-center justify-between">
            <span
              className="text-sm text-muted-foreground"
              aria-live="polite"
              aria-atomic="true"
            >
              Page {currentPage} sur {totalPages}
            </span>
            <nav aria-label="Pagination de la table" className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  table.previousPage()
                }}
                disabled={!table.getCanPreviousPage()}
                aria-label="Page précédente"
              >
                Précédent
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  table.nextPage()
                }}
                disabled={!table.getCanNextPage()}
                aria-label="Page suivante"
              >
                Suivant
              </Button>
            </nav>
          </div>
        </TableCell>
      </TableRow>
    </TableFooter>
  )
}

type AdminTableProps<TData extends RowData> = {
  table: ReactTable<AdminTableFeatures, TData>
  caption?: string
}

export const AdminTable = <TData extends RowData>({
  table,
  caption
}: AdminTableProps<TData>) => {
  const hasPagination = table.getPageCount() > 0
  const captionId = React.useId()

  return (
    <div className="w-full overflow-hidden rounded-lg border">
      <output className="sr-only">{getSortAnnouncement(table)}</output>
      <Table scrollRegionLabelledBy={caption ? captionId : undefined}>
        {caption ? (
          <TableCaption id={captionId} className="sr-only">
            {caption}
          </TableCaption>
        ) : null}
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => {
            return (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => {
                  return (
                    <TableHead
                      key={header.id}
                      colSpan={header.colSpan}
                      aria-sort={getAriaSortValue(header)}
                    >
                      {header.isPlaceholder ? null : (
                        <SortableHeader
                          header={header}
                          sortDirection={header.column.getIsSorted()}
                        />
                      )}
                    </TableHead>
                  )
                })}
              </TableRow>
            )
          })}
        </TableHeader>
        <TableBody className="**:data-[slot=table-cell]:first:w-8">
          {table.getRowModel().rows.length > 0 ? (
            table.getRowModel().rows.map((row) => {
              return (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    return (
                      <TableCell key={cell.id}>
                        <FlexRender cell={cell} />
                      </TableCell>
                    )
                  })}
                </TableRow>
              )
            })
          ) : (
            <TableRow>
              <TableCell
                colSpan={table.getAllColumns().length}
                className="h-24 text-center"
              >
                Aucun résultat.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
        {hasPagination ? <PaginationFooter table={table} /> : null}
      </Table>
    </div>
  )
}
