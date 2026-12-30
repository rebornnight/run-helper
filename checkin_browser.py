"""通过学校学工平台自动办理查寝打卡。

底层调用 xgdt_checkin 的 CDP 方案：Python 走 uaaap CAS 登录拿 ticket，
再用本机 Chrome（默认无头，不弹窗口）打开学工平台登录，页面上下文里调用打卡接口。
验证码由 ddddocr 自动识别，定位/确认不再要求人工可见窗口操作。

对外契约与旧 playwright 版保持一致：
    check_in(account, password, report) -> RESULTS 里的一个状态 key
这样 checkin 模块的状态机与前端无需改动。
"""
import urllib.parse

import xgdt_checkin

# 沿用学工平台版入口。
CHECKIN_URL = 'https://ehallxgdt.swu.edu.cn/xsfwdt/sys/swmcqdkappswu/*default/index.do#/jrqd'
PORTAL_URL = 'https://ehallxgdt.swu.edu.cn/xsfwdt/sys/xggzptapp/index.do'
TIMEOUT = 180

# 浏览器运行时发现的路径，与 xgdt_checkin 一致，便于测试 mock。
CHECKIN_PATH = urllib.parse.urlsplit(CHECKIN_URL).path
PORTAL_PATH = urllib.parse.urlsplit(PORTAL_URL).path


def _map_code(code, message):
    """把 xgdt_checkin 的返回码映射到 checkin 模块的状态 key。"""
    if code == 0:
        return 'not_due'
    if code == 1:
        return 'success'
    if code == 2:
        return 'already'
    if code == 3:
        return 'login_failed'
    if code == 6:
        return 'blocked'
    # code == 4 → 网络 / 浏览器 / 业务失败，按提示细分
    msg = message or ''
    if any(k in msg for k in ('不在打卡范围', '不在签到范围', '超出打卡范围', '超出签到范围',
                              '不允许的打卡范围', '不在学校允许', '距离签到', '距离打卡')):
        return 'outside'
    if '412' in msg or 'HTTP 412' in msg:
        return 'http_412'
    if '打卡失败' in msg or '提交后未查到' in msg:
        return 'failed'
    if '登录' in msg:
        return 'login_failed'
    if 'Chrome' in msg or '浏览器' in msg:
        return 'browser_missing'
    return 'network'


def check_in(account, password, report=lambda _stage: True):
    """用本机浏览器自动办理查寝。

    account/password：学工统一认证账号
    report(stage)：可选，上报中间阶段（starting/verification/submitting 等）
    返回 checkin 模块可识别的状态 key。
    """
    if not report('starting'):
        return 'unconfirmed'
    # 登录拿 ticket 阶段对应 verification（内部会自动识别验证码）
    report('verification')
    code, message, _data = xgdt_checkin.check_in_xgdt(
        account, password, headless=True, timeout=TIMEOUT)
    if code == 2 or code == 1 or code == 0:
        # 已打卡 / 成功 / 未到时间，无进行中阶段
        return _map_code(code, message)
    if code == 1 or code == 4:
        if not report('verification'):
            return 'unconfirmed'
    # 提交阶段（后续如需要可再细分状态）
    return _map_code(code, message)