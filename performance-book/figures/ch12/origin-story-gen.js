// 生成《性能与代价》插图：背景故事 —— 从一次崩溃到一道练习题
// 三格叙事：① 系统上线 ② 开放瞬间崩溃 ③ 事后简化成模拟场景
const fs = require('fs');

const W = 1600, H = 960;
const BG = '#fdfcf8', INK = '#1a1a2e', SUB = '#4a5568', MUTE = '#7a8699', LINE = '#c9d3df';
const BLUE = '#4a90d9', BLUE_D = '#2d5f95', BLUE_L = '#e6f0fa';
const GREEN = '#40a88a', GREEN_D = '#2c846a', GREEN_L = '#e3f4ef';
const ORANGE = '#e8a13c', ORANGE_D = '#b07514', ORANGE_L = '#fdf2e0';
const RED = '#e26a6a', RED_D = '#c0392b', RED_L = '#fbeae9';
const FONT = 'PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, sans-serif';

let o = [];
const add = s => o.push(s);
add(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="${FONT}">`);
add(`<rect width="${W}" height="${H}" fill="${BG}"/>`);

function T(x, y, s, size, { a = 'middle', w = 400, c = INK, halo = false } = {}) {
  const h = halo ? ` paint-order="stroke" stroke="${BG}" stroke-width="5"` : '';
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${a}" font-weight="${w}" fill="${c}"${h}>${s}</text>`;
}
function rbox(x, y, w, h, fill, stroke, sw = 2, rx = 10, dash = '') {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
// 小人：圆头 + 半圆身体
function person(cx, cy, s, fill, stroke = 'none', sw = 0) {
  const r = 0.36 * s, bw = 0.58 * s;
  return `<g fill="${fill}" stroke="${stroke}" stroke-width="${sw}">` +
    `<circle cx="${cx}" cy="${cy - 0.98 * s}" r="${r}"/>` +
    `<path d="M ${cx - bw} ${cy} A ${bw} ${bw} 0 0 1 ${cx + bw} ${cy} Z"/></g>`;
}
function arrow(x1, y1, x2, y2, color, sw = 3, dash = '') {
  const ang = Math.atan2(y2 - y1, x2 - x1), L = 13;
  const bx = x2 - L * 0.9 * Math.cos(ang), by = y2 - L * 0.9 * Math.sin(ang);
  const a1 = ang + Math.PI * 0.84, a2 = ang - Math.PI * 0.84;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` +
    `<polygon points="${x2},${y2} ${x2 + L * Math.cos(a1)},${y2 + L * Math.sin(a1)} ${x2 + L * Math.cos(a2)},${y2 + L * Math.sin(a2)}" fill="${color}"/>`;
}
function gear(cx, cy, r, fill, teeth = 8) {
  const n = teeth * 4; let p = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    const rr = (i % 4 < 2) ? r : r * 0.72;
    p.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${p.join(' ')}" fill="${fill}"/><circle cx="${cx}" cy="${cy}" r="${r * 0.32}" fill="#ffffff"/>`;
}
function burst(cx, cy, r1, r2, n, fill) {
  let p = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i * Math.PI) / n - Math.PI / 2;
    const r = i % 2 ? r2 : r1;
    p.push(`${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<polygon points="${p.join(' ')}" fill="${fill}"/>`;
}
function seatGrid(x, y, cols, rows, cell, gap, taken = []) {
  let g = '';
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c, t = taken.includes(i);
    g += `<rect x="${x + c * (cell + gap)}" y="${y + r * (cell + gap)}" width="${cell}" height="${cell}" rx="2.5" fill="${t ? '#f3b7b4' : '#ffffff'}" stroke="${t ? RED_D : BLUE_D}" stroke-width="1.4"/>`;
  }
  return g;
}
function spinner(cx, cy, r, color) {
  const a0 = -Math.PI / 2, a1 = Math.PI * 0.95;
  const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
  return `<path d="M ${x0} ${y0} A ${r} ${r} 0 1 1 ${x1} ${y1}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round"/>` +
    `<circle cx="${x1}" cy="${y1}" r="3.4" fill="${color}"/>`;
}

