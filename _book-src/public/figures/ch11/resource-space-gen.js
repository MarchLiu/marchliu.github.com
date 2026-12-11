// 生成《性能与代价》第11章插图：资源空间与有效功能
// 等轴测投影 SVG -> PNG
const fs = require('fs');

const C30 = Math.cos(Math.PI / 6), S30 = 0.5;
const S = 40;                    // 每单位像素
const OX = 760, OY = 640;        // 原点（后下角）屏幕坐标
const A = 10, B = 10, C = 8;     // 资源空间边界：CPU核数 / 内存 / 带宽

function P(x, y, z) {
  return [OX + (x - y) * C30 * S, OY + (x + y) * S30 * S - z * S];
}
function pts(arr) {
  return arr.map(p => P(...p).map(v => v.toFixed(1)).join(',')).join(' ');
}
// 长方体三个可见面 + 边线
function box(x0, y0, z0, dx, dy, dz, fill, stroke, opts = {}) {
  const x1 = x0 + dx, y1 = y0 + dy, z1 = z0 + dz;
  const top = [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const right = [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]];
  const left = [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
  const dash = opts.dash ? ` stroke-dasharray="${opts.dash}"` : '';
  const fo = opts.fillOpacity ?? 1;
  return `
  <polygon points="${pts(top)}" fill="${fill.top}" stroke="${stroke}"${dash} fill-opacity="${fo}"/>
  <polygon points="${pts(right)}" fill="${fill.right}" stroke="${stroke}"${dash} fill-opacity="${fo}"/>
  <polygon points="${pts(left)}" fill="${fill.left}" stroke="${stroke}"${dash} fill-opacity="${fo}"/>`;
}
// 与 x=const 平面平行的半透明竖直面（画在空间内部）
function planeX(xv, y0, y1, z0, z1, color, opacity, dash) {
  const poly = [[xv, y0, z0], [xv, y1, z0], [xv, y1, z1], [xv, y0, z1]];
  return `<polygon points="${pts(poly)}" fill="${color}" fill-opacity="${opacity}" stroke="${color}" stroke-width="2.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
}
const HALO = 'paint-order="stroke" stroke="#fdfcf8" stroke-width="5"';
function text(x, y, s, size, anchor = 'middle', weight = 400, fill = '#1a1a2e', extra = '') {
  return `<text x="${x}" y="${y}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}" ${extra}>${s}</text>`;
}
function label3d(x, y, z, dx, dy, s, size, weight = 500, fill = '#1a1a2e', anchor = 'middle') {
  const [px, py] = P(x, y, z);
  return `<text x="${px + dx}" y="${py + dy}" font-size="${size}" text-anchor="${anchor}" font-weight="${weight}" fill="${fill}">${s}</text>`;
}

let svg = [];
const W = 1560, H = 1180;
svg.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, sans-serif">`);
svg.push(`<rect width="${W}" height="${H}" fill="#fdfcf8"/>`);

// ---- 资源空间边界（半透明外壳 + 可见面网格）----
const wall = { top: '#dbe4ee', right: '#c9d6e4', left: '#dde6ef' };
svg.push(`<g>`);

// 背面网格（画在 x=0 / y=0 / z=0 三个隐藏面上，半透明外壳透视可见）
for (let i = 1; i < 5; i++) {
  const gx = i * 2, gz = i * 1.6;
  // x=0 面（左后墙）竖线
  svg.push(`<line x1="${P(0, gx, 0)[0]}" y1="${P(0, gx, 0)[1]}" x2="${P(0, gx, C)[0]}" y2="${P(0, gx, C)[1]}" stroke="#b8c6d6" stroke-width="1" opacity="0.55"/>`);
  // y=0 面（右后墙）竖线
  svg.push(`<line x1="${P(gx, 0, 0)[0]}" y1="${P(gx, 0, 0)[1]}" x2="${P(gx, 0, C)[0]}" y2="${P(gx, 0, C)[1]}" stroke="#b8c6d6" stroke-width="1" opacity="0.55"/>`);
  // 水平线（两张后墙）
  svg.push(`<line x1="${P(0, 0, gz)[0]}" y1="${P(0, 0, gz)[1]}" x2="${P(0, B, gz)[0]}" y2="${P(0, B, gz)[1]}" stroke="#b8c6d6" stroke-width="1" opacity="0.55"/>`);
  svg.push(`<line x1="${P(0, 0, gz)[0]}" y1="${P(0, 0, gz)[1]}" x2="${P(A, 0, gz)[0]}" y2="${P(A, 0, gz)[1]}" stroke="#b8c6d6" stroke-width="1" opacity="0.55"/>`);
}

// 空间外壳（三个可见面，很淡）
svg.push(box(0, 0, 0, A, B, C, { top: 'rgba(219,228,238,0.30)', right: 'rgba(201,214,228,0.30)', left: 'rgba(221,230,239,0.30)' }, '#7d93ac'));
svg.push(`</g>`);

// ---- 坐标轴 ----
const axLen = 1.6;
svg.push(`<g stroke="#39424e" stroke-width="3">`);
svg.push(`<line x1="${P(0, 0, 0)[0]}" y1="${P(0, 0, 0)[1]}" x2="${P(A + axLen, 0, 0)[0]}" y2="${P(A + axLen, 0, 0)[1]}"/>`);
svg.push(`<line x1="${P(0, 0, 0)[0]}" y1="${P(0, 0, 0)[1]}" x2="${P(0, B + axLen, 0)[0]}" y2="${P(0, B + axLen, 0)[1]}"/>`);
svg.push(`<line x1="${P(0, 0, 0)[0]}" y1="${P(0, 0, 0)[1]}" x2="${P(0, 0, C + axLen)[0]}" y2="${P(0, 0, C + axLen)[1]}"/>`);
svg.push(`</g>`);
// 轴箭头
function arrow(p1, p2, color = '#39424e') {
  const ang = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
  const a1 = ang + Math.PI * 0.85, a2 = ang - Math.PI * 0.85, L = 14;
  return `<polygon points="${p2[0]},${p2[1]} ${p2[0] + L * Math.cos(a1)},${p2[1] + L * Math.sin(a1)} ${p2[0] + L * Math.cos(a2)},${p2[1] + L * Math.sin(a2)}" fill="${color}"/>`;
}
svg.push(arrow(P(0, 0, 0), P(A + axLen + 0.35, 0, 0)));
svg.push(arrow(P(0, 0, 0), P(0, B + axLen + 0.35, 0)));
svg.push(arrow(P(0, 0, 0), P(0, 0, C + axLen + 0.35)));

// 轴刻度
// 轴名
svg.push(label3d(A + axLen + 0.9, 0, 0, 34, 26, 'CPU 核数', 26, 600));
svg.push(label3d(A + axLen + 0.9, 0, 0, 34, 54, '0 – 16 核', 17, 400, '#7a8699'));
svg.push(label3d(0, B + axLen + 0.9, 0, -34, 26, '内存大小', 26, 600));
svg.push(label3d(0, B + axLen + 0.9, 0, -34, 54, '0 – 64 GB', 17, 400, '#7a8699'));
svg.push(label3d(0, 0, C + axLen + 0.9, -14, -10, '网络带宽', 26, 600, '#1a1a2e', 'end'));
svg.push(label3d(0, 0, C + axLen + 0.9, -14, 16, '0 – 800 Mb/s', 17, 400, '#7a8699', 'end'));

// ---- 合理上限平面：工作进程 ≤ 2×CPU核数（x = 6 处竖直平面）----
svg.push(planeX(6, 0, B, 0, C, '#e8a13c', 0.13, '10 7'));

// ---- 功能块（有效组合，冷色系、填充实）----
const gFills = { top: 'rgba(74,144,217,0.88)', right: 'rgba(52,110,175,0.88)', left: 'rgba(94,160,225,0.88)' };
const bFills = { top: 'rgba(64,168,138,0.85)', right: 'rgba(44,132,106,0.85)', left: 'rgba(84,188,158,0.85)' };
const tFills = { top: 'rgba(129,110,199,0.85)', right: 'rgba(101,84,168,0.85)', left: 'rgba(149,130,219,0.85)' };
svg.push(box(0, 0, 0, 4, 5, 4.6, gFills, '#2d5f95'));      // API 服务
svg.push(box(0, 5, 0, 3.5, 4, 3.6, bFills, '#2c846a'));     // 缓存/预计算
svg.push(box(0, 0, 4.6, 2.6, 3.2, 2.4, tFills, '#6554a8')); // 连接池（合理规模）

// ---- 浪费区域（暖色虚线、空心）----
const wFills = { top: 'rgba(226,106,106,0.16)', right: 'rgba(226,106,106,0.13)', left: 'rgba(226,106,106,0.18)' };
svg.push(box(6.4, 0, 0, 3.2, 5.5, 4.2, wFills, '#d9534f', { dash: '11 7' }));

// ---- 标注 ----
function callout(from, midx, midy, s, size, fill, anchor, weight = 500, maxw) {
  const lines = s.split('\n');
  const [fx, fy] = from;
  svg.push(`<circle cx="${fx}" cy="${fy}" r="5" fill="${fill}"/>`);
  svg.push(`<path d="M ${fx} ${fy} L ${midx} ${midy}" stroke="${fill}" stroke-width="2" fill="none"/>`);
  const lh = size * 1.5;
  lines.forEach((ln, i) => {
    const ty = anchor === 'start' ? midy + 8 + i * lh : midy + 8 + i * lh;
    const tx = anchor === 'start' ? midx + 12 : midx - 12;
    svg.push(text(tx, ty, ln, size, anchor, weight, fill));
  });
}

// 各标注锚点（3D -> 屏幕坐标）
const pApi = P(2.2, 2.6, 4.9);
const pCache = P(1.6, 7, 3.8);
const pPool = P(1.3, 1.6, 7.2);
const pWaste = P(8, 2.8, 4.4);
const pPlane = P(6, 0.8, 6.4);

// 右侧标注
callout(pWaste, 1188, 470,
  '无价值消耗：没有用户进入时\n仍保持的闲置数据库连接、\n多余的工作进程 ——\n空占内存、带宽与文件句柄', 22, '#c0392b', 'start', 600);
callout(pPlane, 1170, 700,
  '合理上限：如应用层工作进程\n不超过 CPU 核数的两倍；\n连接池维持最低活跃连接，\n负载升高时有限度地增加', 22, '#b07514', 'start', 600);
// 左侧标注
callout(pApi, 118, 330, '有效功能：API 服务\n消耗 CPU、内存与带宽', 22, '#2d5f95', 'start', 600);
callout(pCache, 105, 545, '有效功能：缓存 / 预计算\n用内存换 CPU 与磁盘 IO', 22, '#2c846a', 'start', 600);
callout(pPool, 905, 350, '连接池：\n保持最低活跃连接数', 22, '#6554a8', 'start', 600);

// 平面标记
const [plx, ply] = pPlane;
svg.push(text(plx + 10, ply - 12, '', 20));

// ---- 顶部标题 ----
svg.push(text(W / 2, 66, '资源空间与有效功能', 34, 'middle', 700));
svg.push(text(W / 2, 106, '性能调优的目标：在有限的资源空间中，容纳尽可能多的有效功能组合', 23, 'middle', 400, '#4a5568'));

// ---- 底部图例 ----
const legendY = 1116;
function legendItem(x, fills, stroke, label, dash) {
  svg.push(`<rect x="${x}" y="${legendY - 16}" width="34" height="26" fill="${fills}" stroke="${stroke}"${dash ? ` stroke-dasharray="7 5"` : ''}/>` +
    text(x + 46, legendY + 4, label, 21, 'start', 500, '#1a1a2e'));
}
legendItem(150, 'rgba(74,144,217,0.85)', '#2d5f95', '有效功能');
legendItem(320, 'rgba(226,106,106,0.16)', '#d9534f', '浪费的消耗', true);
legendItem(530, 'rgba(232,161,60,0.30)', '#e8a13c', '合理上限（平面）', false);
svg.push(text(W - 150, legendY + 4, '维度可扩展：磁盘 IO、文件描述符（FD）等同样占据资源空间', 20, 'end', 400, '#7a8699'));

svg.push('</svg>');
fs.writeFileSync('/tmp/fig11.svg', svg.join('\n'));
console.log('svg written');
