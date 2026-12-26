import { beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadBlob, matchIsBlobShareable, shareBlob } from '~/lib/download'
import { deliverMemeBlob, exportMeme } from '~/lib/meme-export'
import { keepaliveServerFnFetch } from '~/lib/server-fn-fetch'
import {
  getMemeExportFile,
  recordMemeExport
} from '~/server/meme/meme.functions'

vi.mock(import('~/server/meme/meme.functions'), () => {
  return {
    getMemeExportFile: vi.fn<typeof getMemeExportFile>(),
    recordMemeExport: vi.fn<typeof recordMemeExport>()
  }
})

vi.mock(import('~/lib/download'), () => {
  return {
    downloadBlob: vi.fn<typeof downloadBlob>(),
    matchIsBlobShareable: vi.fn<typeof matchIsBlobShareable>(() => {
      return true
    }),
    shareBlob: vi.fn<typeof shareBlob>(async () => {
      return true
    })
  }
})

const MEME = { id: 'meme-1', title: 'Coucou' }
const BLOB = new Blob(['sound'], { type: 'audio/mpeg' })

describe('exportMeme', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getMemeExportFile).mockResolvedValue(new Response(BLOB))
  })

  it('should count the export once it reaches the User', async () => {
    const wasExported = await exportMeme({
      meme: MEME,
      mode: 'download',
      format: 'mp4',
      queryID: 'query-1'
    })

    expect(wasExported).toBe(true)
    expect(recordMemeExport).toHaveBeenCalledExactlyOnceWith({
      data: {
        memeId: 'meme-1',
        action: 'download',
        conversion: {
          deliveredMode: 'download',
          format: 'mp4',
          queryID: 'query-1'
        }
      },
      fetch: keepaliveServerFnFetch
    })
  })

  it('should name the conversion a download when the share falls back to a download', async () => {
    vi.mocked(matchIsBlobShareable).mockReturnValueOnce(false)

    await exportMeme({ meme: MEME, mode: 'share', format: 'mp3' })

    expect(recordMemeExport).toHaveBeenCalledExactlyOnceWith({
      data: {
        memeId: 'meme-1',
        action: 'share',
        conversion: { deliveredMode: 'download', format: 'mp3' }
      },
      fetch: keepaliveServerFnFetch
    })
  })

  it('should count nothing when the file is refused', async () => {
    vi.mocked(getMemeExportFile).mockRejectedValueOnce(new Error('refused'))

    await expect(
      exportMeme({ meme: MEME, mode: 'download', format: 'mp4' })
    ).rejects.toThrow('refused')
    expect(recordMemeExport).not.toHaveBeenCalled()
  })

  it('should count nothing when the User cancels the share', async () => {
    vi.mocked(shareBlob).mockResolvedValueOnce(false)

    const wasExported = await exportMeme({
      meme: MEME,
      mode: 'share',
      format: 'mp4'
    })

    expect(wasExported).toBe(false)
    expect(recordMemeExport).not.toHaveBeenCalled()
  })
})

describe('deliverMemeBlob', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should download the file when the browser cannot share it', async () => {
    vi.mocked(matchIsBlobShareable).mockReturnValueOnce(false)

    const deliveredMode = await deliverMemeBlob({
      blob: BLOB,
      title: 'Coucou',
      mode: 'share',
      format: 'mp4'
    })

    expect(deliveredMode).toBe('download')
    expect(shareBlob).not.toHaveBeenCalled()
    expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(BLOB, 'Coucou.mp4')
  })
})
