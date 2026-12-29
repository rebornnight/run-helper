import { useEffect, type DependencyList, type EffectCallback } from 'react'

// 创建 WebGL 上下文可能同步等待驱动，先让浏览器画出能操作的页面。
let firstPaint: Promise<void> | undefined
function afterPaint() {
  if (!window.PerformanceObserver?.supportedEntryTypes?.includes('paint') ||
      performance.getEntriesByName('first-contentful-paint').length) return

  return firstPaint ??= new Promise<void>(resolve => {
    const observer = new PerformanceObserver(entries => {
      if (!entries.getEntriesByName('first-contentful-paint').length) return
      observer.disconnect()
      resolve()
    })
    observer.observe({ type: 'paint', buffered: true })
  })
}

export function useGraphicsEffect(setup: EffectCallback, deps: DependencyList) {
  useEffect(() => {
    let cancelled = false
    let dispose: ReturnType<EffectCallback>
    const start = () => {
      if (cancelled) return
      // 首次点击主题时，让快照和扩散优先完成。已经运行的动画不受影响。
      const transition = document.activeViewTransition
      if (transition) transition.finished.then(start, start)
      else dispose = setup()
    }
    const paint = afterPaint()
    if (paint) paint.then(start)
    else start()
    return () => {
      cancelled = true
      if (dispose) dispose()
    }
  }, deps)
}

// 先画背景，再让所有玻璃采样同一帧。浏览器原生滚动和 DOM 动画独立运行。
let backdrop: FrameRequestCallback | undefined
let glass: FrameRequestCallback | undefined
let raf = 0
let next = 0
let fastUntil = 0
let transitioning = false

export function boostVisuals() {
  const now = performance.now()
  if (now >= fastUntil) next = Math.min(next, now)
  fastUntil = now + 500
}

function draw(now: number) {
  if (document.hidden) {
    document.addEventListener('visibilitychange', () => {
      next = 0
      raf = requestAnimationFrame(draw)
    }, { once: true })
    return
  }
  const interval = 1000 / (!backdrop || transitioning || now < fastUntil ? 60 : 30)
  if (now + 1 < next) {
    raf = requestAnimationFrame(draw)
    return
  }
  // 按时间推进截止点，避免在 120/144/240 Hz 屏幕上因时间戳取整持续丢帧。
  next = (now - next < interval ? next : now) + interval
  const backgroundFrame = backdrop
  const glassFrame = glass
  backdrop = glass = undefined
  raf = 0
  try {
    backgroundFrame?.(now)
  } finally {
    glassFrame?.(now)
  }
}

export function requestBackdropFrame(callback: FrameRequestCallback, transition: boolean) {
  backdrop = callback
  transitioning = transition
  return (raf ||= requestAnimationFrame(draw))
}

export function cancelBackdropFrame(callback: FrameRequestCallback) {
  if (backdrop === callback) backdrop = undefined
}

export function requestGlassFrame(callback: FrameRequestCallback) {
  glass = callback
  return (raf ||= requestAnimationFrame(draw))
}
