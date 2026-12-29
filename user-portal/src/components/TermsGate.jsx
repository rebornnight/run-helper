import AnimatedContent from './react-bits/AnimatedContent';
import { Action, Dialog, Panel, Title } from './Glass';
import Shield from './Shield';

export const TERMS_STORAGE_KEY = 'run_sim_terms_accepted_v1';

// 免责声明 / 使用协议内容
const SECTIONS = [
  {
    title: '一、项目性质',
    content:
      '本项目是一个在本地运行的技术学习与研究工具，用于演示 HTTP 抓包、AES 加密协议解析与轨迹数据生成等技术。本项目不是学校官方系统，与学校、乐跑官方及任何第三方平台均无任何关联、合作或授权关系。',
  },
  {
    title: '二、使用风险',
    content:
      '使用本项目可能违反您所在学校的校规校纪，或违反乐跑平台的服务条款，可能导致账号被限制功能、成绩被取消、账号被封禁等后果。以上风险由使用者自行承担，本项目作者不承担任何责任。',
  },
  {
    title: '三、数据与隐私',
    content:
      '本项目完全在您的本机运行，导入的配置（含登录凭证）仅保存在本机数据库，凭证经加密存储，不会上传到任何服务器。请妥善保管您的设备与数据，避免向他人泄露；因您主动泄露或设备被他人使用导致的损失由您自行承担。',
  },
  {
    title: '四、第三方工具',
    content:
      '本项目使用 Reqable（https://reqable.com）等第三方抓包工具获取协议数据，该工具与本项目无任何关联关系。使用第三方工具产生的任何问题（包括但不限于兼容性、安全性）由您与该工具开发方自行解决。',
  },
  {
    title: '五、免责声明',
    content:
      '本项目按「现状」提供，不提供任何明示或暗示的担保。对于因使用或无法使用本项目而导致的任何直接或间接损失（包括但不限于账号处罚、成绩失效、数据丢失、设备故障），本项目作者不承担任何责任。',
  },
  {
    title: '六、禁止商用',
    content:
      '本项目及其源代码仅供个人学习与研究使用，禁止用于任何商业用途，包括但不限于：出售、出租、收费代跑、以本项目为基础提供付费服务、打包转售或并入商业产品。未经作者书面许可，不得将本项目用于任何营利性活动；违反者应自行承担相应法律责任。',
  },
  {
    title: '七、合法使用',
    content:
      '请勿将本项目用于获取、篡改他人信息，或用于任何违反法律法规的活动。请在充分理解并接受以上全部内容后继续使用。',
  },
];

const highlights = [
  {
    title: '仅供学习与研究',
    description: '请遵守校规和平台条款，禁止作弊或商用。',
    icon: <path d="M12 6C9 4 5 4 2 5v14c3-1 7-1 10 1 3-2 7-2 10-1V5c-3-1-7-1-10 1v14" />,
  },
  {
    title: '数据与隐私',
    description: '配置保存在本机，请妥善保管个人信息。',
    icon: <><rect x="4.5" y="10.5" width="15" height="11" rx="3" /><path d="M7.5 10.5V7a4.5 4.5 0 0 1 9 0v3.5M12 15v2" /></>,
  },
  {
    title: '使用风险',
    description: '本项目与官方无关，违规使用可能导致账号受限或成绩取消，相关风险由您承担。',
    icon: <path d="M10.28 4.1a2 2 0 0 1 3.44 0l8 13.7a2 2 0 0 1-1.72 3H4a2 2 0 0 1-1.72-3ZM12 9v4.5m0 3.45v.1" />,
  },
];

export function TermsDialog({ open = true, onClose }) {
  return (
    <Dialog open={open} title="使用协议与免责声明" onClose={onClose} actions={<Action onClick={onClose}>关闭</Action>}>
      <div className="terms-text" tabIndex={0} role="region" aria-label="协议正文">
        <strong>本项目仅供学习与研究，请勿用于违反校规或作弊。使用风险自负。</strong>
        {SECTIONS.map(({ title, content }) => (
          <section key={title}>
            <h3>{title}</h3>
            <p>{content}</p>
          </section>
        ))}
      </div>
    </Dialog>
  );
}

export default function TermsGate({ onAccept, onDecline, onOpenTerms, declined, onReturn }) {
  return (
    <AnimatedContent key={declined} trigger="mount" distance={14} duration={0.55} className="welcome-wrap">
      {declined ? (
        <Panel className="welcome goodbye" aria-label="已退出">
          <Title>已退出</Title>
          <p className="welcome-description">您可以关闭此页面，或返回查看使用协议。</p>
          <Action onClick={onReturn}>返回欢迎页</Action>
        </Panel>
      ) : (
        <Panel className="welcome" aria-label="使用须知">
          <Title>欢迎使用跑步助手</Title>
          <p className="welcome-description">首次使用前，请阅读并确认以下内容。</p>
          <ul className="highlights">
            {highlights.map(({ title, description, icon }) => (
              <li key={title}>
                <span className="feature-icon">
                  <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true">{icon}</svg>
                </span>
                <div><h2>{title}</h2><p>{description}</p></div>
              </li>
            ))}
          </ul>
          <button className="read-more" onClick={onOpenTerms} aria-haspopup="dialog">
            <Shield />查看完整使用协议与免责声明
            <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13" /></svg>
          </button>
          <div className="welcome-actions">
            <button className="action secondary" onClick={onDecline}>不同意并退出</button>
            <Action onClick={onAccept}>
              同意并继续
              <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg>
            </Action>
          </div>
        </Panel>
      )}
    </AnimatedContent>
  );
}
