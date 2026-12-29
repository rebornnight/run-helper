import { useState } from 'react';
import { runStatusOf, statusLabel } from '../utils/api';
import { Panel } from './Glass';
import RubberSegment from './react-bits/RubberSegment';
import GradualBlur from './react-bits/GradualBlur';

function Trash() {
  return (
    <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 6h18M9 6V3h6v3M5 6l1 14q0 1 1 1h10q1 0 1-1l1-14M10 10v7m4-7v7" />
    </svg>
  );
}

function EmptyLog({ filter }) {
  return (
    <div className="empty-log" role="status">
      <svg viewBox="0 0 112 78" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <ellipse cx="56" cy="57" rx="52" ry="15" opacity=".1" />
        <ellipse cx="56" cy="57" rx="42" ry="11" opacity=".2" />
        <path d="M35 59c10-17 33 9 39-10" strokeDasharray="3 5" strokeLinecap="round" />
        <circle cx="32" cy="59" r="3.5" fill="currentColor"/>
        <path d="M74 45S57 28 57 18a17 17 0 0 1 34 0C91 28 74 45 74 45Z" fill="var(--sheet)"/>
        <circle cx="74" cy="18" r="6"/>
      </svg>
      {filter === '全部' ? '暂无本地跑步记录' : `暂无「${filter}」记录`}
    </div>
  );
}

const filters = ['全部', '成功', '待审核', '失败'];
const dateFormat = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
const timeFormat = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit' });
const statusIcons = {
  成功: <path d="m5 12 4 4 10-10" />,
  待审核: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  失败: <path d="m6 6 12 12M6 18 18 6" />,
};

export default function RunHistory({ runs, onDelete, deletingId, clearing, onClear }) {
  const [filter, setFilter] = useState('全部');
  const active = runs.length ? filter : '全部';
  const visible = active === '全部' ? runs : runs.filter(run => statusLabel(run) === active);
  const busy = clearing || deletingId != null;

  return (
    <Panel variant="log" className="run-log" aria-label="本地记录">
      <header className="log-heading">
        <h2>本地记录 <span>{active === '全部'
          ? `${runs.length >= 20 ? '最近 ' : ''}${runs.length} 条`
          : `${visible.length} / ${runs.length} 条`}</span></h2>
        {!!runs.length && (
          <>
            <RubberSegment className="log-filters" items={filters} value={active} onChange={setFilter}
              aria-label="按状态筛选记录" radius={24} stretch={48} speed={1.35}
              trackColor="var(--tile)" thumbColor="var(--selected)" textColor="var(--body)" activeTextColor="var(--ink)" />
            <button onClick={onClear} disabled={busy} className="clear-runs">
              <Trash />{clearing ? '清空中…' : '清空记录'}
            </button>
          </>
        )}
      </header>
      <div className="log-columns log-labels" aria-hidden="true">
        <span>记录时间</span><span>距离</span><span>状态</span><span>备注</span>
      </div>
      <div className="log-window" key={active}>
        {!visible.length ? <EmptyLog filter={active} /> : (
          <>
            <div className="log-list" role="region" aria-label="滚动查看本地记录" tabIndex={0}>
              <div>
                {visible.map(run => {
                  const date = run.created_at * 1000;
                  const day = dateFormat.format(date);
                  const time = timeFormat.format(date);
                  const label = statusLabel(run);
                  return (
                    <article className="log-columns log-item" key={run.id}>
                      <time>{day} <span>{time}</span></time>
                      <strong>{run.distance != null ? Number(run.distance).toFixed(2) : '—'} <small>km</small></strong>
                      <span className={`log-status status-${runStatusOf(run)}`}>
                        <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{statusIcons[label]}</svg>
                        {label}
                      </span>
                      <p>{run.reason}</p>
                      <button className="remove-record" onClick={() => onDelete(run)} disabled={busy}
                        title="删除这条记录" aria-label={`删除 ${day} ${time} 的记录`}>
                        {deletingId === run.id ? '…' : <Trash />}
                      </button>
                    </article>
                  );
                })}
              </div>
            </div>
            {['top', 'bottom'].map(position => (
              <GradualBlur key={position} position={position} autoHide height={46} strength={0.66}
                layers={5} duration={0.16} zIndex={1} tint="color-mix(in srgb, var(--sheet) 12%, transparent)" />
            ))}
          </>
        )}
      </div>
    </Panel>
  );
}
