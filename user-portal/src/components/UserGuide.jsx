import { useLayoutEffect, useRef, useState } from 'react';
import { Lens, Title } from './Glass';
import GuideImages from './GuideImages';

const STEPS = [
  {
    title: '下载安装 Reqable',
    subtitle: '下载客户端，完成安装向导',
    description: <>打开 <a href="https://reqable.com" target="_blank" rel="noopener noreferrer" className="underline">Reqable 官网</a>，根据设备选择安装包。下面以 Windows 为例，文件名可能因版本而异。</>,
    captions: [
      '在官网顶部导航栏选择「下载」。',
      '在「客户端下载」中找到适合自己系统和架构的版本。图中选择的是 Windows 的 exe 安装包。',
      '下载完成后，在浏览器下载列表里点击文件夹图标，打开文件所在位置。',
      '核对下载来源和文件名称，双击安装程序。',
      '如需更改安装位置，点击「Browse…」选择目录，然后点「Next」。',
      '需要桌面快捷方式时，勾选「Create a desktop shortcut」，再点「Next」。',
      '核对安装目录和快捷方式选项，点击「Install」。安装结束后点击「Finish」。',
    ],
  },
  {
    title: '检查证书状态',
    subtitle: '辨认安全提示，核对证书来源',
    description: '查寝提醒不需要安装根证书。仅在自己的授权测试环境中使用网络调试工具。',
    captions: [
      '在 Reqable 顶部菜单栏找到「证书」。',
      '选择「查看根证书」，核对证书信息。',
      '显示「证书未安装」时，说明当前环境尚未信任这张证书。',
      '遇到系统安全警告，如果不清楚证书的来源和用途，请选「否」。',
      '「证书已安装」表示当前设备已有这张证书。不再需要时，参照第 5 步清理。',
    ],
  },
  {
    title: '查看校园跑记录',
    subtitle: '从微信小程序进入个人记录',
    captions: [
      '登录前请先停止网络调试。确认不再需要旧记录后，可用右上角的垃圾桶图标清理。',
      '打开微信，点击左侧栏的「小程序」图标。',
      '在「最近使用」里找到学校的体育小程序，也可以通过学校公布的名称搜索。',
      '核对学校和小程序信息，点击「立即登录」。',
      '阅读用户协议与隐私政策，由本人决定是否授权。',
      '进入小程序首页，点击「校园乐跑」。',
      '点击「乐跑记录」，查看本人已完成的跑步记录。',
    ],
  },
  {
    title: '选择域名并复制 URL',
    subtitle: 'api2.lptiyu.com',
    description: <>公开地址为 <span className="select-all break-all">https://api2.lptiyu.com/</span>。请勿分享含有登录信息或个人数据的链接。</>,
    captions: [
      '在左侧选中 api2.lptiyu.com。',
      '在右侧核对并选中完整地址。',
      '右键选择「复制 URL」。',
    ],
  },
  {
    title: '卸载软件与证书',
    subtitle: '移除应用，清理不再使用的证书',
    captions: [
      '退出 Reqable，在系统设置的「已安装的应用」中找到它，打开右侧菜单并选择「卸载」。',
      '若曾安装本机用户证书，按 Win + R，输入 certmgr.msc，再点击「确定」。',
      '在左侧展开「受信任的根证书颁发机构」。',
      '双击右侧的「证书」文件夹，查看列表。',
      '核对名称、颁发者和指纹，只删除确认由自己安装且不再使用的 Reqable CA。不要删除其他系统证书。',
    ],
  },
];

function StepSection({ step, index, isActive, onToggle }) {
  const heading = useRef(null);
  useLayoutEffect(() => {
    if (!isActive) return;
    // 上一组图片收起后，下一步的标题可能已移到视口上方。
    const { top, bottom } = heading.current.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight / 2) heading.current.scrollIntoView({ block: 'start' });
  }, [isActive]);

  return (
    <div className="glass card-apple overflow-hidden mb-5" data-glass-host="">
      {!isActive && <Lens />}
      <button
        ref={heading}
        aria-expanded={isActive}
        onClick={() => onToggle(index)}
        className="w-full flex items-center gap-4 px-6 py-5 text-left hover:bg-neutral-50/50 transition"
      >
        <span className="w-8 h-8 rounded-full bg-neutral-900 text-white text-sm font-semibold flex items-center justify-center shrink-0">
          {index + 1}
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="text-base font-semibold text-neutral-900">{step.title}</h3>
          <p className="text-base font-medium text-neutral-500 mt-0.5">{step.subtitle}</p>
        </div>
        <svg
          className={`w-5 h-5 text-neutral-300 transition-transform duration-300 ${isActive ? 'rotate-180' : ''}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      <div hidden={!isActive} className="overflow-hidden">
        <div className="px-6 pb-6 pt-2 border-t border-neutral-100">
          {step.description && (
            <p className="guide-description text-base font-medium text-neutral-700 leading-relaxed mb-5">{step.description}</p>
          )}
          {isActive && <GuideImages step={step} number={index + 1} />}
        </div>
      </div>
    </div>
  );
}

export default function UserGuide({ local = false }) {
  const [openStep, setOpenStep] = useState(null);
  const toggleStep = (i) => {
    setOpenStep((prev) => (prev === i ? null : i));
  };

  return (
    <div>
      <div>
        {local ? <h2>网页版图解</h2> : <Title>使用说明</Title>}
        <p className="text-base font-medium text-neutral-500 mt-1">
          点击步骤展开说明，点击图片放大查看。界面为重绘示意，以实际版本为准。
        </p>
      </div>

      <div className="mt-8">
        {STEPS.map((step, i) => (
          <StepSection
            key={i}
            step={step}
            index={i}
            isActive={openStep === i}
            onToggle={toggleStep}
          />
        ))}
      </div>

      {/* Bottom tip */}
      <div className="glass card-apple p-5 mt-6" data-glass-host="">
        <Lens />
        <div className="flex items-start gap-3">
          <svg className="w-5 h-5 text-amber-500 mt-0.5 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
            <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          <div className="text-base font-medium text-neutral-700 leading-relaxed">
            <p className="font-semibold text-neutral-900 mb-1">注意事项</p>
            <ul className="list-disc list-inside space-y-1">
              <li>Reqable 为第三方调试工具，与本项目无关联。请勿获取或篡改他人信息。</li>
              <li>请妥善保管本地数据，不要将含有账号或登录信息的截图、配置文件和数据库分享给他人。</li>
              {!local && <li>若不再使用，可在「模拟环境」页面点击「取消授权并删除相关数据」，彻底清除本地配置</li>}
              <li>本项目仅供学习研究（Flask / 逆向 / 加密协议），请勿用于违反校规或作弊，使用风险自负</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
