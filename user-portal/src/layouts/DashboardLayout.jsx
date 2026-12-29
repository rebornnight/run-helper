import { useState, useEffect, useCallback, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import AnimatedContent from '../components/react-bits/AnimatedContent';
import { showMsg, apiGet, apiPost } from '../utils/api.jsx';
import { usePopupAnimation } from '../utils/animations';

export default function DashboardLayout() {
  const [loading, setLoading] = useState(true);
  const [bootstrap, setBootstrap] = useState(null);
  const [routes, setRoutes] = useState([]);
  const [lptiyuConfig, setLptiyuConfig] = useState();
  const [runs, setRuns] = useState(null);
  const [runsUnavailable, setRunsUnavailable] = useState(false);
  const [configUnavailable, setConfigUnavailable] = useState(false);
  const pending = useRef(null);

  // 提交状态：idle → submitting → idle（结果通过 lastResult 展示）
  const [submitting, setSubmitting] = useState(false);
  const [lastResult, setLastResult] = useState(null);

  const [showRoutePicker, setShowRoutePicker] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState('first_field');

  const location = useLocation();
  const { backdropRef, cardRef, animateOut } = usePopupAnimation(showRoutePicker);

  // ── 基础数据 ──
  const fetchAll = useCallback(async () => {
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const timer = setTimeout(() => controller.abort(), 6000);
    const read = async (path, apply) => {
      const data = await apiGet(path, controller.signal).catch(() => null);
      if (pending.current === controller) apply(data);
    };
    setLoading(true);

    // 各区域拿到数据即可显示，慢请求不会挡住其他页面。
    await Promise.all([
      read('/config', setBootstrap),
      read('/routes', data => setRoutes(Array.isArray(data) ? data : [])),
      read('/capture/config', data => {
        setConfigUnavailable(!data);
        setLptiyuConfig(data?.has_config ? data.config : null);
      }),
      read('/runs?limit=20', data => {
        setRunsUnavailable(!data);
        setRuns(data?.runs || []);
      }),
    ]);
    if (pending.current === controller) setLoading(false);
    clearTimeout(timer);
  }, []);

  useEffect(() => {
    fetchAll();
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [fetchAll]);

  useEffect(() => { window.scrollTo(0, 0); }, [location.pathname]);

  // ── 提交（直接提交，无倒计时） ──
  const submitRoute = useCallback(async (routeName) => {
    setSubmitting(true);
    try {
      const res = await apiPost('/submit', { route: routeName });
      if (res.status === 1) {
        setLastResult(res);
        showMsg(`提交成功：${res.distance} km`);
      } else {
        showMsg(res.error || res.reason || '提交失败', 'error');
      }
    } catch (e) {
      showMsg(e.message, 'error');
    } finally {
      setSubmitting(false);
      fetchAll();
    }
  }, [fetchAll]);

  const handleRunClick = () => {
    if (!lptiyuConfig) {
      showMsg('请先在「模拟环境」中导入抓包数据', 'error');
      return;
    }
    setShowRoutePicker(true);
  };

  const handleRunWithRoute = () => {
    animateOut(async () => {
      setShowRoutePicker(false);
      if (!lptiyuConfig) {
        showMsg('请先在「模拟环境」中导入抓包数据', 'error');
        return;
      }
      await submitRoute(selectedRoute);
    });
  };

  useEffect(() => {
    if (!showRoutePicker) return;
    const onKey = (e) => { if (e.key === 'Escape') animateOut(() => setShowRoutePicker(false)); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showRoutePicker, animateOut]);

  const resetRunStatus = () => setLastResult(null);

  const waiting = <div className="page-loading glass" role="status">正在加载…</div>;
  const configNotice = configUnavailable ? (
    <div className="page-loading glass" role="alert">
      暂时无法读取本地配置，请检查本地服务。
      <button className="action secondary" disabled={loading} onClick={fetchAll}>
        {loading ? '正在加载…' : '重新加载'}
      </button>
    </div>
  ) : lptiyuConfig === undefined ? waiting : null;

  const overview = location.pathname === '/runs';
  const needsConfig = location.pathname === '/capture' || (overview && runsUnavailable);
  const notice = overview && runs === null ? waiting : needsConfig && configNotice;

  const contextValue = {
    bootstrap,
    configNotice,
    routes,
    lptiyuConfig,
    setLptiyuConfig,
    runs: runs ?? [],
    runsUnavailable,
    fetchAll,
    loading,
    submitting,
    lastResult,
    setLastResult,
    handleRunClick,
    handleRunWithRoute,
    resetRunStatus,
    selectedRoute,
    setSelectedRoute,
    // 兼容 RunsPage 使用的字段
    user: { studentNum: lptiyuConfig?.student_num },
    config: { deductions: { run: null } },
    buyCount: 0,
    localSubmitting: submitting,
    localResult: lastResult,
    runStatus: submitting ? 'submitting' : 'idle',
    runTime: 0,
    countdown: -1,
    runDetail: lastResult,
    setRunDetail: setLastResult,
  };

  return (
    <>
      <main className="content">
        <div className={overview ? 'overview' : 'inner-page'}>
          {notice || (
            <AnimatedContent key={location.pathname} trigger="mount" distance={10} duration={0.36}>
              <Outlet context={contextValue} />
            </AnimatedContent>
          )}
        </div>
      </main>

      {/* 场地选择弹窗 */}
      {showRoutePicker && (
        <div
          ref={backdropRef}
          onClick={() => animateOut(() => setShowRoutePicker(false))}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          data-popup-backdrop=""
        >
          <div
            ref={cardRef}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden will-change-transform"
          >
            <div className="px-6 py-4 border-b border-neutral-100">
              <h3 className="text-base font-semibold text-neutral-900">选择跑步场地</h3>
              <p className="text-xs text-neutral-400 mt-1">选择后立即提交，无需等待</p>
            </div>
            <div className="p-4 space-y-2">
              {routes.length === 0 ? (
                <p className="text-sm text-neutral-400 text-center py-4">暂无可用路线</p>
              ) : (
                routes.map((r) => (
                  <button
                    key={r.id}
                    data-popup-item=""
                    disabled={!r.ready}
                    onClick={() => setSelectedRoute(r.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition ${
                      !r.ready
                        ? 'border-neutral-100 bg-neutral-50/50 opacity-50 cursor-not-allowed'
                        : selectedRoute === r.id
                          ? 'border-neutral-900 bg-neutral-50'
                          : 'border-neutral-100 hover:border-neutral-200'
                    }`}
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-200 ${
                      !r.ready ? 'border-neutral-200'
                        : selectedRoute === r.id ? 'border-neutral-900' : 'border-neutral-300'
                    }`}>
                      <div className={`w-2.5 h-2.5 rounded-full bg-neutral-900 transition-transform duration-200 ${
                        selectedRoute === r.id ? 'scale-100' : 'scale-0'
                      }`} />
                    </div>
                    <span className={`text-sm font-medium ${
                      !r.ready ? 'text-neutral-300'
                        : selectedRoute === r.id ? 'text-neutral-900' : 'text-neutral-500'
                    }`}>{r.label}</span>
                    {!r.ready && (
                      <span className="ml-auto text-xs text-neutral-300">暂无数据</span>
                    )}
                  </button>
                ))
              )}
            </div>
            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-neutral-100 bg-neutral-50/50">
              <button
                onClick={() => animateOut(() => setShowRoutePicker(false))}
                className="px-5 py-2 rounded-xl border border-neutral-200 text-sm text-neutral-600 font-medium hover:bg-white transition"
              >
                取消
              </button>
              <button
                onClick={handleRunWithRoute}
                disabled={routes.length === 0 || !routes.find((r) => r.id === selectedRoute)?.ready}
                className="px-6 py-2 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-500 disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.97]"
              >
                立即提交
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
