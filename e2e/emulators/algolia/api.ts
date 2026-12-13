import { HttpResponse } from 'msw/http'
import { z } from 'zod'
import type { ErrorBase } from '@algolia/client-search'
import { HTTP_STATUS } from '~/constants/http'
import { E2E_ENV } from '../../env'

export class AlgoliaApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'AlgoliaApiError'
    this.status = status
  }
}

export const refuse = (message: string): never => {
  throw new AlgoliaApiError(HTTP_STATUS.BAD_REQUEST, message)
}

export const refuseUnimplemented = (feature: string): never => {
  const message = `The Algolia emulator does not implement ${feature}: add it to e2e/emulators/algolia, shaped like the real API`
  console.error(`[emulator] ${message}`)

  return refuse(message)
}

export const answerError = (status: number, message: string) => {
  return HttpResponse.json({ message, status } satisfies ErrorBase, {
    status
  })
}

export const answerAlgoliaCall = async (
  answer: () => Promise<Response> | Response
) => {
  try {
    return await answer()
  } catch (error) {
    if (error instanceof AlgoliaApiError) {
      return answerError(error.status, error.message)
    }

    throw error
  }
}

const refuseIssues = (error: z.ZodError, where: string): never => {
  const unknownKeys = error.issues.flatMap((issue) => {
    return issue.code === 'unrecognized_keys'
      ? issue.keys.map((key) => {
          return [...issue.path, key].join('.')
        })
      : []
  })

  if (unknownKeys.length > 0) {
    return refuseUnimplemented(`the ${where} ${unknownKeys.join(', ')}`)
  }

  return refuse(`Invalid ${where}: ${z.prettifyError(error)}`)
}

const parseWith = <TSchema extends z.ZodType>(
  schema: TSchema,
  value: unknown,
  where: string
): z.output<TSchema> => {
  const parsed = schema.safeParse(value)

  return parsed.success ? parsed.data : refuseIssues(parsed.error, where)
}

export const readBody = async <TSchema extends z.ZodType>(
  request: Request,
  schema: TSchema
): Promise<z.output<TSchema>> => {
  const body: unknown = await request.json().catch(() => {
    return refuse('Invalid JSON body')
  })

  return parseWith(schema, body, 'body')
}

type KeyRight = 'search' | 'write' | 'events' | 'usage'

const KEY_RIGHTS = new Map<string, readonly KeyRight[]>([
  [E2E_ENV.ALGOLIA_ADMIN_KEY, ['search', 'write', 'events', 'usage']],
  [E2E_ENV.ALGOLIA_SEARCH_KEY, ['search']],
  [E2E_ENV.VITE_ALGOLIA_INSIGHTS_KEY, ['events']]
])

const readCredential = (request: Request, name: string) => {
  return (
    request.headers.get(name) ?? new URL(request.url).searchParams.get(name)
  )
}

export const readKeyRights = (request: Request): readonly KeyRight[] | null => {
  if (
    readCredential(request, 'x-algolia-application-id') !==
    E2E_ENV.VITE_ALGOLIA_APP_ID
  ) {
    return null
  }

  return (
    KEY_RIGHTS.get(readCredential(request, 'x-algolia-api-key') ?? '') ?? null
  )
}

export const authorize = (request: Request, right: KeyRight) => {
  const rights = readKeyRights(request)

  if (!rights) {
    throw new AlgoliaApiError(
      HTTP_STATUS.FORBIDDEN,
      'Invalid Application-ID or API key'
    )
  }

  if (!rights.includes(right)) {
    throw new AlgoliaApiError(
      HTTP_STATUS.FORBIDDEN,
      'Method not allowed with this API key'
    )
  }
}
