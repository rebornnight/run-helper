import { useLayoutEffect, useRef, useCallback } from 'react';
import gsap from 'gsap';

export const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const BACKDROP_OPEN = { backgroundColor: 'rgba(0, 0, 0, 0.333)', backdropFilter: 'blur(20px)', WebkitBackdropFilter: 'blur(20px)' };
export const BACKDROP_CLOSED = { backgroundColor: 'rgba(0, 0, 0, 0)', backdropFilter: 'blur(0px)', WebkitBackdropFilter: 'blur(0px)' };
export const POPUP_DUR = {
  inCard: 0.32,
  inFade: 0.14,
  inBackdrop: 0.24,
  outCard: 0.18,
  outBackdrop: 0.2,
};
export const POPUP_EASE = {
  inCard: 'expo.out',
  inFade: 'power1.out',
  inBackdrop: 'power2.out',
  outCard: 'power3.in',
  outBackdrop: 'power2.in',
};

/** 统一弹窗入场动画（供 .fixed.inset-0 弹窗与原生 <dialog> 共用） */
export function playPopupEnter({ backdrop, card }) {
  if (prefersReduced()) return;
  if (backdrop) {
    gsap.killTweensOf(backdrop);
    gsap.fromTo(backdrop,
      BACKDROP_CLOSED,
      { ...BACKDROP_OPEN, duration: POPUP_DUR.inBackdrop, ease: POPUP_EASE.inBackdrop, clearProps: 'backgroundColor,backdropFilter,WebkitBackdropFilter' }
    );
  }
  if (card) {
    gsap.killTweensOf(card);
    gsap.fromTo(card,
      { scale: 0.92, y: 16 },
      { scale: 1, y: 0, duration: POPUP_DUR.inCard, ease: POPUP_EASE.inCard, force3D: true, clearProps: 'transform' }
    );
    gsap.fromTo(card,
      { opacity: 0 },
      { opacity: 1, duration: POPUP_DUR.inFade, ease: POPUP_EASE.inFade, clearProps: 'opacity' }
    );
    const items = [...card.querySelectorAll('[data-popup-item]')].slice(0, 6);
    if (items.length) {
      gsap.killTweensOf(items);
      gsap.fromTo(items,
        { opacity: 0.55, y: 6 },
        { opacity: 1, y: 0, duration: 0.22, stagger: 0.025, delay: 0.02, ease: 'power3.out', force3D: true, clearProps: 'transform,opacity' }
      );
    }
  }
}

/** 统一弹窗退场动画（返回 GSAP Timeline，供取消/遮罩/ESC/提交统一调用） */
export function playPopupExit({ backdrop, card }, onComplete) {
  if (prefersReduced() || (!backdrop && !card)) {
    onComplete?.();
    return null;
  }
  const targets = [backdrop, card].filter(Boolean);
  gsap.killTweensOf(targets);
  const tl = gsap.timeline({ onComplete });
  if (card) {
    tl.to(card,
      { opacity: 0, scale: 0.95, y: 10, duration: POPUP_DUR.outCard, ease: POPUP_EASE.outCard, force3D: true },
      0
    );
  }
  if (backdrop) {
    tl.to(backdrop,
      { ...BACKDROP_CLOSED, duration: POPUP_DUR.outBackdrop, ease: POPUP_EASE.outBackdrop },
      0
    );
  }
  return tl;
}

/** 弹窗入场+退场动画：直接缓动模糊半径与遮罩色以保持 opacity:1 避免 Chromium backdrop-filter 闪烁 */
export function usePopupAnimation(open) {
  const backdropRef = useRef(null);
  const cardRef = useRef(null);
  const closingRef = useRef(false);

  useLayoutEffect(() => {
    if (!open) return;
    closingRef.current = false;
    const ctx = gsap.context(() => {
      playPopupEnter({ backdrop: backdropRef.current, card: cardRef.current });
    });
    return () => ctx.revert();
  }, [open]);

  const animateOut = useCallback((callback) => {
    if (closingRef.current) return;
    const backdrop = backdropRef.current;
    const card = cardRef.current;
    if (prefersReduced() || (!backdrop && !card)) return callback?.();
    closingRef.current = true;
    playPopupExit({ backdrop, card }, () => {
      closingRef.current = false;
      callback?.();
    });
  }, []);

  return { backdropRef, cardRef, animateOut };
}
