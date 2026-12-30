import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Appearance, Brand, Background, useAppearance } from './components/Appearance';
import TermsGate, { TermsDialog, TERMS_STORAGE_KEY } from './components/TermsGate';
import Navigation from './components/Navigation';
import { DarkMode, LiveBackdrop } from './components/Glass';
import DashboardLayout from './layouts/DashboardLayout';

const RunsPage = lazy(() => import('./pages/RunsPage'));
const CheckinPage = lazy(() => import('./pages/CheckinPage'));
const CapturePage = lazy(() => import('./pages/CapturePage'));
const GuidePage = lazy(() => import('./pages/GuidePage'));

function hasAgreed() {
  try { return localStorage.getItem(TERMS_STORAGE_KEY) === '1'; }
  catch { return false; }
}

export default function App() {
  const appearance = useAppearance();
  const [agreed, setAgreed] = useState(hasAgreed);
  const [declined, setDeclined] = useState(false);
  const [showTerms, setShowTerms] = useState(false);

  const accept = () => {
    try { localStorage.setItem(TERMS_STORAGE_KEY, '1'); } catch { /* 本次访问有效 */ }
    setAgreed(true);
    window.scrollTo(0, 0);
  };

  return (
    <BrowserRouter>
      <DarkMode value={appearance.dark}>
      <LiveBackdrop value={appearance.bgMounted}>
        <div className={agreed ? 'portal' : 'onboarding'}>
          <Background enabled={appearance.enabled} mounted={appearance.bgMounted} onExited={appearance.onBgExited} />
          <header className="top-bar">
            <Brand />
            {agreed && <Navigation />}
            <Appearance {...appearance} />
          </header>
          {agreed ? (
            <>
              <Suspense fallback={<main className="content glass page-loading" role="status">正在加载…</main>}>
                <Routes>
                  <Route path="checkin" element={<CheckinPage />} />
                  <Route element={<DashboardLayout />}>
                    <Route path="runs" element={<RunsPage />} />
                    <Route path="capture" element={<CapturePage />} />
                    <Route path="guide" element={<GuidePage />} />
                    <Route path="*" element={<Navigate to="/runs" replace />} />
                  </Route>
                </Routes>
              </Suspense>
              <footer className="page-footer">
                <span>仅供学习研究，请勿用于违反校规或作弊</span>
                <button onClick={() => setShowTerms(true)} aria-haspopup="dialog">使用协议与免责声明</button>
              </footer>
            </>
          ) : (
            <main className="intro">
              <TermsGate onAccept={accept} onDecline={() => setDeclined(true)}
                onOpenTerms={() => setShowTerms(true)} declined={declined} onReturn={() => setDeclined(false)} />
            </main>
          )}
          <TermsDialog open={showTerms} onClose={() => setShowTerms(false)} />
        </div>
      </LiveBackdrop>
      </DarkMode>
    </BrowserRouter>
  );
}
