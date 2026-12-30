import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { TabBar } from './Glass';

const pages = [
  { value: '/runs', label: '跑步记录', icon: <path d="M2 12h5l3-8 4 16 3-8h5" /> },
  { value: '/checkin', label: '查寝打卡', icon: <><path d="M3 10.5 12 3l9 7.5M5 9v9a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V9"/><path d="m9 13 2 2 4-4"/></> },
  { value: '/capture', label: '模拟环境', icon: <><path d="M4 7h3m4 0h9M4 17h9m4 0h3" /><circle cx="9" cy="7" r="2.5" /><circle cx="15" cy="17" r="2.5" /></> },
  { value: '/guide', label: '使用说明', icon: <><circle cx="12" cy="12" r="9.5" /><path d="M9.3 9a2.75 2.75 0 1 1 4 2.6c-1 .6-1.3 1.2-1.3 2.1m0 3.1v.1" /></> },
].map(page => ({ ...page, icon: <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{page.icon}</svg> }));

const localPages = pages.filter(page => page.value !== '/capture').map(page =>
  page.value === '/checkin' ? { ...page, label: '查寝提醒' } : page);

export default function Navigation({ local = false }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [{ step, scrolled }, setScroll] = useState({ step: 0, scrolled: false });

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      raf = 0;
      const y = window.scrollY;
      const step = Math.round(Math.min(1, Math.max(0, y / 96)) * 10);
      const scrolled = y > 12;
      setScroll(prev => prev.step === step && prev.scrolled === scrolled ? prev : { step, scrolled });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(sync); };
    sync();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <nav className="navigation" aria-label="主导航" data-scrolled={scrolled ? 'true' : 'false'}>
      <TabBar variant="nav" progress={step / 10} items={local ? localPages : pages} value={pathname} onValueChange={path => navigate(path)}
        aria-label="切换页面" style={{ width: '100%' }} />
    </nav>
  );
}