// ---------- 标题 ----------
add(T(W / 2, 62, '背景故事：从一次崩溃，到一道练习题', 34, { w: 700 }));
add(T(W / 2, 102, '学校上线的订位系统在开放瞬间崩溃；事后我们简化了系统，才得到今天这个可以反复实验的模拟场景', 21, { c: SUB }));

// ---------- 面板骨架 ----------
const PW = 470, PH = 650, PY = 140;
const PX = [40, 565, 1090];
function panel(i, num, title, color, colorL, colorD) {
  const x = PX[i], y = PY;
  add(`<rect x="${x}" y="${y}" width="${PW}" height="${PH}" rx="16" fill="#ffffff" stroke="${LINE}" stroke-width="2"/>`);
  add(`<path d="M ${x} ${y + 60} L ${x} ${y + 16} A 16 16 0 0 1 ${x + 16} ${y} L ${x + PW - 16} ${y} A 16 16 0 0 1 ${x + PW} ${y + 16} L ${x + PW} ${y + 60} Z" fill="${colorL}"/>`);
  add(`<line x1="${x}" y1="${y + 60}" x2="${x + PW}" y2="${y + 60}" stroke="${color}" stroke-opacity="0.4" stroke-width="2"/>`);
  add(`<circle cx="${x + 42}" cy="${y + 30}" r="19" fill="${color}"/>`);
  add(T(x + 42, y + 38.5, num, 22, { w: 700, c: '#ffffff' }));
  add(T(x + 74, y + 39, title, 24, { a: 'start', w: 600, c: colorD }));
  add(`<line x1="${x + 28}" y1="${y + 508}" x2="${x + PW - 28}" y2="${y + 508}" stroke="${LINE}" stroke-width="1.5" stroke-dasharray="4 5"/>`);
}
function caption(i, lines) {
  lines.forEach((ln, k) => add(T(PX[i] + 28, PY + 546 + k * 32, ln, 20, { a: 'start', c: INK })));
}

// ================= ① 起因：系统上线 =================
panel(0, '1', '起因：系统上线', BLUE, BLUE_L, BLUE_D);
{
  const cx = PX[0] + PW / 2;   // 275
  add(T(cx, 236, '学生', 18, { c: MUTE }));
  [195, 235, 275, 315, 355].forEach((x, k) =>
    add(person(x, 292, 26, k % 2 ? '#6aa6e2' : BLUE)));
  add(arrow(cx, 304, cx, 352, BLUE_D, 3));
  add(T(cx + 14, 335, '订位请求', 17, { a: 'start', c: BLUE_D }));
  add(rbox(cx - 90, 356, 180, 68, BLUE_L, BLUE_D, 2.5, 12));
  add(T(cx, 399, '订位系统', 23, { w: 600, c: BLUE_D }));
  add(arrow(cx, 428, cx, 474, BLUE_D, 3));
  add(T(cx + 14, 458, '请求流转', 17, { a: 'start', c: BLUE_D }));
  add(rbox(cx - 130, 478, 260, 112, GREEN_L, GREEN_D, 2.5, 12));
  add(gear(cx - 88, 534, 26, GREEN_D));
  add(T(cx - 48, 528, '内部办公系统', 23, { a: 'start', w: 600, c: GREEN_D }));
  add(T(cx - 48, 562, '相关资源自动化管理', 17, { a: 'start', c: SUB }));
  caption(0, [
    '学校上线了一个系统，希望把学生们的',
    '订位请求流转到内部办公系统，实现',
    '相关资源的自动化管理。',
  ]);
}

