"""仅操作临时数据库和本地测试替身。任何用例均不登录学校。"""
import sqlite3
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path
from unittest.mock import Mock

import pytest

USER = {'student': 'test-123456', 'password': 'test-only-password'}
PLAN = {'time': '21:05', 'days': list(range(7)), 'enabled': True}


@pytest.fixture
def checkin():
    import checkin
    return checkin


@pytest.fixture
def today(checkin):
    return datetime(2026, 12, 28, 21, 5, tzinfo=checkin.BEIJING)  # 周一


@pytest.fixture
def client(tmp_path, monkeypatch, today, checkin):
    from app import app
    monkeypatch.setattr(checkin, 'DATABASE', str(tmp_path / 'checkin.sqlite3'))
    monkeypatch.setattr(checkin, '_now', lambda: today)
    monkeypatch.setattr(checkin, 'AVAILABLE', True)
    monkeypatch.setattr(checkin, '_protect', lambda student, password: b'protected')
    monkeypatch.setattr(checkin, '_unprotect', lambda blob: tuple(USER.values()))
    monkeypatch.setattr(checkin.checkin_browser, 'check_in', Mock(return_value='success'))
    monkeypatch.setitem(app.config, 'TESTING', True)
    return app.test_client()


def status(client):
    response = client.get('/api/checkin/status')
    assert response.status_code == 200
    assert response.headers['Cache-Control'] == 'no-store'
    return response.json


def wait_for_result(client):
    for _ in range(100):
        data = status(client)
        if not data['busy']:
            return data
        time.sleep(.02)
    pytest.fail('未能结束查寝测试')


def save(client):
    response = client.post('/api/checkin/account', json=USER)
    assert response.status_code == 200
    assert response.json['account'].endswith('3456')
    assert not response.json['enabled']
    assert all(v not in response.get_data(as_text=True) for v in USER.values())


def test_default_and_no_account(client, checkin):
    assert not status(client)['account']
    assert status(client)['next'] is None
    assert client.post('/api/checkin/run', json={}).status_code == 409
    assert client.post('/api/checkin/schedule', json=PLAN).status_code == 409
    checkin.checkin_browser.check_in.assert_not_called()


def test_local_settings(client):
    for method, url, body in [('GET', 'status', None), ('POST', 'account', USER),
                              ('POST', 'run', {}), ('POST', 'schedule', PLAN), ('DELETE', 'account', None)]:
        def send(**kwargs):
            return client.open('/api/checkin/' + url, method=method, json=body, **kwargs)
        assert send(headers={'Origin': 'https://other.invalid'}).status_code == 403
        assert send(environ_base={'REMOTE_ADDR': '192.0.2.1'}).status_code == 403
        assert send(headers={'Host': 'other.invalid'}).status_code == 403
        assert send(headers={'Sec-Fetch-Site': 'cross-site'}).status_code == 403
    assert client.post('/api/checkin/run', data='{}').status_code == 415
    assert client.post('/api/checkin/run', json={'url': 'https://other.invalid'}).status_code == 400


@pytest.mark.parametrize('invalid', [
    {'time': '21:60'}, {'time': '9:01'}, {'time': '24:00'}, {'time': None},
    {'days': []}, {'days': [1, 1]}, {'days': [7]}, {'days': [True]},
    {'enabled': 1}, {'url': 'https://other.invalid'}, {'password': 'not-accepted'},
])
def test_reject_invalid_plan(invalid, client):
    assert client.post('/api/checkin/schedule', json={**PLAN, **invalid}).status_code == 400
    assert not status(client)['enabled']


@pytest.mark.parametrize('bad', [{'student': ''}, {'student': 'bad id'}, {'password': ''},
                                 {'password': None}, {'student': True}, {'extra': 1}])
def test_reject_invalid_account(bad, client):
    assert client.post('/api/checkin/account', json={**USER, **bad}).status_code == 400
    assert not status(client)['account']


def test_protection_unavailable(client, monkeypatch, checkin):
    monkeypatch.setattr(checkin, '_protect', Mock(side_effect=RuntimeError(USER['password'])))
    response = client.post('/api/checkin/account', json=USER)
    assert response.status_code == 503
    assert USER['password'] not in response.get_data(as_text=True)
    assert not status(client)['account']


def test_dpapi(checkin):
    if not checkin.AVAILABLE:
        pytest.skip('需要 Windows 当前用户的凭据保护')
    data = checkin._protect(**USER)
    assert all(s.encode() not in data for s in USER.values())
    assert checkin._unprotect(data) == list(USER.values())


def test_profile_and_clear(client, today, checkin):
    save(client)
    assert client.post('/api/checkin/account', json=USER).status_code == 409
    result = client.post('/api/checkin/schedule', json=dict(PLAN, days=[4, 0], time='22:10'))
    assert result.status_code == 200
    stored = status(client)
    assert stored['enabled'] and stored['days'] == [0, 4]
    assert stored['next'] == today.replace(hour=22, minute=10).timestamp()
    assert 'protected' not in stored and 'password' not in stored
    assert all(v.encode() not in Path(checkin.DATABASE).read_bytes() for v in USER.values())
    assert not client.delete('/api/checkin/account').json['account']
    assert not status(client)['enabled']
    checkin._tick(today.replace(hour=22, minute=10))
    checkin.checkin_browser.check_in.assert_not_called()


