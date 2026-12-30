"""本机查寝账号、执行结果和北京时间定时计划，与跑步配置分开保存。"""
import json
import logging
import os
import re
import sqlite3
import threading
from contextlib import closing, contextmanager
from datetime import datetime, timedelta, timezone
from importlib.util import find_spec
from urllib.parse import urlsplit
from uuid import uuid4

from flask import Blueprint, current_app, jsonify, redirect, request

import checkin_browser
from config import DB_PATH

BEIJING = timezone(timedelta(hours=8))
DATABASE = DB_PATH + '.checkin.sqlite3'
DEFAULT = {'enabled': False, 'time': '21:05', 'days': list(range(7))}
bp = Blueprint('checkin', __name__, url_prefix='/api/checkin')
_wake = threading.Event()
_worker_lock = threading.Lock()
_worker = None

# 本机接口只回传下列状态和固定文案，不返回账号密码、学校页面或异常原文。
ACTIVE = {
    'starting': '正在打开学工平台…',
    'verification': '正在登录学校统一认证…',
    'location': '正在确认打卡地点…',
    'confirmation': '正在等待学校响应…',
    'submitting': '正在提交打卡…',
}
RESULTS = {
    'success': '今日打卡成功',
    'already': '今日已打卡',
    'not_due': '当前无任务或不在打卡时段',
    'outside': '设备不在学校允许的打卡范围内',
    'login_failed': '登录失败，请检查账号密码',
    'blocked': '学校页面限制访问，请在官方平台核实',
    'http_412': '学校入口返回 HTTP 412，未能进入打卡页',
    'failed': '学校页面提示打卡失败',
    'network': '学校页面未能正常加载，请检查网络',
    'incomplete': '窗口已关闭或等待超时，打卡未确认',
    'unconfirmed': '未能确认结果，请先在学校平台核实',
    'browser_missing': '请安装 Edge 或 Chrome 并在桌面登录后重试',
    'locked': '无法读取本机账号，请清除后重新保存',
    'interrupted': '上次执行中断，请先在学校平台核实',
}
# 需要 Windows 账号加密 + 本机有 Chrome/Chromium（CDP 打卡）+ websocket 客户端。
try:
    import xgdt_checkin  # noqa: F401  确保可导入
    _HAS_CDP = bool(xgdt_checkin.find_chrome())
except Exception:
    _HAS_CDP = False
AVAILABLE = os.name == 'nt' and bool(find_spec('win32crypt')) and _HAS_CDP


def _now():
    return datetime.now(BEIJING)


def _protect(student, password):
    import win32crypt
    data = json.dumps([student, password], ensure_ascii=False).encode('utf-8')
    return win32crypt.CryptProtectData(data, '查寝打卡', None, None, None, 1)


def _unprotect(data):
    import win32crypt
    return json.loads(win32crypt.CryptUnprotectData(data, None, None, None, 1)[1])


class Conflict(Exception):
    pass


@contextmanager
def _database():
    with closing(sqlite3.connect(DATABASE)) as db, db:
        db.row_factory = sqlite3.Row
        # 新账号必须显式开启计划，不把旧版 schedule 表的开网页提醒升级为打卡。
        db.execute('''CREATE TABLE IF NOT EXISTS profile (
            id INTEGER PRIMARY KEY CHECK(id=1), account TEXT NOT NULL,
            protected BLOB NOT NULL, enabled INTEGER DEFAULT 0, at_time TEXT DEFAULT '21:05',
            weekdays TEXT DEFAULT '0123456', since INTEGER DEFAULT 0, last INTEGER,
            job TEXT, source TEXT, started INTEGER, state TEXT)''')
        yield db


def _read(db, now):
    row = db.execute('''SELECT account, enabled, at_time, weekdays, since, last,
                              source, started, state FROM profile WHERE id=1''').fetchone()
    if row is None:
        return dict(DEFAULT, account='', since=0, last=None, source=None, started=None, state=None)
    data = dict(row)
    data['enabled'] = bool(row['enabled'])
    data['days'] = [int(day) for day in data.pop('weekdays')]
    data['time'] = data.pop('at_time')
    if data['state'] in ACTIVE and now.timestamp() - row['started'] > checkin_browser.TIMEOUT + 90:
        data['state'] = 'interrupted'
    return data


