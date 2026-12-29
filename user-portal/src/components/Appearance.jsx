import { lazy, memo, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Lens, TabBar } from './Glass';

const LineSpiral = lazy(() => import('./react-bits/LineSpiral'));
const system = window.matchMedia('(prefers-color-scheme: dark)');
const modes = [
  { id: 'light', name: '浅色', icon: <><circle cx="12" cy="12" r="4.4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42" /></> },
  { id: 'dark', name: '深色', icon: <path d="M20.6 14.4A9 9 0 0 1 9.6 3.4a9 9 0 1 0 11 11Z" /> },
  { id: 'system', name: '跟随系统', icon: <><rect x="2.3" y="4" width="19.4" height="13.4" rx="2.4" /><path d="M12 17.4V21m-4 0h8" /></> },
].map(({ id, name, icon }) => ({
  value: id,
  label: name,
  icon: <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>,
}));

export function useAppearance() {
  const [mode, setMode] = useState(document.documentElement.dataset.theme || 'system');
  const [systemDark, setSystemDark] = useState(system.matches);
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem('run-background') !== 'off'; }
    catch { return true; }
  });
  const [mounted, setMounted] = useState(enabled);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const dark = mode === 'system' ? systemDark : mode === 'dark';

  useEffect(() => {
    if (enabled) setMounted(true);
    else if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setMounted(false);
  }, [enabled]);

  const onBgExited = useCallback(() => {
    if (!enabledRef.current) setMounted(false);
  }, []);

  useEffect(() => {
    const update = () => setSystemDark(system.matches);
    system.addEventListener('change', update);
    return () => system.removeEventListener('change', update);
  }, []);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]').content = dark ? '#0c0c0e' : '#f3f3f4';
  }, [mode, dark]);

  useEffect(() => {
    try {
      localStorage.setItem('run-appearance', mode);
      localStorage.setItem('run-background', enabled ? 'on' : 'off');
    } catch { /* 隐私模式下仅在当前页面生效 */ }
  }, [mode, enabled]);

  return { mode, setMode, enabled, setEnabled, dark, bgMounted: mounted, onBgExited };
}

export const Background = memo(function Background({ enabled, mounted = enabled, onExited }) {
  if (!mounted) return null;
  return (
    <Suspense fallback={null}>
      <div className="spiral" aria-hidden="true">
        <LineSpiral active={enabled} onExited={onExited} mouseInteraction={false} clickBurst={false} />
      </div>
    </Suspense>
  );
});

export function Brand() {
  return (
    <span className="brand">
      <img width="38" height="38" src="/runner.svg" alt="" />
      跑步助手
    </span>
  );
}

export function Appearance({ mode, setMode, dark, enabled, setEnabled }) {
  const controls = useRef(null);
  const reveal = useRef(null);

  const selectMode = next => {
    reveal.current?.skipTransition();
    reveal.current = null;
    const nextDark = next === 'system' ? system.matches : next === 'dark';
    const index = modes.findIndex(item => item.value === next);
    const tab = controls.current?.querySelectorAll('[role="tab"]')[index];
    if (!tab || dark === nextDark || !document.startViewTransition ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setMode(next);
      return;
    }

    // 点击、拖选和键盘操作都从最终选中的按钮中心展开。
    const box = tab.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const radius = Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 2;
    const root = document.documentElement;
    const transition = document.startViewTransition(() => {
      if (reveal.current !== transition) return;
      root.style.setProperty('--theme-origin', `${x}px ${y}px`);
      root.style.setProperty('--theme-radius', `${radius}px`);
      root.dataset.revealing = '';
      flushSync(() => setMode(next));
    });
    reveal.current = transition;
    transition.ready.catch(() => {}); // 连续切换会跳过上一次快照。
    const clear = () => {
      if (reveal.current && reveal.current !== transition) return;
      reveal.current = null;
      delete root.dataset.revealing;
      root.style.removeProperty('--theme-origin');
      root.style.removeProperty('--theme-radius');
    };
    transition.finished.then(clear, clear);
  };

  return (
    <div className="appearance" ref={controls}>
      <button type="button" className="background-toggle glass relative isolate" aria-label="动态背景"
        aria-pressed={enabled} title={enabled ? '关闭动态背景' : '开启动态背景'} onClick={() => setEnabled(!enabled)}>
        <Lens variant="control" />
        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M2 6q5-5 10-1t10-1M2 12q5-5 10-1t10-1M2 18q5-5 10-1t10-1" />
        </svg>
        <span>动态背景</span>
        <span className="background-track" aria-hidden="true" />
      </button>
      {/* 选中态立即响应，先于浏览器异步取得主题快照。 */}
      <TabBar variant="modes" className="modes" items={modes} defaultValue={mode} onValueChange={selectMode}
        aria-label="外观主题" style={{ width: 'var(--modes-width)' }} />
    </div>
  );
}
