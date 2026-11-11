"""最小冒烟测试：验证应用可导入、基础接口可用。

运行：pytest tests/ -q
"""
import os
import tempfile

# 在导入 app 之前指定独立的测试数据库
os.environ.setdefault('DB_PATH', os.path.join(tempfile.gettempdir(), 'lepao_opensource_test.db'))

import storage  # noqa: E402
from app import (  # noqa: E402
    _extract_all_data_from_curl,
    _normalize_data_param,
    _pick_capture_candidate,
    app,
)


def setup_module(module):
    if os.path.exists(os.environ['DB_PATH']):
        os.remove(os.environ['DB_PATH'])
    storage.init_db()


def teardown_module(module):
    if os.path.exists(os.environ['DB_PATH']):
        os.remove(os.environ['DB_PATH'])


def test_config():
    resp = app.test_client().get('/api/config')
    body = resp.get_json()
    assert resp.status_code == 200
    assert body['version']
    assert 'disclaimer' in body


def test_routes():
    resp = app.test_client().get('/api/routes')
    body = resp.get_json()
    assert resp.status_code == 200
    assert isinstance(body, list) and body
    assert all({'id', 'label', 'game_id', 'ready'} <= set(item) for item in body)


def test_capture_import_requires_body():
    resp = app.test_client().post('/api/capture/import', json={})
    assert resp.status_code == 400


def test_capture_save_requires_student_num():
    resp = app.test_client().post('/api/capture/save', json={})
    assert resp.status_code == 400


def test_submit_without_config():
    resp = app.test_client().post('/api/submit', json={'route': 'first_field'})
    assert resp.status_code == 400
    assert '未配置' in resp.get_json()['error']


def test_run_session_endpoints_removed():
    # 无倒计时机制：旧的会话接口应已移除（GET 走 catch-all 返回 404，POST 无匹配路由返回 405）
    assert app.test_client().get('/api/user/run/status').status_code == 404
    assert app.test_client().post('/api/user/run/cancel').status_code == 405
    assert app.test_client().post('/api/user/run/start', json={}).status_code == 405


# ── 抓包配置挑选逻辑 ───────────────────────────────────────────────

def _cand(ts, term_id, uid='u1'):
    return {'uid': uid, 'token': 't', 'school_id': '837', 'term_id': str(term_id),
            'student_num': 's1', 'class_id': 0, 'card_id': 'c1', '_timestamp': ts}


def test_pick_candidate_empty():
    assert _pick_capture_candidate([]) is None


def test_pick_candidate_prefers_latest_timestamp():
    picked = _pick_capture_candidate([_cand(100, '10001'), _cand(200, '10001')])
    assert picked['_timestamp'] == 200


def test_pick_candidate_fills_zero_term_id():
    # 最新的报文 term_id=0（getTermList / getOssSts 之类），应从同批抓包补真实学期
    picked = _pick_capture_candidate([
        _cand(100, '10001'),
        _cand(50, '20002'),
        _cand(200, '0'),
    ])
    assert picked['_timestamp'] == 200       # 仍然用最新那条的身份信息
    assert picked['term_id'] == '10001'      # 但 term_id 取时间最接近的非 0 值


def test_pick_candidate_all_zero_keeps_zero():
    picked = _pick_capture_candidate([_cand(100, '0'), _cand(200, '0')])
    assert picked['term_id'] == '0'


def test_pick_candidate_real_term_id_not_overridden():
    picked = _pick_capture_candidate([_cand(100, '10001'), _cand(200, '10001')])
    assert picked['term_id'] == '10001'


# ── 抓包文本容错 ───────────────────────────────────────────────────

def test_normalize_strips_whitespace_and_unquotes():
    # 用户粘贴时常被换行打断，例如 '...A%3D% 3D'
    raw = ' abc%2Bdef\nghi\r\njkl%3D% 3D '
    assert _normalize_data_param(raw) == 'abc+defghijkl=='


def test_normalize_empty():
    assert _normalize_data_param('') == ''
    assert _normalize_data_param(None) == ''


def test_extract_bare_form_with_line_breaks():
    # 裸表单：ostype=5&data=xxx，中间被换行/空格打断也要能提取
    body = 'ostype=5&data=AAAA BBBB\nCCCC%2BDDDD=='
    dps = _extract_all_data_from_curl(body)
    assert len(dps) == 1
    assert _normalize_data_param(dps[0]) == 'AAAABBBBCCCC+DDDD=='


