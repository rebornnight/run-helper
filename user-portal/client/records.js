import { runStatusOf } from '../src/utils/api';

export const STORE = 'qiji-runs-v1';

function record(row) {
  const time = Number(row?.created_at);
  const distance = Number(row?.distance);
  const status = runStatusOf(row);
  if (!Number.isSafeInteger(time) || time <= 0 || time > 253402300799 ||
    row?.distance == null || !Number.isFinite(distance) || distance < 0 ||
    row?.status == null || ![0, 1, 2, 5].includes(status)) {
    throw new Error('记录的时间、里程或状态格式不正确。');
  }
  // 只持久化运动字段。旧数据库的配置快照不参与导入。
  const reason = typeof row.reason === 'string' && /^[\u3400-\u9fff。，、！？：；（）\s]{1,60}$/u.test(row.reason)
    ? row.reason.trim() : '';
  return { id: time + '-' + distance, created_at: time, distance, status, reason };
}

export function loadRuns() {
  const raw = localStorage.getItem(STORE);
  return raw ? JSON.parse(raw).map(record) : [];
}

export async function importRuns(file, previous) {
  if (file.size > 32 * 1024 * 1024) throw new Error('请选择小于 32 MB 的记录文件。');
  let rows;
  try {
    if (/\.json$/i.test(file.name)) {
      const json = JSON.parse(await file.text());
      rows = Array.isArray(json) ? json : json.runs;
    } else {
      const { default: init } = await import('sql.js/dist/sql-asm.js');
      const SQL = await init();
      const db = new SQL.Database(new Uint8Array(await file.arrayBuffer()));
      try {
        db.run('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON;');
        const [result] = db.exec('SELECT created_at, distance, status, reason FROM run_logs ORDER BY created_at DESC LIMIT 5001');
        rows = (result?.values || []).map(([created_at, distance, status, reason]) => ({ created_at, distance, status, reason }));
      } finally {
        db.close();
      }
    }
  } catch {
    throw new Error('无法读取记录。请选择包含 run_logs 表的数据库或跑步记录 JSON。');
  }
  if (!Array.isArray(rows) || !rows.length) throw new Error('文件中没有可导入的跑步记录。');
  if (rows.length > 5000) throw new Error('一次最多导入 5000 条记录，请分批导入。');
  const merged = new Map(previous.map(r => [r.id, r]));
  for (const item of rows) {
    const r = record(item);
    merged.set(r.id, r);
  }
  return [...merged.values()].sort((a, b) => b.created_at - a.created_at);
}