def test_legacy_reminder_is_not_authorization(client, today, checkin):
    with sqlite3.connect(checkin.DATABASE) as db:
        db.execute('CREATE TABLE schedule(id,enabled,at_time,weekdays,since,last,result)')
        db.execute("INSERT INTO schedule VALUES(1,1,'21:05','0',0,NULL,NULL)")
    db.close()
    checkin._tick(today)
    assert not status(client)['enabled']
    save(client)
    checkin._tick(today)
    checkin.checkin_browser.check_in.assert_not_called()


def test_save_after_time_and_next_week(client, today, checkin):
    save(client)
    resp = client.post('/api/checkin/schedule', json=dict(PLAN, days=[0], time='21:04'))
    assert resp.json['next'] == (today - timedelta(minutes=1) + timedelta(days=7)).timestamp()
    checkin._tick(today)
    checkin.checkin_browser.check_in.assert_not_called()


def test_trigger_once_and_resume(client, today, monkeypatch, checkin):
    save(client)
    client.post('/api/checkin/schedule', json=PLAN)
    assert checkin._tick(today - timedelta(seconds=15)) == 15
    checkin.checkin_browser.check_in.assert_not_called()
    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(checkin._tick, [today + timedelta(seconds=237)] * 6))
    after = wait_for_result(client)
    assert (after['state'], after['source']) == ('success', 'scheduled')
    assert after['next'] == (today + timedelta(days=1)).timestamp()
    client.post('/api/checkin/schedule', json=dict(PLAN, time='21:15'))
    checkin._tick(today + timedelta(minutes=10))
    client.post('/api/checkin/run', json={})
    assert checkin.checkin_browser.check_in.call_count == 1
    next_day = today + timedelta(days=1, minutes=10)
    monkeypatch.setattr(checkin, '_now', lambda: next_day)
    checkin._tick(next_day)
    assert wait_for_result(client)['state'] == 'success'
    assert checkin.checkin_browser.check_in.call_count == 2


def test_missed_or_disabled(client, today, checkin):
    save(client)
    client.post('/api/checkin/schedule', json=PLAN)
    checkin._tick(today + timedelta(minutes=5))
    client.post('/api/checkin/schedule', json=checkin.DEFAULT)
    checkin._dispatch(today, scheduled=True)
    checkin.checkin_browser.check_in.assert_not_called()


def test_manual_busy_and_scheduled_race(client, today, monkeypatch, checkin):
    ready, release = threading.Event(), threading.Event()

    def run(student, password, report):
        assert (student, password) == tuple(USER.values())
        assert report('verification')
        ready.set()
        release.wait(3)
        return 'already'

    save(client)
    client.post('/api/checkin/schedule', json=PLAN)
    mocked = Mock(side_effect=run)
    monkeypatch.setattr(checkin.checkin_browser, 'check_in', mocked)
    try:
        assert client.post('/api/checkin/run', json={}).json['busy']
        assert ready.wait(2)
        assert status(client)['state'] == 'verification'
        assert client.post('/api/checkin/run', json={}).status_code == 409
        assert client.post('/api/checkin/schedule', json=checkin.DEFAULT).status_code == 409
        assert client.delete('/api/checkin/account').status_code == 409
        checkin._tick(today)
    finally:
        release.set()
    after = wait_for_result(client)
    assert after['state'] == 'already' and after['source'] == 'manual'
    checkin._tick(today)
    mocked.assert_called_once()


def test_browser_error_never_confirms_or_logs_password(client, caplog, checkin):
    save(client)
    checkin.checkin_browser.check_in.side_effect = RuntimeError(USER['password'])
    client.post('/api/checkin/run', json={})
    assert wait_for_result(client)['state'] == 'unconfirmed'
    assert USER['password'] not in caplog.text


def test_failing_manual_attempt_does_not_trigger_second_login(client, today, checkin):
    save(client)
    client.post('/api/checkin/schedule', json=PLAN)
    checkin.checkin_browser.check_in.return_value = 'login_failed'
    client.post('/api/checkin/run', json={})
    assert wait_for_result(client)['state'] == 'login_failed'
    checkin._tick(today)
    checkin.checkin_browser.check_in.assert_called_once()


def test_yesterday_success_does_not_count_as_today(client, today, checkin, monkeypatch):
    save(client)
    client.post('/api/checkin/run', json={})
    assert wait_for_result(client)['state'] == 'success'
    monkeypatch.setattr(checkin, '_now', lambda: today + timedelta(days=1))
    assert '今日' not in status(client)['message']
    client.post('/api/checkin/run', json={})
    assert wait_for_result(client)['state'] == 'success'
    assert checkin.checkin_browser.check_in.call_count == 2


def test_recover_after_shutdown(client, today, checkin):
    save(client)
    with checkin._database() as db:
        db.execute("UPDATE profile SET state='starting', job='old', started=?", (today.timestamp() - 360,))
    assert status(client)['state'] == 'interrupted'
    assert client.delete('/api/checkin/account').status_code == 200
    save(client)
    assert not checkin._report('old', 'success')
    assert status(client)['state'] is None
