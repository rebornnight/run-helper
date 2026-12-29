import { createContext, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import gsap from 'gsap';
import BlurText from './react-bits/BlurText';
import SpecularButton from './react-bits/SpecularButton';
import { POPUP_DUR, playPopupEnter, playPopupExit, prefersReduced } from '../utils/animations';
// https://github.com/bilalgursen/liquid-glass/tree/64e81488d06060c6e5d3a4625a25d8fcf31afc0b/src/components/liquid-glass
import GlassCard from './liquid-glass/glass-card';
import GlassLayer from './liquid-glass/glass-layer';
import GlassTabBar from './liquid-glass/glass-tab-bar';

export const LiveBackdrop = createContext(false);
export const DarkMode = createContext(false);

const clearLensOptics = {
  bendMode: 'bezel',
  bendDepth: 0.62,
  refraction: 3.0,
  dispersion: 1.25,
  saturation: 1.18,
  light: 0.8,
  // rim 和 fresnel 都为零，鼠标方向不影响这组玻璃的颜色。按压光效仍独立生效。
  cursorLight: false,
  bevel: 0.85,
  rim: 0,
  rimWidth: 0.25,
  rimShine: 0.14,
  fresnel: 0,
  inner: 0.88,
  reflection: 0,
  caustic: 0,
  mirror: 0.35,
  borderColor: '#ffffff',
  borderAlpha: 0,
  borderWidth: 0,
  outlineColor: '#18181f',
  outlineAlpha: 0.28,
  outlineWidth: 0.85,
  shadow: 0.85,
  dark: {
    tintColor: '#101014',
    tint: 0.14,
    borderColor: '#ffffff',
    borderAlpha: 0,
    outlineColor: '#ffffff',
    outlineAlpha: 0.24,
  },
};

const cardPreset = { tint: 0, blur: 0, optics: clearLensOptics };
const logPreset = {
  tint: 0,
  blur: 0,
  optics: {
    ...clearLensOptics,
    refraction: 2.45,
    dispersion: 1.05,
    dark: {
      ...clearLensOptics.dark,
      tint: 0.16,
    },
  },
};
const modesPreset = {
  tint: 0.3,
  blur: 0,
  optics: {
    ...clearLensOptics,
    bendDepth: 0.68,
    refraction: 2.2,
    dispersion: 0.95,
    contrastLimit: 0.42,
    shadow: 0.68,
    dark: {
      ...clearLensOptics.dark,
      tint: 0.38,
    },
  },
};
const dialogOptics = { refraction: 0.15 };

const lerp = (a, b, t) => a + (b - a) * t;

export function TabBar({ variant = 'modes', progress: p = 0, ...props }) {
  const live = useContext(LiveBackdrop);
  const config = useMemo(() => variant === 'nav' ? ({
    tint: lerp(0.42, 0.72, p),
    blur: 0,
    optics: {
      ...clearLensOptics,
      bendDepth: 0.68,
      refraction: lerp(2.1, 1.35, p),
      dispersion: lerp(0.95, 0.65, p),
      contrastLimit: lerp(0.5, 0.78, p),
      shadow: lerp(0.65, 0.85, p),
      dark: {
        ...clearLensOptics.dark,
        tint: lerp(0.48, 0.76, p),
      },
    },
  }) : modesPreset, [variant, p]);
  return (
    <GlassTabBar
      {...props}
      surface="liquid"
      lens="liquid"
      tint={config.tint}
      blur={config.blur}
      optics={config.optics}
      live={live}
    />
  );
}

export function Lens({ variant = 'card' }) {
  const live = useContext(LiveBackdrop);
  const preset = variant === 'control' ? modesPreset : cardPreset;
  return (
    <GlassLayer
      surface="liquid"
      tint={preset.tint}
      blur={preset.blur}
      optics={preset.optics}
      live={live}
      swell={false}
    />
  );
}

export function Title({ children }) {
  const reduce = useReducedMotion();
  return (
    <h1 className="page-title">
      {reduce ? children : <BlurText text={children} animateBy="letters" direction="bottom" trigger="load"
        delay={32} distance={8} blur={5} stepDuration={0.16} />}
    </h1>
  );
}

export function Panel({ variant = 'card', className = '', children, ...props }) {
  const live = useContext(LiveBackdrop);
  const preset = variant === 'log' ? logPreset : cardPreset;
  return (
    <GlassCard className={`glass ${className}`} surface="liquid" tint={preset.tint} blur={preset.blur} live={live}
      optics={preset.optics} role="region" {...props}>
      {children}
    </GlassCard>
  );
}

export function Action({ children, ...props }) {
  const reduce = useReducedMotion();
  if (reduce) return <button type="button" className="action primary" {...props}>{children}</button>;
  return (
    <SpecularButton className="action primary" radius={26} size="md" tint="var(--ink)" tintOpacity={1}
      textColor="var(--inverse)" idleIntensity={0.18} {...props}>
      {children}
    </SpecularButton>
  );
}

export function Dialog({ open = true, title, onClose, children, actions }) {
  const dialog = useRef(null);
  const cardRef = useRef(null);
  const exitTlRef = useRef(null);
  const closeTimerRef = useRef(0);
  const snapshotRef = useRef({ title, children, actions });
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [rendered, setRendered] = useState(open);
  const id = useId();
  const live = useContext(LiveBackdrop);
  const dark = useContext(DarkMode);

  if (open) {
    snapshotRef.current = { title, children, actions };
  }
  const view = open ? { title, children, actions } : snapshotRef.current;

  useLayoutEffect(() => {
    if (open) setRendered(true);
  }, [open]);

  useLayoutEffect(() => {
    if (!rendered) return;
    const el = dialog.current;
    const card = cardRef.current;
    if (!el || !card) return;

    clearTimeout(closeTimerRef.current);
    exitTlRef.current?.kill();
    exitTlRef.current = null;

    if (open) {
      delete el.dataset.closing;
      if (!el.open) el.showModal();
      playPopupEnter({ card });
      return;
    }

    if (!el.open) {
      setRendered(false);
      return;
    }

    el.dataset.closing = 'true';
    const finish = () => {
      delete el.dataset.closing;
      if (el.open) el.close();
      setRendered(false);
    };
    if (prefersReduced()) {
      finish();
      return;
    }
    exitTlRef.current = playPopupExit({ card }, () => {
      exitTlRef.current = null;
      // 等遮罩淡出动画（0.2s）完整结束后再关闭 top-layer
      const waitMs = Math.max(0, (POPUP_DUR.outBackdrop - POPUP_DUR.outCard) * 1000);
      if (waitMs > 0) closeTimerRef.current = window.setTimeout(finish, waitMs);
      else finish();
    });
  }, [open, rendered]);

  useEffect(() => {
    if (!rendered) return;
    // 在捕获阶段拦截 Esc，避免 Chromium CloseWatcher 在无激活态或连续按键时直接关闭 <dialog> 跳过退场动画
    const onKeyDown = (event) => {
      if (event.key !== 'Escape' || event.isComposing) return;
      event.preventDefault();
      event.stopPropagation();
      if (open) onCloseRef.current?.();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [rendered, open]);

  useEffect(() => () => {
    clearTimeout(closeTimerRef.current);
    exitTlRef.current?.kill();
    if (cardRef.current) gsap.killTweensOf(cardRef.current);
  }, []);

  if (!rendered) return null;

  return (
    <dialog
      ref={dialog}
      className="modal"
      aria-labelledby={id}
      onCancel={event => {
        event.preventDefault();
        if (open) onClose?.();
      }}
      onClick={event => {
        if (event.target === event.currentTarget && open) onClose?.();
      }}
    >
      <div ref={cardRef} className="dialog-shell will-change-transform">
        <GlassCard
          className="glass dialog-glass"
          surface="frosted"
          tintAmount={0.75}
          tintColor={dark ? '#1c1c20a6' : '#ffffffa6'}
          adaptive
          live={live}
          optics={dialogOptics}
          role="presentation"
        >
          <div className="dialog-inner">
            <header>
              <h2 id={id}>{view.title}</h2>
              <button type="button" className="close-button" onClick={() => open && onClose?.()} aria-label="关闭">
                <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
              </button>
            </header>
            {view.children}
            <footer>{view.actions}</footer>
          </div>
        </GlassCard>
      </div>
    </dialog>
  );
}
