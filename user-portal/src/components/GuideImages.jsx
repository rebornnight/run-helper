import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Dialog } from './Glass';
import './guide-images.css';

function Icon({ path }) {
  return <svg className="line-icon" viewBox="0 0 24 24" aria-hidden="true"><path d={path} /></svg>;
}

const scales = [1, 1.5, 2, 3, 4];

export default function GuideImages({ step, number }) {
  const [index, setIndex] = useState(null);
  const [zoom, setZoom] = useState(0);
  const viewport = useRef(null);
  const drag = useRef(null);
  const focus = useRef([0.5, 0.5]);
  const open = index !== null;
  const count = step.captions.length;
  const src = i => `${import.meta.env.BASE_URL}guide/step${number}-${String(i + 1).padStart(2, '0')}.webp`;
  const ratio = i => number === 1 && (i === 4 || i === 6) ? '3 / 2' : '16 / 9';

  const select = i => {
    if (i !== null && (i < 0 || i >= count)) return;
    setIndex(i);
    setZoom(0);
  };

  const resize = (next, event) => {
    const el = viewport.current;
    if (!el || next < 0 || next >= scales.length) return;
    const frame = el.getBoundingClientRect();
    const image = el.firstElementChild.getBoundingClientRect();
    const x = event ? event.clientX : frame.left + frame.width / 2;
    const y = event ? event.clientY : frame.top + frame.height / 2;
    focus.current = [(x - image.left) / image.width, (y - image.top) / image.height];
    setZoom(next);
  };

  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el || !open) return;
    el.scrollLeft = focus.current[0] * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = focus.current[1] * el.scrollHeight - el.clientHeight / 2;
  }, [index, zoom, open]);

  useEffect(() => {
    if (!open) return;
    const key = e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'ArrowRight') select(index + 1);
      else if (e.key === 'ArrowLeft') select(index - 1);
      else if (e.key === '+' || e.key === '=') resize(zoom + 1);
      else if (e.key === '-') resize(zoom - 1);
      else if (e.key === '0') resize(0);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open, index, zoom]);

  const start = e => {
    if (!e.isPrimary || e.button !== 0) return;
    const el = e.currentTarget;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  };
  const move = e => {
    const from = drag.current;
    if (!from || !e.isPrimary || !zoom || e.pointerType === 'touch') return;
    e.currentTarget.scrollLeft = from.left + from.x - e.clientX;
    e.currentTarget.scrollTop = from.top + from.y - e.clientY;
  };
  const end = e => {
    if (!drag.current || !e.isPrimary) return;
    const dx = e.clientX - drag.current.x;
    const dy = e.clientY - drag.current.y;
    drag.current = null;
    if (!zoom && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) select(index - Math.sign(dx));
    else if (Math.hypot(dx, dy) < 6) resize(zoom ? 0 : 2, e);
  };

  return (
    <>
      <ol className="guide-images">
        {step.captions.map((caption, i) => (
          <li key={i}>
            <button type="button" className="guide-thumbnail" aria-haspopup="dialog" onClick={() => select(i)}
              aria-label={`放大查看第 ${i + 1} 张，${caption}`}>
              <span className="guide-instruction">
                <span aria-hidden="true">{number}.{i + 1}</span>
                {caption}
                <Icon path="M14 4h6v6m-6 0 6-6M10 20H4v-6m6 0-6 6" />
              </span>
              <img src={src(i)} loading="lazy" decoding="async" alt={caption} style={{ aspectRatio: 'auto ' + ratio(i) }} />
            </button>
          </li>
        ))}
      </ol>
      <Dialog open={open} title={step.title} onClose={() => select(null)} actions={
        <div className="guide-controls">
          <button type="button" aria-label="上一张" disabled={!index} onClick={() => select(index - 1)}><Icon path="m15 5-7 7 7 7" /></button>
          <span aria-live="polite">{index + 1} / {count}</span>
          <button type="button" aria-label="下一张" disabled={index === count - 1} onClick={() => select(index + 1)}><Icon path="m9 5 7 7-7 7" /></button>
          <button type="button" aria-label="缩小" disabled={!zoom} onClick={() => resize(zoom - 1)}><Icon path="M5 12h14" /></button>
          <button type="button" aria-label="适应窗口" title="适应窗口" onClick={() => resize(0)}>{scales[zoom] * 100}%</button>
          <button type="button" aria-label="放大" disabled={zoom === scales.length - 1} onClick={() => resize(zoom + 1)}><Icon path="M5 12h14M12 5v14" /></button>
        </div>
      }>
        {open && <>
          <div className="guide-viewport" ref={viewport} data-zoomed={zoom > 0}
            style={{ '--zoom': scales[zoom], '--ratio': ratio(index) }}
            onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={() => { drag.current = null; }}>
            <img key={index} src={src(index)} alt={step.captions[index]} draggable="false" />
          </div>
          <p className="guide-caption">{step.captions[index]}</p>
        </>}
      </Dialog>
    </>
  );
}
