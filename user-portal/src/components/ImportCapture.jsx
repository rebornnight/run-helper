import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { Dialog, Panel, Title } from './Glass';
import AnimatedContent from './react-bits/AnimatedContent';
import SpotlightCard from './react-bits/SpotlightCard';
import { showMsg, apiPost, apiDelete } from '../utils/api.jsx';
import { usePopupAnimation } from '../utils/animations';

const cardEntrance = { distance: 20, duration: 0.46, ease: 'power2.out' };

const FIELD_LABELS = {
  student_num: '学号',
  card_id: '校园卡 ID',
  uid: '用户 ID',
  school_id: '学校 ID',
  term_id: '学期 ID',
  class_id: '班级 ID',
};

function ConfigDisplay({ config, label, children }) {
  const token = config.token || '';
  const masked = token.length > 8 ? token.slice(0, 4) + '••••' + token.slice(-4) : '••••••••';
  return (
    <Panel className="config-panel" aria-label={label}>
      <SpotlightCard className="config-face" intensity={0.08} flare={false}>
        <header>
          <h3>
            <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
              <rect x="2" y="4" width="20" height="16" rx="4" />
              <path d="M6 9h5m-5 5h12m-3-5h3" />
            </svg>
            {label}
          </h3>
          {children && (
            <span className="config-saved">
              <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" />
              </svg>
              已保存
            </span>
          )}
        </header>
        <dl data-glass-skip="">
          {Object.entries(FIELD_LABELS).map(([key, name]) => (
            <div key={key}>
              <dt>{name}</dt>
              <dd>{config[key] === '' ? '—' : config[key] ?? '—'}</dd>
            </div>
          ))}
          <div className="config-secret">
            <dt>
              <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
                <rect x="5" y="10" width="14" height="11" rx="3" /><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2" />
              </svg>
              Token
            </dt>
            <dd>{token ? masked : '—'}</dd>
          </div>
        </dl>
        {children && <footer>{children}</footer>}
      </SpotlightCard>
    </Panel>
  );
}

