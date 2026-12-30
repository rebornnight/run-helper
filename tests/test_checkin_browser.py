"""验证 checkin_browser 把 xgdt_checkin 的返回码映射到状态 key，不访问真实学校。"""
import json

import pytest

import checkin_browser as web


def call(code, message='', report=None):
    """模拟底层结果并调用 check_in，返回 (状态, report 记录)。"""
    import xgdt_checkin
    calls = []

    def fake_check(account, password, headless=False, timeout=30, max_attempts=2):
        return code, message, {'CONFIG_INFO': {}}

    xgdt_checkin.check_in_xgdt = fake_check
    # 注入到 checkin_browser 的引用
    web.xgdt_checkin = xgdt_checkin
    recorded = []
    result = web.check_in('local-user', 'fixture-only',
                          report=lambda stage: (recorded.append(stage), True)[1])
    return result, recorded


@pytest.mark.parametrize('code, message, expected', [
    (0, '当前不在打卡时间段（21:00-23:30）', 'not_due'),
    (1, '打卡成功', 'success'),
    (2, '今日已打卡', 'already'),
    (3, '账号密码或验证码登录失败', 'login_failed'),
    (4, '设备不在学校允许的打卡范围内', 'outside'),
    (4, '提交后未查到打卡记录，请手动确认', 'failed'),
    (4, 'HTTP 412，未能进入打卡页', 'http_412'),
    (4, '浏览器流程异常，请检查 Chrome', 'browser_missing'),
    (4, '查询查寝状态失败：网络错误', 'network'),
    (6, '打开学工平台超时', 'blocked'),
])
def test_map_code(code, message, expected):
    status, _ = call(code, message)
    assert status == expected


def test_reports_starting_and_verification():
    status, recorded = call(2, '今日已打卡')
    assert status == 'already'
    assert recorded[0] == 'starting'
    assert 'verification' in recorded


def test_incomplete_if_report_false():
    import xgdt_checkin
    xgdt_checkin.check_in_xgdt = lambda *a, **k: (1, '打卡成功', None)
    web.xgdt_checkin = xgdt_checkin
    assert web.check_in('u', 'p', report=lambda stage: False) == 'unconfirmed'


def test_constants():
    assert 'swmcqdkappswu' in web.CHECKIN_URL
    assert web.PORTAL_URL.startswith('https://ehallxgdt.swu.edu.cn')
    assert web.TIMEOUT > 60