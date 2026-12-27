export const POPUP_FADE_CLASS =
  'data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0'

export const POPUP_ZOOM_CLASS = `${POPUP_FADE_CLASS} data-open:zoom-in-95 data-closed:zoom-out-95`

export const POPUP_SIDE_SLIDE_CLASS =
  'data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-left-2 data-[side=inline-start]:slide-in-from-right-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2'

export const POPUP_SURFACE_CLASS =
  'origin-(--transform-origin) rounded-md bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10 duration-100 data-instant:animate-none data-instant:transition-none'

export const MODAL_OVERLAY_CLASS = `fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs ${POPUP_FADE_CLASS}`

export const MODAL_SURFACE_CLASS = `fixed top-1/2 left-1/2 z-50 grid w-full -translate-x-1/2 -translate-y-1/2 gap-6 rounded-xl bg-popover p-6 text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none ${POPUP_ZOOM_CLASS}`
