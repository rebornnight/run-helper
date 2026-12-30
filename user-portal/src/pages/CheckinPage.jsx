import { useEffect, useRef, useState } from 'react';
import { Action, Panel, Title } from '../components/Glass';
import AnimatedContent from '../components/react-bits/AnimatedContent';
import { apiDelete, apiGet, apiPost } from '../utils/api';
import './checkin.css';

const weekdays = [...'一二三四五六日'];
const initial = { account: '', enabled: false, time: '21:05', days: [0, 1, 2, 3, 4, 5, 6] };
const local = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
const dateTime = new Intl.DateTimeFormat('zh-CN', {
  month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Shanghai',
});

function Icon({ path }) {
  return <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;
}

function Schedule({ plan, disabled, onSave }) {
  const [draft, setDraft] = useState(null);
  const { time, days } = draft || plan;
  const valid = Boolean(time && days.length);
  const dirty = time !== plan.time || days.join() !== plan.days.join();
  const toggleDay = day => {
    const next = weekdays.map((_, i) => i).filter(i => i === day ? !days.includes(i) : days.includes(i));
    setDraft({ time, days: next });
  };
  const persist = async enabled => {
    // 关闭时即使正在编辑的日期为空也能停用已保存的计划。
    const values = valid ? { time, days } : { time: plan.time, days: plan.days };
    if (await onSave({ ...values, enabled })) setDraft(null);
  };

  return (
    <Panel aria-label="定时打卡" className="checkin-panel">
      <header className="section-heading">
        <h2><Icon path="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3.5 2" />定时打卡</h2>
        <button type="button" className="checkin-toggle" role="switch" aria-label="定时打卡"
          aria-checked={plan.enabled} disabled={disabled || (!plan.enabled && !valid)}
          onClick={() => persist(!plan.enabled)}>
          {plan.enabled ? '已开启' : '未开启'}<span aria-hidden="true" />
        </button>
      </header>
      <div className="checkin-options">
        <label>
          打卡时间 <small>北京时间</small>
          <input type="time" aria-label="打卡时间" value={time} required disabled={disabled}
            onChange={e => setDraft({ time: e.target.value, days })} />
        </label>
        <fieldset disabled={disabled}>
          <legend>重复 <small>{days.length === 7 ? '每天' : '每周'}</small></legend>
          <div className="checkin-week">
            {weekdays.map((day, i) => (
              <button key={day} type="button" aria-label={'周' + day} aria-pressed={days.includes(i)}
                onClick={() => toggleDay(i)}>{day}</button>
            ))}
          </div>
        </fieldset>
      </div>
      {(dirty || plan.enabled) && (
        <div className="checkin-plan">
          <p className="checkin-note" role="status">
            {!valid ? '请选择时间和至少一个重复日期。' : dirty ? '修改尚未保存'
              : <>下次执行 · {dateTime.format(plan.next * 1000)}　请保持电脑唤醒和本地服务运行</>}
          </p>
          {dirty && <button type="button" className="checkin-link" disabled={disabled || !valid}
            onClick={() => persist(plan.enabled)}>保存设置</button>}
        </div>
      )}
    </Panel>
  );
}

export default function CheckinPage() {
  const student = useRef(null);
  const password = useRef(null);
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [offline, setOffline] = useState(false);
  const { account, busy, message, started, source } = plan || initial;
  const disabled = !plan?.available || offline || pending || busy;

  useEffect(() => { window.scrollTo(0, 0); }, []);
  useEffect(() => {
    if (!local || pending) return;
    const controller = new AbortController();
    let id;
    const refresh = async () => {
      clearTimeout(id);
      try {
        const state = await apiGet('/checkin/status', controller.signal);
        if (!controller.signal.aborted) {
          setPlan(state);
          setOffline(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setOffline(true);
          id = setTimeout(refresh, 5000);
        }
      }
    };
    const delay = !plan ? 0 : busy ? 1800
      : plan.next ? Math.max(1500, Math.min(60000, plan.next * 1000 - Date.now() + 500)) : null;
    id = delay !== null ? setTimeout(refresh, delay) : null;
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      clearTimeout(id);
      window.removeEventListener('focus', refresh);
    };
  }, [plan, pending, busy]);

  const change = async (path, data) => {
    if (pending || busy || offline) return false;
    setPending(true);
    setError('');
    try {
      const state = data === null ? await apiDelete(path) : await apiPost(path, data);
      setPlan(state);
      return true;
    } catch (err) {
      setError(err.status ? err.message : '操作未确认，请检查本地服务');
      return false;
    } finally {
      setPending(false);
    }
  };

  const save = () => {
    if (disabled || account) return;
    const id = student.current.value.trim();
    if (!id) {
      setError('请输入学号或账号');
      student.current.focus();
      return;
    }
    if (!password.current.value) {
      setError('请输入密码');
      password.current.focus();
      return;
    }
    const value = password.current.value;
    password.current.value = '';
    change('/checkin/account', { student: id, password: value });
  };

  let info = account ? '账号已保存' : '账号未保存';
  if (!local) info = '请在运行服务的电脑上打开查寝打卡';
  else if (offline) info = '无法连接本地服务，正在重连…';
  else if (!plan) info = '正在读取账号…';
  else if (!plan.available) info = '请在 Windows 本机使用启动器安装查寝依赖';
  else if (pending) info = '处理中…';
  else if (error) info = error;
  else if (message) info = message;
  const success = account && !error && !disabled && (!message || ['success', 'already'].includes(plan.state));

  return (
    <main className="content">
      <AnimatedContent className="checkin-page" trigger="mount" distance={10} duration={0.36}>
        <header className="page-heading">
          <Title>查寝打卡</Title>
        </header>
        <Panel className="checkin-panel" aria-label="学工账号">
          <header className="section-heading">
            <h2><Icon path="M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Zm6 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm-5 6q3-4 6 0m3-7h3m-3 5h3" />学工账号</h2>
            {account ? <button type="button" className="checkin-link" disabled={pending || busy || offline}
              onClick={() => change('/checkin/account', null)}>清除账号</button>
              : plan?.available && <span className="checkin-protection">仅本机加密保存</span>}
          </header>
          <div className="checkin-fields" onInput={() => setError('')}
            onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) save(); }}>
            <label>学号
              {account ? <span className="checkin-value">{account}</span>
                : <input ref={student} type="text" maxLength={32} disabled={disabled} autoComplete="off" placeholder="请输入学号或账号" />}
            </label>
            <label>密码
              {account ? <span className="checkin-value">••••••••</span>
                : <input ref={password} type="password" maxLength={256} disabled={disabled} autoComplete="off" placeholder="请输入密码" />}
            </label>
          </div>
          <div className="checkin-actions">
            <div className="checkin-status">
              <p role="status" aria-live="polite">
                {success && <Icon path="M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0m-13 0 3 3 5-6" />}
                {info}
              </p>
              {started && <small>{source === 'scheduled' ? '定时执行' : '手动执行'} · {dateTime.format(started * 1000)}</small>}
            </div>
            <div className="checkin-buttons">
              {!account ? <>
                <Action disabled={disabled} onClick={save}>保存账号</Action>
                <button type="button" className="action secondary" disabled>立即打卡</button>
              </> : <Action disabled={disabled} onClick={() => change('/checkin/run', {})}>
                {busy ? '打卡中…' : '立即打卡'}
              </Action>}
            </div>
          </div>
        </Panel>
        <Schedule key={account} plan={plan || initial} disabled={!account || disabled}
          onSave={data => change('/checkin/schedule', data)} />
      </AnimatedContent>
    </main>
  );
}