// ================= ② 开放瞬间：系统崩溃 =================
panel(1, '2', '开放瞬间：系统崩溃', RED, RED_L, RED_D);
{
  const cx = PX[1] + PW / 2;   // 800
  // 涌入的学生：3 排
  const rowsY = [252, 294, 336];
  const shades = [BLUE, '#6aa6e2', '#3f7fc4', '#7fb4e8'];
  rowsY.forEach((ry, r) => {
    for (let i = 0; i < 10; i++) {
      const jitter = [0, 7, -5][(i + r) % 3];
      add(person(PX[1] + 52 + i * 40 + jitter, ry, 22, shades[(i + r * 2) % shades.length]));
    }
  });
  // 汇向系统的请求
  const from = [PX[1] + 95, PX[1] + 165, cx, PX[1] + 305, PX[1] + 375];
  const to = [cx - 68, cx - 34, cx, cx + 34, cx + 68];
  from.forEach((fx, k) => add(arrow(fx, 356, to[k], 410, RED_D, 3)));
  // 崩溃的系统
  add(rbox(cx - 105, 416, 210, 104, RED_L, RED_D, 3, 12, '9 6'));
  add(T(cx, 458, '订位系统', 23, { w: 600, c: RED_D }));
  add(spinner(cx - 50, 490, 10, RED_D));
  add(T(cx + 8, 498, '无法响应', 21, { w: 700, c: RED_D }));
  // 崩溃爆炸标（放在系统右侧，不遮挡涌入箭头）
  add(burst(cx + 162, 468, 50, 33, 11, RED));
  add(T(cx + 162, 476, '崩溃', 21, { w: 700, c: '#ffffff' }));
  // 石沉大海的响应
  add(arrow(cx - 62, 524, cx - 104, 578, MUTE, 2.5, '6 5'));
  add(arrow(cx + 62, 524, cx + 104, 578, MUTE, 2.5, '6 5'));
  add(T(cx - 112, 604, '请求超时', 17, { c: SUB }));
  add(T(cx + 112, 604, '连接被拒绝', 17, { c: SUB }));
  add(T(cx, 636, '开放的一瞬间，所有学生同时涌入', 18, { w: 600, c: RED_D }));
  caption(1, [
    '实际开放订座的一瞬间，系统迅速崩溃，',
    '然后陷入无法响应的状态。',
  ]);
}

