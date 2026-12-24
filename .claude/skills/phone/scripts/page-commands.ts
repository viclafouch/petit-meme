import { z } from 'zod'
import { requireArgument } from './command-line.ts'
import type { PageValue } from './page-connection.ts'
import {
  assignExpression,
  cleanStateExpression,
  LOADED,
  printChangedFrames,
  viewportFramesExpression,
  withReloadMark
} from './page-state.ts'

type CreatePageCommandsParams = {
  evaluate: (urlPart: string, expression: string) => Promise<PageValue>
  startNavigation: (urlPart: string, expression: string) => Promise<PageValue>
}

export const createPageCommands = ({
  evaluate,
  startNavigation
}: CreatePageCommandsParams) => {
  const goTo = async (urlPart: string, url: string) => {
    await startNavigation(urlPart, assignExpression(url))
    await evaluate(url, LOADED)
    console.log(`went to ${url}`)
  }

  return {
    goto: async ([urlPart, url]: string[]) => {
      await goTo(
        requireArgument(urlPart, 'url-part'),
        requireArgument(url, 'url')
      )
    },
    'clean-state': async ([urlPartArgument, stateFile]: string[]) => {
      const urlPart = requireArgument(urlPartArgument, 'url-part')
      const expression = cleanStateExpression(
        requireArgument(stateFile, 'file')
      )
      const href = z.string().parse(await evaluate(urlPart, expression))
      await goTo(urlPart, withReloadMark(href))
      console.log(`clean visitor state applied on ${new URL(href).origin}`)
    },
    eval: async ([urlPart, expression]: string[]) => {
      const value = await evaluate(
        requireArgument(urlPart, 'url-part'),
        requireArgument(expression, 'expression')
      )
      console.log(JSON.stringify(value, null, 1))
    },
    frames: async ([urlPart, durationMs = '3000']: string[]) => {
      printChangedFrames(
        await evaluate(
          requireArgument(urlPart, 'url-part'),
          viewportFramesExpression(durationMs)
        )
      )
    }
  }
}
