import { setResponseStatus } from '@tanstack/react-start/server'
import { HTTP_STATUS } from '~/constants/http'

export type HttpStatus = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS]

export const throwWithStatus = (status: HttpStatus, error: Error): never => {
  setResponseStatus(status)
  throw error
}

export const throwNotFound = (message: string): never => {
  return throwWithStatus(HTTP_STATUS.NOT_FOUND, new Error(message))
}

export const throwUnprocessable = (message: string): never => {
  return throwWithStatus(HTTP_STATUS.UNPROCESSABLE_CONTENT, new Error(message))
}
