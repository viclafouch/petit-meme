import { build, type Rolldown } from 'vite'
import { describe, expect, it } from 'vitest'
import { hlsChunkUrl } from '../hls-chunk-url'

const ENTRY = 'virtual:entry'

const buildEntry = async (code: string) => {
  const result = await build({
    configFile: false,
    logLevel: 'silent',
    build: { write: false, rolldownOptions: { input: ENTRY } },
    plugins: [
      hlsChunkUrl(),
      {
        name: 'entry',
        resolveId: (id) => {
          return id === ENTRY ? id : null
        },
        load: (id) => {
          return id === ENTRY ? code : null
        }
      }
    ]
  })

  return [result].flat().flatMap((bundle) => {
    return 'output' in bundle ? bundle.output : []
  })
}

const matchIsEntry = (file: Rolldown.OutputAsset | Rolldown.OutputChunk) => {
  return file.type === 'chunk' && file.isEntry
}

describe('hlsChunkUrl', () => {
  it('should emit the URL of the chunk the dynamic import loads', async () => {
    const files = await buildEntry(`
      console.log(HLS_CHUNK_URL)
      import('hls.js/light').then(console.log)
    `)
    const entry = files.find(matchIsEntry)
    const hlsFiles = files.filter(({ fileName }) => {
      return fileName.includes('hls.light')
    })

    expect(hlsFiles).toHaveLength(1)
    expect(entry).toHaveProperty(
      'code',
      expect.stringContaining(`console.log(\`/${hlsFiles[0]?.fileName}\`)`)
    )
  })

  it('should fail the build when no chunk holds hls.js', async () => {
    await expect(buildEntry('console.log(HLS_CHUNK_URL)')).rejects.toThrow(
      'No hls.js chunk'
    )
  })
})
