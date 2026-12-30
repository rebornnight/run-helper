import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LazyMotion, domAnimation } from 'motion/react';
import { Appearance, Background, useAppearance } from '../src/components/Appearance';
import { Action, DarkMode, Dialog, LiveBackdrop, Panel, Title } from '../src/components/Glass';
import AnimatedContent from '../src/components/react-bits/AnimatedContent';
import WeekSummary from '../src/components/WeekSummary';
import RunHistory from '../src/components/RunHistory';
import Navigation from '../src/components/Navigation';
import UserGuide from '../src/components/UserGuide';
import { showMsg } from '../src/utils/api';
import { STORE, loadRuns, importRuns } from './records';
import { SCHOOL, latest, matchAppearance, notify, openLink, platform } from './bridge';
import icon from '../src-tauri/icons/qiji.svg';
import '@fontsource-variable/geist';
import '../src/index.css';
import '../src/portal.css';
import './client.css';

function Records() {
  const [runs, setRuns] = useState(loadRuns);
  const [removal, setRemoval] = useState(null);
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  const all = removal === 'all';

  function save(next) {
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
      setRuns(next);
      return true;
    } catch {
      showMsg('本机存储空间不足，未更改记录。', 'error');
      return false;
    }
  }

  async function selectFile(event) {
    const file = event.target.files[0];
    if (!file) return;
    event.target.value = '';
    setBusy(true);
    try {
      const next = await importRuns(file, runs);
      if (save(next)) showMsg(`新增 ${next.length - runs.length} 条，共 ${next.length} 条记录`);
    } catch (error) {
      showMsg(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="run-grid">
      <header className="page-heading">
        <Title>跑步记录</Title>
        <time className="date-stamp">{new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' })}</time>
      </header>
      <WeekSummary runs={runs} />
      <Panel className="local-card" aria-label="导入记录">
        <h2>导入记录</h2>
        <p>选择本机的 data.db 或 JSON 记录文件。仅导入运动记录，原文件保持不变。</p>
        <input hidden type="file" ref={input} onChange={selectFile} aria-label="跑步记录文件" />
        <Action onClick={() => input.current.click()} disabled={busy}>{busy ? '正在读取…' : '选择文件'}</Action>
      </Panel>
      <RunHistory runs={runs} onDelete={setRemoval} onClear={() => setRemoval('all')} deletingId={busy ? '' : null} />
      <Dialog open={!!removal} title={all ? '清空全部本地记录？' : '删除这条本地记录？'}
        onClose={() => setRemoval(null)} actions={<>
          <button className="action secondary" onClick={() => setRemoval(null)}>取消</button>
          <button className="action primary" onClick={() => {
            save(all ? [] : runs.filter(r => r.id !== removal.id));
            setRemoval(null);
          }}>{all ? '确认清空' : '确认删除'}</button>
        </>}>
        <p className="terms-text">仅移除栖迹中的{all ? '所有记录' : '这条记录'}，原始文件和学校端数据不受影响。</p>
      </Dialog>
    </div>
  );
}

function Reminder({ time, save }) {
  const [value, setValue] = useState(time || '22:00');
  return (
    <section className="inner-page">
      <Title>查寝提醒</Title>
      <p>请本人在学校学工平台完成签到，并以学校页面显示的结果为准。</p>
      <Panel className="local-card">
        <div className="local-row">
          <label htmlFor="clock">每日提醒</label>
          <input id="clock" type="time" value={value} onChange={e => setValue(e.target.value)} />
        </div>
        <p>{time ? `每天 ${time} 提醒。` : '提醒已关闭。'}仅在应用运行时生效，系统休眠或暂停应用时可能错过提醒。</p>
        <div className="local-row">
          {time && <button className="action secondary" onClick={() => save('')}>关闭提醒</button>}
          <Action disabled={!value || value === time} onClick={() => save(value)}>{time ? '保存时间' : '开启提醒'}</Action>
        </div>
      </Panel>
      <Panel className="local-card">
        <h2>学校学工平台</h2>
        <p>通过系统浏览器访问学校网站。栖迹不接收学校账号和密码。</p>
        <button className="action secondary" onClick={() => openLink(SCHOOL)}>打开学工平台 ↗</button>
      </Panel>
    </section>
  );
}

function Updates() {
  const [update, setUpdate] = useState(null);
  const [automatic, setAutomatic] = useState(() => localStorage.getItem('qiji-updates') !== 'off');
  const [checking, setChecking] = useState(false);
  async function check(manual) {
    setChecking(true);
    try {
      const info = await latest();
      if (info && (manual || info.version !== localStorage.getItem('qiji-ignored'))) setUpdate(info);
      if (manual && !info) showMsg('当前已是最新稳定版');
    } catch {
      if (manual) showMsg('暂时无法查询发布信息，请稍后重试。', 'error');
    } finally {
      setChecking(false);
    }
  }

  useEffect(() => {
    if (!automatic) return;
    const timer = setTimeout(() => check(false), 3500);
    return () => clearTimeout(timer);
  }, [automatic]);

  return (
    <footer className="page-footer">
      <span>栖迹 {__CLIENT_VERSION__} · {platform}</span>
      <button disabled={checking} onClick={() => check(true)}>{checking ? '检查中…' : '检查更新'}</button>
      <label><input type="checkbox" checked={automatic} onChange={e => {
        localStorage.setItem('qiji-updates', e.target.checked ? 'on' : 'off');
        setAutomatic(e.target.checked);
      }} /> 启动时检查</label>
      <Dialog open={!!update} title={`发现新版本 ${update?.version || ''}`} onClose={() => setUpdate(null)}
        actions={<>
          <button className="action secondary" onClick={() => {
            localStorage.setItem('qiji-ignored', update.version);
            setUpdate(null);
          }}>忽略此版本</button>
          <button className="action primary" onClick={() => setUpdate(null)}>稍后提醒</button>
        </>}>
        {update && <div className="local-update">
          <p>{update.body || '详细信息请查看版本发布页。'}</p>
          {update.assets.length ? update.assets.map(asset => (
            <button key={asset.name} onClick={() => openLink(asset.browser_download_url)}>{asset.name} ↗</button>
          )) : <button onClick={() => openLink(update.page)}>查看发布页 ↗</button>}
        </div>}
      </Dialog>
    </footer>
  );
}

function App() {
  const appearance = useAppearance();
  const { pathname } = useLocation();
  const [time, setTime] = useState(() => localStorage.getItem('qiji-time') || '');
  const [due, setDue] = useState(false);

  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    document.documentElement.dataset.dark = String(appearance.dark);
    matchAppearance(appearance.mode, appearance.dark);
  }, [appearance.mode, appearance.dark]);
  useEffect(() => {
    if (!time) return;
    let timer;
    function schedule() {
      const [hour, minute] = time.split(':').map(Number);
      const next = new Date();
      next.setHours(hour, minute, 0, 0);
      if (next <= Date.now()) next.setDate(next.getDate() + 1);
      timer = setTimeout(() => {
        if (Date.now() - next.getTime() < 3600000) {
          setDue(true);
          notify();
        }
        schedule();
      }, next - Date.now());
    }
    schedule();
    return () => clearTimeout(timer);
  }, [time]);

  return (
    <DarkMode value={appearance.dark}>
      <LiveBackdrop value={appearance.bgMounted}>
        <div className="portal">
          <Background enabled={appearance.enabled} mounted={appearance.bgMounted} onExited={appearance.onBgExited} />
          <header className="top-bar">
            <a href="#/runs" className="brand"><img src={icon} width="38" height="38" alt="" />栖迹</a>
            <Navigation local />
            <Appearance {...appearance} />
          </header>
          <main className="content">
            <AnimatedContent key={pathname} trigger="mount" distance={10} duration={0.36}>
              <Routes>
                <Route path="/runs" element={<Records />} />
                <Route path="/checkin" element={<Reminder time={time} save={value => {
                  localStorage.setItem('qiji-time', value);
                  setTime(value);
                  showMsg(value ? `已设置每天 ${value} 提醒` : '已关闭提醒');
                }} />} />
                <Route path="/guide" element={<section className="inner-page local-guide">
                  <Title>使用说明</Title>
                  <Panel className="local-card">
                    <h2>本地记录版</h2>
                    <p>在「跑步记录」中选择自己的跑步记录文件，按状态查看或删除。相同时间和里程的记录会合并，文件只在本机读取。</p>
                    <p>在「查寝提醒」设置时间。到点后点击提醒，前往学工平台自行签到。</p>
                    {platform === 'Windows' && <p>关闭窗口后可从托盘重新打开栖迹。右键托盘图标可以设置登录时启动，或完全退出。</p>}
                  </Panel>
                  <UserGuide local />
                </section>} />
                <Route path="*" element={<Navigate to="/runs" replace />} />
              </Routes>
            </AnimatedContent>
          </main>
          <Updates />
          <Dialog open={due} title="查寝提醒" onClose={() => setDue(false)} actions={<>
            <button className="action secondary" onClick={() => setDue(false)}>知道了</button>
            <button className="action primary" onClick={() => { setDue(false); openLink(SCHOOL); }}>打开学工平台</button>
          </>}>
            <p className="terms-text">到提醒时间了，请在学校学工平台查看今天的签到状态。</p>
          </Dialog>
        </div>
      </LiveBackdrop>
    </DarkMode>
  );
}

createRoot(document.getElementById('root')).render(
  <LazyMotion features={domAnimation}><HashRouter><App /></HashRouter></LazyMotion>,
);