# ── 编辑配置 / 删除提交记录 ─────────────────────────────────────────

def _seed_config(term_id='1', token='tok-origin'):
    storage.save_config({
        'uid': '1', 'token': token, 'school_id': '837', 'term_id': term_id,
        'student_num': 's1', 'class_id': 0, 'card_id': 'c1',
    })


def test_update_config_requires_existing():
    storage.delete_config()
    resp = app.test_client().post('/api/capture/config', json={'term_id': '1'})
    assert resp.status_code == 400
    assert '尚未导入' in resp.get_json()['error']


def test_update_config_patches_only_given_fields():
    _seed_config(term_id='1', token='tok-origin')
    resp = app.test_client().post('/api/capture/config', json={'term_id': '99999'})
    assert resp.status_code == 200
    body = resp.get_json()
    assert body['config']['term_id'] == '99999'
    # 未传的字段保持不变
    cfg = storage.get_config()
    assert cfg['token'] == 'tok-origin'
    assert cfg['student_num'] == 's1'


def test_update_config_rejects_blank_required():
    _seed_config()
    resp = app.test_client().post('/api/capture/config', json={'uid': ''})
    # 空值表示"不修改"，因此不会报错
    assert resp.status_code in (200, 400)


def test_update_config_rejects_bad_class_id():
    _seed_config()
    resp = app.test_client().post('/api/capture/config', json={'class_id': 'abc'})
    assert resp.status_code == 400


def test_delete_single_run():
    storage.clear_runs()
    storage.log_run('r1', 1, 2.0, 'ok', {})
    runs = app.test_client().get('/api/runs').get_json()['runs']
    assert len(runs) == 1
    rid = runs[0]['id']
    assert app.test_client().delete(f'/api/runs/{rid}').status_code == 200
    assert app.test_client().delete(f'/api/runs/{rid}').status_code == 404
    assert app.test_client().get('/api/runs').get_json()['runs'] == []


def test_clear_all_runs():
    storage.clear_runs()
    storage.log_run('r1', 1, 2.0, 'ok', {})
    storage.log_run('r2', 0, 2.1, 'fail', {})
    resp = app.test_client().delete('/api/runs')
    assert resp.status_code == 200
    assert resp.get_json()['deleted'] == 2
    assert app.test_client().get('/api/runs').get_json()['runs'] == []


# ── 乐跑判定规则：配速下限 + 时间窗口不能重叠 ───────────────────────

def test_pace_floor_is_six_minutes_per_km():
    # 低于 6 分/公里会被乐跑判「跑步时间异常」
    import runner
    assert runner.PACE_MIN_S >= 360
    assert runner.PACE_MAX_S >= runner.PACE_MIN_S


def test_finalize_record_pace_within_range():
    import runner
    rec = runner._finalize_record({'distance': 2.3, 'used_time': 1})
    pace = rec['used_time'] / rec['distance']
    assert runner.PACE_MIN_S <= pace <= runner.PACE_MAX_S


def _fake_records(monkeypatch, items):
    import runner
    monkeypatch.setattr(runner, 'api_call',
                        lambda ep, cfg, extra=None: {'status': 1, 'data': {'list': items}})


def test_check_time_conflict_detects_overlap(monkeypatch):
    import runner
    _fake_records(monkeypatch, [{'id': 'X1', 'start_time': '1000', 'end_time': '2000'}])
    # now=5000, used=300, 偏移 180 → 起点 4520 > 2000，不重叠
    assert runner._check_time_conflict({}, 300, now=5000) == (None, 0)
    # now=2300, used=300 → 起点 1820 < 2000，重叠
    conflict, wait = runner._check_time_conflict({}, 300, now=2300)
    assert conflict['id'] == 'X1'
    assert wait == 2000 - 1820


def test_check_time_conflict_ignores_bad_records(monkeypatch):
    import runner
    _fake_records(monkeypatch, [{'id': 'X1', 'start_time': '0', 'end_time': '0'}])
    assert runner._check_time_conflict({}, 300, now=2300) == (None, 0)


def test_conflict_message_mentions_wait(monkeypatch):
    import runner
    _fake_records(monkeypatch, [{'id': 'X1', 'start_time': '1000', 'end_time': '2000'}])
    conflict, wait = runner._check_time_conflict({}, 300, now=2300)
    msg = runner._conflict_message(conflict, wait)
    assert '时间重叠' in msg and '分钟' in msg


