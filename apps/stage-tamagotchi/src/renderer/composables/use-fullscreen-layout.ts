import type { InjectionKey } from 'vue'

import type { FullscreenSurfaceId } from '../../shared/eventa'

import { defineDeviceSetting, useDeviceSetting } from '@proj-airi/stage-shared/storage'
import { useElementBounding, useWindowSize } from '@vueuse/core'
import { computed, inject, provide, shallowRef } from 'vue'

import { SETTINGS_WINDOW_WIDTH } from '../../shared/settings-window'
import { fullscreenSurfaces } from '../components/fullscreen/surfaces'
import { useFullscreenStore } from '../stores/fullscreen'

// The settings that this module reads and writes.
defineDeviceSetting('fullscreen', 'surface-width')
defineDeviceSetting('fullscreen', 'web-surface-width')
defineDeviceSetting('fullscreen', 'web-surface-height')

/** The share of the area width that the stage takes on the left. The surface takes the rest on the right. */
const STAGE_SHARE = 0.42
/** The share of the area width that the surface takes until the user drags its edge. */
const SURFACE_SHARE = 0.54
/** The narrowest surface: the width of the settings window, which settings pages are laid out for. */
const SURFACE_MIN_WIDTH = SETTINGS_WINDOW_WIDTH
/** The space between the surface and the top and right edges of the area. */
const SURFACE_MARGIN = 24

