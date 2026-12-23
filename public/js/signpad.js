// 손가락 서명 받기. 완료하면 작은 PNG(data URL), 취소하면 null
import { h, openModal } from './util.js';

const OUT_W = 240;
const OUT_H = 96;
const LINE = 5;

const IDLE_MS = 60 * 1000; // 서명하지 않고 떠나면 다음 사람을 위해 창을 닫는다(기록하지 않음)

export function openSignPad(title) {
  return new Promise((resolve) => {
    let result = null;
    let drawn = false;
    const canvas = h('canvas.sign-canvas', { 'aria-label': '서명 칸' });
    const doneBtn = h('button.btn.primary', { disabled: true, onclick: () => { result = exportSign(); close(); } }, '서명 완료');
    const close = openModal(h('div.sign-panel',
      h('h2', title),
      h('div.sign-box', canvas, h('span.sign-guide', { 'aria-hidden': 'true' }, '여기에 서명')),
      h('div.modal-actions',
        h('button.btn.ghost', { onclick: () => close() }, '취소'),
        h('button.btn', { onclick: clear }, '다시 쓰기'),
        doneBtn)),
    { wide: true, idleMs: IDLE_MS, onClose: () => resolve(result) });

    const ctx = canvas.getContext('2d');
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    function fit() {
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1D2633';
      ctx.lineWidth = LINE;
    }
    requestAnimationFrame(fit);

    // 서명한 범위만 잘라 저장해야 작은 인쇄 칸에서도 크게 보인다
    let box = null;
    const grow = (p) => {
      if (!box) box = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
      box.x0 = Math.min(box.x0, p.x); box.y0 = Math.min(box.y0, p.y);
      box.x1 = Math.max(box.x1, p.x); box.y1 = Math.max(box.y1, p.y);
    };
    let last = null;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      last = pos(e);
      grow(last);
      ctx.beginPath();
      ctx.arc(last.x, last.y, LINE / 2, 0, Math.PI * 2);
      ctx.fillStyle = '#1D2633';
      ctx.fill();
      mark();
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!last) return;
      const p = pos(e);
      grow(p);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
    });
    const up = () => { last = null; };
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    function mark() {
      if (drawn) return;
      drawn = true;
      doneBtn.disabled = false;
      canvas.parentElement.classList.add('drawn');
    }
    function clear() {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
      box = null;
      drawn = false;
      doneBtn.disabled = true;
      canvas.parentElement.classList.remove('drawn');
    }
    /** 서명 범위를 잘라 작은 크기로 줄여 저장한다(한 장 수 KB) */
    function exportSign() {
      const out = document.createElement('canvas');
      out.width = OUT_W;
      out.height = OUT_H;
      const o = out.getContext('2d');
      o.fillStyle = '#fff';
      o.fillRect(0, 0, OUT_W, OUT_H);
      const pad = LINE * 2;
      const sx = Math.max(0, (box.x0 - pad) * dpr);
      const sy = Math.max(0, (box.y0 - pad) * dpr);
      const sw = Math.min(canvas.width - sx, (box.x1 - box.x0 + pad * 2) * dpr);
      const sh = Math.min(canvas.height - sy, (box.y1 - box.y0 + pad * 2) * dpr);
      const k = Math.min(OUT_W / sw, OUT_H / sh, 1.5);
      const dw = sw * k;
      const dh = sh * k;
      o.drawImage(canvas, sx, sy, sw, sh, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh);
      return out.toDataURL('image/png');
    }
  });
}
