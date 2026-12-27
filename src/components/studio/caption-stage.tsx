import React from 'react'
import { MediaProvider } from 'media-chrome/react/media-store'
import { queryOptions, usePrefetchQuery, useQuery } from '@tanstack/react-query'
import { MemePlayer, MemePlayerTransport } from '~/components/meme/meme-player'
import { useMemeHls } from '~/components/meme/use-meme-hls'
import {
  CAPTION_SLOT_LABELS,
  CAPTION_TEXT_MAX_LENGTH,
  type Caption,
  type CaptionSlot,
  type StudioMeme
} from '~/constants/studio'
import { WATERMARK_ASSET_PATH } from '~/constants/watermark'
import {
  getCaptionLook,
  getCaptionStrokeWidth,
  listFilledCaptionSlots
} from '~/helpers/caption'
import {
  estimateCaptionText,
  getBlockTop,
  layoutCaption,
  type CaptionBlockLayout,
  type CaptionLayout
} from '~/helpers/caption-layout'
import { getWatermarkBox } from '~/helpers/watermark'
import { useResizeObserver } from '~/hooks/use-resize-observer'
import { buildVideoImageUrl } from '~/lib/bunny-public-urls'
import {
  loadCaptionFonts,
  measureCaptionText
} from '~/lib/studio/caption-canvas'
import { getMemePlaybackUrlQueryOpts } from '~/queries/meme'

const CARET_LINE_TEXT = '\u200B'
const IOS_NO_ZOOM_FONT_PX = 16
const CAPTION_INNER_WIDTH_RATIO = 0.9
const PERCENT = 100
const NO_OPEN_SLOTS: CaptionSlot[] = []
const KEPT_VISIBLE_BY_THE_PLAYER = { noautohide: '' } as const

const toCqw = (value: number, width: number) => {
  return `${(value / width) * PERCENT}cqw`
}

const buildZoomSafeStyle = (
  block: CaptionBlockLayout,
  layout: CaptionLayout,
  framePx: number
): React.CSSProperties | null => {
  if (framePx === 0) {
    return null
  }

  const pxPerUnit = framePx / layout.width
  const fontPx = block.fontSize * pxPerUnit

  if (fontPx >= IOS_NO_ZOOM_FONT_PX) {
    return null
  }

  const scale = IOS_NO_ZOOM_FONT_PX / fontPx

  return {
    position: 'absolute',
    top: 0,
    left: `${((1 - CAPTION_INNER_WIDTH_RATIO) / 2) * framePx}px`,
    width: `${CAPTION_INNER_WIDTH_RATIO * framePx * scale}px`,
    height: `${block.blockHeight * pxPerUnit * scale}px`,
    transform: `scale(${1 / scale})`,
    transformOrigin: '0 0',
    '--caption-font-size': `${IOS_NO_ZOOM_FONT_PX}px`,
    '--caption-line-height': `${block.lineHeight * pxPerUnit * scale}px`,
    '--caption-stroke': `${getCaptionStrokeWidth(block.fontSize) * pxPerUnit * scale}px`
  }
}

type CaptionTextProps = {
  block: CaptionBlockLayout
  layout: CaptionLayout
  caption: Caption
  framePx: number
  field?: CaptionFieldProps
}

type CaptionFieldProps = {
  placeholder: string
  onChange: (slot: CaptionSlot, text: string) => void
  onFocusSlot: (slot: CaptionSlot | null) => void
  inputRef: (slot: CaptionSlot, element: HTMLTextAreaElement | null) => void
}

const CaptionText = ({
  block,
  layout,
  caption,
  framePx,
  field
}: CaptionTextProps) => {
  const look = getCaptionLook(caption.look)
  const { slot } = block
  const style = {
    '--caption-font-size': toCqw(block.fontSize, layout.width),
    '--caption-line-height': toCqw(block.lineHeight, layout.width),
    '--caption-stroke': toCqw(
      getCaptionStrokeWidth(block.fontSize),
      layout.width
    ),
    fontFamily: `"${look.fontFamily}"`,
    textTransform: look.isUppercase ? 'uppercase' : undefined
  } satisfies React.CSSProperties
  const hasStroke = look.strokeColor !== null || undefined

  if (field === undefined) {
    return (
      <p className="studio-caption-text" style={style} data-stroke={hasStroke}>
        {block.lines.join('\n')}
      </p>
    )
  }

  return (
    // oxlint-disable-next-line react/forbid-elements -- the field is drawn as the caption itself, so it takes none of the form field look
    <textarea
      ref={(element) => {
        field.inputRef(slot, element)
      }}
      className="studio-caption-input"
      name={`caption-${slot}`}
      style={{ ...style, ...buildZoomSafeStyle(block, layout, framePx) }}
      data-stroke={hasStroke}
      value={caption[slot]}
      rows={1}
      maxLength={CAPTION_TEXT_MAX_LENGTH}
      placeholder={field.placeholder}
      aria-label={CAPTION_SLOT_LABELS[slot]()}
      autoComplete="off"
      autoCapitalize="sentences"
      spellCheck={false}
      onChange={(event) => {
        field.onChange(slot, event.target.value)
      }}
      onFocus={() => {
        field.onFocusSlot(slot)
      }}
      onBlur={(event) => {
        const trimmed = event.currentTarget.value.replace(/\n+$/u, '')

        if (trimmed !== event.currentTarget.value) {
          field.onChange(slot, trimmed)
        }

        field.onFocusSlot(null)
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          event.currentTarget.blur()
        }
      }}
    />
  )
}