// ================= ③ 事后：简化成模拟场景 =================
panel(2, '3', '事后：简化成模拟场景', ORANGE, ORANGE_L, ORANGE_D);
{
  const x0 = PX[2] + 20, x1 = PX[2] + PW - 20;   // 1110 .. 1540
  const cx = (x0 + x1) / 2;                      // 1325
  // 真实系统：复杂、难以复现
  add(rbox(x0, 218, x1 - x0, 140, '#f2f4f7', LINE, 2, 12, '7 5'));
  add(T(x0 + 14, 243, '真实系统：流程复杂，问题难以复现', 17, { a: 'start', c: SUB }));
  const bx = [
    [x0 + 14, 254, '审批流'], [x0 + 150, 254, '权限校验'], [x0 + 286, 254, '消息通知'],
    [x0 + 82, 312, '数据同步'], [x0 + 218, 312, '外部依赖'],
  ];
  const bw = 130, bh = 34;
  const cc = bx.map(([x, y]) => [x + bw / 2, y + bh / 2]);
  const links = [[0, 1], [1, 2], [0, 3], [1, 3], [1, 4], [2, 4], [3, 4], [0, 4], [2, 3]];
  links.forEach(([a, b]) => add(`<line x1="${cc[a][0]}" y1="${cc[a][1]}" x2="${cc[b][0]}" y2="${cc[b][1]}" stroke="#a3b0be" stroke-width="2.4"/>`));
  bx.forEach(([x, y, label]) => {
    add(rbox(x, y, bw, bh, '#ffffff', '#9aa7b6', 1.8, 8));
    add(T(x + bw / 2, y + 23, label, 16, { c: SUB }));
  });
  // 去掉复杂度因素
  add(arrow(cx, 364, cx, 404, ORANGE_D, 3));
  add(T(cx + 16, 391, '去掉', 18, { a: 'start', w: 600, c: ORANGE_D }));
  const chips = [['复杂业务规则', 116], ['外部系统依赖', 116], ['难以复现的现场因素', 164]];
  let cxp = x0;
  chips.forEach(([label, w]) => {
    add(rbox(cxp, 410, w, 34, '#ffffff', '#b9a48a', 1.8, 8));
    add(T(cxp + w / 2, 433, label, 16, { c: '#8d7b66' }));
    add(`<line x1="${cxp + 8}" y1="427" x2="${cxp + w - 8}" y2="427" stroke="${RED_D}" stroke-width="1.6" stroke-opacity="0.7"/>`);
    cxp += w + 12;
  });
  // 模拟场景：只保留四件事
  add(T(cx, 484, '模拟场景：只保留四件事', 19, { w: 600, c: GREEN_D }));
  const sw = 92, sg = 18, sy = 500, sh = 96;
  const steps = ['一起涌入', '访问|座位分布', '选择座位', '锁定'];
  steps.forEach((label, k) => {
    const sx = x0 + k * (sw + sg);
    add(rbox(sx, sy, sw, sh, GREEN_L, GREEN_D, 2.2, 10));
    const icx = sx + sw / 2, icy = sy + 30;
    if (k === 0) {
      [-18, 0, 18].forEach((dx, j) => add(person(icx + dx, icy + 14, 13, j === 1 ? GREEN : '#6cc0a6')));
    } else if (k === 1) {
      add(seatGrid(icx - 26, icy - 14, 4, 2, 11, 3, [2, 5]));
    } else if (k === 2) {
      add(seatGrid(icx - 26, icy - 14, 4, 2, 11, 3, []));
      add(`<rect x="${icx - 12}" y="${icy - 14}" width="11" height="11" rx="2.5" fill="${ORANGE}" stroke="${ORANGE_D}" stroke-width="1.4"/>`);
      add(`<circle cx="${icx - 6.5}" cy="${icy - 8.5}" r="8.6" fill="none" stroke="${ORANGE_D}" stroke-width="2"/>`);
    } else {
      add(`<path d="M ${icx - 9} ${icy - 2} L ${icx - 9} ${icy - 9} A 9 9 0 0 1 ${icx + 9} ${icy - 9} L ${icx + 9} ${icy - 2}" fill="none" stroke="${GREEN_D}" stroke-width="3.2" stroke-linecap="round"/>`);
      add(rbox(icx - 14, icy - 3, 28, 21, GREEN_D, GREEN_D, 1, 5));
    }
    const parts = label.split('|');
    if (parts.length === 1) add(T(icx, sy + 74, parts[0], 17, { w: 600, c: INK }));
    else {
      add(T(icx, sy + 65, parts[0], 16, { w: 600, c: INK }));
      add(T(icx, sy + 85, parts[1], 16, { w: 600, c: INK }));
    }
    if (k < 3) add(arrow(sx + sw + 2, sy + sh / 2, sx + sw + sg - 2, sy + sh / 2, GREEN_D, 2.5));
  });
  add(T(cx, 628, '这就是今天用来做性能实验的现场', 17, { c: SUB }));
  caption(2, [
    '我们事后根据了解到的情况，简化了系统，',
    '去掉了那些因为复杂度引发问题的因素，',
    '设计了这个模拟场景。',
  ]);
}

// ---------- 面板之间的箭头 ----------
[PX[0] + PW + 27.5, PX[1] + PW + 27.5].forEach(x => {
  add(`<circle cx="${x}" cy="${PY + 290}" r="21" fill="#ffffff" stroke="${LINE}" stroke-width="2"/>`);
  add(arrow(x - 10, PY + 290, x + 12, PY + 290, SUB, 3));
});

// ---------- 底部结论条 ----------
add(rbox(40, 818, 1520, 102, '#f2f6fb', '#d5e0ec', 2, 14));
add(`<rect x="58" y="836" width="6" height="66" rx="3" fill="${BLUE}"/>`);
add(T(84, 861, '简化后的现场非常简单：只保留「学生们一起涌入系统、访问座位分布、选择座位、锁定」', 22, { a: 'start', w: 600, c: INK }));
add(T(84, 897, '忽略真实场景中难以复现的部分 —— 这样才能在课堂和作业里反复重现、逐级放大。', 20, { a: 'start', c: SUB }));

add('</svg>');
fs.writeFileSync('/tmp/origin.svg', o.join('\n'));
console.log('svg written');