export default function ImportCapture({ savedConfig: propSavedConfig = null, onSectionChange, onClearConfig, onSaveConfig }) {
  const navigate = useNavigate();
  const [rawBody, setRawBody] = useState('');
  const [importing, setImporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState(null);
  const [savedConfig, setSavedConfig] = useState(propSavedConfig);
  const [error, setError] = useState(null);
  const [showOverwrite, setShowOverwrite] = useState(false);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);

  // 编辑配置
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  const pendingRef = useRef(null);
  const { cardRef: overwriteCardRef, animateOut: overwriteAnimateOut } = usePopupAnimation(showOverwrite && pending && savedConfig);
  const { backdropRef: editBackdropRef, cardRef: editCardRef, animateOut: editAnimateOut } = usePopupAnimation(showEdit);

  useEffect(() => {
    if (!showEdit) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !savingEdit) editAnimateOut(() => setShowEdit(false));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showEdit, savingEdit, editAnimateOut]);

  // 从父组件同步配置数据（Dashboard 已预加载）
  useEffect(() => {
    setSavedConfig(propSavedConfig);
  }, [propSavedConfig]);

  // Pending result entrance（与 RunHistory 一致的动画模式）
  useEffect(() => {
    if (!pendingRef.current || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(pendingRef.current,
        { opacity: 0, y: 20 },
        { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', force3D: true }
      );
    });
    return () => ctx.revert();
  }, [pending]);

  const handleImport = async () => {
    if (!rawBody.trim()) {
      showMsg('请先粘贴抓包数据', 'error');
      return;
    }
    setImporting(true);
    setError(null);
    setPending(null);
    setShowOverwrite(false);
    try {
      const res = await apiPost('/capture/import', { raw_body: rawBody }, true);
      setPending(res.extracted);
      showMsg('解析成功，请点击保存配置', 'success');
    } catch (e) {
      setError(e.message);
      showMsg('解析失败: ' + e.message, 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleSave = async () => {
    if (savedConfig) {
      // 有已保存配置，弹出覆盖确认
      setShowOverwrite(true);
      return;
    }
    await doSave();
  };

  const doSave = async () => {
    if (!pending) return;
    setSaving(true);
    try {
      const res = await apiPost('/capture/save', pending, true);
      setSavedConfig(pending);
      setPending(null);
      setShowOverwrite(false);
      onSaveConfig?.(pending);
      showMsg('配置已保存', 'success');
    } catch (e) {
      showMsg('保存失败: ' + e.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleOverwrite = async () => {
    await doSave();
  };

  const handleKeepOld = () => {
    setPending(null);
    setShowOverwrite(false);
    showMsg('已保留原配置', 'info');
  };

  const handleClear = () => {
    setRawBody('');
    setPending(null);
    setError(null);
    setShowOverwrite(false);
  };

  const handleRevoke = async () => {
    setRevoking(true);
    try {
      await apiDelete('/capture/config');
      setSavedConfig(null);
      setConfirmRevoke(false);
      onClearConfig?.();
      showMsg('已取消授权并删除相关数据', 'success');
    } catch (e) {
      showMsg('取消失败: ' + e.message, 'error');
    } finally {
      setRevoking(false);
    }
  };

  // ── 编辑配置 ──
  const openEdit = () => {
    setEditForm({
      uid: savedConfig?.uid ?? '',
      token: '',                       // 留空 = 不修改
      school_id: savedConfig?.school_id ?? '',
      term_id: savedConfig?.term_id ?? '',
      student_num: savedConfig?.student_num ?? '',
      class_id: String(savedConfig?.class_id ?? 0),
      card_id: savedConfig?.card_id ?? '',
    });
    setEditError('');
    setShowEdit(true);
  };

  const handleSaveEdit = async () => {
    setSavingEdit(true);
    setEditError('');
    try {
      const res = await apiPost('/capture/config', editForm);
      if (res.error) {
        setEditError(res.error);
        return;
      }
      setSavedConfig(res.config);
      onSaveConfig?.(res.config);
      editAnimateOut(() => setShowEdit(false));
      showMsg('配置已更新', 'success');
    } catch (e) {
      setEditError(e.message || '保存失败');
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div>
      <div className="capture-card mb-8">
        <Title>模拟跑步环境</Title>
        <p className="text-sm text-neutral-400 mt-1">
          将请求信息粘贴到下方，系统将自动解析。详细操作步骤请查看<a href="#" onClick={(e) => { e.preventDefault(); navigate('/guide'); }} className="text-blue-500 hover:text-blue-400 underline">「使用说明」</a>
        </p>
      </div>

      {/* 已保存的配置 */}
      {savedConfig && !pending && !showOverwrite && (
        <AnimatedContent {...cardEntrance} className="mb-6" trigger="mount" delay={0.18}>
          <ConfigDisplay config={savedConfig} label="当前配置">
            <button onClick={openEdit}>编辑配置</button>
            <button onClick={() => setConfirmRevoke(true)}>取消授权并删除相关数据</button>
          </ConfigDisplay>
        </AnimatedContent>
      )}

      {/* 输入区 */}
      <AnimatedContent {...cardEntrance} delay={propSavedConfig ? 0.32 : 0.18} threshold={0.04}>
        <Panel className="capture-card card-apple p-6 mb-6" aria-label="请求体内容" data-glass-skip="">
          <label className="block text-sm font-medium text-neutral-700 mb-2">
            请求体内容
          </label>
          <textarea
            value={rawBody}
            onChange={(e) => setRawBody(e.target.value)}
            placeholder={savedConfig
              ? '当前配置会在其它设备登录当前小程序账号时失效，失效后请重新按照使用说明导入配置'
              : '将请求信息粘贴到这里...'}
            rows={5}
            className="w-full px-4 py-3 text-sm font-mono text-neutral-800 bg-neutral-50 border border-neutral-200 rounded-xl resize-y focus:outline-none focus:ring-2 focus:ring-neutral-900/20 focus:border-neutral-400 transition placeholder:text-neutral-300"
          />
          <div className="flex items-center justify-between mt-3">
            <button
              onClick={handleClear}
              className="text-xs text-neutral-400 hover:text-neutral-600 transition"
            >
              清空
            </button>
            <button
              onClick={handleImport}
              disabled={importing || !rawBody.trim()}
              className="px-6 py-2.5 rounded-xl bg-neutral-900 text-white text-sm font-semibold hover:bg-neutral-800 hover:scale-[1.02] disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.97] flex items-center gap-2"
            >
              {importing ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  解析中...
                </>
              ) : (
                '导入配置'
              )}
            </button>
          </div>
        </Panel>
      </AnimatedContent>

      {/* 错误提示 */}
      {error && (
        <div className="card-apple rounded-super p-4 mb-6 border border-red-100/60 bg-red-50/30 shadow-apple-sm">
          <div className="flex items-center gap-2 text-sm text-red-600">
            <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
            </svg>
            <span>{error}</span>
          </div>
        </div>
      )}

      {/* 解析结果（待保存） */}
      {pending && !showOverwrite && (
        <div className="space-y-4" ref={pendingRef}>
          <ConfigDisplay config={pending} label="解析结果（尚未保存）" />
          <div className="flex justify-end">
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-8 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-500 hover:scale-[1.02] disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.97] flex items-center gap-2"
            >
              {saving ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  保存中...
                </>
              ) : (
                '保存配置'
              )}
            </button>
          </div>
        </div>
      )}

      {/* 覆盖确认对话框 */}
      {showOverwrite && pending && savedConfig && (
        <div ref={overwriteCardRef} className="card-apple rounded-super border border-amber-100/60 shadow-apple-sm overflow-hidden">
          <div className="px-6 py-4 border-b border-amber-100 bg-amber-50/50">
            <h3 className="text-sm font-semibold text-neutral-900 flex items-center gap-2">
              <svg className="w-4 h-4 text-amber-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/>
                <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
              </svg>
              已有保存的配置
            </h3>
          </div>
          <div className="p-6 space-y-6">
            {/* 旧配置 */}
            <div>
              <p className="text-xs text-neutral-400 mb-2 font-medium">当前配置</p>
              <ConfigDisplay config={savedConfig} label="当前配置" />
            </div>
            {/* 新配置 */}
            <div>
              <p className="text-xs text-neutral-400 mb-2 font-medium">新解析的配置</p>
              <ConfigDisplay config={pending} label="新配置" />
            </div>
            {/* 操作按钮 */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-neutral-100">
              <button
                onClick={() => overwriteAnimateOut(handleKeepOld)}
                className="px-5 py-2 rounded-xl border border-neutral-200 text-sm text-neutral-600 font-medium hover:bg-neutral-50 transition"
              >
                仍然使用原配置
              </button>
              <button
                onClick={() => overwriteAnimateOut(handleOverwrite)}
                className="px-5 py-2 rounded-xl bg-red-500 text-white text-sm font-semibold hover:bg-red-400 hover:scale-[1.02] transition active:scale-[0.97]"
              >
                覆盖原有配置
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 取消授权确认弹窗 */}
      <Dialog
        open={Boolean(confirmRevoke && savedConfig)}
        title="确认取消授权？"
        onClose={() => { if (!revoking) setConfirmRevoke(false); }}
        actions={<>
          <button
            type="button"
            className="action secondary"
            disabled={revoking}
            onClick={() => setConfirmRevoke(false)}
          >
            取消
          </button>
          <button
            type="button"
            className="action primary"
            disabled={revoking}
            onClick={() => {
              setConfirmRevoke(false);
              handleRevoke();
            }}
          >
            {revoking ? '处理中…' : '确认删除'}
          </button>
        </>}
      >
        <p className="terms-text">
          取消授权后，将删除已存储的身份认证信息及任务相关数据。此操作不可撤销，确定要继续吗？
        </p>
      </Dialog>

      {/* 编辑配置弹窗 */}
      {showEdit && savedConfig && (
        <div
          ref={editBackdropRef}
          data-popup-backdrop=""
          onClick={() => editAnimateOut(() => setShowEdit(false))}
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
        >
          <div
            ref={editCardRef}
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col will-change-transform"
          >
            <div className="px-6 py-4 border-b border-neutral-100 shrink-0">
              <h3 className="text-base font-semibold text-neutral-900">编辑配置</h3>
              <p className="text-xs text-neutral-400 mt-1">留空的字段表示不修改</p>
            </div>

            <div className="px-6 py-4 space-y-3 overflow-y-auto">
              {[
                ['uid', '用户ID', 'text'],
                ['token', 'Token', 'password'],
                ['school_id', '学校ID', 'text'],
                ['term_id', '学期ID', 'text'],
                ['student_num', '学号', 'text'],
                ['class_id', '班级ID', 'number'],
                ['card_id', '校园卡ID', 'text'],
              ].map(([key, label, type]) => (
                <div key={key}>
                  <label className="block text-xs font-medium text-neutral-500 mb-1">{label}</label>
                  <input
                    type={type}
                    value={editForm[key] ?? ''}
                    onChange={(e) => setEditForm((f) => ({ ...f, [key]: e.target.value }))}
                    placeholder={
                      key === 'token'
                        ? `留空则不修改（当前 ${savedConfig?.token || '未设置'}）`
                        : ''
                    }
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-200 bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-neutral-900/15 focus:border-neutral-400 transition placeholder:text-neutral-300"
                  />
                </div>
              ))}
              {editError && (
                <p className="text-sm text-red-500 pt-1">{editError}</p>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-neutral-100 bg-neutral-50/50 shrink-0">
              <button
                onClick={() => editAnimateOut(() => setShowEdit(false))}
                disabled={savingEdit}
                className="px-5 py-2 rounded-xl border border-neutral-200 text-sm text-neutral-600 font-medium hover:bg-white transition"
              >
                取消
              </button>
              <button
                onClick={handleSaveEdit}
                disabled={savingEdit}
                className="px-6 py-2 rounded-xl bg-neutral-900 text-white text-sm font-semibold hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed transition active:scale-[0.97] flex items-center gap-2"
              >
                {savingEdit ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    保存中...
                  </>
                ) : '保存'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
