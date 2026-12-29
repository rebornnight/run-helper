import { useState } from 'react';
import CountUp from './react-bits/CountUp';
import { Panel } from './Glass';
import { runStatusOf } from '../utils/api';

function getWeek(runs, now) {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const days = Array.from('一二三四五六日', (label, index) => {
    const date = new Date(monday);
    date.setDate(date.getDate() + index);
    return { label, date, distance: 0, count: 0 };
  });
  for (const run of runs) {
    if (runStatusOf(run) !== 1) continue;
    const when = new Date(run.created_at * 1000);
    const day = days[(when.getDay() + 6) % 7];
    if (day && when >= monday && when <= now) {
      day.count++;
      day.distance += Number(run.distance) || 0;
    }
  }
  return days;
}

function dateLabel(d) {
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日`;
}

export default function WeekSummary({ runs }) {
  const [selected, setSelected] = useState(null);
  const now = new Date();
  const days = getWeek(runs, now);
  const max = Math.max(1, ...days.map(d => d.distance));
  const total = days.reduce((sum, day) => sum + day.distance, 0);
  const count = days.reduce((sum, day) => sum + day.count, 0);
  const activeDay = days.find(day => day.date.getTime() === selected);
  const distance = activeDay ? activeDay.distance : total;
  return (
    <Panel className="week" aria-label="每周统计">
      <div className="week-metrics">
        <h2>{activeDay ? '周' + activeDay.label + '里程' : '本周里程'}</h2>
        <div className="distance-total">
          <span className="sr-only" aria-live="polite">{distance.toFixed(2)} 公里</span>
          <strong aria-hidden="true"><CountUp to={distance} decimals={2} duration={0.65} /></strong> <span aria-hidden="true">km</span>
        </div>
        <p className="section-note">
          {activeDay ? dateLabel(activeDay.date) : '本周'}成功 {activeDay ? activeDay.count : count} 次
        </p>
        {runs.length >= 20 && <p className="section-note">仅统计最近 20 条</p>}
      </div>
      <ul className="week-bars" aria-label="本周每日里程">
        {days.map(({ label, date, distance }) => (
          <li key={label} aria-current={date.getDay() === now.getDay() ? 'date' : undefined}>
            <button type="button" aria-label={`${dateLabel(date)}，周${label}，${distance.toFixed(2)} 公里`}
              aria-pressed={date.getTime() === selected}
              onClick={() => setSelected(date.getTime() === selected ? null : date.getTime())}>
              <span className="bar-track">
                {!!distance && <span className="bar-fill" style={{ height: `${distance / max * 100}%` }} />}
              </span>
              <span>{label}</span>
              <span role="tooltip">{distance.toFixed(2)} km</span>
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