function createFullscreenLayout() {
  const { width: windowWidth, height: windowHeight } = useWindowSize()
  const fullscreen = useFullscreenStore()
  /** The surface width that the user chose by dragging its edge. `0` keeps the default share. */
  const surfaceWidthChoice = useDeviceSetting('fullscreen.surface-width', 0)
  const webSurfaceWidthChoice = useDeviceSetting('fullscreen.web-surface-width', 0)
  const webSurfaceHeightChoice = useDeviceSetting('fullscreen.web-surface-height', 0)
  /** The drag of the surface edge: the pointer, where it started, and the width it gives now. */
  const surfaceDrag = shallowRef<{ pointerId: number, startX: number, startWidth: number, width: number, surfaceId: FullscreenSurfaceId }>()
  /** The drag of the top edge for surfaces that resize height. */
  const heightDrag = shallowRef<{ pointerId: number, startY: number, startHeight: number, height: number }>()
  /** The element of the island. The overlay sets it. */
  const islandElement = shallowRef<HTMLElement>()
  const islandBounds = useElementBounding(islandElement)

  function layoutFor(surfaceId: FullscreenSurfaceId) {
    return (fullscreenSurfaces[surfaceId as keyof typeof fullscreenSurfaces] as { layout?: Record<string, number | boolean> } | undefined)?.layout ?? {}
  }

  function currentSurfaceId() {
    return fullscreen.surface || 'settings'
  }

  function widthChoiceFor(surfaceId: FullscreenSurfaceId) {
    return surfaceId === 'web' ? webSurfaceWidthChoice.value : surfaceWidthChoice.value
  }

  /**
   * Keeps a surface width in an area of `areaWidth` between the surface minimum and the available space beside the
   * island, respecting the optional maxWidth. A window that grows into the area still has its old size when the
   * transition starts, so the caller gives the area width.
   */
  function clampSurfaceWidth(width: number, areaWidth: number, surfaceId: FullscreenSurfaceId = currentSurfaceId()) {
    const layout = layoutFor(surfaceId)
    const minWidth = Number(layout.minWidth) || SURFACE_MIN_WIDTH
    const maxWidth = Number(layout.maxWidth) || Infinity
    const islandRight = islandBounds.right.value
    const widest = islandRight ? areaWidth - SURFACE_MARGIN - islandRight - islandBounds.left.value : Infinity
    return Math.round(Math.min(Math.max(width, minWidth), Math.min(widest, maxWidth)))
  }

  /** The surface width in an area of `areaWidth`: the dragged or chosen width, or the default share. */
  function surfaceWidthIn(areaWidth: number, surfaceId: FullscreenSurfaceId = currentSurfaceId()) {
    const layout = layoutFor(surfaceId)
    const share = Number(layout.defaultWidthShare) || SURFACE_SHARE
    const chosen = surfaceDrag.value?.width ?? widthChoiceFor(surfaceId)
    const requested = chosen || Math.min(areaWidth * share, Number(layout.maxWidth) || Infinity)
    return clampSurfaceWidth(requested, areaWidth, surfaceId)
  }

  /** Whether the surface uses a bounded height instead of filling the sheet to the bottom edge. */
  function hasBoundedHeight(surfaceId: FullscreenSurfaceId = currentSurfaceId()) {
    const layout = layoutFor(surfaceId)
    return Boolean(layout.heightShare || layout.maxHeight || layout.minHeight || layout.marginBottom || layout.resizableHeight)
  }

  /** The surface height for surfaces with bounded height, or `undefined` for the full-height sheet. */
  function surfaceHeightIn(areaHeight: number, surfaceId: FullscreenSurfaceId = currentSurfaceId()) {
    if (!hasBoundedHeight(surfaceId))
      return undefined
    const layout = layoutFor(surfaceId)
    const marginBottom = SURFACE_MARGIN + (Number(layout.marginBottom) || 0)
    const available = Math.max(160, areaHeight - SURFACE_MARGIN - marginBottom)
    const minHeight = Math.min(Number(layout.minHeight) || 160, available)
    const maxHeight = Math.min(Number(layout.maxHeight) || Infinity, available)
    const defaultHeight = Math.min(maxHeight, areaHeight * (Number(layout.heightShare) || 0.72))
    const chosen = heightDrag.value?.height ?? (webSurfaceHeightChoice.value || defaultHeight)
    return Math.round(Math.min(Math.max(chosen, minHeight), maxHeight))
  }

  /** The character moves by half of the change of the surface width, so it stays centered in the space beside it. */
  function stageOffsetIn(areaWidth: number, surfaceId: FullscreenSurfaceId = currentSurfaceId()) {
    return (clampSurfaceWidth(areaWidth * ((Number(layoutFor(surfaceId).defaultWidthShare)) || SURFACE_SHARE), areaWidth, surfaceId) - surfaceWidthIn(areaWidth, surfaceId)) / 2
  }

  /** The size of the stage in an area. The canvas keeps this size while the surface width changes. */
  function stageSizeIn(area: { width: number, height: number }) {
    return { width: Math.round(area.width * STAGE_SHARE), height: area.height }
  }

  const surfaceWidth = computed(() => surfaceWidthIn(windowWidth.value))
  const surfaceHeight = computed(() => surfaceHeightIn(windowHeight.value))
  const surfaceLayout = computed(() => layoutFor(currentSurfaceId()))

  function startSurfaceDrag(event: PointerEvent) {
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.setPointerCapture(event.pointerId)
    const surfaceId = currentSurfaceId()
    surfaceDrag.value = { pointerId: event.pointerId, startX: event.clientX, startWidth: surfaceWidth.value, width: surfaceWidth.value, surfaceId }
  }

  function moveSurfaceDrag(event: PointerEvent) {
    const drag = surfaceDrag.value
    if (drag?.pointerId !== event.pointerId)
      return
    // The surface sits on the right, so moving its left edge to the left widens it.
    surfaceDrag.value = { ...drag, width: clampSurfaceWidth(drag.startWidth + drag.startX - event.clientX, windowWidth.value, drag.surfaceId) }
  }

  /** Ends a drag and keeps the width it gave, so the next fullscreen mode opens with it. */
  function endSurfaceDrag(event: PointerEvent) {
    const drag = surfaceDrag.value
    if (drag?.pointerId !== event.pointerId)
      return
    if (drag.surfaceId === 'web')
      webSurfaceWidthChoice.value = drag.width
    else
      surfaceWidthChoice.value = drag.width
    surfaceDrag.value = undefined
  }

  function startSurfaceHeightDrag(event: PointerEvent) {
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.setPointerCapture(event.pointerId)
    const height = surfaceHeight.value ?? windowHeight.value
    heightDrag.value = { pointerId: event.pointerId, startY: event.clientY, startHeight: height, height }
  }

  function moveSurfaceHeightDrag(event: PointerEvent) {
    const drag = heightDrag.value
    if (drag?.pointerId !== event.pointerId)
      return
    const maxHeight = Math.min(Number(layoutFor('web').maxHeight) || Infinity, Math.max(160, windowHeight.value - SURFACE_MARGIN - (SURFACE_MARGIN + (Number(layoutFor('web').marginBottom) || 0))))
    const minHeight = Math.min(Number(layoutFor('web').minHeight) || 160, maxHeight)
    // The panel grows from the bottom, so dragging the top edge up increases its height.
    const next = Math.min(Math.max(drag.startHeight + drag.startY - event.clientY, minHeight), maxHeight)
    heightDrag.value = { ...drag, height: next }
  }

  function endSurfaceHeightDrag(event: PointerEvent) {
    const drag = heightDrag.value
    if (drag?.pointerId !== event.pointerId)
      return
    webSurfaceHeightChoice.value = drag.height
    heightDrag.value = undefined
  }

  return {
    /** The space between the surface and the top and right edges of the area. */
    surfaceMargin: SURFACE_MARGIN,
    /** The surface width in the window as it is now. */
    surfaceWidth,
    /** The surface height when the current surface uses bounded height, or `undefined` for full height. */
    surfaceHeight,
    /** The layout overrides of the current surface. */
    surfaceLayout,
    /** Whether the user drags the surface edge now. */
    surfaceDragging: computed(() => !!surfaceDrag.value),
    /** Whether the user drags the top edge to resize height now. */
    surfaceHeightDragging: computed(() => !!heightDrag.value),
    /** The stage offset in the window as it is now. */
    stageOffset: computed(() => stageOffsetIn(windowWidth.value)),
    stageOffsetIn,
    surfaceWidthIn,
    surfaceHeightIn,
    stageSizeIn,
    islandElement,
    /** Reads the place of the island now. A host calls it before it places the stage in a window that just changed. */
    measureIsland: islandBounds.update,
    startSurfaceDrag,
    moveSurfaceDrag,
    endSurfaceDrag,
    startSurfaceHeightDrag,
    moveSurfaceHeightDrag,
    endSurfaceHeightDrag,
  }
}

/** The layout of the fullscreen mode: the surface width, its drag, and the place of the stage beside the surface. */
export type FullscreenLayout = ReturnType<typeof createFullscreenLayout>

const fullscreenLayoutKey: InjectionKey<FullscreenLayout> = Symbol('fullscreen-layout')

/**
 * Creates the layout of the fullscreen mode and gives it to the overlay.
 *
 * Use when:
 * - A page hosts the fullscreen mode. It places its stage with the result.
 *
 * Returns:
 * - The layout. The overlay under this page reads the same one through {@link useFullscreenLayout}.
 */
export function provideFullscreenLayout(): FullscreenLayout {
  const layout = createFullscreenLayout()
  provide(fullscreenLayoutKey, layout)
  return layout
}

/** The layout that the page that hosts the fullscreen mode provides. */
export function useFullscreenLayout(): FullscreenLayout {
  const layout = inject(fullscreenLayoutKey)
  if (!layout)
    throw new Error('The fullscreen layout is missing. The page that hosts the fullscreen mode must provide it.')
  return layout
}