def _next(plan, now):
    if not plan['enabled']:
        return None
    hour, minute = map(int, plan['time'].split(':'))
    day = now.replace(hour=0, minute=0, second=0, microsecond=0)
    for offset in range(8):
        due = day + timedelta(days=offset, hours=hour, minutes=minute)
        if due.weekday() not in plan['days'] or due.timestamp() < plan['since']:
            continue
        if offset == 0 and (now >= due + timedelta(minutes=5) or (plan['last'] or 0) >= day.timestamp()):
            continue
        return due


def _status():
    now = _now()
    with _database() as db:
        data = _read(db, now)
    due = _next(data, now)
    data.pop('since')
    data.pop('last')
    state = data['state']
    message = ACTIVE.get(state) or RESULTS.get(state, '')
    if data['started'] and datetime.fromtimestamp(data['started'], BEIJING).date() != now.date():
        message = message.replace('今日', '当日')
    data.update(available=AVAILABLE, busy=state in ACTIVE, message=message,
                next=int(due.timestamp()) if due else None)
    return jsonify(data)


def _check_idle(plan):
    if plan['state'] in ACTIVE:
        raise Conflict('打卡进行中，请等待结果或关闭打卡窗口')


def _check_plan(data):
    if not isinstance(data, dict) or set(data) != set(DEFAULT):
        raise ValueError('请仅填写定时开关、时间和重复日期')
    days = data['days']
    if (type(data['enabled']) is not bool or not isinstance(data['time'], str)
            or not re.fullmatch(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]', data['time'])):
        raise ValueError('请填写有效的打卡时间')
    if (not isinstance(days, list) or not 1 <= len(days) <= 7
            or any(type(d) is not int or not 0 <= d <= 6 for d in days) or len(set(days)) != len(days)):
        raise ValueError('请至少选择一个有效的重复日期')


def _report(job, state):
    with _database() as db:
        result = db.execute('UPDATE profile SET state=? WHERE job=?', (state, job))
        return bool(result.rowcount)


def _execute(job, protected):
    state = 'locked'
    try:
        student, password = _unprotect(protected)
        state = 'unconfirmed'
        outcome = checkin_browser.check_in(student, password, lambda phase: _report(job, phase))
        if outcome in RESULTS:
            state = outcome
    except Exception as exc:
        # 浏览器异常往往包含地址、表单值等信息。
        logging.warning('查寝任务异常 (%s)', type(exc).__name__)
    try:
        with _database() as db:
            db.execute('''UPDATE profile SET state=?, job=NULL,
                          last=CASE WHEN ? THEN started ELSE last END WHERE job=?''',
                       (state, state in ('success', 'already', 'unconfirmed'), job))
    except sqlite3.Error:
        logging.error('无法记录查寝执行结果')
    finally:
        _wake.set()


def _dispatch(now, scheduled=False):
    # 领取和检查同属一个写事务，定时线程、手动点击、多个进程不能并发提交。
    job = uuid4().hex
    with _database() as db:
        db.execute('BEGIN IMMEDIATE')
        plan = _read(db, now)
        due = _next(plan, now)
        in_window = due is not None and due <= now
        if scheduled and (not in_window or plan['state'] in ACTIVE):
            return
        _check_idle(plan)
        if not plan['account']:
            raise Conflict('请先保存账号')
        midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
        if plan['state'] in ('success', 'already') and plan['started'] >= midnight.timestamp():
            return
        protected = db.execute('SELECT protected FROM profile WHERE id=1').fetchone()[0]
        stamp = int(now.timestamp())
        db.execute('''UPDATE profile SET job=?, state='starting', source=?, started=?,
                      last=CASE WHEN ? THEN ? ELSE last END WHERE id=1''',
                   (job, 'scheduled' if scheduled else 'manual', stamp, in_window, stamp))
    try:
        threading.Thread(target=_execute, args=(job, protected), name='checkin-job', daemon=True).start()
    except RuntimeError:
        _report(job, 'interrupted')
        raise Conflict('执行线程未能启动，请稍后重试')


def _tick(now):
    if not os.path.isfile(DATABASE) or not AVAILABLE:
        return 60
    with _database() as db:
        plan = _read(db, now)
    due = _next(plan, now)
    if not due:
        return 60
    if due <= now:
        _dispatch(now, scheduled=True)
        return 60
    return min(60, (due - now).total_seconds())


def _run():
    while True:
        _wake.clear()
        try:
            delay = _tick(_now())
        except (sqlite3.Error, Conflict):
            logging.warning('查寝任务暂时无法执行')
            delay = 60
        _wake.wait(delay)


def start_scheduler():
    global _worker
    if not AVAILABLE or not os.path.isfile(DATABASE):
        return
    with _worker_lock:
        if not _worker or not _worker.is_alive():
            _worker = threading.Thread(target=_run, name='checkin-clock', daemon=True)
            _worker.start()
        else:
            _wake.set()


@bp.before_request
def local_only():
    local = {'127.0.0.1', '::1', 'localhost'}
    if request.remote_addr not in local or urlsplit(request.host_url).hostname not in local:
        return jsonify(error='请在运行服务的电脑上打开查寝打卡'), 403
    if (request.headers.get('Sec-Fetch-Site') not in (None, 'same-origin', 'none')
            or (request.origin and request.origin != request.host_url.rstrip('/'))):
        return jsonify(error='仅允许本机同源访问'), 403
    if request.method in ('POST', 'DELETE'):
        if request.method == 'POST' and not request.is_json:
            return jsonify(error='请使用 JSON 提交'), 415
        if request.content_length and request.content_length > 4096:
            return jsonify(error='请求过长'), 413
        if not AVAILABLE and request.method != 'DELETE':
            return jsonify(error='请在 Windows 本机通过启动器安装查寝依赖'), 503


@bp.after_request
def no_cache(response):
    response.headers['Cache-Control'] = 'no-store'
    return response


@bp.errorhandler(ValueError)
def invalid(exc):
    return jsonify(error=str(exc)), 400


@bp.errorhandler(Conflict)
def conflict(exc):
    return jsonify(error=str(exc)), 409


@bp.errorhandler(sqlite3.Error)
def unavailable(exc):
    return jsonify(error='查寝数据暂时不可用，请稍后重试'), 503


@bp.route('/open')
def open_checkin():
    return redirect(checkin_browser.PORTAL_URL if request.args.get('portal') == '1'
                    else checkin_browser.CHECKIN_URL)


@bp.route('/account', methods=['POST', 'DELETE'])
def account():
    now = _now()
    with _database() as db:
        db.execute('BEGIN IMMEDIATE')
        plan = _read(db, now)
        _check_idle(plan)
        if request.method == 'DELETE':
            db.execute('DELETE FROM profile')
        else:
            if plan['account']:
                raise Conflict('请先清除已保存的账号')
            data = request.get_json(silent=True)
            if not isinstance(data, dict) or set(data) != {'student', 'password'}:
                raise ValueError('请填写学号和密码')
            student, password = data['student'], data['password']
            if not isinstance(student, str) or not re.fullmatch(r'[a-zA-Z0-9_.-]{1,32}', student):
                raise ValueError('请输入有效的学号或账号')
            if not isinstance(password, str) or not 1 <= len(password) <= 256 or '\x00' in password:
                raise ValueError('请输入有效的密码')
            try:
                protected = _protect(student, password)
            except Exception:
                return jsonify(error='Windows 无法加密账号，未保存'), 503
            masked = '•••• •••• ' + student[-4:] if len(student) > 4 else '••••'
            db.execute('INSERT INTO profile(id, account, protected) VALUES(1, ?, ?)', (masked, protected))
    _wake.set()
    return _status()


@bp.route('/status')
@bp.route('/schedule', methods=['GET', 'POST'])
def schedule():
    if request.method == 'POST':
        data = request.get_json(silent=True)
        _check_plan(data)
        now = _now()
        with _database() as db:
            db.execute('BEGIN IMMEDIATE')
            plan = _read(db, now)
            _check_idle(plan)
            if not plan['account']:
                raise Conflict('请先保存账号')
            db.execute('UPDATE profile SET enabled=?, at_time=?, weekdays=?, since=? WHERE id=1',
                       (data['enabled'], data['time'], ''.join(map(str, sorted(data['days']))),
                        int(now.replace(second=0, microsecond=0).timestamp())))
        if not current_app.testing:
            start_scheduler()
    return _status()


@bp.post('/run')
def run_checkin():
    if request.get_json(silent=True) != {}:
        raise ValueError('只能使用已保存的本机账号')
    _dispatch(_now())
    return _status()
