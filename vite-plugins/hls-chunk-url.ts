import type { Plugin } from 'vite'

const URL_PLACEHOLDER = '__HLS_CHUNK_URL__'

const HLS_CHUNK_FILE = /\/hls\.light-/u

export const hlsChunkUrl = (): Plugin => {
  return {
    name: 'hls-chunk-url',
    config: (_config, { command }) => {
      return {
        define: {
          HLS_CHUNK_URL: JSON.stringify(
            command === 'build' ? URL_PLACEHOLDER : ''
          )
        }
      }
    },
    renderChunk(code, { dynamicImports }) {
      if (!code.includes(URL_PLACEHOLDER)) {
        return null
      }

      const hlsChunkFile = dynamicImports.find((fileName) => {
        return HLS_CHUNK_FILE.test(fileName)
      })

      if (hlsChunkFile === undefined) {
        return this.error('No hls.js chunk beside the code that preloads it')
      }

      return {
        code: code.replaceAll(URL_PLACEHOLDER, `/${hlsChunkFile}`),
        map: null
      }
    }
  }
}
