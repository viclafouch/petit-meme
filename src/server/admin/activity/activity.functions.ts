import { or } from '@prisma/orm-postgres/orm-client'
import { createServerFn } from '@tanstack/react-start'
import {
  ACTIVITY_FILTERS_SCHEMA,
  type ActivityFilters
} from '~/constants/activity'
import { DASHBOARD_FEED_SIZE } from '~/constants/admin'
import { db } from '~/db/client.server'
import { toContainsPattern } from '~/db/like-pattern.server'
import {
  findActivityPage,
  withActivityRow
} from '~/server/admin/activity/activity.server'
import { adminRequiredMiddleware } from '~/server/auth/auth.middleware'

const buildFilteredActivity = ({ types, scope, search }: ActivityFilters) => {
  return db.orm.public.ActivityEvent.with((events) => {
    return scope === 'anonymous' && events.where({ userId: null })
  })
    .with((events) => {
      return (
        scope === 'users' &&
        events.where((event) => {
          return event.userId.isNotNull()
        })
      )
    })
    .with((events) => {
      return (
        types !== undefined &&
        types.length > 0 &&
        events.where((event) => {
          return event.type.in(types)
        })
      )
    })
    .with((events) => {
      return (
        search &&
        events.where((event) => {
          return or(
            event.ipAddress.like(toContainsPattern(search)),
            event.user.some((user) => {
              return user.email.ilike(toContainsPattern(search))
            })
          )
        })
      )
    })
}

export const listAdminActivity = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .validator(ACTIVITY_FILTERS_SCHEMA)
  .handler(({ data }) => {
    return findActivityPage({
      events: buildFilteredActivity(data),
      page: data.page
    })
  })

export const listAdminRecentActivity = createServerFn({ method: 'GET' })
  .middleware([adminRequiredMiddleware])
  .handler(() => {
    return db.orm.public.ActivityEvent.with(withActivityRow)
      .orderBy((event) => {
        return event.createdAt.desc()
      })
      .limit(DASHBOARD_FEED_SIZE)
      .all()
      .toArray()
  })