const getCaptionFontsQueryOpts = () => {
  return queryOptions({
    queryKey: ['caption-fonts'],
    queryFn: async () => {
      await loadCaptionFonts()

      return true
    },
    staleTime: Infinity,
    retry: false
  })
}

const useCaptionFontsReady = () => {
  return useQuery(getCaptionFontsQueryOpts()).isSuccess
}

const useElementWidth = () => {
  const [width, setWidth] = React.useState(0)
  const ref = useResizeObserver<HTMLElement>((entry) => {
    setWidth(entry.contentRect.width)
  })

  return [ref, width] as const
}

const getWatermarkStyle = (meme: StudioMeme) => {
  const box = getWatermarkBox(meme)

  return {
    width: toCqw(box.width, meme.width),
    left: toCqw(box.left, meme.width),
    top: toCqw(box.top, meme.width)
  }
}

type StagePlaybackProps = {
  meme: StudioMeme
  watermark: React.ReactNode
  canStartPlayback: boolean
  renderFrame: (media: React.ReactNode) => React.ReactNode
}

const StagePlayback = ({
  meme,
  watermark,
  canStartPlayback,
  renderFrame
}: StagePlaybackProps) => {
  usePrefetchQuery(getMemePlaybackUrlQueryOpts(meme.id))
  const { video, videoCallbackRef, playbackFailure } = useMemeHls({
    memeId: meme.id,
    isEnabled: canStartPlayback
  })

  return (
    <MediaProvider>
      {renderFrame(
        <MemePlayer
          bunnyId={meme.bunnyId}
          title={meme.title}
          autoPlay
          hasFullscreen={false}
          hasControls={false}
          onVideoChange={videoCallbackRef}
          playbackFailure={playbackFailure}
          className="studio-player absolute inset-0 size-full"
        >
          {watermark}
        </MemePlayer>
      )}
      <MemePlayerTransport video={video} className="studio-transport" />
    </MediaProvider>
  )
}

type CaptionStageProps = {
  meme: StudioMeme
  caption: Caption
  showWatermark: boolean
  previewUrl?: string
  canStartPlayback?: boolean
  openSlots?: CaptionSlot[]
  field?: CaptionFieldProps
}

export const CaptionStage = ({
  meme,
  caption,
  showWatermark,
  previewUrl,
  canStartPlayback = false,
  openSlots = NO_OPEN_SLOTS,
  field
}: CaptionStageProps) => {
  const areFontsReady = useCaptionFontsReady()
  const [frameRef, framePx] = useElementWidth()
  const look = getCaptionLook(caption.look)
  const isEditable = field !== undefined
  const watermark = showWatermark ? (
    <img
      src={WATERMARK_ASSET_PATH}
      alt=""
      data-testid="studio-watermark"
      className="studio-watermark"
      {...KEPT_VISIBLE_BY_THE_PLAYER}
      style={getWatermarkStyle(meme)}
    />
  ) : null

  const sizeSlot = (slot: CaptionSlot) => {
    const text = caption[slot]

    if (text.trim() === '') {
      return openSlots.includes(slot) ? (field?.placeholder ?? text) : text
    }

    return isEditable && text.endsWith('\n')
      ? `${text}${CARET_LINE_TEXT}`
      : text
  }

  const layout = layoutCaption({
    caption: { ...caption, top: sizeSlot('top'), bottom: sizeSlot('bottom') },
    width: meme.width,
    videoHeight: meme.height,
    measureText: areFontsReady ? measureCaptionText : estimateCaptionText,
    sharedSlotCount: listFilledCaptionSlots(caption).length
  })

  const renderFrame = (media: React.ReactNode) => {
    return (
      <div ref={frameRef} data-testid="studio-frame" className="studio-frame">
        <div
          className="studio-video-box"
          style={{
            top: toCqw(layout.topBandHeight, layout.width),
            height: toCqw(layout.videoHeight, layout.width)
          }}
        >
          {media}
        </div>
        {layout.blocks.map((block) => {
          return (
            <div
              key={block.slot}
              className="studio-caption-block"
              data-slot={block.slot}
              data-band={look.isBand || undefined}
              style={{
                top: toCqw(getBlockTop(layout, block), layout.width),
                height: toCqw(block.blockHeight, layout.width),
                '--caption-background': look.backgroundColor ?? undefined,
                '--caption-color': look.textColor,
                '--caption-stroke-color': look.strokeColor ?? undefined
              }}
            >
              <CaptionText
                block={block}
                layout={layout}
                caption={caption}
                framePx={framePx}
                field={field}
              />
            </div>
          )
        })}
      </div>
    )
  }

  return (
    <div
      className="studio-preview"
      style={{
        '--frame-ratio': `${layout.width} / ${layout.outputHeight}`,
        '--caption-inset-inline': `${((1 - CAPTION_INNER_WIDTH_RATIO) / 2) * PERCENT}cqw`
      }}
    >
      {isEditable ? (
        <StagePlayback
          meme={meme}
          watermark={watermark}
          canStartPlayback={canStartPlayback}
          renderFrame={renderFrame}
        />
      ) : (
        renderFrame(
          <>
            <img
              src={buildVideoImageUrl(meme.bunnyId)}
              alt=""
              className="studio-video-poster absolute inset-0 size-full"
              decoding="async"
            />
            {previewUrl === undefined ? null : (
              <img
                loading="lazy"
                src={previewUrl}
                alt=""
                className="studio-video-poster absolute inset-0 size-full motion-reduce:hidden"
                decoding="async"
              />
            )}
            {watermark}
          </>
        )
      )}
    </div>
  )
}
