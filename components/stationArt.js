// 站台壁画：每一站一幅不同的动漫风景画（数据在 lib/stationStories.js）
//
// 画法：天空（按时间）→ 太阳/月亮/星星 → 大朵积云 → 远景（小山/大山/城市/老城/水面/田野）
//       → 主画面（这一站的特色，放在列车停下时正对着的位置）→ 两边的配景 → 地面
//       → 整体按时间上色（黄昏偏橙、夜晚偏蓝），再加一层柔光。
// 静止的部分只画一次，存成一张长图（按“米”排布，随列车滚动）；
// 飘落的花瓣、雪花、落叶、飞鸟、水面闪光每一帧现画。
// 注意：画面会随“左侧开门”整体翻转，所以长图里不写字。

import { stationArt } from "../lib/stationStories";
import { ART_SKY, ART_W, coverReady, coverStrip } from "./coverArt";

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hashStr(s) {
  let h = 2166136261;
  for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- 时间和季节的配色 ----------
const TIMES = {
  da: { sky: ["#f8a8c4", "#ffd9b5", "#fff0d6"], sun: "#fff4d8", glow: "rgba(255,200,170,.55)", cloud: ["#fff5ee", "#f7c3cf", "#d79bb4"], tint: "rgba(255,170,190,.16)", far: "#c9a6c9", water: ["#f5c6d2", "#b9a5cf"] },
  mo: { sky: ["#58b8f5", "#9fdcff", "#e2f6ff"], sun: "#fffbe8", glow: "rgba(255,255,230,.5)", cloud: ["#ffffff", "#e6f1fb", "#b9cde6"], tint: "rgba(255,255,255,0)", far: "#8fb8d8", water: ["#8fd3f7", "#3f9fd6"] },
  no: { sky: ["#2b86e0", "#6fc0f8", "#cdeeff"], sun: "#ffffff", glow: "rgba(255,255,255,.55)", cloud: ["#ffffff", "#eef5fc", "#a9c3e2"], tint: "rgba(255,250,235,.05)", far: "#7aa8d4", water: ["#6cc6f5", "#2a86d0"] },
  go: { sky: ["#5f86d6", "#f7b47c", "#ffe2a8"], sun: "#fff0c2", glow: "rgba(255,190,110,.6)", cloud: ["#fff1d6", "#f8bf87", "#c98a8a"], tint: "rgba(255,170,90,.2)", far: "#b99bb0", water: ["#f4c28b", "#7f8fc4"] },
  du: { sky: ["#2e2a6b", "#b4588f", "#ff9a63"], sun: "#ffd2a0", glow: "rgba(255,120,90,.55)", cloud: ["#ffc9a8", "#c9739a", "#5e3f7c"], tint: "rgba(150,70,140,.26)", far: "#6c4f88", water: ["#e78f8a", "#4b3d7d"] },
  ni: { sky: ["#070d2b", "#17275c", "#34508f"], sun: "#fff6d8", glow: "rgba(180,200,255,.35)", cloud: ["#4b5d93", "#33427a", "#1f2a55"], tint: "rgba(20,40,110,.42)", far: "#22305f", water: ["#2b4a87", "#0d1a40"] },
};
const SEASONS = {
  sp: { leaf: ["#78c95e", "#a4df7a", "#4f9e45"], grass: ["#9bdc78", "#6fbf55"], bloom: "#ffc2d9" },
  su: { leaf: ["#3fa24d", "#68c45a", "#2a7a3a"], grass: ["#73c95a", "#4ea345"], bloom: "#ff8fb1" },
  au: { leaf: ["#e98a2c", "#f6bd45", "#c4512a"], grass: ["#c9b35a", "#a58c43"], bloom: "#ffd27a" },
  wi: { leaf: ["#8fa99b", "#b9cbbf", "#6f8a7c"], grass: ["#e9f1f7", "#cfdce8"], bloom: "#ffffff" },
};

// ---------- 基础形状 ----------
function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / Math.max(1, stops.length - 1), s));
  return g;
}
function rect(c, x, y, w, h, f) { c.fillStyle = f; c.fillRect(x, y, w, h); }
function rr(c, x, y, w, h, r, f) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  if (f) { c.fillStyle = f; c.fill(); }
}
function circ(c, x, y, r, f) { c.fillStyle = f; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); c.fill(); }
function ell(c, x, y, rx, ry, f) { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU); c.fill(); }
function poly(c, pts, f) {
  c.fillStyle = f; c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); c.fill();
}
function line(c, x0, y0, x1, y1, w, s) { c.strokeStyle = s; c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }

// 动漫风积云：底平、顶部一团团鼓起，上亮下暗
function cumulus(c, x, y, s, cols, r) {
  const puffs = [];
  const n = 4 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5;
    puffs.push([x + t * s * 2.2, y - s * (0.35 + (1 - Math.abs(t) * 1.6) * 0.5 + r() * 0.2), s * (0.42 + (1 - Math.abs(t)) * 0.38 + r() * 0.1)]);
  }
  // 阴影层
  c.fillStyle = cols[2];
  puffs.forEach(([px, py, pr]) => { c.beginPath(); c.arc(px, py + pr * 0.18, pr, 0, TAU); c.fill(); });
  c.fillRect(x - s * 1.2, y - s * 0.35, s * 2.4, s * 0.35);
  // 中间层
  c.fillStyle = cols[1];
  puffs.forEach(([px, py, pr]) => { c.beginPath(); c.arc(px, py + pr * 0.05, pr * 0.94, 0, TAU); c.fill(); });
  // 亮面
  c.fillStyle = cols[0];
  puffs.forEach(([px, py, pr]) => { c.beginPath(); c.arc(px - pr * 0.12, py - pr * 0.12, pr * 0.78, 0, TAU); c.fill(); });
}

// ---------- 树 ----------
function tree(c, x, gy, h, kind, S, r) {
  const L = S.leaf;
  if (kind === "pine" || kind === "snowtrees") {
    rect(c, x - h * 0.04, gy - h * 0.25, h * 0.08, h * 0.25, "#6b4a33");
    for (let i = 0; i < 4; i++) {
      const y = gy - h * (0.22 + i * 0.2), w = h * (0.42 - i * 0.08);
      poly(c, [x - w, y, x + w, y, x, y - h * 0.32], i % 2 ? "#2f7a4b" : "#256b40");
      poly(c, [x - w * 0.15, y - h * 0.02, x + w * 0.9, y, x, y - h * 0.3], "rgba(255,255,255,.08)");
      if (kind === "snowtrees" || S === SEASONS.wi) poly(c, [x - w * 0.5, y - h * 0.15, x + w * 0.5, y - h * 0.15, x, y - h * 0.32], "#f4f8fb");
    }
    return;
  }
  if (kind === "willows") {
    rect(c, x - h * 0.04, gy - h * 0.62, h * 0.08, h * 0.62, "#6b4a33");
    circ(c, x, gy - h * 0.72, h * 0.3, L[2]);
    ell(c, x - h * 0.07, gy - h * 0.82, h * 0.2, h * 0.13, L[1]);
    c.lineWidth = Math.max(1, h * 0.02);
    for (let j = -12; j <= 12; j++) {
      const i = j / 2, sx = x + i * h * 0.05; c.strokeStyle = L[Math.abs(j) % 3 === 0 ? 2 : j < 2 ? 1 : 0];
      c.beginPath(); c.moveTo(sx, gy - h * 0.85); c.quadraticCurveTo(sx + h * 0.08 * Math.sign(i || 1), gy - h * 0.55, sx + h * 0.05 * Math.sign(i || 1), gy - h * 0.18 - (Math.abs(i) % 3) * h * 0.06); c.stroke();
    }
    return;
  }
  if (kind === "bamboo") {
    for (let i = 0; i < 5; i++) {
      const sx = x + (i - 2) * h * 0.09, hh = h * (0.75 + r() * 0.3);
      rect(c, sx, gy - hh, h * 0.035, hh, i % 2 ? "#5fa84f" : "#4c9142");
      for (let j = 1; j < 6; j++) rect(c, sx - h * 0.005, gy - hh * j / 6, h * 0.045, h * 0.012, "#3d7a36");
      for (let j = 0; j < 4; j++) {
        const ly = gy - hh * (0.55 + j * 0.12), d = j % 2 ? 1 : -1;
        poly(c, [sx, ly, sx + d * h * 0.18, ly - h * 0.04, sx + d * h * 0.16, ly + h * 0.01], j % 2 ? "#6cbf5a" : "#58a84c");
      }
    }
    return;
  }
  // 普通的树、开花的树、桂花、银杏、枫树
  const trunkH = h * 0.42;
  rect(c, x - h * 0.045, gy - trunkH, h * 0.09, trunkH, "#7a5236");
  line(c, x, gy - trunkH * 0.7, x - h * 0.14, gy - trunkH * 1.15, h * 0.04, "#7a5236");
  line(c, x, gy - trunkH * 0.8, x + h * 0.15, gy - trunkH * 1.2, h * 0.04, "#7a5236");
  let cols = L;
  if (kind === "apricot") cols = ["#fff1f2", "#fbd3dc", "#e9b3c1"];
  else if (kind === "crabapple") cols = ["#ffb3cb", "#ff86ad", "#e5608c"];
  else if (kind === "peach") cols = ["#ffc2d8", "#ff94bb", "#e36b98"];
  else if (kind === "magnolia") cols = ["#ffffff", "#f6eef4", "#d9c9d8"];
  else if (kind === "ginkgo") cols = S === SEASONS.au ? ["#ffe066", "#f7c531", "#d9a21b"] : L;
  else if (kind === "maples") cols = ["#ff7a4a", "#e94b2f", "#b8321f"];
  else if (kind === "orchard") cols = L;
  const cy = gy - h * 0.66, R0 = h * 0.3;
  // 一簇一簇的叶子：先暗后亮，亮的偏左上（阳光那一侧），像封面里的树丛
  const leafy = (n, dx, dy, spread, size, col) => {
    c.fillStyle = col; c.beginPath();
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, q = Math.sqrt(r()) * spread, k = R0 * size * (0.7 + r() * 0.6);
      const px = x + R0 * dx + Math.cos(a) * q * R0 * 1.15, py = cy + R0 * dy + Math.sin(a) * q * R0 * 0.85;
      c.moveTo(px + k, py); c.ellipse(px, py, k, k * 0.8, 0, 0, TAU);
    }
    c.fill();
  };
  circ(c, x, cy, R0 * 0.98, cols[2]);
  leafy(34, 0.05, 0.1, 0.98, 0.24, cols[2]);
  leafy(60, -0.08, -0.12, 0.86, 0.15, cols[1]);
  leafy(42, -0.22, -0.3, 0.68, 0.1, cols[0]);
  leafy(9, -0.36, -0.48, 0.5, 0.07, "rgba(255,248,205,.6)");
  if (kind === "osmanthus") for (let i = 0; i < 14; i++) circ(c, x + (r() - 0.5) * R0 * 2, cy + (r() - 0.5) * R0 * 1.5, Math.max(0.8, R0 * 0.06), "#ffcf3f");
  if (kind === "orchard") for (let i = 0; i < 8; i++) circ(c, x + (r() - 0.5) * R0 * 1.8, cy + (r() - 0.3) * R0 * 1.2, Math.max(1, R0 * 0.1), "#ff8a3d");
  if (S === SEASONS.wi && !["apricot", "crabapple", "peach", "magnolia"].includes(kind)) {
    ell(c, x - R0 * 0.2, cy - R0 * 0.75, R0 * 0.6, R0 * 0.2, "#f7fbff");
  }
}

// ---------- 房子和小东西 ----------
function huiHouse(c, x, gy, w, h) {
  rect(c, x - w / 2, gy - h, w, h, "#fbfaf5");
  rect(c, x - w / 2, gy - h, w * 0.08, h, "rgba(0,0,0,.05)");
  rect(c, x - w / 2 - w * 0.03, gy - h - h * 0.07, w * 1.06, h * 0.09, "#2c3038");
  // 马头墙：两边一层层跌落
  [-1, 1].forEach((d) => {
    for (let j = 0; j < 3; j++) {
      const sx = x + d * (w / 2 - j * w * 0.16) - (d > 0 ? w * 0.16 : 0), sy = gy - h - h * (0.16 + j * 0.13);
      rect(c, sx, sy, w * 0.16, h * 0.16 + j * h * 0.13, "#fbfaf5");
      rect(c, sx - w * 0.015, sy - h * 0.05, w * 0.19, h * 0.06, "#2c3038");
    }
  });
  rect(c, x - w * 0.09, gy - h * 0.42, w * 0.18, h * 0.42, "#3b3329");
  rect(c, x - w * 0.32, gy - h * 0.72, w * 0.12, h * 0.14, "#3b3329");
  rect(c, x + w * 0.2, gy - h * 0.72, w * 0.12, h * 0.14, "#3b3329");
}
function ruralHouse(c, x, gy, w, h, wall = "#e8c9a3") {
  rect(c, x - w / 2, gy - h * 0.62, w, h * 0.62, wall);
  poly(c, [x - w * 0.6, gy - h * 0.6, x + w * 0.6, gy - h * 0.6, x + w * 0.35, gy - h, x - w * 0.35, gy - h], "#8a4b3b");
  poly(c, [x - w * 0.6, gy - h * 0.6, x - w * 0.1, gy - h * 0.6, x - w * 0.3, gy - h, x - w * 0.35, gy - h], "rgba(255,255,255,.12)");
  rect(c, x - w * 0.08, gy - h * 0.38, w * 0.16, h * 0.38, "#6a4a32");
  rect(c, x + w * 0.2, gy - h * 0.45, w * 0.16, h * 0.14, "#9fd4ef");
}
function building(c, x, gy, w, h, col, P, r, style = 0) {
  rect(c, x - w / 2, gy - h, w, h, col);
  rect(c, x - w / 2, gy - h, w * 0.32, h, "rgba(255,255,255,.12)");
  rect(c, x + w * 0.22, gy - h, w * 0.28, h, "rgba(0,0,0,.1)");
  const cols = Math.max(2, Math.round(w / Math.max(4, h * 0.08))), rows = Math.max(3, Math.round(h / Math.max(5, w * 0.22)));
  const cw = w / cols, rh = h / rows;
  for (let i = 0; i < cols; i++) for (let j = 1; j < rows; j++) {
    const lit = P.night ? r() < 0.55 : false;
    rect(c, x - w / 2 + i * cw + cw * 0.22, gy - h + j * rh - rh * 0.65, cw * 0.56, rh * 0.42,
      lit ? "#ffd977" : style ? "rgba(200,235,255,.75)" : "rgba(160,205,240,.6)");
  }
}
function person(c, x, gy, h, col) {
  circ(c, x, gy - h * 0.82, h * 0.16, "#ffdcbf");
  circ(c, x, gy - h * 0.88, h * 0.16, "#2f2a28");
  circ(c, x, gy - h * 0.78, h * 0.13, "#ffdcbf");
  rr(c, x - h * 0.15, gy - h * 0.64, h * 0.3, h * 0.4, h * 0.1, col);
  rect(c, x - h * 0.1, gy - h * 0.25, h * 0.07, h * 0.25, "#3a3f55");
  rect(c, x + h * 0.03, gy - h * 0.25, h * 0.07, h * 0.25, "#3a3f55");
}
function boat(c, x, y, s, col = "#b4753f") {
  poly(c, [x - s, y, x + s, y, x + s * 0.7, y + s * 0.3, x - s * 0.7, y + s * 0.3], col);
  rect(c, x - s * 0.3, y - s * 0.28, s * 0.6, s * 0.28, "#e9d7b5");
  poly(c, [x - s * 0.4, y - s * 0.28, x + s * 0.4, y - s * 0.28, x, y - s * 0.5], "#6b4a33");
}
function sail(c, x, y, s) {
  poly(c, [x - s, y, x + s, y, x + s * 0.7, y + s * 0.28, x - s * 0.7, y + s * 0.28], "#7a4b2c");
  line(c, x, y, x, y - s * 1.6, Math.max(1, s * 0.06), "#5a3b26");
  poly(c, [x + s * 0.05, y - s * 1.55, x + s * 0.85, y - s * 0.25, x + s * 0.05, y - s * 0.2], "#f1e3c4");
  poly(c, [x - s * 0.05, y - s * 1.3, x - s * 0.65, y - s * 0.3, x - s * 0.05, y - s * 0.25], "#e8d5ad");
}
function ship(c, x, y, s) {
  poly(c, [x - s * 1.6, y - s * 0.3, x + s * 1.7, y - s * 0.3, x + s * 1.3, y + s * 0.25, x - s * 1.4, y + s * 0.25], "#c0392b");
  rect(c, x - s * 1.5, y - s * 0.55, s * 3, s * 0.25, "#1d2a44");
  rect(c, x + s * 0.5, y - s * 1.15, s * 0.8, s * 0.6, "#f4f6f8");
  rect(c, x - s * 1.2, y - s * 0.95, s * 0.5, s * 0.4, "#e67e22"); rect(c, x - s * 0.65, y - s * 0.95, s * 0.5, s * 0.4, "#2980b9"); rect(c, x - s * 0.1, y - s * 0.95, s * 0.5, s * 0.4, "#27ae60");
}
function duck(c, x, y, s, col = "#fff") {
  ell(c, x, y, s, s * 0.55, col); circ(c, x + s * 0.75, y - s * 0.55, s * 0.38, col);
  poly(c, [x + s * 1.05, y - s * 0.55, x + s * 1.45, y - s * 0.45, x + s * 1.05, y - s * 0.4], "#f39c12");
}
function swan(c, x, y, s) {
  ell(c, x, y, s * 1.1, s * 0.5, "#fff");
  c.strokeStyle = "#fff"; c.lineWidth = Math.max(1.5, s * 0.22); c.lineCap = "round";
  c.beginPath(); c.moveTo(x + s * 0.6, y - s * 0.2); c.quadraticCurveTo(x + s * 1.3, y - s * 0.9, x + s * 0.8, y - s * 1.4); c.stroke();
  poly(c, [x + s * 0.8, y - s * 1.45, x + s * 0.45, y - s * 1.35, x + s * 0.8, y - s * 1.3], "#f07b1d");
  ell(c, x - s * 0.2, y - s * 0.2, s * 0.6, s * 0.25, "#eef2f7");
}
function bird(c, x, y, s, col) {
  c.strokeStyle = col; c.lineWidth = Math.max(1, s * 0.18); c.lineCap = "round";
  c.beginPath(); c.moveTo(x - s, y); c.quadraticCurveTo(x - s * 0.5, y - s * 0.6, x, y); c.quadraticCurveTo(x + s * 0.5, y - s * 0.6, x + s, y); c.stroke();
}
function egret(c, x, gy, s) {
  ell(c, x, gy - s * 0.9, s * 0.45, s * 0.25, "#fff");
  line(c, x + s * 0.3, gy - s * 1.0, x + s * 0.45, gy - s * 1.5, Math.max(1, s * 0.1), "#fff");
  line(c, x + s * 0.45, gy - s * 1.5, x + s * 0.8, gy - s * 1.45, Math.max(1, s * 0.06), "#f1c40f");
  line(c, x - s * 0.05, gy - s * 0.7, x - s * 0.1, gy, Math.max(1, s * 0.05), "#333");
  line(c, x + s * 0.1, gy - s * 0.7, x + s * 0.12, gy, Math.max(1, s * 0.05), "#333");
}
function lantern(c, x, y, s) {
  line(c, x, y - s * 0.9, x, y - s * 0.6, Math.max(1, s * 0.06), "#5a3b26");
  ell(c, x, y, s * 0.5, s * 0.62, "#e8332a");
  ell(c, x - s * 0.15, y - s * 0.15, s * 0.16, s * 0.3, "rgba(255,220,150,.6)");
  rect(c, x - s * 0.25, y - s * 0.7, s * 0.5, s * 0.12, "#f1c40f"); rect(c, x - s * 0.25, y + s * 0.58, s * 0.5, s * 0.12, "#f1c40f");
}
function flag(c, x, gy, h, col = "#e53935") {
  line(c, x, gy, x, gy - h, Math.max(1, h * 0.03), "#9aa3ad");
  poly(c, [x, gy - h, x + h * 0.45, gy - h * 0.92, x + h * 0.42, gy - h * 0.75, x, gy - h * 0.7], col);
}
function haystack(c, x, gy, s) {
  poly(c, [x - s, gy, x + s, gy, x + s * 0.6, gy - s * 0.9, x, gy - s * 1.25, x - s * 0.6, gy - s * 0.9], "#e2b84f");
  poly(c, [x - s, gy, x - s * 0.2, gy, x - s * 0.3, gy - s * 1.1, x - s * 0.6, gy - s * 0.9], "rgba(255,255,255,.15)");
}
function chicken(c, x, gy, s) {
  ell(c, x, gy - s * 0.5, s * 0.5, s * 0.4, "#fff"); circ(c, x + s * 0.4, gy - s * 0.9, s * 0.25, "#fff");
  poly(c, [x + s * 0.35, gy - s * 1.15, x + s * 0.5, gy - s * 1.15, x + s * 0.45, gy - s * 1.0], "#e53935");
  line(c, x, gy - s * 0.15, x, gy, Math.max(1, s * 0.08), "#e67e22");
}
function cow(c, x, gy, s) {
  rr(c, x - s, gy - s * 1.1, s * 2, s * 0.8, s * 0.3, "#fafafa");
  circ(c, x - s * 0.3, gy - s * 0.8, s * 0.22, "#333"); circ(c, x + s * 0.5, gy - s * 0.95, s * 0.18, "#333");
  rr(c, x + s * 0.85, gy - s * 1.35, s * 0.55, s * 0.5, s * 0.15, "#fafafa");
  [-0.7, -0.3, 0.4, 0.8].forEach((d) => rect(c, x + d * s, gy - s * 0.35, s * 0.15, s * 0.35, "#ddd"));
}
function horse(c, x, gy, s, col = "#8d5a3b") {
  rr(c, x - s, gy - s * 1.25, s * 1.9, s * 0.65, s * 0.3, col);
  poly(c, [x + s * 0.7, gy - s * 1.1, x + s * 1.0, gy - s * 1.9, x + s * 1.35, gy - s * 1.75, x + s * 1.0, gy - s * 1.0], col);
  [-0.8, -0.5, 0.4, 0.7].forEach((d) => rect(c, x + d * s, gy - s * 0.65, s * 0.15, s * 0.65, col));
  line(c, x - s, gy - s * 1.1, x - s * 1.35, gy - s * 0.6, Math.max(1, s * 0.12), "#4a2f1f");
}
function cart(c, x, gy, s) {
  rect(c, x - s, gy - s * 0.9, s * 2, s * 0.45, "#a56a3b");
  circ(c, x - s * 0.55, gy - s * 0.35, s * 0.35, "#5a3b26"); circ(c, x - s * 0.55, gy - s * 0.35, s * 0.12, "#c9a36b");
  circ(c, x + s * 0.55, gy - s * 0.35, s * 0.35, "#5a3b26"); circ(c, x + s * 0.55, gy - s * 0.35, s * 0.12, "#c9a36b");
  line(c, x + s, gy - s * 0.7, x + s * 1.6, gy - s * 0.55, Math.max(1, s * 0.08), "#5a3b26");
}
function car(c, x, gy, s, col) {
  rr(c, x - s, gy - s * 0.65, s * 2, s * 0.45, s * 0.15, col);
  rr(c, x - s * 0.55, gy - s * 0.95, s * 1.1, s * 0.35, s * 0.12, col);
  rect(c, x - s * 0.45, gy - s * 0.9, s * 0.4, s * 0.22, "#cfe8f7"); rect(c, x + s * 0.05, gy - s * 0.9, s * 0.4, s * 0.22, "#cfe8f7");
  circ(c, x - s * 0.55, gy - s * 0.18, s * 0.2, "#222"); circ(c, x + s * 0.55, gy - s * 0.18, s * 0.2, "#222");
}
function truck(c, x, gy, s, col = "#2f80ed") {
  rect(c, x - s * 1.4, gy - s * 1.3, s * 2, s * 1.0, col);
  rr(c, x + s * 0.6, gy - s * 1.0, s * 0.8, s * 0.7, s * 0.15, "#f2c94c");
  rect(c, x + s * 0.85, gy - s * 0.9, s * 0.4, s * 0.25, "#cfe8f7");
  [-1, -0.3, 1].forEach((d) => circ(c, x + d * s, gy - s * 0.2, s * 0.22, "#222"));
}
function bike(c, x, gy, s, col) {
  c.strokeStyle = "#333"; c.lineWidth = Math.max(1, s * 0.08);
  c.beginPath(); c.arc(x - s * 0.5, gy - s * 0.3, s * 0.3, 0, TAU); c.stroke();
  c.beginPath(); c.arc(x + s * 0.5, gy - s * 0.3, s * 0.3, 0, TAU); c.stroke();
  line(c, x - s * 0.5, gy - s * 0.3, x, gy - s * 0.65, s * 0.08, col); line(c, x, gy - s * 0.65, x + s * 0.5, gy - s * 0.3, s * 0.08, col);
  person(c, x, gy - s * 0.5, s * 0.9, col);
}
function kite(c, x, y, s, col) {
  poly(c, [x, y - s, x + s * 0.7, y, x, y + s * 1.1, x - s * 0.7, y], col);
  line(c, x, y - s, x, y + s * 1.1, Math.max(1, s * 0.06), "rgba(255,255,255,.7)");
  c.strokeStyle = "rgba(60,60,60,.5)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + s * 1.1); c.quadraticCurveTo(x + s * 2, y + s * 4, x + s * 3, y + s * 7); c.stroke();
}
function balloon(c, x, y, s, col) {
  ell(c, x, y, s * 0.6, s * 0.75, col); ell(c, x - s * 0.2, y - s * 0.25, s * 0.15, s * 0.25, "rgba(255,255,255,.55)");
  c.strokeStyle = "rgba(80,80,80,.6)"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + s * 0.75); c.lineTo(x + s * 0.2, y + s * 2.2); c.stroke();
}
function lotusFlower(c, x, y, s) {
  ell(c, x, y + s * 0.3, s * 1.3, s * 0.35, "#3f9e5a");
  [-0.6, -0.2, 0.2, 0.6].forEach((d) => poly(c, [x + d * s, y + s * 0.2, x + d * s * 0.6 - s * 0.25, y - s * 0.4, x + d * s * 0.6, y - s * 0.8, x + d * s * 0.6 + s * 0.25, y - s * 0.4], d % 0.4 ? "#ff8fb4" : "#ffb3cd"));
}
function waterwheel(c, x, gy, s) {
  c.strokeStyle = "#7a5236"; c.lineWidth = Math.max(1, s * 0.08);
  c.beginPath(); c.arc(x, gy - s, s, 0, TAU); c.stroke();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; line(c, x, gy - s, x + Math.cos(a) * s, gy - s + Math.sin(a) * s, Math.max(1, s * 0.06), "#7a5236"); rect(c, x + Math.cos(a) * s - s * 0.12, gy - s + Math.sin(a) * s - s * 0.12, s * 0.24, s * 0.24, "#a0714c"); }
  circ(c, x, gy - s, s * 0.15, "#5a3b26");
}
function stall(c, x, gy, s, col) {
  rect(c, x - s, gy - s * 0.9, s * 2, s * 0.9, "#c68c53");
  for (let i = 0; i < 5; i++) poly(c, [x - s * 1.1 + i * s * 0.44, gy - s * 1.25, x - s * 0.66 + i * s * 0.44, gy - s * 1.25, x - s * 0.66 + i * s * 0.44, gy - s * 1.05, x - s * 1.1 + i * s * 0.44, gy - s * 1.05], i % 2 ? "#fff" : col);
  line(c, x - s, gy - s * 1.05, x - s, gy - s * 0.9, Math.max(1, s * 0.06), "#5a3b26");
  [["#e74c3c", -0.6], ["#f1c40f", -0.1], ["#27ae60", 0.45]].forEach(([cc, d]) => circ(c, x + d * s, gy - s * 0.95, s * 0.18, cc));
}
function container(c, x, gy, w, h, col) {
  rect(c, x - w / 2, gy - h, w, h, col);
  for (let i = 1; i < 8; i++) rect(c, x - w / 2 + (w * i) / 8, gy - h, Math.max(1, w * 0.01), h, "rgba(0,0,0,.18)");
  rect(c, x - w / 2, gy - h, w, h * 0.12, "rgba(255,255,255,.2)");
}
function gear(c, x, y, r, col) {
  c.fillStyle = col; c.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, rr2 = i % 2 ? r : r * 1.25; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
  c.closePath(); c.fill(); circ(c, x, y, r * 0.4, "rgba(255,255,255,.7)");
}
function atomIcon(c, x, y, r, col) {
  c.strokeStyle = col; c.lineWidth = Math.max(1, r * 0.08);
  for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x, y, r, r * 0.38, (i * Math.PI) / 3, 0, TAU); c.stroke(); }
  circ(c, x, y, r * 0.18, col);
}
function bookStack(c, x, gy, s) {
  ["#e74c3c", "#3498db", "#f1c40f", "#2ecc71", "#9b59b6"].forEach((col, i) => rr(c, x - s * (0.9 - (i % 2) * 0.15), gy - s * 0.22 * (i + 1), s * (1.8 - (i % 2) * 0.3), s * 0.2, s * 0.04, col));
}
function dingVessel(c, x, gy, s) {
  rect(c, x - s * 0.15, gy - s * 0.35, s * 0.08, s * 0.35, "#6f8a6a"); rect(c, x + s * 0.07, gy - s * 0.35, s * 0.08, s * 0.35, "#6f8a6a");
  rr(c, x - s * 0.5, gy - s * 0.95, s, s * 0.65, s * 0.25, "#7c9a74");
  rect(c, x - s * 0.55, gy - s * 0.98, s * 1.1, s * 0.12, "#5f7a58");
  c.strokeStyle = "#5f7a58"; c.lineWidth = Math.max(1, s * 0.08);
  c.beginPath(); c.arc(x - s * 0.35, gy - s * 1.05, s * 0.13, Math.PI, 0); c.stroke();
  c.beginPath(); c.arc(x + s * 0.35, gy - s * 1.05, s * 0.13, Math.PI, 0); c.stroke();
  for (let i = 0; i < 4; i++) rect(c, x - s * 0.38 + i * s * 0.2, gy - s * 0.75, s * 0.12, s * 0.12, "rgba(255,255,255,.18)");
}
function note(c, x, y, s, col) {
  ell(c, x, y, s * 0.35, s * 0.25, col); line(c, x + s * 0.3, y, x + s * 0.3, y - s * 1.1, Math.max(1, s * 0.1), col);
  poly(c, [x + s * 0.3, y - s * 1.1, x + s * 0.75, y - s * 0.85, x + s * 0.3, y - s * 0.75], col);
}
function plane(c, x, y, s, col = "#fff") { // 纸飞机
  poly(c, [x - s, y, x + s, y - s * 0.4, x - s * 0.2, y + s * 0.4], col);
  poly(c, [x - s, y, x + s, y - s * 0.4, x - s * 0.3, y - s * 0.1], "rgba(0,0,0,.12)");
}
function jet(c, x, y, s, col = "#f4f6f8") {
  ell(c, x, y, s * 1.6, s * 0.28, col);
  poly(c, [x - s * 0.2, y, x + s * 0.4, y, x - s * 0.5, y + s * 0.9], "#cfd8e3");
  poly(c, [x - s * 0.2, y, x + s * 0.4, y, x - s * 0.5, y - s * 0.7], "#dfe6ee");
  poly(c, [x - s * 1.3, y, x - s * 1.0, y, x - s * 1.5, y - s * 0.7], "#2f80ed");
  for (let i = 0; i < 5; i++) circ(c, x + s * 0.2 + i * s * 0.22, y - s * 0.05, s * 0.06, "#2c3e50");
}
function robot(c, x, gy, s) {
  rr(c, x - s * 0.4, gy - s * 1.1, s * 0.8, s * 0.7, s * 0.15, "#dfe6ee");
  rr(c, x - s * 0.3, gy - s * 1.55, s * 0.6, s * 0.42, s * 0.12, "#f4f7fa");
  circ(c, x - s * 0.12, gy - s * 1.35, s * 0.07, "#2f80ed"); circ(c, x + s * 0.12, gy - s * 1.35, s * 0.07, "#2f80ed");
  rect(c, x - s * 0.3, gy - s * 0.4, s * 0.18, s * 0.4, "#b8c4d0"); rect(c, x + s * 0.12, gy - s * 0.4, s * 0.18, s * 0.4, "#b8c4d0");
  line(c, x, gy - s * 1.55, x, gy - s * 1.75, Math.max(1, s * 0.05), "#888"); circ(c, x, gy - s * 1.78, s * 0.06, "#e74c3c");
}
function dish(c, x, gy, s) {
  rect(c, x - s * 0.08, gy - s * 0.9, s * 0.16, s * 0.9, "#aab4bf");
  c.fillStyle = "#eef2f6"; c.beginPath(); c.ellipse(x, gy - s * 1.1, s * 0.75, s * 0.35, -0.5, 0, Math.PI); c.fill();
  line(c, x, gy - s * 1.05, x + s * 0.3, gy - s * 1.55, Math.max(1, s * 0.05), "#888");
}
function fountain(c, x, gy, s) {
  ell(c, x, gy - s * 0.15, s * 1.2, s * 0.25, "#a9d8f2");
  c.strokeStyle = "rgba(220,245,255,.9)"; c.lineWidth = Math.max(1, s * 0.08);
  for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(x, gy - s * 0.2); c.quadraticCurveTo(x + i * s * 0.3, gy - s * 1.6, x + i * s * 0.55, gy - s * 0.2); c.stroke(); }
}

// ---------- 远景 ----------
// 远处的一排树丛：叶团先暗后亮
function hedge(c, W, H, y, P, col, r) {
  [[P.S.leaf[2], 0.35, 0, 0.024], [P.S.leaf[1], 0.25, -0.012, 0.015], [P.S.leaf[0], 0.15, -0.02, 0.008]].forEach(([leaf, m, dy, k]) => {
    c.fillStyle = mix(leaf, col, m); c.beginPath();
    for (let x = 0; x < W; x += H * k * 0.9) {
      const px = x + r() * H * 0.02, py = y + H * (dy - Math.abs(Math.sin(x / (H * 0.31)) * Math.sin(x / (H * 0.13))) * 0.035 - r() * 0.012), q = H * k * (0.7 + r() * 0.7);
      c.moveTo(px + q, py); c.arc(px, py, q, 0, TAU);
    }
    c.fill();
  });
}
function farLayer(c, W, H, kind, P, r) {
  const fy = H * 0.66;
  const col = P.T.far;
  if (kind === "hills" || kind === "mts") {
    const amp = kind === "mts" ? H * 0.34 : H * 0.14;
    for (let layer = 0; layer < 2; layer++) {
      const base = fy + layer * H * 0.06, a = amp * (layer ? 0.7 : 1);
      c.fillStyle = layer ? mix(col, "#ffffff", 0.15) : mix(col, "#ffffff", 0.35);
      c.beginPath(); c.moveTo(0, H);
      const f1 = 60 + r() * 60, f2 = 20 + r() * 25, ph = r() * 10;
      for (let x = 0; x <= W + 10; x += 6) {
        const n = kind === "mts"
          ? Math.abs(Math.sin(x / f1 + ph)) * 0.7 + Math.abs(Math.sin(x / f2 + ph * 2)) * 0.3
          : 0.6 * Math.sin(x / f1 + ph) + 0.4 * Math.sin(x / f2 + ph);
        c.lineTo(x, base - a * (kind === "mts" ? n : 0.5 + 0.5 * n));
      }
      c.lineTo(W, H); c.closePath(); c.fill();
    }
    // 山间的雾
    c.fillStyle = lin(c, 0, fy - H * 0.05, 0, fy + H * 0.12, ["rgba(255,255,255,0)", "rgba(255,255,255,.35)", "rgba(255,255,255,0)"]);
    c.fillRect(0, fy - H * 0.05, W, H * 0.17);
  } else if (kind === "city") {
    for (let x = -10; x < W; ) {
      const w = H * (0.08 + r() * 0.14), h = H * (0.12 + r() * 0.38);
      rect(c, x, fy + H * 0.08 - h, w, h, mix(col, "#ffffff", 0.25 + r() * 0.15));
      if (r() < 0.3) rect(c, x + w * 0.45, fy + H * 0.08 - h - H * 0.06, Math.max(1, w * 0.06), H * 0.06, mix(col, "#ffffff", 0.2));
      if (P.night) for (let k = 0; k < 6; k++) rect(c, x + r() * w * 0.8, fy + H * 0.08 - h + r() * h * 0.9, Math.max(1, w * 0.1), Math.max(1, w * 0.07), "rgba(255,220,130,.8)");
      x += w + H * 0.01;
    }
  } else if (kind === "old") {
    for (let x = -10; x < W; ) {
      const w = H * (0.18 + r() * 0.12), h = H * (0.08 + r() * 0.08);
      rect(c, x, fy + H * 0.08 - h, w, h, mix(col, "#ffffff", 0.5));
      rect(c, x - w * 0.05, fy + H * 0.08 - h - H * 0.02, w * 1.1, H * 0.025, mix(col, "#000000", 0.15));
      x += w + H * 0.03;
    }
    c.fillStyle = lin(c, 0, fy + H * 0.08, 0, H * 0.9, [mix(P.S.leaf[2], col, 0.35), mix(P.S.grass[1], col, 0.2)]);
    c.fillRect(0, fy + H * 0.09, W, H);
    hedge(c, W, H, fy + H * 0.1, P, col, r);
  } else if (kind === "water") {
    c.fillStyle = lin(c, 0, fy, 0, H, [P.T.water[0], P.T.water[1]]);
    c.fillRect(0, fy + H * 0.02, W, H);
    c.fillStyle = mix(col, "#ffffff", 0.3);
    c.beginPath(); c.moveTo(0, fy + H * 0.03);
    for (let x = 0; x <= W; x += 8) c.lineTo(x, fy + H * 0.03 - H * 0.03 * (0.5 + 0.5 * Math.sin(x / 70)));
    c.lineTo(W, fy + H * 0.03); c.closePath(); c.fill();
  } else if (kind === "fields") {
    c.fillStyle = mix(P.S.grass[0], col, 0.35);
    c.fillRect(0, fy + H * 0.02, W, H);
    hedge(c, W, H, fy + H * 0.018, P, col, r);
    c.fillStyle = lin(c, 0, fy + H * 0.02, 0, H * 0.9, ["rgba(20,60,50,.3)", "rgba(20,60,50,0)", "rgba(255,240,170,.16)"]); c.fillRect(0, fy + H * 0.02, W, H);
    grassy(c, 0, fy + H * 0.05, W, H * 0.9, P, r, H);
  }
}
// 两种颜色混合（hex）
function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = (p, s) => (p >> s) & 255;
  const m = (s) => Math.round(ch(pa, s) * (1 - t) + ch(pb, s) * t);
  return `rgb(${m(16)},${m(8)},${m(0)})`;
}

// 草地笔触：近大远小的一簇簇草，明暗交错
function grassy(c, x0, y0, W, y1, P, r, H) {
  [[P.S.leaf[2], 0.2], [P.S.grass[0], 0.5], ["#fff3b0", 0.2]].forEach(([col, a], k) => {
    c.fillStyle = col; c.globalAlpha = a; c.beginPath();
    const n = Math.round((W / H) * (k === 2 ? 120 : 300));
    for (let i = 0; i < n; i++) {
      const t = Math.sqrt(r()), y = y0 + (y1 - y0) * t, x = x0 + r() * W, w = H * (0.006 + t * 0.022), h = H * (0.0015 + t * 0.0035);
      c.moveTo(x + w, y); c.ellipse(x, y, w, h, 0, 0, TAU);
    }
    c.fill();
  });
  c.globalAlpha = 1;
}

// ---------- 地面 ----------
function ground(c, W, H, type, P, r) {
  const gy = H * 0.9;
  if (type === "water") {
    c.fillStyle = lin(c, 0, gy - H * 0.14, 0, H, [P.T.water[0], P.T.water[1]]);
    c.fillRect(0, gy - H * 0.14, W, H);
    c.fillStyle = "rgba(255,255,255,.35)";
    for (let x = 0; x < W; x += H * 0.22) c.fillRect(x, gy - H * 0.08 + ((x / 7) % 3) * H * 0.02, H * 0.1, Math.max(1, H * 0.008));
  } else if (type === "paved") {
    rect(c, 0, gy - H * 0.03, W, H, "#cfd5dd");
    for (let x = 0; x < W; x += H * 0.1) rect(c, x, gy - H * 0.03, 1, H, "rgba(0,0,0,.06)");
  } else {
    c.fillStyle = lin(c, 0, gy - H * 0.04, 0, H, [P.S.grass[0], P.S.grass[1]]);
    c.fillRect(0, gy - H * 0.04, W, H);
    if (r) grassy(c, 0, gy - H * 0.03, W, H, P, r, H);
  }
}

// ---------- 主画面：每种画法 ----------
// 参数：c 画笔；x 主画面中心；gy 地面；u 尺寸单位（墙高的 1/100）；P 配色；v 样式；r 随机数
const HERO = {
  railStation(c, x, gy, u, P, v, r) {
    const w = u * 150, h = u * 42;
    rect(c, x - w / 2, gy - h, w, h, v === "west" ? "#d8c7a4" : "#e9e4da");
    rect(c, x - w / 2, gy - h, w, h * 0.12, v === "feidong" ? "#2f80ed" : "#b33a2e");
    building(c, x, gy - h, u * 34, u * 26, "#ece7de", P, r);
    circ(c, x, gy - h - u * 16, u * 6, "#fff"); circ(c, x, gy - h - u * 16, u * 5, "#f6f1e7");
    line(c, x, gy - h - u * 16, x, gy - h - u * 20, Math.max(1, u * 0.8), "#333"); line(c, x, gy - h - u * 16, x + u * 3, gy - h - u * 16, Math.max(1, u * 0.8), "#333");
    for (let i = 0; i < 10; i++) rect(c, x - w / 2 + u * 6 + i * u * 14, gy - h * 0.75, u * 9, h * 0.45, "rgba(150,200,235,.7)");
    // 绿皮火车
    const ty = gy + u * 2;
    rr(c, x - w * 0.6, ty - u * 14, w * 1.2, u * 12, u * 3, "#2e7d32");
    rect(c, x - w * 0.6, ty - u * 8, w * 1.2, u * 2, "#f4d03f");
    for (let i = 0; i < 16; i++) rect(c, x - w * 0.58 + i * w * 0.075, ty - u * 12.5, u * 5, u * 3.5, "#cfe8f7");
  },
  hsr(c, x, gy, u, P, v, r) {
    const w = u * 170;
    // 波浪形大屋顶
    c.fillStyle = "#eef3f8"; c.beginPath(); c.moveTo(x - w / 2, gy - u * 30);
    for (let i = 0; i <= 6; i++) c.quadraticCurveTo(x - w / 2 + (i + 0.5) * w / 7, gy - u * 48, x - w / 2 + (i + 1) * w / 7, gy - u * 34);
    c.lineTo(x + w / 2, gy - u * 30); c.lineTo(x - w / 2, gy - u * 30); c.fill();
    rect(c, x - w / 2, gy - u * 31, w, u * 20, "rgba(120,180,225,.85)");
    for (let i = 0; i < 18; i++) rect(c, x - w / 2 + i * w / 18, gy - u * 31, Math.max(1, u * 0.6), u * 20, "#dfe7ef");
    if (v === "plaza") { fountain(c, x - u * 40, gy, u * 8); fountain(c, x + u * 40, gy, u * 8); }
    // 白色高铁
    const ty = gy - u * 2;
    c.fillStyle = "#fbfcfd"; c.beginPath(); c.moveTo(x - w * 0.7, ty - u * 9); c.lineTo(x + w * 0.4, ty - u * 9);
    c.quadraticCurveTo(x + w * 0.55, ty - u * 9, x + w * 0.62, ty); c.lineTo(x - w * 0.7, ty); c.fill();
    rect(c, x - w * 0.7, ty - u * 4, w * 1.28, u * 1.6, "#1f6fd1");
    for (let i = 0; i < 20; i++) rect(c, x - w * 0.68 + i * w * 0.054, ty - u * 7.5, u * 4.5, u * 2.4, "#30475e");
  },
  airport(c, x, gy, u, P, v, r) {
    rect(c, x + u * 30, gy - u * 50, u * 8, u * 50, "#e8edf2");
    rr(c, x + u * 24, gy - u * 60, u * 20, u * 11, u * 3, "#9fd0ef");
    rect(c, x + u * 24, gy - u * 62, u * 20, u * 3, "#e8edf2");
    rect(c, x - u * 70, gy - u * 16, u * 70, u * 16, "#d9dee4");
    for (let i = 0; i < 6; i++) rect(c, x - u * 66 + i * u * 11, gy - u * 12, u * 7, u * 6, "#9fd0ef");
    rect(c, x - u * 110, gy - u * 2, u * 220, u * 3, "#6b7280");
    for (let i = 0; i < 10; i++) rect(c, x - u * 105 + i * u * 22, gy - u * 1, u * 10, u * 0.8, "#fff");
    jet(c, x - u * 20, gy - u * 58, u * 10);
  },
  expo(c, x, gy, u, P) {
    const w = u * 180;
    c.fillStyle = "#f2f5f9"; c.beginPath(); c.moveTo(x - w / 2, gy);
    for (let i = 0; i < 5; i++) c.quadraticCurveTo(x - w / 2 + (i + 0.5) * w / 5, gy - u * 50, x - w / 2 + (i + 1) * w / 5, gy - u * 22);
    c.lineTo(x + w / 2, gy); c.fill();
    rect(c, x - w / 2, gy - u * 22, w, u * 22, "rgba(110,170,220,.8)");
    for (let i = 0; i < 24; i++) rect(c, x - w / 2 + i * w / 24, gy - u * 22, Math.max(1, u * 0.5), u * 22, "#e5ecf3");
    ["#e74c3c", "#f1c40f", "#2ecc71", "#3498db", "#9b59b6"].forEach((col, i) => flag(c, x - u * 60 + i * u * 30, gy, u * 30, col));
  },
  amusement(c, x, gy, u, P) {
    const cx = x + u * 30, cy = gy - u * 42, R = u * 36;
    c.strokeStyle = "#f4f6fa"; c.lineWidth = Math.max(1, u * 1.2); c.beginPath(); c.arc(cx, cy, R, 0, TAU); c.stroke();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU; line(c, cx, cy, cx + Math.cos(a) * R, cy + Math.sin(a) * R, Math.max(1, u * 0.5), "#dde3ea");
      rr(c, cx + Math.cos(a) * R - u * 3.5, cy + Math.sin(a) * R - u * 2, u * 7, u * 6, u * 2, ["#ff6b81", "#ffd166", "#06d6a0", "#4cc9f0"][i % 4]);
    }
    line(c, cx, cy, cx - u * 16, gy, u * 1.5, "#cfd6de"); line(c, cx, cy, cx + u * 16, gy, u * 1.5, "#cfd6de");
    // 城堡
    const bx = x - u * 50;
    rect(c, bx - u * 22, gy - u * 34, u * 44, u * 34, "#f7e7f2");
    [-18, 0, 18].forEach((d, i) => { rect(c, bx + d * u - u * 6, gy - u * (48 + (i === 1) * 12), u * 12, u * (48 + (i === 1) * 12), "#fdf1f8"); poly(c, [bx + d * u - u * 8, gy - u * (48 + (i === 1) * 12), bx + d * u + u * 8, gy - u * (48 + (i === 1) * 12), bx + d * u, gy - u * (64 + (i === 1) * 14)], "#7b5cd6"); });
    rr(c, bx - u * 6, gy - u * 16, u * 12, u * 16, u * 6, "#7b5cd6");
    // 过山车轨道
    c.strokeStyle = "#ff8fab"; c.lineWidth = Math.max(1, u * 1.2); c.beginPath(); c.moveTo(x - u * 110, gy - u * 10);
    c.bezierCurveTo(x - u * 90, gy - u * 70, x - u * 80, gy + u * 10, x - u * 70, gy - u * 30); c.stroke();
  },
  campus(c, x, gy, u, P, v, r) {
    const cols = { hfut: "#c9a27e", ahu: "#d9b38c", jade: "#e7ddd1", city: "#d4c2b0", defense: "#c7ccd1", econ: "#e8d6c0", army: "#b9c2a9", hfu: "#e4cfc0" };
    const col = cols[v] || "#d9c7b5";
    building(c, x - u * 45, gy, u * 50, u * 40, mix(col, "#ffffff", 0.2), P, r, 1);
    building(c, x + u * 45, gy, u * 50, u * 34, mix(col, "#ffffff", 0.3), P, r, 1);
    rect(c, x - u * 22, gy - u * 58, u * 44, u * 58, col);
    poly(c, [x - u * 26, gy - u * 58, x + u * 26, gy - u * 58, x, gy - u * 70], mix(col, "#000000", 0.25));
    circ(c, x, gy - u * 48, u * 6, "#fff"); line(c, x, gy - u * 48, x, gy - u * 52, Math.max(1, u * 0.6), "#333"); line(c, x, gy - u * 48, x + u * 3, gy - u * 47, Math.max(1, u * 0.6), "#333");
    for (let i = 0; i < 3; i++) rect(c, x - u * 16 + i * u * 12, gy - u * 34, u * 8, u * 26, "rgba(150,200,235,.75)");
    rr(c, x - u * 8, gy - u * 14, u * 16, u * 14, u * 7, "#5a4636");
    if (v === "defense" || v === "army") flag(c, x - u * 80, gy, u * 50, "#e53935");
    if (v === "jade") { ell(c, x + u * 95, gy - u * 2, u * 40, u * 5, P.T.water[0]); }
  },
  school(c, x, gy, u, P, v, r) {
    building(c, x, gy, u * 110, u * 42, v === "qizhong" ? "#f2e8da" : v === "168" ? "#e9eef5" : "#f1e2d6", P, r, 1);
    rect(c, x - u * 55, gy - u * 44, u * 110, u * 3, "#c0392b");
    flag(c, x + u * 70, gy, u * 55, "#e53935");
    // 跑道
    ell(c, x - u * 10, gy + u * 2, u * 70, u * 6, "#d8664c"); ell(c, x - u * 10, gy + u * 2, u * 60, u * 3.5, "#6dbf5a");
    if (v === "qizhong") for (let i = 0; i < 6; i++) plane(c, x - u * 70 + i * u * 28, gy - u * (55 + (i % 3) * 10), u * 6);
    if (v === "liuzhong") ell(c, x + u * 100, gy - u * 2, u * 40, u * 5, P.T.water[0]);
  },
  kindergarten(c, x, gy, u, P) {
    ["#ff6b6b", "#ffd166", "#06d6a0", "#4cc9f0", "#b388eb"].forEach((col, i) => {
      rr(c, x - u * 75 + i * u * 30, gy - u * (26 + (i % 2) * 8), u * 28, u * (26 + (i % 2) * 8), u * 4, col);
      poly(c, [x - u * 77 + i * u * 30, gy - u * (26 + (i % 2) * 8), x - u * 45 + i * u * 30, gy - u * (26 + (i % 2) * 8), x - u * 61 + i * u * 30, gy - u * (40 + (i % 2) * 8)], mix(col, "#000000", 0.2));
      rr(c, x - u * 66 + i * u * 30, gy - u * 18, u * 10, u * 8, u * 2, "#fff");
    });
    // 彩虹
    ["#ff6b6b", "#ffd166", "#06d6a0", "#4cc9f0"].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = u * 3; c.beginPath(); c.arc(x, gy - u * 30, u * (60 - i * 3), Math.PI * 1.1, Math.PI * 1.9); c.stroke(); });
  },
  workshop(c, x, gy, u, P, v, r) {
    rect(c, x - u * 60, gy - u * 32, u * 120, u * 32, "#dfe5ec");
    for (let i = 0; i < 4; i++) poly(c, [x - u * 60 + i * u * 30, gy - u * 32, x - u * 30 + i * u * 30, gy - u * 32, x - u * 30 + i * u * 30, gy - u * 46], "#9fb3c8");
    for (let i = 0; i < 6; i++) rect(c, x - u * 54 + i * u * 19, gy - u * 24, u * 12, u * 10, "rgba(150,200,235,.75)");
    gear(c, x - u * 80, gy - u * 50, u * 12, "#f2994a"); gear(c, x - u * 62, gy - u * 64, u * 8, "#56ccf2");
    // 机械臂
    line(c, x + u * 80, gy, x + u * 80, gy - u * 20, u * 4, "#f2c94c"); line(c, x + u * 80, gy - u * 20, x + u * 95, gy - u * 40, u * 3, "#f2c94c"); line(c, x + u * 95, gy - u * 40, x + u * 108, gy - u * 30, u * 2.5, "#f2c94c");
    circ(c, x + u * 80, gy - u * 20, u * 3, "#333"); circ(c, x + u * 95, gy - u * 40, u * 2.5, "#333");
    if (v === "east") robot(c, x + u * 50, gy, u * 18);
  },
  hospital(c, x, gy, u, P, v, r) {
    const kids = v === "kids" || v === "cityKids";
    building(c, x, gy, u * 70, u * 60, kids ? "#fff1f6" : "#f3f7fb", P, r, 1);
    building(c, x - u * 55, gy, u * 40, u * 36, kids ? "#fff7e6" : "#e8eff6", P, r, 1);
    building(c, x + u * 55, gy, u * 40, u * 42, kids ? "#eaf7ff" : "#eef3f8", P, r, 1);
    rr(c, x - u * 10, gy - u * 74, u * 20, u * 20, u * 3, "#fff");
    rect(c, x - u * 2.5, gy - u * 71, u * 5, u * 14, "#e53935"); rect(c, x - u * 7, gy - u * 66.5, u * 14, u * 5, "#e53935");
    if (kids) { circ(c, x - u * 30, gy - u * 62, u * 6, "#ffd166"); circ(c, x + u * 32, gy - u * 66, u * 5, "#4cc9f0"); }
    // 救护车
    rr(c, x + u * 70, gy - u * 12, u * 26, u * 12, u * 2, "#fff"); rect(c, x + u * 78, gy - u * 10, u * 8, u * 2, "#e53935");
    circ(c, x + u * 75, gy - u * 1, u * 2.5, "#222"); circ(c, x + u * 91, gy - u * 1, u * 2.5, "#222");
  },
  museum(c, x, gy, u, P) {
    rect(c, x - u * 70, gy - u * 34, u * 140, u * 34, "#e9dcc4");
    rect(c, x - u * 76, gy - u * 40, u * 152, u * 7, "#b89b6a");
    for (let i = 0; i < 8; i++) rect(c, x - u * 62 + i * u * 17.5, gy - u * 32, u * 6, u * 32, "#f5ecdc");
    dingVessel(c, x, gy - u * 40, u * 30);
  },
  library(c, x, gy, u, P, v, r) {
    // 像一摞书的大楼
    ["#e74c3c", "#3498db", "#f1c40f", "#2ecc71", "#9b59b6", "#e67e22"].forEach((col, i) => {
      rr(c, x - u * (55 - (i % 2) * 6), gy - u * 11 * (i + 1), u * (110 - (i % 2) * 12), u * 10, u * 1.5, col);
      rect(c, x - u * (50 - (i % 2) * 6), gy - u * 11 * (i + 1) + u * 3, u * (100 - (i % 2) * 12), u * 1.2, "rgba(255,255,255,.55)");
    });
    // 打开的书
    poly(c, [x - u * 30, gy - u * 72, x, gy - u * 68, x, gy - u * 82, x - u * 30, gy - u * 86], "#fff");
    poly(c, [x + u * 30, gy - u * 72, x, gy - u * 68, x, gy - u * 82, x + u * 30, gy - u * 86], "#f3efe6");
  },
  theater(c, x, gy, u, P) {
    ell(c, x, gy - u * 2, u * 110, u * 7, P.T.water[0]);
    [[-45, 46, "#f4f1ea"], [0, 60, "#fbf9f4"], [45, 40, "#efe9de"]].forEach(([d, h, col]) => {
      c.fillStyle = col; c.beginPath(); c.moveTo(x + (d - 24) * u, gy - u * 4);
      c.quadraticCurveTo(x + d * u, gy - u * (h * 2), x + (d + 24) * u, gy - u * 4); c.fill();
      c.fillStyle = "rgba(120,170,220,.5)"; c.beginPath(); c.moveTo(x + (d - 18) * u, gy - u * 4);
      c.quadraticCurveTo(x + d * u, gy - u * (h * 1.2), x + (d + 18) * u, gy - u * 4); c.fill();
    });
  },
  govTower(c, x, gy, u, P, v, r) {
    building(c, x, gy, u * 34, u * 82, "#dfe8f1", P, r, 1);
    poly(c, [x - u * 17, gy - u * 82, x + u * 17, gy - u * 82, x, gy - u * 92], "#c3d2e0");
    building(c, x - u * 45, gy, u * 44, u * 40, "#e9eef4", P, r, 1);
    building(c, x + u * 45, gy, u * 44, u * 46, "#e4ebf2", P, r, 1);
    flag(c, x - u * 80, gy, u * 50, "#e53935");
    if (v === "city") ell(c, x + u * 100, gy - u * 2, u * 40, u * 5, P.T.water[0]);
  },
  quantum(c, x, gy, u, P) {
    rr(c, x - u * 50, gy - u * 30, u * 100, u * 30, u * 6, "#dfe7f5");
    c.fillStyle = "#cfdcf2"; c.beginPath(); c.arc(x, gy - u * 30, u * 26, Math.PI, 0); c.fill();
    atomIcon(c, x, gy - u * 64, u * 22, "#6ee7ff");
    c.fillStyle = "rgba(110,231,255,.18)"; c.beginPath(); c.arc(x, gy - u * 64, u * 30, 0, TAU); c.fill();
    for (let i = 0; i < 7; i++) line(c, x - u * 90 + i * u * 30, gy - u * 70, x - u * 75 + i * u * 30, gy - u * 85, Math.max(1, u * 0.6), "rgba(110,231,255,.6)");
  },
  sciLab(c, x, gy, u, P, v, r) {
    building(c, x - u * 30, gy, u * 38, u * 64, "#d5e3f2", P, r, 1);
    building(c, x + u * 18, gy, u * 34, u * 50, "#e3ecf6", P, r, 1);
    dish(c, x + u * 70, gy, u * 30);
    if (v === "avenue") { robot(c, x - u * 75, gy, u * 16); }
    if (v === "ustc") atomIcon(c, x - u * 30, gy - u * 76, u * 10, "#2f80ed");
  },
  ustc(c, x, gy, u, P, v, r) {
    rect(c, x - u * 60, gy - u * 40, u * 120, u * 40, "#b7553f");
    for (let i = 0; i < 10; i++) for (let j = 0; j < 3; j++) rect(c, x - u * 54 + i * u * 11.5, gy - u * 36 + j * u * 11, u * 6, u * 7, "#f3ead8");
    rect(c, x - u * 10, gy - u * 66, u * 20, u * 30, "#a94a36");
    poly(c, [x - u * 13, gy - u * 66, x + u * 13, gy - u * 66, x, gy - u * 78], "#5b6b78");
    circ(c, x, gy - u * 56, u * 5, "#fff");
    atomIcon(c, x + u * 85, gy - u * 60, u * 12, "#ffd166");
  },
  mountain(c, x, gy, u, P, v, r) {
    // 大蜀山：圆圆的绿色火山，满山的树
    const w = u * 170, h = u * 64;
    c.fillStyle = P.S.leaf[2]; c.beginPath(); c.moveTo(x - w / 2, gy);
    c.bezierCurveTo(x - w * 0.25, gy - h * 0.6, x - w * 0.15, gy - h, x, gy - h);
    c.bezierCurveTo(x + w * 0.15, gy - h, x + w * 0.25, gy - h * 0.6, x + w / 2, gy); c.fill();
    c.fillStyle = P.S.leaf[0]; c.beginPath(); c.moveTo(x - w / 2, gy);
    c.bezierCurveTo(x - w * 0.25, gy - h * 0.6, x - w * 0.15, gy - h, x, gy - h); c.lineTo(x - w * 0.05, gy); c.fill();
    for (let i = 0; i < 26; i++) {
      const tx = x + (r() - 0.5) * w * 0.85, top = gy - h * (1 - Math.pow(Math.abs(tx - x) / (w / 2), 2) * 0.95);
      tree(c, tx, top + u * (4 + r() * 14), u * (8 + r() * 5), r() < 0.5 ? "pine" : "round", P.S, r);
    }
    if (v === "shushanWest") circ(c, x + w * 0.35, gy - h * 1.1, u * 10, "rgba(255,180,120,.6)");
  },
  peak(c, x, gy, u, P, v, r) {
    const tall = { huashan: 1.15, tiandu: 1.05, tianzhu: 1.1 }[v] || 0.9;
    const pts = [];
    const n = 7;
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x - u * 90 + t * u * 180;
      const h = u * 85 * tall * (1 - Math.pow(Math.abs(t - 0.5) * 2, 1.4)) * (0.75 + r() * 0.35);
      pts.push(px, gy - h);
    }
    c.fillStyle = "#7d8fa3"; c.beginPath(); c.moveTo(x - u * 95, gy); for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineTo(x + u * 95, gy); c.fill();
    c.fillStyle = "#a5b6c7"; c.beginPath(); c.moveTo(x - u * 95, gy); for (let i = 0; i < pts.length / 2 + 1; i += 2) c.lineTo(pts[i], pts[i + 1]); c.lineTo(x - u * 5, gy); c.fill();
    if (P.S === SEASONS.wi || v === "tiandu") for (let i = 2; i < pts.length - 2; i += 2) poly(c, [pts[i] - u * 8, pts[i + 1] + u * 10, pts[i] + u * 8, pts[i + 1] + u * 10, pts[i], pts[i + 1]], "#f4f8fb");
    for (let i = 0; i < 14; i++) tree(c, x - u * 85 + r() * u * 170, gy - u * r() * 10, u * (8 + r() * 6), "pine", P.S, r);
    // 云海
    cumulus(c, x - u * 40, gy - u * 22, u * 12, P.T.cloud, r); cumulus(c, x + u * 50, gy - u * 30, u * 10, P.T.cloud, r);
  },
  lake(c, x, gy, u, P, v, r) {
    const water = v === "jade" ? ["#7fd8c2", "#2f9d8a"] : v === "nanyan" ? ["#ff9f80", "#b0577a"] : P.T.water;
    c.fillStyle = lin(c, 0, gy - u * 14, 0, gy + u * 10, water);
    c.beginPath(); c.ellipse(x, gy, u * 120, u * 14, 0, 0, TAU); c.fill();
    c.fillStyle = "rgba(255,255,255,.4)";
    for (let i = 0; i < 9; i++) c.fillRect(x - u * 90 + i * u * 22, gy - u * (6 - (i % 3) * 2), u * 10, Math.max(1, u * 0.6));
    if (v === "caltrop") for (let i = 0; i < 14; i++) ell(c, x - u * 80 + r() * u * 160, gy - u * r() * 8, u * 3, u * 1.2, "#3f9e5a");
    if (v === "geese") for (let i = 0; i < 7; i++) bird(c, x - u * 20 + Math.abs(i - 3) * u * 7, gy - u * (70 - Math.abs(i - 3) * 4) + (i - 3) * u * 0.5, u * 3, "#3b3b4f");
    if (v === "park" || v === "river") { [-90, 90].forEach((d) => tree(c, x + d * u, gy - u * 4, u * 40, "willows", P.S, r)); }
    if (v === "hemu" || v === "taochong") { boat(c, x + u * 30, gy - u * 4, u * 7, "#e67e22"); }
    if (v === "fangxing" || v === "nanyanSouth") { building(c, x - u * 70, gy - u * 10, u * 20, u * 46, "#e3ebf3", P, r, 1); building(c, x - u * 48, gy - u * 10, u * 18, u * 60, "#dbe6f0", P, r, 1); }
    boat(c, x - u * 30, gy - u * 4, u * 6);
  },
  swanLake(c, x, gy, u, P, v, r) {
    c.fillStyle = lin(c, 0, gy - u * 16, 0, gy + u * 10, P.T.water);
    c.beginPath(); c.ellipse(x, gy, u * 130, u * 16, 0, 0, TAU); c.fill();
    building(c, x + u * 70, gy - u * 12, u * 22, u * 55, "#e7eef5", P, r, 1);
    building(c, x + u * 95, gy - u * 12, u * 18, u * 40, "#dbe5ef", P, r, 1);
    swan(c, x - u * 20, gy - u * 4, u * 7); swan(c, x + u * 10, gy - u * 2, u * 5.5); swan(c, x - u * 50, gy - u * 1, u * 4.5);
  },
  blossom(c, x, gy, u, P, v, r) {
    const kind = { apricot: "apricot", apricotPark: "apricot", crabapple: "crabapple", peach: "peach", magnolia: "magnolia", osmanthus: "osmanthus" }[v] || "apricot";
    for (let i = -3; i <= 3; i++) tree(c, x + i * u * 32 + (r() - 0.5) * u * 8, gy, u * (44 + (3 - Math.abs(i)) * 6), kind, P.S, r);
    if (v === "peach") { ell(c, x, gy + u * 2, u * 90, u * 6, P.T.water[0]); boat(c, x + u * 30, gy - u * 1, u * 6); }
    if (v === "apricotPark") { c.strokeStyle = "#c0392b"; c.lineWidth = u * 2; c.beginPath(); c.arc(x, gy + u * 4, u * 26, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); }
    if (v === "apricot") ruralHouse(c, x - u * 95, gy, u * 30, u * 26, "#f1e2c8");
  },
  willowPond(c, x, gy, u, P, v, r) {
    ell(c, x, gy, u * 100, u * 10, P.T.water[0]);
    for (let i = -2; i <= 2; i++) tree(c, x + i * u * 45, gy - u * 6, u * 50, "willows", P.S, r);
    duck(c, x - u * 20, gy - u * 2, u * 3, "#f5f5f5"); duck(c, x + u * 15, gy - u * 1, u * 2.5, "#f5f5f5");
  },
  bamboo(c, x, gy, u, P, v, r) {
    for (let i = -4; i <= 4; i++) tree(c, x + i * u * 22, gy, u * (70 + (i % 2) * 10), "bamboo", P.S, r);
    if (v === "shoal") ell(c, x, gy + u * 2, u * 100, u * 6, P.T.water[0]);
    if (v === "grove") { rect(c, x - u * 16, gy - u * 20, u * 32, u * 4, "#a56a3b"); rect(c, x - u * 14, gy - u * 16, u * 3, u * 16, "#a56a3b"); rect(c, x + u * 11, gy - u * 16, u * 3, u * 16, "#a56a3b"); }
  },
  pineBridge(c, x, gy, u, P, v, r) {
    ell(c, x, gy + u * 2, u * 110, u * 8, P.T.water[0]);
    c.fillStyle = "#c9c2b5"; c.beginPath(); c.moveTo(x - u * 50, gy); c.quadraticCurveTo(x, gy - u * 34, x + u * 50, gy); c.lineTo(x + u * 40, gy); c.quadraticCurveTo(x, gy - u * 22, x - u * 40, gy); c.fill();
    for (let i = -3; i <= 3; i++) if (i) tree(c, x + i * u * 30, gy - u * 2, u * (46 + Math.abs(i) * 4), "pine", P.S, r);
  },
  lotusPond(c, x, gy, u, P, v, r) {
    ell(c, x, gy, u * 120, u * 14, P.T.water[0]);
    for (let i = 0; i < 18; i++) lotusFlower(c, x - u * 100 + r() * u * 200, gy - u * (2 + r() * 10), u * (3 + r() * 2.5));
    // 小亭子
    rect(c, x - u * 12, gy - u * 30, u * 3, u * 24, "#a8322a"); rect(c, x + u * 9, gy - u * 30, u * 3, u * 24, "#a8322a");
    poly(c, [x - u * 22, gy - u * 30, x + u * 22, gy - u * 30, x + u * 10, gy - u * 40, x - u * 10, gy - u * 40], "#2c3038");
    poly(c, [x - u * 10, gy - u * 40, x + u * 10, gy - u * 40, x, gy - u * 48], "#2c3038");
  },
  baoTemple(c, x, gy, u, P, v, r) {
    // 包公祠：红柱灰瓦的大殿 + 荷花池
    rect(c, x - u * 50, gy - u * 30, u * 100, u * 30, "#b23a2f");
    for (let i = 0; i < 7; i++) rect(c, x - u * 46 + i * u * 15, gy - u * 30, u * 4, u * 30, "#7d241c");
    poly(c, [x - u * 64, gy - u * 30, x + u * 64, gy - u * 30, x + u * 46, gy - u * 48, x - u * 46, gy - u * 48], "#3a3f48");
    poly(c, [x - u * 68, gy - u * 30, x - u * 56, gy - u * 34, x - u * 64, gy - u * 26], "#3a3f48");
    poly(c, [x + u * 68, gy - u * 30, x + u * 56, gy - u * 34, x + u * 64, gy - u * 26], "#3a3f48");
    rect(c, x - u * 46, gy - u * 50, u * 92, u * 3, "#f1c40f");
    // 黑脸包公小像（月牙）
    circ(c, x, gy - u * 62, u * 9, "#2b2b2b");
    c.fillStyle = "#f1c40f"; c.beginPath(); c.arc(x, gy - u * 66, u * 3, Math.PI * 0.1, Math.PI * 0.9, true); c.fill();
    ell(c, x, gy + u * 3, u * 110, u * 6, P.T.water[0]);
    for (let i = 0; i < 10; i++) lotusFlower(c, x - u * 100 + i * u * 22, gy + u * 1, u * 3);
  },
  cityGate(c, x, gy, u, P) {
    rect(c, x - u * 120, gy - u * 30, u * 240, u * 30, "#8f8476");
    for (let i = 0; i < 24; i++) rect(c, x - u * 120 + i * u * 10, gy - u * 34, u * 6, u * 4, "#8f8476");
    for (let j = 0; j < 4; j++) rect(c, x - u * 120, gy - u * 30 + j * u * 7.5, u * 240, Math.max(1, u * 0.4), "rgba(0,0,0,.12)");
    rr(c, x - u * 12, gy - u * 22, u * 24, u * 22, u * 12, "#3b3329");
    // 城楼
    rect(c, x - u * 34, gy - u * 48, u * 68, u * 18, "#a8322a");
    for (let i = 0; i < 6; i++) rect(c, x - u * 30 + i * u * 12, gy - u * 48, u * 3, u * 18, "#7d241c");
    poly(c, [x - u * 46, gy - u * 48, x + u * 46, gy - u * 48, x + u * 30, gy - u * 62, x - u * 30, gy - u * 62], "#2c3038");
    poly(c, [x - u * 30, gy - u * 62, x + u * 30, gy - u * 62, x + u * 20, gy - u * 72, x - u * 20, gy - u * 72], "#2c3038");
    // 护城河
    ell(c, x, gy + u * 4, u * 130, u * 5, P.T.water[0]);
  },
  paifang(c, x, gy, u, P) {
    // 三孝口：纪念牌坊 + 三兄弟
    [-36, -12, 12, 36].forEach((d) => rect(c, x + d * u - u * 3, gy - u * 56, u * 6, u * 56, "#b8ab97"));
    rect(c, x - u * 46, gy - u * 60, u * 92, u * 8, "#9a8c76");
    rect(c, x - u * 26, gy - u * 74, u * 52, u * 10, "#9a8c76");
    poly(c, [x - u * 52, gy - u * 60, x + u * 52, gy - u * 60, x + u * 44, gy - u * 66, x - u * 44, gy - u * 66], "#3a3f48");
    poly(c, [x - u * 32, gy - u * 74, x + u * 32, gy - u * 74, x + u * 24, gy - u * 82, x - u * 24, gy - u * 82], "#3a3f48");
    rect(c, x - u * 14, gy - u * 72, u * 28, u * 6, "#c0392b");
    [-18, 0, 18].forEach((d, i) => person(c, x + d * u, gy, u * (20 - i * 1.5), ["#5d7bb5", "#7aa35a", "#c78b4a"][i]));
  },
  tower(c, x, gy, u, P) {
    // 四牌楼：两层木楼，四面有门
    rect(c, x - u * 36, gy - u * 30, u * 72, u * 30, "#a8322a");
    [-24, 0, 24].forEach((d) => rr(c, x + d * u - u * 7, gy - u * 20, u * 14, u * 20, u * 7, "#3b3329"));
    poly(c, [x - u * 48, gy - u * 30, x + u * 48, gy - u * 30, x + u * 36, gy - u * 40, x - u * 36, gy - u * 40], "#2c3038");
    rect(c, x - u * 26, gy - u * 58, u * 52, u * 18, "#b23a2f");
    for (let i = 0; i < 4; i++) rect(c, x - u * 22 + i * u * 13, gy - u * 54, u * 6, u * 10, "#f6d27a");
    poly(c, [x - u * 38, gy - u * 58, x + u * 38, gy - u * 58, x + u * 22, gy - u * 72, x - u * 22, gy - u * 72], "#2c3038");
    [-40, 40].forEach((d) => lantern(c, x + d * u, gy - u * 34, u * 5));
  },
  daoxianglou(c, x, gy, u, P, v, r) {
    // 稻香楼：水边的楼阁 + 楼河 + 稻田
    ell(c, x, gy + u * 2, u * 120, u * 8, P.T.water[0]);
    rect(c, x - u * 24, gy - u * 34, u * 48, u * 30, "#c9a27e");
    for (let i = 0; i < 4; i++) rect(c, x - u * 20 + i * u * 12, gy - u * 30, u * 6, u * 10, "#fff3d6");
    poly(c, [x - u * 34, gy - u * 34, x + u * 34, gy - u * 34, x + u * 22, gy - u * 46, x - u * 22, gy - u * 46], "#3a3f48");
    rect(c, x - u * 16, gy - u * 60, u * 32, u * 14, "#c9a27e");
    poly(c, [x - u * 26, gy - u * 60, x + u * 26, gy - u * 60, x + u * 14, gy - u * 70, x - u * 14, gy - u * 70], "#3a3f48");
    for (let i = 0; i < 20; i++) line(c, x + u * 50 + i * u * 4, gy, x + u * 51 + i * u * 4, gy - u * 10, Math.max(1, u * 0.8), "#e8c547");
    for (let i = 0; i < 20; i++) line(c, x - u * 50 - i * u * 4, gy, x - u * 51 - i * u * 4, gy - u * 10, Math.max(1, u * 0.8), "#e8c547");
  },
  temple(c, x, gy, u, P, v, r) {
    const big = v === "kaifu" || v === "yaogong";
    const w = big ? u * 90 : v === "nunnery" ? u * 50 : u * 40, h = big ? u * 30 : u * 22;
    rect(c, x - w / 2, gy - h, w, h, v === "nunnery" ? "#e7dcc9" : "#c9473a");
    rr(c, x - u * 7, gy - h * 0.7, u * 14, h * 0.7, u * 3, "#3b3329");
    poly(c, [x - w / 2 - u * 12, gy - h, x + w / 2 + u * 12, gy - h, x + w / 2 - u * 4, gy - h - u * 16, x - w / 2 + u * 4, gy - h - u * 16], "#3a3f48");
    poly(c, [x - w / 2 - u * 12, gy - h, x - w / 2 - u * 4, gy - h - u * 4, x - w / 2 - u * 16, gy - h - u * 6], "#3a3f48");
    poly(c, [x + w / 2 + u * 12, gy - h, x + w / 2 + u * 4, gy - h - u * 4, x + w / 2 + u * 16, gy - h - u * 6], "#3a3f48");
    if (big) {
      // 宝塔
      const px = x + u * 80;
      for (let i = 0; i < 5; i++) {
        const ww = u * (20 - i * 3);
        rect(c, px - ww / 2, gy - u * (14 + i * 14), ww, u * 10, "#d8c3a5");
        poly(c, [px - ww / 2 - u * 5, gy - u * (14 + i * 14), px + ww / 2 + u * 5, gy - u * (14 + i * 14), px, gy - u * (19 + i * 14)], "#3a3f48");
      }
    }
    // 香炉和烟
    rect(c, x - u * 4, gy - u * 6, u * 8, u * 6, "#8a6d3b");
    c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = Math.max(1, u * 0.6); c.beginPath(); c.moveTo(x, gy - u * 6);
    c.bezierCurveTo(x - u * 4, gy - u * 14, x + u * 4, gy - u * 18, x, gy - u * 26); c.stroke();
    if (v === "fang") { [-60, 60].forEach((d) => tree(c, x + d * u, gy, u * 40, "pine", P.S, r)); }
  },
  ancestral(c, x, gy, u, P, v, r) {
    huiHouse(c, x, gy, u * 80, u * 40);
    rect(c, x - u * 12, gy - u * 46, u * 24, u * 6, "#2c3038");
    [-30, 30].forEach((d) => lantern(c, x + d * u, gy - u * 30, u * 4.5));
    [-70, 70].forEach((d) => tree(c, x + d * u, gy, u * 44, "ginkgo", P.S, r));
  },
  pavilion(c, x, gy, u, P, v, r) {
    [-14, 14].forEach((d) => rect(c, x + d * u - u * 2, gy - u * 30, u * 4, u * 30, "#a8322a"));
    poly(c, [x - u * 30, gy - u * 30, x + u * 30, gy - u * 30, x + u * 14, gy - u * 42, x - u * 14, gy - u * 42], "#2c3038");
    poly(c, [x - u * 14, gy - u * 42, x + u * 14, gy - u * 42, x, gy - u * 54], "#2c3038");
    rect(c, x - u * 16, gy - u * 10, u * 32, u * 2, "#a8322a");
    // 古道
    c.fillStyle = "#d8c7a4"; c.beginPath(); c.moveTo(x - u * 120, gy + u * 6); c.quadraticCurveTo(x, gy - u * 2, x + u * 120, gy + u * 6); c.lineTo(x + u * 120, gy + u * 10); c.lineTo(x - u * 120, gy + u * 10); c.fill();
    person(c, x - u * 50, gy + u * 3, u * 16, "#7a8fb5");
  },
  inn(c, x, gy, u, P, v, r) {
    huiHouse(c, x - u * 30, gy, u * 60, u * 34);
    ruralHouse(c, x + u * 40, gy, u * 44, u * 34);
    // 酒旗：红黄相间的长旗
    line(c, x + u * 10, gy, x + u * 10, gy - u * 60, Math.max(1, u * 0.8), "#6b4a33");
    poly(c, [x + u * 10, gy - u * 58, x + u * 26, gy - u * 58, x + u * 24, gy - u * 30, x + u * 18, gy - u * 34, x + u * 10, gy - u * 30], v.includes("里") ? "#2f80ed" : "#e53935");
    rect(c, x + u * 10, gy - u * 58, u * 16, u * 3, "#f1c40f");
    // 驿道
    c.fillStyle = "#d8c7a4"; c.fillRect(x - u * 130, gy - u * 1, u * 260, u * 5);
    if (v === "埠") boat(c, x - u * 90, gy - u * 2, u * 8);
    else horse(c, x - u * 85, gy, u * 9);
  },
  market(c, x, gy, u, P, v, r) {
    ["#e74c3c", "#2f80ed", "#27ae60", "#f2994a", "#9b51e0"].forEach((col, i) => stall(c, x - u * 80 + i * u * 40, gy, u * 14, col));
    for (let i = 0; i < 6; i++) person(c, x - u * 95 + i * u * 38, gy + u * 2, u * (14 + (i % 2) * 3), ["#e86a5d", "#5d7bb5", "#7aa35a"][i % 3]);
    for (let i = 0; i < 8; i++) lantern(c, x - u * 90 + i * u * 26, gy - u * 34, u * 3.5);
    c.strokeStyle = "#5a3b26"; c.lineWidth = Math.max(1, u * 0.4); c.beginPath(); c.moveTo(x - u * 100, gy - u * 38); c.quadraticCurveTo(x, gy - u * 30, x + u * 100, gy - u * 38); c.stroke();
  },
  village(c, x, gy, u, P, v, r) {
    if (v === "hui" || v === "xiuning") {
      [-70, -20, 30, 80].forEach((d, i) => huiHouse(c, x + d * u, gy - (i % 2) * u * 2, u * (44 + (i % 2) * 6), u * (28 + (i % 2) * 6)));
      ell(c, x, gy + u * 4, u * 110, u * 5, P.T.water[0]);
      return;
    }
    [-60, 0, 60].forEach((d, i) => ruralHouse(c, x + d * u, gy, u * (38 + i * 4), u * (30 + (i % 2) * 6), ["#ead2b0", "#f0dcc0", "#e6c9a6"][i]));
    tree(c, x - u * 95, gy, u * 46, v === "osmanthus" ? "osmanthus" : v === "orchard" ? "orchard" : "round", P.S, r);
    tree(c, x + u * 95, gy, u * 40, v === "orchard" ? "orchard" : "round", P.S, r);
    if (v === "leping" || v === "new") for (let i = 0; i < 20; i++) rect(c, x - u * 120 + i * u * 12, gy - u * 2, u * 8, u * 4, "#f7d23e");
  },
  ridge(c, x, gy, u, P, v, r) {
    // 岗：高起的土坡，坡上一层层梯田
    c.fillStyle = mix(P.S.grass[1], "#7a5a3a", 0.2); c.beginPath(); c.moveTo(x - u * 130, gy);
    c.quadraticCurveTo(x - u * 40, gy - u * 70, x + u * 10, gy - u * 62); c.quadraticCurveTo(x + u * 70, gy - u * 55, x + u * 130, gy); c.fill();
    for (let i = 1; i < 6; i++) {
      c.strokeStyle = i % 2 ? mix(P.S.grass[0], "#ffffff", 0.2) : P.S.leaf[0]; c.lineWidth = Math.max(1, u * 2.5);
      c.beginPath(); c.moveTo(x - u * (130 - i * 18), gy - u * i * 9); c.quadraticCurveTo(x, gy - u * (i * 11 + 6), x + u * (130 - i * 18), gy - u * i * 8); c.stroke();
    }
    ruralHouse(c, x + u * 10, gy - u * 60, u * 22, u * 18);
    tree(c, x - u * 30, gy - u * 60, u * 26, v === "wei" ? "pine" : "round", P.S, r);
    if (v === "south") for (let i = 0; i < 26; i++) rect(c, x - u * 120 + i * u * 9, gy - u * 4, u * 6, u * 3, "#f7d23e");
  },
  valley(c, x, gy, u, P, v, r) {
    // 冲：两座小山中间的平地，有小溪
    c.fillStyle = P.S.leaf[2];
    c.beginPath(); c.moveTo(x - u * 140, gy); c.quadraticCurveTo(x - u * 100, gy - u * 70, x - u * 30, gy); c.fill();
    c.beginPath(); c.moveTo(x + u * 20, gy); c.quadraticCurveTo(x + u * 90, gy - u * 66, x + u * 140, gy); c.fill();
    c.fillStyle = P.S.leaf[0];
    c.beginPath(); c.moveTo(x - u * 140, gy); c.quadraticCurveTo(x - u * 110, gy - u * 60, x - u * 80, gy - u * 30); c.lineTo(x - u * 90, gy); c.fill();
    c.fillStyle = lin(c, 0, gy - u * 4, 0, gy + u * 6, P.T.water);
    c.beginPath(); c.moveTo(x - u * 30, gy + u * 6); c.quadraticCurveTo(x, gy - u * 4, x + u * 20, gy + u * 6); c.fill();
    ruralHouse(c, x - u * 5, gy - u * 4, u * 24, u * 20);
    if (v === "cao") boat(c, x + u * 8, gy + u * 2, u * 5);
    if (v === "clear") for (let i = 0; i < 6; i++) ell(c, x - u * 20 + i * u * 6, gy + u * 2, u * 1.6, u * 0.6, "#fff");
  },
  polder(c, x, gy, u, P, v, r) {
    // 圩田：一块块方田，周围是堤坝和水渠
    for (let i = 0; i < 9; i++) {
      const fx = x - u * 135 + i * u * 30;
      rect(c, fx, gy - u * 14, u * 27, u * 14, i % 2 ? "#8fd16a" : "#b5e28a");
      rect(c, fx, gy - u * 14, u * 27, u * 2, "#a78559");
      for (let j = 0; j < 5; j++) line(c, fx + u * 3 + j * u * 5, gy - u * 2, fx + u * 3 + j * u * 5, gy - u * 10, Math.max(1, u * 0.6), "#4f9e45");
    }
    rect(c, x - u * 140, gy - u * 18, u * 280, u * 4, P.T.water[0]);
    waterwheel(c, x + u * 20, gy - u * 14, u * 12);
    egret(c, x - u * 40, gy - u * 2, u * 7);
  },
  pond(c, x, gy, u, P, v, r) {
    ell(c, x, gy - u * 2, u * 100, u * 12, P.T.water[0]);
    c.fillStyle = "rgba(255,255,255,.35)"; for (let i = 0; i < 6; i++) c.fillRect(x - u * 60 + i * u * 20, gy - u * 4, u * 8, Math.max(1, u * 0.5));
    if (v === "reeds" || v === "station") for (let i = 0; i < 30; i++) line(c, x - u * 110 + i * u * 7, gy, x - u * 108 + i * u * 7, gy - u * (12 + (i % 4) * 4), Math.max(1, u * 0.6), "#9a8a4a");
    if (v === "duck") { [-40, 40, 80].forEach((d) => tree(c, x + d * u, gy - u * 8, u * 34, "round", P.S, r)); for (let i = 0; i < 8; i++) duck(c, x - u * 70 + i * u * 16, gy - u * (1 + (i % 3)), u * 3, i % 2 ? "#fff" : "#f1e5c7"); }
    if (v === "big" || v === "dragon") for (let i = 0; i < 12; i++) lotusFlower(c, x - u * 80 + i * u * 14, gy - u * 2, u * 3);
    if (v === "west") { ruralHouse(c, x - u * 95, gy, u * 30, u * 26); }
    duck(c, x + u * 20, gy - u * 2, u * 3.5);
  },
  riverBend(c, x, gy, u, P, v, r) {
    c.fillStyle = lin(c, 0, gy - u * 14, 0, gy + u * 10, P.T.water);
    c.beginPath(); c.moveTo(x - u * 140, gy + u * 10); c.bezierCurveTo(x - u * 60, gy - u * 20, x + u * 40, gy + u * 2, x + u * 140, gy - u * 12);
    c.lineTo(x + u * 140, gy + u * 10); c.fill();
    for (let i = 0; i < 24; i++) line(c, x - u * 130 + i * u * 11, gy + u * 2, x - u * 128 + i * u * 11, gy - u * (8 + (i % 3) * 4), Math.max(1, u * 0.6), "#a79a5a");
    if (v === "raft") { for (let i = 0; i < 6; i++) rect(c, x - u * 30 + i * u * 4, gy - u * 6, u * 3, u * 3, "#a0714c"); person(c, x - u * 20, gy - u * 6, u * 12, "#5d7bb5"); }
    else boat(c, x - u * 10, gy - u * 6, u * 8, v === "zheng" ? "#c0392b" : "#b4753f");
    if (v === "li" || v === "shen") ruralHouse(c, x + u * 70, gy - u * 10, u * 28, u * 24);
    if (v === "sand") ell(c, x + u * 50, gy + u * 2, u * 30, u * 4, "#efd9a8");
  },
  river(c, x, gy, u, P, v, r) {
    const yellow = v === "yellow";
    c.fillStyle = lin(c, 0, gy - u * 22, 0, gy + u * 10, yellow ? ["#e6c27a", "#b98c45"] : P.T.water);
    c.fillRect(x - u * 160, gy - u * 20, u * 320, u * 30);
    c.fillStyle = "rgba(255,255,255,.35)"; for (let i = 0; i < 12; i++) c.fillRect(x - u * 150 + i * u * 26, gy - u * (14 - (i % 3) * 4), u * 12, Math.max(1, u * 0.6));
    if (v === "yangtze") { ship(c, x + u * 30, gy - u * 10, u * 10); ship(c, x - u * 80, gy - u * 14, u * 6); }
    else if (v === "fei") { c.fillStyle = "#d9d2c3"; c.beginPath(); c.moveTo(x - u * 60, gy - u * 4); c.quadraticCurveTo(x, gy - u * 40, x + u * 60, gy - u * 4); c.lineTo(x + u * 52, gy - u * 4); c.quadraticCurveTo(x, gy - u * 30, x - u * 52, gy - u * 4); c.fill(); boat(c, x - u * 90, gy - u * 8, u * 7); }
    else if (v === "qiupu") { sail(c, x - u * 20, gy - u * 8, u * 10); [-90, 90].forEach((d) => tree(c, x + d * u, gy - u * 10, u * 34, "maples", P.S, r)); }
    else if (v === "huainan") { rect(c, x + u * 60, gy - u * 30, u * 34, u * 14, "#fffdf5"); rect(c, x + u * 60, gy - u * 30, u * 34, u * 3, "#f2ead6"); boat(c, x - u * 40, gy - u * 8, u * 8); }
    else { boat(c, x - u * 30, gy - u * 8, u * 9); sail(c, x + u * 50, gy - u * 10, u * 8); }
  },
  stoneBridge(c, x, gy, u, P, v, r) {
    ell(c, x, gy + u * 2, u * 130, u * 8, P.T.water[0]);
    const span = v === "tongji" ? 3 : v === "horse" ? 1 : 2;
    const w = u * (span === 3 ? 150 : span === 2 ? 110 : 70);
    rect(c, x - w / 2, gy - u * 24, w, u * 6, "#bcb3a4");
    for (let i = 0; i < span; i++) {
      const cx = x - w / 2 + (i + 0.5) * (w / span);
      c.fillStyle = "#c9c2b5"; c.beginPath(); c.moveTo(cx - w / span / 2, gy - u * 18); c.lineTo(cx + w / span / 2, gy - u * 18); c.lineTo(cx + w / span / 2, gy);
      c.arc(cx, gy, w / span * 0.36, 0, Math.PI, true); c.lineTo(cx - w / span / 2, gy); c.fill();
    }
    for (let i = 0; i < 10; i++) rect(c, x - w / 2 + i * w / 9 - u, gy - u * 30, u * 2, u * 6, "#a89f8f");
    if (v === "horse") horse(c, x + u * 5, gy - u * 24, u * 8);
    if (v === "spring") for (let i = 0; i < 4; i++) { ell(c, x - u * 80 + i * u * 50, gy + u * 6, u * 6, u * 2, "#bfe9ff"); }
    if (v === "dou" || v === "tang") { tree(c, x - w / 2 - u * 20, gy, u * 44, "willows", P.S, r); tree(c, x + w / 2 + u * 20, gy, u * 44, "willows", P.S, r); }
    if (v === "tongji") boat(c, x - u * 30, gy - u * 2, u * 6);
  },
  well(c, x, gy, u, P, v, r) {
    // 老井 + 辘轳 + 打水的人
    rect(c, x - u * 12, gy - u * 12, u * 24, u * 12, "#9b9185"); rect(c, x - u * 14, gy - u * 14, u * 28, u * 3, "#7f766a");
    rect(c, x - u * 16, gy - u * 34, u * 3, u * 22, "#6b4a33"); rect(c, x + u * 13, gy - u * 34, u * 3, u * 22, "#6b4a33");
    rect(c, x - u * 16, gy - u * 34, u * 32, u * 4, "#6b4a33");
    line(c, x, gy - u * 30, x, gy - u * 16, Math.max(1, u * 0.5), "#c9a36b"); rect(c, x - u * 3, gy - u * 18, u * 6, u * 5, "#a0714c");
    poly(c, [x - u * 24, gy - u * 34, x + u * 24, gy - u * 34, x, gy - u * 44], "#3a3f48");
    person(c, x + u * 26, gy, u * 18, "#c78b4a");
    huiHouse(c, x - u * 70, gy, u * 50, u * 30);
    if (v === "bridge") { c.fillStyle = "#c9c2b5"; c.beginPath(); c.moveTo(x + u * 50, gy); c.quadraticCurveTo(x + u * 85, gy - u * 26, x + u * 120, gy); c.fill(); }
    if (v === "east" || v === "north") ruralHouse(c, x + u * 80, gy, u * 34, u * 28);
  },
  dam(c, x, gy, u, P, v, r) {
    c.fillStyle = lin(c, 0, gy - u * 24, 0, gy, P.T.water); c.fillRect(x - u * 140, gy - u * 22, u * 140, u * 22);
    poly(c, [x - u * 8, gy, x + u * 8, gy, x + u * 4, gy - u * 26, x - u * 4, gy - u * 26], "#b9b1a3");
    rect(c, x - u * 140, gy - u * 26, u * 280, u * 4, "#c8bfae");
    c.fillStyle = lin(c, 0, gy - u * 10, 0, gy, P.T.water); c.fillRect(x + u * 8, gy - u * 8, u * 130, u * 8);
    c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = Math.max(1, u * 0.8);
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x + u * 4, gy - u * (22 - i * 3)); c.quadraticCurveTo(x + u * 14, gy - u * (18 - i * 3), x + u * 16, gy - u * 4); c.stroke(); }
    [-100, -60, 60, 100].forEach((d) => tree(c, x + d * u, gy - u * 26, u * 30, "willows", P.S, r));
    if (v === "baishui") for (let i = 0; i < 5; i++) egret(c, x - u * 110 + i * u * 20, gy - u * 4, u * 4);
  },
  mound(c, x, gy, u, P, v, r) {
    // 五里墩：路边的土墩和里程石碑
    c.fillStyle = "#b5946a"; c.beginPath(); c.moveTo(x - u * 40, gy); c.quadraticCurveTo(x, gy - u * 44, x + u * 40, gy); c.fill();
    c.fillStyle = "rgba(255,255,255,.15)"; c.beginPath(); c.moveTo(x - u * 40, gy); c.quadraticCurveTo(x - u * 10, gy - u * 40, x, gy - u * 22); c.lineTo(x - u * 10, gy); c.fill();
    rect(c, x + u * 46, gy - u * 30, u * 12, u * 30, "#a8a39a"); rect(c, x + u * 44, gy - u * 32, u * 16, u * 4, "#8f8a80");
    c.fillStyle = "#d8c7a4"; c.fillRect(x - u * 140, gy - u * 1, u * 280, u * 5);
    horse(c, x - u * 80, gy, u * 9); cart(c, x - u * 58, gy, u * 7);
    tree(c, x + u * 90, gy, u * 44, "round", P.S, r);
  },
  memorial(c, x, gy, u, P, v, r) {
    rect(c, x - u * 40, gy - u * 8, u * 80, u * 8, "#c9c2b5");
    poly(c, [x - u * 8, gy - u * 8, x + u * 8, gy - u * 8, x + u * 5, gy - u * 78, x, gy - u * 86, x - u * 5, gy - u * 78], "#e9e4da");
    poly(c, [x - u * 8, gy - u * 8, x, gy - u * 8, x, gy - u * 86, x - u * 5, gy - u * 78], "rgba(0,0,0,.08)");
    circ(c, x, gy - u * 66, u * 4, "#e53935");
    for (let i = -3; i <= 3; i++) if (i) tree(c, x + i * u * 24, gy - u * 2, u * (32 + Math.abs(i) * 3), "pine", P.S, r);
    flag(c, x - u * 100, gy, u * 44, "#e53935");
  },
  dragon(c, x, gy, u, P, v, r) {
    // 龙：舞龙灯（撮镇）或者云里的青龙
    const lanternDance = v === "lantern";
    const col = v === "qing" ? "#2fae7a" : v === "fu" ? "#3f8fd6" : "#e8332a";
    const baseY = lanternDance ? gy - u * 30 : gy - u * 58;
    const seg = [];
    for (let i = 0; i < 12; i++) seg.push([x - u * 90 + i * u * 15, baseY + Math.sin(i * 0.9) * u * 12]);
    for (let i = seg.length - 1; i >= 0; i--) {
      const [sx, sy] = seg[i];
      circ(c, sx, sy, u * (7 - i * 0.2), col); circ(c, sx, sy - u * 3, u * 3, "#f7d23e");
      if (lanternDance && i % 2 === 0) { line(c, sx, sy + u * 6, sx, gy - u * 10, Math.max(1, u * 0.7), "#6b4a33"); person(c, sx, gy, u * 14, "#c0392b"); }
    }
    const [hx, hy] = seg[seg.length - 1];
    ell(c, hx + u * 10, hy - u * 2, u * 12, u * 8, col);
    circ(c, hx + u * 14, hy - u * 6, u * 2.2, "#fff"); circ(c, hx + u * 14.5, hy - u * 6, u * 1.1, "#222");
    line(c, hx + u * 10, hy - u * 8, hx + u * 4, hy - u * 18, Math.max(1, u * 1), "#f7d23e");
    line(c, hx + u * 22, hy, hx + u * 34, hy + u * 6, Math.max(1, u * 0.5), "#f7d23e");
    circ(c, hx + u * 36, hy - u * 8, u * 5, "#ffd166");
    if (!lanternDance) { cumulus(c, x - u * 40, baseY + u * 30, u * 12, P.T.cloud, r); cumulus(c, x + u * 50, baseY + u * 26, u * 10, P.T.cloud, r); }
    if (v === "lantern") for (let i = 0; i < 8; i++) lantern(c, x - u * 110 + i * u * 32, gy - u * 74, u * 4);
  },
  fireRidge(c, x, gy, u, P, v, r) {
    // 烧脉岗：长长的岗脉被晚霞照得像火一样
    for (let k = 0; k < 3; k++) {
      c.fillStyle = ["#d8572a", "#f08a3c", "#f7b955"][k];
      c.beginPath(); c.moveTo(x - u * 150, gy);
      for (let i = 0; i <= 30; i++) { const t = i / 30; c.lineTo(x - u * 150 + t * u * 300, gy - u * (50 - k * 14) * (0.6 + 0.4 * Math.sin(t * 6 + k)) * Math.sin(t * Math.PI)); }
      c.lineTo(x + u * 150, gy); c.fill();
    }
    ruralHouse(c, x + u * 40, gy, u * 26, u * 22);
  },
  fort(c, x, gy, u, P, v, r) {
    // 寨子：木栅栏围墙 + 瞭望台 + 铜锣
    for (let i = 0; i < 40; i++) poly(c, [x - u * 120 + i * u * 6, gy, x - u * 116 + i * u * 6, gy, x - u * 116 + i * u * 6, gy - u * 24, x - u * 118 + i * u * 6, gy - u * 28, x - u * 120 + i * u * 6, gy - u * 24], i % 2 ? "#9c6b43" : "#8a5a36");
    rect(c, x - u * 10, gy - u * 60, u * 3, u * 60, "#6b4a33"); rect(c, x + u * 7, gy - u * 60, u * 3, u * 60, "#6b4a33");
    rect(c, x - u * 14, gy - u * 62, u * 28, u * 6, "#7a5236");
    poly(c, [x - u * 18, gy - u * 62, x + u * 18, gy - u * 62, x, gy - u * 74], "#5a3b26");
    circ(c, x, gy - u * 44, u * 7, "#d4a23a"); circ(c, x, gy - u * 44, u * 3, "#b5862a");
    line(c, x, gy - u * 51, x, gy - u * 56, Math.max(1, u * 0.5), "#5a3b26");
    flag(c, x + u * 60, gy - u * 26, u * 30, "#e53935");
  },
  ferry(c, x, gy, u, P, v, r) {
    // 渡江战役纪念馆：像船头一样的纪念馆 + 渡江的木帆船
    c.fillStyle = lin(c, 0, gy - u * 16, 0, gy + u * 8, P.T.water); c.fillRect(x - u * 160, gy - u * 14, u * 320, u * 24);
    poly(c, [x - u * 20, gy - u * 16, x + u * 60, gy - u * 16, x + u * 90, gy - u * 70, x + u * 40, gy - u * 40], "#e6e2da");
    poly(c, [x + u * 60, gy - u * 16, x + u * 90, gy - u * 70, x + u * 72, gy - u * 16], "#cfc9bd");
    for (let i = 0; i < 5; i++) sail(c, x - u * 130 + i * u * 30, gy - u * (8 + (i % 2) * 3), u * (6 + (i % 2)));
    flag(c, x - u * 30, gy - u * 16, u * 36, "#e53935");
  },
  port(c, x, gy, u, P, v, r) {
    const cols = ["#e74c3c", "#2f80ed", "#27ae60", "#f2994a", "#9b51e0", "#f2c94c"];
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) if ((i + j) % 5 !== 4) container(c, x - u * 80 + i * u * 26, gy - j * u * 11, u * 24, u * 10, cols[(i * 3 + j) % 6]);
    // 龙门吊
    const kx = x + u * 90;
    rect(c, kx - u * 26, gy - u * 64, u * 4, u * 64, "#f2c94c"); rect(c, kx + u * 22, gy - u * 64, u * 4, u * 64, "#f2c94c");
    rect(c, kx - u * 40, gy - u * 68, u * 80, u * 5, "#f2c94c");
    line(c, kx, gy - u * 64, kx, gy - u * 40, Math.max(1, u * 0.5), "#333"); container(c, kx, gy - u * 30, u * 22, u * 9, "#2f80ed");
  },
  busStation(c, x, gy, u, P, v, r) {
    rect(c, x - u * 70, gy - u * 30, u * 140, u * 30, "#e9eef4");
    rect(c, x - u * 76, gy - u * 34, u * 152, u * 5, "#2f80ed");
    for (let i = 0; i < 8; i++) rect(c, x - u * 64 + i * u * 16, gy - u * 24, u * 10, u * 12, "rgba(150,200,235,.75)");
    // 大巴
    [-50, 20].forEach((d, i) => {
      rr(c, x + d * u, gy - u * 16, u * 44, u * 16, u * 3, i ? "#f2994a" : "#27ae60");
      for (let k = 0; k < 6; k++) rect(c, x + d * u + u * 3 + k * u * 6.5, gy - u * 13, u * 5, u * 5, "#cfe8f7");
      circ(c, x + d * u + u * 9, gy, u * 3, "#222"); circ(c, x + d * u + u * 35, gy, u * 3, "#222");
    });
  },
  hitech(c, x, gy, u, P, v, r) {
    if (v === "steel") {
      rect(c, x - u * 70, gy - u * 34, u * 140, u * 34, "#9aa3ad");
      [-40, -10, 20].forEach((d) => { rect(c, x + d * u, gy - u * 74, u * 9, u * 40, "#b4372c"); rect(c, x + d * u, gy - u * 74, u * 9, u * 5, "#fff"); });
      for (let i = 0; i < 3; i++) cumulus(c, x - u * 30 + i * u * 30, gy - u * 82, u * 6, ["#f4f4f4", "#e0e0e0", "#c8c8c8"], r);
      return;
    }
    building(c, x - u * 40, gy, u * 50, u * 56, "#cfe0f1", P, r, 1);
    building(c, x + u * 20, gy, u * 44, u * 40, "#e3ecf6", P, r, 1);
    rect(c, x + u * 50, gy - u * 22, u * 60, u * 22, "#dfe5ec");
    for (let i = 0; i < 3; i++) poly(c, [x + u * 50 + i * u * 20, gy - u * 22, x + u * 70 + i * u * 20, gy - u * 22, x + u * 70 + i * u * 20, gy - u * 32], "#9fb3c8");
    truck(c, x - u * 95, gy, u * 8);
  },
  farm(c, x, gy, u, P, v, r) {
    // 茶园：一垄垄圆圆的茶树
    for (let row = 0; row < 4; row++) for (let i = 0; i < 12; i++) ell(c, x - u * 130 + i * u * 23 + (row % 2) * u * 11, gy - u * (6 + row * 12), u * 11, u * 6, row % 2 ? P.S.leaf[0] : P.S.leaf[2]);
    building(c, x + u * 90, gy - u * 48, u * 34, u * 20, "#efe3d2", P, r, 1);
    for (let i = 0; i < 3; i++) person(c, x - u * 60 + i * u * 40, gy - u * 12 * (i + 1) + u * 4, u * 12, ["#7aa35a", "#c78b4a", "#e86a5d"][i]);
  },
  residential(c, x, gy, u, P, v, r) {
    const cols = { garden: "#f3e3d3", lake: "#e7eef5", purple: "#e8def3", xianghe: "#f6ead9", wenhui: "#efe7dc", lakeWest: "#e3edf4", yicheng: "#f0e4e9" };
    const col = cols[v] || "#efe6db";
    [-70, -25, 20, 65].forEach((d, i) => building(c, x + d * u, gy, u * 34, u * (48 + ((i * 7) % 3) * 10), mix(col, "#ffffff", (i % 2) * 0.2), P, r, 1));
    for (let i = 0; i < 5; i++) tree(c, x - u * 95 + i * u * 45, gy, u * 24, v === "purple" ? "magnolia" : "round", P.S, r);
    if (v === "lake" || v === "lakeWest") ell(c, x, gy + u * 4, u * 120, u * 5, P.T.water[0]);
  },
  oldStreet(c, x, gy, u, P, v, r) {
    // 老街：两排店铺 + 灯笼 + 石板路
    c.fillStyle = "#c9c0b0"; c.fillRect(x - u * 140, gy - u * 3, u * 280, u * 8);
    for (let i = 0; i < 6; i++) {
      const hx = x - u * 120 + i * u * 48;
      i % 2 ? huiHouse(c, hx, gy - u * 3, u * 40, u * 30) : ruralHouse(c, hx, gy - u * 3, u * 40, u * 36, "#e0c9a6");
    }
    for (let i = 0; i < 10; i++) lantern(c, x - u * 125 + i * u * 28, gy - u * 46, u * 3.5);
    if (v === "road" || v === "nanqi") { car(c, x - u * 30, gy + u * 2, u * 8, "#2f80ed"); car(c, x + u * 50, gy + u * 2, u * 8, "#e74c3c"); }
    if (v === "xiang") cart(c, x + u * 20, gy + u * 2, u * 8);
  },
  park(c, x, gy, u, P, v, r) {
    ell(c, x, gy - u * 2, u * 70, u * 8, P.T.water[0]);
    for (let i = -3; i <= 3; i++) tree(c, x + i * u * 36, gy - u * (i % 2 ? 0 : 6), u * (36 + (i % 2) * 8), v === "jindou" ? "ginkgo" : "round", P.S, r);
    if (v === "garden") for (let i = 0; i < 30; i++) circ(c, x - u * 120 + i * u * 8, gy - u * (2 + (i % 3) * 2), u * 2, ["#ff6b81", "#ffd166", "#b388eb", "#ff9f43"][i % 4]);
    if (v === "jindou") { for (let i = 0; i < 7; i++) circ(c, x - u * 60 + i * u * 20, gy - u * (72 + (i % 2) * 6), u * 2.2, "#ffd166"); }
    if (v === "yunchuan") kite(c, x + u * 40, gy - u * 66, u * 6, "#ff6b81");
    if (v === "xinhai") { rect(c, x + u * 70, gy - u * 30, u * 4, u * 30, "#e74c3c"); rect(c, x + u * 62, gy - u * 30, u * 20, u * 3, "#e74c3c"); line(c, x + u * 66, gy - u * 27, x + u * 66, gy - u * 12, Math.max(1, u * 0.4), "#555"); rect(c, x + u * 63, gy - u * 12, u * 6, u * 2, "#3498db"); }
  },
  skyline(c, x, gy, u, P, v, r) {
    const n = v === "pearl" ? 7 : 6;
    for (let i = 0; i < n; i++) {
      const h = u * (40 + ((i * 37 + (v.length * 13)) % 45)), w = u * (18 + (i % 3) * 5);
      building(c, x - u * 110 + i * u * 36, gy, w, h, ["#dfe8f1", "#e9eef4", "#d3e0ee", "#eef2f7"][i % 4], P, r, 1);
    }
    if (v === "pearl") { circ(c, x, gy - u * 70, u * 10, "#f7e1ff"); c.fillStyle = "rgba(255,240,255,.4)"; c.beginPath(); c.arc(x, gy - u * 70, u * 16, 0, TAU); c.fill(); }
    if (v === "cloud") for (let i = 0; i < 4; i++) cumulus(c, x - u * 90 + i * u * 60, gy - u * 30, u * 9, P.T.cloud, r);
    if (v === "avenue" || v === "xinhai" || v === "shengda") { car(c, x - u * 40, gy + u * 2, u * 7, "#f2994a"); car(c, x + u * 30, gy + u * 2, u * 7, "#2f80ed"); }
    if (v === "market") { rect(c, x - u * 50, gy - u * 20, u * 100, u * 20, "#f2f4f7"); rect(c, x - u * 54, gy - u * 24, u * 108, u * 5, "#2f80ed"); }
  },
  dream(c, x, gy, u, P, v, r) {
    // 梦城：月亮上坐着小朋友，云朵城堡
    circ(c, x + u * 20, gy - u * 62, u * 20, "#fff3c4");
    circ(c, x + u * 30, gy - u * 68, u * 18, P.T.sky[1]);
    person(c, x + u * 8, gy - u * 46, u * 12, "#ff8fab");
    cumulus(c, x - u * 60, gy - u * 14, u * 20, ["#e9e4ff", "#c9c1f2", "#9d93d6"], r);
    rect(c, x - u * 72, gy - u * 46, u * 24, u * 20, "#f7e7ff");
    poly(c, [x - u * 76, gy - u * 46, x - u * 44, gy - u * 46, x - u * 60, gy - u * 62], "#b388eb");
    for (let i = 0; i < 20; i++) { const sx = x - u * 120 + r() * u * 240, sy = gy - u * (20 + r() * 70); poly(c, [sx, sy - u * 2.5, sx + u * 0.8, sy - u * 0.8, sx + u * 2.5, sy, sx + u * 0.8, sy + u * 0.8, sx, sy + u * 2.5, sx - u * 0.8, sy + u * 0.8, sx - u * 2.5, sy, sx - u * 0.8, sy - u * 0.8], "#fff6c2"); }
  },
  huiGarden(c, x, gy, u, P, v, r) {
    // 徽园：白墙黑瓦 + 圆洞门 + 水池 + 小桥
    rect(c, x - u * 120, gy - u * 30, u * 240, u * 30, "#fbfaf5");
    rect(c, x - u * 122, gy - u * 34, u * 244, u * 5, "#2c3038");
    c.fillStyle = "#4b6b52"; c.beginPath(); c.arc(x, gy - u * 15, u * 13, 0, TAU); c.fill();
    tree(c, x, gy - u * 4, u * 24, "round", P.S, r);
    [-70, 70].forEach((d) => huiHouse(c, x + d * u, gy - u * 2, u * 40, u * 40));
    ell(c, x, gy + u * 4, u * 90, u * 5, P.T.water[0]);
  },
  papercut(c, x, gy, u, P) {
    // 非遗馆：红色剪纸窗花 + 黄梅戏的扇子 + 花鼓
    rect(c, x - u * 60, gy - u * 36, u * 120, u * 36, "#f4eadb");
    rect(c, x - u * 64, gy - u * 40, u * 128, u * 5, "#b23a2f");
    for (let k = 0; k < 3; k++) {
      const cx = x - u * 90 + k * u * 90, cy = gy - u * 62;
      c.fillStyle = "#e0301e"; c.beginPath();
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, rad = i % 2 ? u * 9 : u * 16; c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); }
      c.closePath(); c.fill(); circ(c, cx, cy, u * 5, "#f4eadb"); circ(c, cx, cy, u * 2.5, "#e0301e");
    }
    // 扇子
    c.fillStyle = "#ffd166"; c.beginPath(); c.moveTo(x, gy - u * 12); c.arc(x, gy - u * 12, u * 16, Math.PI * 1.15, Math.PI * 1.85); c.closePath(); c.fill();
    // 花鼓
    ell(c, x + u * 40, gy - u * 10, u * 8, u * 10, "#e0301e"); ell(c, x + u * 40, gy - u * 18, u * 8, u * 2.5, "#f4eadb");
  },
  fields(c, x, gy, u, P, v, r) {
    for (let i = 0; i < 14; i++) rect(c, x - u * 140 + i * u * 20, gy - u * 12, u * 18, u * 12, i % 2 ? "#e8c547" : "#d9b23a");
    for (let i = 0; i < 4; i++) haystack(c, x - u * 90 + i * u * 60, gy - u * 10, u * 8);
    tree(c, x + u * 110, gy, u * 40, "round", P.S, r);
  },
  sea(c, x, gy, u, P, v, r) {
    c.fillStyle = lin(c, 0, gy - u * 30, 0, gy + u * 10, ["#47b5e8", "#1f6fb2"]); c.fillRect(x - u * 160, gy - u * 30, u * 320, u * 40);
    for (let i = 0; i < 14; i++) { c.strokeStyle = "rgba(255,255,255,.7)"; c.lineWidth = Math.max(1, u * 0.7); c.beginPath(); c.arc(x - u * 150 + i * u * 23, gy - u * (8 + (i % 3) * 6), u * 4, Math.PI, 0); c.stroke(); }
    // 灯塔
    poly(c, [x + u * 60, gy - u * 30, x + u * 76, gy - u * 30, x + u * 72, gy - u * 80, x + u * 64, gy - u * 80], "#fff");
    for (let i = 0; i < 3; i++) rect(c, x + u * 61 + i * u * 1, gy - u * (40 + i * 14), u * 14 - i * u * 2, u * 6, "#e53935");
    rect(c, x + u * 62, gy - u * 88, u * 12, u * 8, "#ffd166");
    ship(c, x - u * 40, gy - u * 16, u * 9);
  },
  // ---------- 空中单轨线的车站 ----------
  // 每幅画里都有一列挂在轨道梁下面的单轨列车
  skyHills(c, x, gy, u, P, v, r) { // 九峰山
    for (let i = 0; i < 9; i++) { const px = x + (i - 4) * u * 27, h = u * (30 + ((i * 7) % 5) * 5); c.fillStyle = i % 2 ? P.S.leaf[2] : mix(P.S.leaf[2], P.T.far, 0.3); c.beginPath(); c.moveTo(px - u * 30, gy); c.quadraticCurveTo(px, gy - h * 1.9, px + u * 30, gy); c.fill(); }
    for (let i = 0; i < 9; i++) tree(c, x + (i - 4) * u * 26 + (r() - 0.5) * u * 10, gy + u * 2, u * (22 + r() * 8), "round", P.S, r);
    skyTrain(c, x, gy - u * 42, u, gy);
  },
  skyCity(c, x, gy, u, P, v, r) { // 光谷的高新大道
    [[-95, 24, 52], [-66, 20, 74], [-40, 26, 44], [44, 24, 62], [72, 20, 84], [98, 26, 50]].forEach(([d, w, h]) => building(c, x + d * u, gy, u * w, u * h, "#d9e8f4", P, r, 1));
    ell(c, x, gy - u * 2, u * 30, u * 22, "#f5fafc"); ell(c, x + u * 4, gy, u * 24, u * 15, "#5fb0d2"); rect(c, x - u * 34, gy, u * 68, u * 8, "#cfd5dd");
    skyTrain(c, x, gy - u * 36, u, gy);
  },
  skyWood(c, x, gy, u, P, v, r) { // 龙泉山
    poly(c, [x - u * 130, gy, x - u * 60, gy - u * 62, x - u * 10, gy - u * 30, x + u * 50, gy - u * 74, x + u * 130, gy], mix(P.S.leaf[2], P.T.far, 0.35));
    poly(c, [x + u * 50, gy - u * 74, x + u * 130, gy, x + u * 60, gy], "rgba(20,40,70,.14)");
    ell(c, x, gy + u * 2, u * 120, u * 8, P.T.water[0]);
    [-100, -70, -44, 48, 76, 104].forEach((d) => tree(c, x + d * u, gy, u * (30 + r() * 10), "maples", P.S, r));
    skyTrain(c, x, gy - u * 34, u, gy);
  },
  portTower(c, x, gy, u, P, v, r) { // 千叶港塔：菱形的镜面玻璃塔
    c.fillStyle = lin(c, 0, gy - u * 26, 0, gy + u * 10, ["#6cc3e6", "#246fa8"]); c.fillRect(x - u * 160, gy - u * 26, u * 320, u * 40);
    for (let i = 0; i < 14; i++) rect(c, x - u * 150 + i * u * 22, gy - u * (20 - (i % 4) * 5), u * 11, Math.max(1, u * 0.7), "rgba(255,255,255,.6)");
    const tx = x + u * 46;
    poly(c, [tx - u * 12, gy, tx - u * 12, gy - u * 88, tx, gy - u * 92, tx, gy], "#a8dcf2"); poly(c, [tx, gy, tx, gy - u * 92, tx + u * 12, gy - u * 88, tx + u * 12, gy], "#4a93bd");
    for (let i = 1; i < 11; i++) { line(c, tx - u * 12, gy - i * u * 8, tx, gy - i * u * 8.3, Math.max(1, u * 0.4), "rgba(255,255,255,.55)"); line(c, tx, gy - i * u * 8.3, tx + u * 12, gy - i * u * 8, Math.max(1, u * 0.4), "rgba(255,255,255,.3)"); }
    rect(c, tx - u * 22, gy - u * 7, u * 44, u * 9, "#eef3f7");
    ship(c, x - u * 88, gy - u * 12, u * 8); sail(c, x + u * 96, gy - u * 8, u * 8);
    skyTrain(c, x - u * 30, gy - u * 42, u, gy, 0.8);
  },
  skyLotus(c, x, gy, u, P, v, r) { // 千叶公园的大贺莲
    ell(c, x, gy + u * 2, u * 135, u * 15, P.T.water[0]);
    [-124, 124].forEach((d) => tree(c, x + d * u, gy - u * 6, u * 46, "willows", P.S, r));
    skyTrain(c, x, gy - u * 66, u, gy - u * 8);
    [[-84, 9], [-44, 13], [2, 17], [50, 12], [88, 9]].forEach(([d, k]) => { line(c, x + d * u, gy - u * k * 1.1, x + d * u, gy + u * 3, Math.max(1, u * 1.2), "#3f8a4c"); lotusFlower(c, x + d * u, gy - u * k * 1.1, u * k); });
    for (let i = 0; i < 10; i++) ell(c, x + (i - 4.5) * u * 24, gy + u * (1 + (i % 3) * 3), u * 10, u * 3, i % 2 ? "#3f9e5a" : "#58b56a");
  },
  redPanda(c, x, gy, u, P, v, r) { // 站起来的小熊猫
    [-110, -80, 82, 112].forEach((d) => tree(c, x + d * u, gy, u * 46, "bamboo", P.S, r));
    skyTrain(c, x, gy - u * 66, u, gy, 0.8);
    const fur = "#c8612c", dark = "#4a2a22", cream = "#fff3e0";
    c.strokeStyle = fur; c.lineCap = "round"; c.lineWidth = u * 9; c.beginPath(); c.moveTo(x + u * 8, gy - u * 6); c.quadraticCurveTo(x + u * 34, gy - u * 2, x + u * 34, gy - u * 24); c.stroke();
    for (let i = 0; i < 3; i++) rect(c, x + u * 29.5, gy - u * (12 + i * 6), u * 9, u * 2.6, "#8e3f1d");
    ell(c, x - u * 6, gy - u * 2, u * 6, u * 3.4, dark); ell(c, x + u * 6, gy - u * 2, u * 6, u * 3.4, dark);
    ell(c, x, gy - u * 18, u * 13, u * 18, fur); ell(c, x, gy - u * 17, u * 8.5, u * 14, dark);
    ell(c, x - u * 13, gy - u * 22, u * 3.6, u * 9, dark); ell(c, x + u * 13, gy - u * 22, u * 3.6, u * 9, dark);
    const hy = gy - u * 42;
    [-1, 1].forEach((d) => { circ(c, x + d * u * 12, hy - u * 10, u * 5.4, cream); circ(c, x + d * u * 11.4, hy - u * 9.4, u * 3.2, dark); });
    ell(c, x, hy, u * 17, u * 13.5, fur);
    [-1, 1].forEach((d) => { ell(c, x + d * u * 11, hy + u * 2.5, u * 5, u * 5.5, cream); ell(c, x + d * u * 6.5, hy - u * 6.4, u * 3, u * 2, cream); circ(c, x + d * u * 6.6, hy - u * 0.6, u * 2.3, "#1d1512"); circ(c, x + d * u * 6, hy - u * 1.3, u * 0.8, "#fff"); });
    ell(c, x, hy + u * 6, u * 6, u * 4.6, cream); ell(c, x, hy + u * 3.6, u * 2.2, u * 1.6, "#1d1512");
    c.strokeStyle = "#1d1512"; c.lineWidth = Math.max(1, u * 0.7); c.beginPath(); c.arc(x, hy + u * 5.6, u * 2.4, 0.3, Math.PI - 0.3); c.stroke();
  },
  skyTown(c, x, gy, u, P, v, r) { // 大船：小镇的屋顶上空
    [-104, -72, -40, -8, 26, 60, 94].forEach((d, i) => ruralHouse(c, x + d * u, gy + u * 2, u * 30, u * (26 + (i % 3) * 5), ["#fbf3e2", "#e9dcc8", "#dfe6ea"][i % 3]));
    [-56, 44].forEach((d) => tree(c, x + d * u, gy + u * 2, u * 30, "crabapple", P.S, r));
    skyTrain(c, x, gy - u * 46, u, gy);
  },
  fuji(c, x, gy, u, P, v, r) { // 片濑山：晴天看得见富士山
    fujiPeak(c, x + u * 10, gy - u * 8, u, 1);
    [-120, -96, 100, 124].forEach((d) => tree(c, x + d * u, gy, u * 40, "pine", P.S, r));
    for (let i = 0; i < 6; i++) ruralHouse(c, x + (i - 2.5) * u * 30, gy + u * 3, u * 22, u * 18, i % 2 ? "#f6ead6" : "#e4e9ec");
    skyTrain(c, x, gy - u * 28, u, gy);
  },
  enoshima(c, x, gy, u, P, v, r) { // 江之岛：海上的小岛、大桥和灯塔
    c.fillStyle = lin(c, 0, gy - u * 30, 0, gy + u * 10, ["#69c4e4", "#1f78b0"]); c.fillRect(x - u * 160, gy - u * 30, u * 320, u * 44);
    fujiPeak(c, x - u * 88, gy - u * 30, u, 0.5);
    for (let i = 0; i < 16; i++) rect(c, x - u * 155 + i * u * 20, gy - u * (24 - (i % 4) * 7), u * 10, Math.max(1, u * 0.7), "rgba(255,255,255,.65)");
    c.fillStyle = P.S.leaf[2]; c.beginPath(); c.moveTo(x, gy - u * 18); c.quadraticCurveTo(x + u * 20, gy - u * 66, x + u * 58, gy - u * 58); c.quadraticCurveTo(x + u * 104, gy - u * 58, x + u * 118, gy - u * 18); c.fill();
    for (let i = 0; i < 16; i++) { const q = (i + 0.5) / 16; ell(c, x + u * (6 + q * 106), gy - u * (22 + Math.sin(q * Math.PI) * 28 * (0.4 + r() * 0.6)), u * 9, u * 6, P.S.leaf[i % 3]); }
    rect(c, x - u * 2, gy - u * 19, u * 122, u * 3, "#d6bd98");
    poly(c, [x + u * 60, gy - u * 54, x + u * 68, gy - u * 54, x + u * 66, gy - u * 86, x + u * 62, gy - u * 86], "#f7fafc"); poly(c, [x + u * 55, gy - u * 88, x + u * 73, gy - u * 88, x + u * 69, gy - u * 82, x + u * 59, gy - u * 82], "#dfe8ee"); rect(c, x + u * 60, gy - u * 95, u * 8, u * 7, "#8fd0ea");
    rect(c, x - u * 110, gy - u * 16, u * 114, u * 2.6, "#f7f1e6"); for (let i = 0; i < 9; i++) rect(c, x - u * 106 + i * u * 13, gy - u * 14, u * 2, u * 9, "#cfc6bb");
    sail(c, x - u * 50, gy - u * 1, u * 8); sail(c, x + u * 90, gy - u * 2, u * 6);
  },
  hbahn(c, x, gy, u, P, v, r) { // 多特蒙德大学的 H-Bahn
    building(c, x - u * 74, gy, u * 52, u * 48, "#e9e2d6", P, r, 1); building(c, x + u * 72, gy, u * 58, u * 40, "#d8e2ea", P, r, 1); building(c, x + u * 8, gy, u * 34, u * 62, "#f2ede4", P, r, 1);
    [-112, -34, 36, 114].forEach((d) => tree(c, x + d * u, gy, u * 32, "ginkgo", P.S, r));
    person(c, x - u * 10, gy + u * 3, u * 15, "#e86a5d"); person(c, x + u * 4, gy + u * 3, u * 14, "#5d7bb5");
    skyTrain(c, x, gy - u * 34, u, gy, 0.85);
  },
  tuffi(c, x, gy, u, P, v, r) { // 老市场：小象图菲
    germanRow(c, x, gy - u * 14, u); riverStrip(c, x, gy, u);
    skyTrain(c, x + u * 20, gy - u * 58, u, gy - u * 10, 0.9);
    const g = "#9aa6b8", k = "#7b889c", ex = x - u * 30, ey = gy - u * 20;                       // 小象开心地坐在水里
    ell(c, ex, ey, u * 19, u * 15, g); ell(c, ex + u * 19, ey - u * 13, u * 12.5, u * 12, g);
    ell(c, ex + u * 11, ey - u * 13, u * 8, u * 10.5, k); ell(c, ex + u * 11.6, ey - u * 13, u * 5, u * 7.4, "#f0b9bd");
    c.strokeStyle = g; c.lineCap = "round"; c.lineWidth = u * 5; c.beginPath(); c.moveTo(ex + u * 29, ey - u * 9); c.quadraticCurveTo(ex + u * 42, ey - u * 4, ex + u * 40, ey - u * 24); c.stroke();
    circ(c, ex + u * 23, ey - u * 16, u * 1.9, "#1d2433"); circ(c, ex + u * 22.4, ey - u * 16.6, u * 0.6, "#fff");
    [[0, 0], [-4, 4], [5, 5], [-7, 10], [9, 10]].forEach(([a, b]) => circ(c, ex + u * (40 + a), ey - u * (30 + b), u * 1.5, "#d8f3ff"));
    c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = Math.max(1, u); [24, 32].forEach((q) => { c.beginPath(); c.ellipse(ex + u * 4, gy - u * 7, u * q, u * 3.6, 0, 0, TAU); c.stroke(); });
  },
  schwebebahn(c, x, gy, u, P, v, r) { // 中央车站：绿色钢架跨在河上
    germanRow(c, x, gy - u * 14, u); riverStrip(c, x, gy, u);
    [-96, -32, 32, 96].forEach((d) => { [-1, 1].forEach((q) => line(c, x + d * u, gy - u * 64, x + (d + q * 17) * u, gy - u * 4, Math.max(2, u * 2.4), "#3f7f6a")); line(c, x + (d - 9) * u, gy - u * 32, x + (d + 9) * u, gy - u * 32, Math.max(1, u * 1.4), "#5da088"); });
    skyTrain(c, x, gy - u * 60, u, null, 1, "#4a8d76");
  },
  penguins(c, x, gy, u, P, v, r) { // 动物园：企鹅
    rect(c, x - u * 130, gy - u * 6, u * 260, u * 20, "#dff1f8"); ell(c, x + u * 40, gy + u * 2, u * 70, u * 7, "#56b4d8");
    [[-92, 40, 26], [-60, 26, 20], [84, 44, 28]].forEach(([d, w, h]) => poly(c, [x + (d - w / 2) * u, gy, x + (d - w * 0.2) * u, gy - h * u, x + (d + w * 0.25) * u, gy - h * 0.8 * u, x + (d + w / 2) * u, gy], "#c2dfec"));
    [[-34, 34], [-8, 40], [16, 24], [38, 32]].forEach(([d, h]) => {
      const px = x + d * u, s = h * u;
      ell(c, px, gy - s * 0.45, s * 0.24, s * 0.45, "#22304a"); ell(c, px + s * 0.03, gy - s * 0.4, s * 0.17, s * 0.36, "#ffffff"); circ(c, px, gy - s * 0.86, s * 0.17, "#22304a");
      ell(c, px + s * 0.08, gy - s * 0.74, s * 0.1, s * 0.07, "#ffc23d"); poly(c, [px + s * 0.12, gy - s * 0.9, px + s * 0.34, gy - s * 0.84, px + s * 0.12, gy - s * 0.81], "#ff9d2e"); circ(c, px + s * 0.06, gy - s * 0.9, s * 0.03, "#fff");
      ell(c, px - s * 0.24, gy - s * 0.44, s * 0.06, s * 0.24, "#1a2438"); poly(c, [px - s * 0.12, gy, px + s * 0.22, gy, px + s * 0.16, gy - s * 0.05, px - s * 0.06, gy - s * 0.05], "#ff9d2e");
    });
    skyTrain(c, x, gy - u * 60, u, gy, 0.9);
  },
  skyAirport(c, x, gy, u, P, v, r) { // 杜塞尔多夫机场的 SkyTrain
    HERO.airport(c, x, gy, u, P, v, r);
    skyTrain(c, x + u * 78, gy - u * 32, u, gy, 0.75);
  },
};

// 壁画里的悬挂式单轨：一段轨道梁、两根柱子（gy = null 不画柱子）和两节挂着的车厢
function skyTrain(c, x, y, u, gy, k = 1, beam = "#e9eef4") {
  const q = u * k;
  if (gy !== null) [-62, 62].forEach((d) => { rect(c, x + d * q, y - q * 5, q * 5, gy - y + q * 7, "#b9c4d2"); rect(c, x + d * q, y - q * 5, q * 1.6, gy - y + q * 7, "#8593a6"); });
  rect(c, x - u * 140, y - q * 5, u * 280, q * 5, beam); rect(c, x - u * 140, y - q * 1.2, u * 280, q * 1.2, "rgba(20,34,60,.4)");
  [-23, 23].forEach((d, i) => {
    const cx = x + d * q; [-11, 11].forEach((a) => rect(c, cx + a * q - q, y, q * 2, q * 4, "#4a5a70"));
    rr(c, cx - q * 22, y + q * 3, q * 44, q * 16, q * 4, "#fdfeff"); rect(c, cx - q * 22, y + q * 13.4, q * 44, q * 2.6, "#3f51b5"); rect(c, cx - q * 22, y + q * 16, q * 44, q * 0.9, "#ffb300");
    for (let a = 0; a < 4; a++) rr(c, cx - q * 19 + a * q * 10, y + q * 6, q * 8, q * 5.6, q * 1.2, "#3a5f8c");
    if (i) circ(c, cx + q * 20.6, y + q * 12.4, q * 1.2, "#fff3b0");
  });
}
function fujiPeak(c, x, gy, u, k) {
  const q = u * k, side = (d) => { c.quadraticCurveTo(x + d * q * 34, gy - q * 24, x + d * q * 10, gy - q * 72); };
  c.fillStyle = "#7d9bca"; c.beginPath(); c.moveTo(x - q * 104, gy); side(-1); c.lineTo(x + q * 10, gy - q * 72); c.quadraticCurveTo(x + q * 34, gy - q * 24, x + q * 104, gy); c.closePath(); c.fill();
  poly(c, [x - q * 10, gy - q * 72, x + q * 10, gy - q * 72, x + q * 24.5, gy - q * 46, x + q * 16, gy - q * 40, x + q * 9, gy - q * 48, x + q, gy - q * 37, x - q * 7, gy - q * 48, x - q * 15, gy - q * 39, x - q * 24.5, gy - q * 46], "#fffdf8");
}
function riverStrip(c, x, gy, u) {
  c.fillStyle = lin(c, 0, gy - u * 14, 0, gy + u * 10, ["#8cc4c0", "#2f7f8c"]); c.fillRect(x - u * 160, gy - u * 14, u * 320, u * 26); rect(c, x - u * 160, gy - u * 16, u * 320, u * 3, "#c9b496");
  for (let i = 0; i < 14; i++) rect(c, x - u * 150 + i * u * 22, gy - u * (9 - (i % 3) * 4), u * 11, Math.max(1, u * 0.6), "rgba(255,255,255,.5)");
}
function germanRow(c, x, gy, u) {
  for (let i = 0; i < 11; i++) {
    const w = u * 26, hx = x + (i - 5) * u * 28, h = u * (26 + (i % 3) * 5);
    rect(c, hx - w / 2, gy - h, w, h, ["#fff2d8", "#f3cfc0", "#e2e9e6", "#fbe5a4"][i % 4]);
    poly(c, [hx - w * 0.56, gy - h, hx, gy - h - w * 0.72, hx + w * 0.56, gy - h], ["#b5452f", "#8f3a30", "#c9603c"][i % 3]);
    if (i % 2 === 0) [0, 0.32, 0.64, 0.94].forEach((q) => rect(c, hx - w / 2 + w * q, gy - h, u * 1.4, h, "#6a4632"));
    if (i % 2 === 0) rect(c, hx - w / 2, gy - h * 0.55, w, u * 1.4, "#6a4632");
    for (let a = 0; a < 3; a++) for (let b = 0; b < 2; b++) rect(c, hx - w * 0.38 + a * w * 0.3, gy - h * (0.9 - b * 0.46), w * 0.16, h * 0.22, "#5f87a0");
  }
}


// ---------- 配景（主画面两边重复出现的小东西） ----------
function extra(c, kind, x, gy, u, P, r) {
  const s = u;
  switch (kind) {
    case "trees": case "pines": case "willows": case "bamboo": case "maples": case "ginkgo": case "apricot":
    case "crabapple": case "peach": case "magnolia": case "osmanthus": case "orchard": case "snowtrees":
      tree(c, x, gy, s * (30 + r() * 14), { trees: "round", pines: "pine" }[kind] || kind, P.S, r); break;
    case "people": person(c, x, gy, s * 16, ["#e86a5d", "#5d7bb5", "#7aa35a", "#c78b4a"][Math.floor(r() * 4)]); break;
    case "kids": person(c, x, gy, s * 11, ["#ff8fab", "#4cc9f0", "#ffd166"][Math.floor(r() * 3)]); person(c, x + s * 9, gy, s * 10, "#06d6a0"); break;
    case "hikers": person(c, x, gy, s * 14, "#e86a5d"); rect(c, x - s * 4, gy - s * 10, s * 3, s * 6, "#2f80ed"); break;
    case "ducks": duck(c, x, gy - s * 2, s * 3, "#fff"); duck(c, x + s * 9, gy - s * 1, s * 2.5, "#f1e5c7"); break;
    case "swans": swan(c, x, gy - s * 2, s * 4.5); break;
    case "egrets": egret(c, x, gy, s * 7); break;
    case "geese": for (let i = 0; i < 5; i++) bird(c, x + Math.abs(i - 2) * s * 5, gy - s * (60 - Math.abs(i - 2) * 3) + (i - 2) * s * 4, s * 2.5, "#3b3b4f"); break;
    case "birds": case "gulls": bird(c, x, gy - s * 62, s * 3, kind === "gulls" ? "#fff" : "#3b3b4f"); bird(c, x + s * 10, gy - s * 68, s * 2.2, kind === "gulls" ? "#fff" : "#3b3b4f"); break;
    case "reeds": for (let i = 0; i < 6; i++) line(c, x + i * s * 3, gy, x + i * s * 3 + s, gy - s * (14 + (i % 3) * 5), Math.max(1, s * 0.6), "#a79a5a"); break;
    case "lotus": lotusFlower(c, x, gy - s * 3, s * 4); break;
    case "caltrop": for (let i = 0; i < 4; i++) ell(c, x + i * s * 6, gy - s * 2, s * 3, s * 1.2, "#3f9e5a"); break;
    case "boats": boat(c, x, gy - s * 4, s * 6); break;
    case "sails": sail(c, x, gy - s * 4, s * 7); break;
    case "ships": ship(c, x, gy - s * 8, s * 6); break;
    case "chickens": chicken(c, x, gy, s * 5); chicken(c, x + s * 8, gy, s * 4.5); break;
    case "cows": cow(c, x, gy, s * 8); break;
    case "horses": horse(c, x, gy, s * 8); break;
    case "carts": cart(c, x, gy, s * 7); break;
    case "haystacks": haystack(c, x, gy, s * 7); break;
    case "waterwheel": waterwheel(c, x, gy, s * 9); break;
    case "rapeseed": for (let i = 0; i < 8; i++) circ(c, x + i * s * 3, gy - s * (3 + (i % 3) * 2), s * 2.2, "#f7d23e"); break;
    case "tea": ell(c, x, gy - s * 5, s * 10, s * 5, P.S.leaf[2]); break;
    case "rice": for (let i = 0; i < 8; i++) line(c, x + i * s * 2.5, gy, x + i * s * 2.5 + s, gy - s * 10, Math.max(1, s * 0.6), "#e8c547"); break;
    case "flowers": for (let i = 0; i < 6; i++) circ(c, x + i * s * 4, gy - s * 3, s * 2, ["#ff6b81", "#ffd166", "#b388eb"][i % 3]); break;
    case "lanterns": lantern(c, x, gy - s * 50, s * 4); lantern(c, x + s * 14, gy - s * 48, s * 4); break;
    case "lights": for (let i = 0; i < 5; i++) circ(c, x + i * s * 5, gy - s * (40 + (i % 2) * 4), s * 1.6, ["#ffd166", "#ff6b81", "#4cc9f0"][i % 3]); break;
    case "flags": flag(c, x, gy, s * 34, ["#e53935", "#f1c40f", "#2f80ed"][Math.floor(r() * 3)]); break;
    case "balloons": balloon(c, x, gy - s * 46, s * 5, "#ff6b81"); balloon(c, x + s * 8, gy - s * 52, s * 5, "#ffd166"); break;
    case "kites": kite(c, x, gy - s * 60, s * 5, ["#ff6b81", "#4cc9f0"][Math.floor(r() * 2)]); break;
    case "planes": plane(c, x, gy - s * 58, s * 6); break;
    case "bikes": bike(c, x, gy, s * 12, "#2f80ed"); break;
    case "cars": car(c, x, gy, s * 8, ["#e74c3c", "#2f80ed", "#f2c94c"][Math.floor(r() * 3)]); break;
    case "trucks": truck(c, x, gy, s * 8, ["#2f80ed", "#27ae60"][Math.floor(r() * 2)]); break;
    case "containers": container(c, x, gy, s * 22, s * 9, ["#e74c3c", "#2f80ed", "#f2994a"][Math.floor(r() * 3)]); break;
    case "ambulance": rr(c, x - s * 12, gy - s * 11, s * 24, s * 11, s * 2, "#fff"); rect(c, x - s * 4, gy - s * 9, s * 8, s * 2, "#e53935"); circ(c, x - s * 7, gy - s, s * 2.2, "#222"); circ(c, x + s * 7, gy - s, s * 2.2, "#222"); break;
    case "books": bookStack(c, x, gy, s * 10); break;
    case "ding": dingVessel(c, x, gy, s * 18); break;
    case "notes": note(c, x, gy - s * 50, s * 6, "#b388eb"); note(c, x + s * 12, gy - s * 58, s * 5, "#ff8fab"); break;
    case "gears": gear(c, x, gy - s * 40, s * 7, "#f2994a"); break;
    case "atoms": atomIcon(c, x, gy - s * 48, s * 8, "#6ee7ff"); break;
    case "satellite": dish(c, x, gy, s * 20); break;
    case "robots": robot(c, x, gy, s * 14); break;
    case "fountain": fountain(c, x, gy, s * 8); break;
    case "stalls": stall(c, x, gy, s * 12, ["#e74c3c", "#2f80ed", "#27ae60"][Math.floor(r() * 3)]); break;
    case "stars": for (let i = 0; i < 4; i++) circ(c, x + r() * s * 30, gy - s * (50 + r() * 30), s * 1.2, "#fff6c2"); break;
    case "clouds": cumulus(c, x, gy - s * 50, s * 9, P.T.cloud, r); break;
    case "butterflies": for (let i = 0; i < 2; i++) { ell(c, x + i * s * 10 - s * 1.5, gy - s * (30 + i * 6), s * 1.8, s * 1.2, "#ffd166"); ell(c, x + i * s * 10 + s * 1.5, gy - s * (30 + i * 6), s * 1.8, s * 1.2, "#ff9f43"); } break;
    case "huihouses": huiHouse(c, x, gy, s * 36, s * 26); break;
    case "tofu": rect(c, x - s * 6, gy - s * 6, s * 12, s * 6, "#fffdf5"); rect(c, x - s * 6, gy - s * 6, s * 12, s * 1.2, "#f2ead6"); break;
    case "grass": for (let i = 0; i < 8; i++) line(c, x + i * s * 2, gy, x + i * s * 2 + s * 0.5, gy - s * 4, Math.max(1, s * 0.5), P.S.leaf[0]); break;
    default: tree(c, x, gy, s * 30, "round", P.S, r);
  }
}

// 主画面下面是什么地面
const WATERY = new Set(["lake", "swanLake", "river", "riverBend", "pond", "sea", "ferry", "lotusPond", "willowPond", "dam"]);
const PAVED = new Set(["railStation", "hsr", "expo", "amusement", "busStation", "port", "skyline", "govTower", "quantum", "sciLab", "hitech", "theater", "library", "museum", "hospital", "oldStreet", "market", "residential", "workshop", "skyCity", "skyTown", "skyAirport"]);

const SKY_OF = { da: "dusk", mo: "day", no: "day", go: "dusk", du: "dusk", ni: "nightSky" };

// ---------- 画整幅长图（缓存） ----------
const CACHE = new Map();
function renderPanorama(art, Wm, Hpx, sc, heroM, d) {
  const W = Math.ceil(Wm * sc), H = Math.ceil(Hpx);
  const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(Math.max(1, W * d), Math.max(1, H * d)) : Object.assign(document.createElement("canvas"), { width: Math.max(1, W * d), height: Math.max(1, H * d) });
  const c = cv.getContext("2d");
  c.scale(d, d);
  const T = TIMES[art.time] || TIMES.mo, S = SEASONS[art.season] || SEASONS.sp;
  const P = { T, S, night: art.time === "ni" };
  const seed = hashStr(art.name + art.kind + art.variant);
  const r = rng(seed);
  const u = H / 100, gy = H * 0.9, hx = heroM * sc;

  // 天空：封面原画里的手绘天空和云（按时间选白天/黄昏/夜晚），每一站取不同的一段
  const sky = SKY_OF[art.time] || "day", painted = coverReady(sky), city = art.far === "city";
  c.fillStyle = lin(c, 0, 0, 0, H, T.sky); c.fillRect(0, 0, W, H);
  if (painted) {
    const bottom = city ? H * 0.9 : H * 0.76, base = city ? 660 : ART_SKY;
    const scale = (bottom / base) * (1.25 + (seed % 7) * 0.12);
    coverStrip(c, sky, { w: W, bottom, scale, base, shift: ((seed >>> 5) % 1000) / 1000 * ART_W * scale });
    // 清晨偏粉、傍晚偏紫
    if (art.time === "da" || art.time === "du") {
      c.save(); c.globalCompositeOperation = art.time === "da" ? "soft-light" : "multiply";
      c.fillStyle = art.time === "da" ? "rgba(255,190,205,.85)" : "rgba(170,120,190,.55)"; c.fillRect(0, 0, W, H * 0.9); c.restore();
    }
  }
  // 太阳 / 月亮 / 星星（固定在主画面旁边，停车时正好看得见）
  const sunX = hx + (r() < 0.5 ? -1 : 1) * u * (60 + r() * 40), sunY = art.time === "da" || art.time === "go" || art.time === "du" ? H * 0.42 : H * 0.18;
  if (P.night) {
    for (let i = 0; i < W / 6; i++) circ(c, r() * W, r() * H * 0.6, r() < 0.1 ? u * 0.9 : u * 0.45, `rgba(255,255,240,${0.4 + r() * 0.6})`);
    circ(c, sunX, sunY, u * 9, T.sun); circ(c, sunX + u * 3.5, sunY - u * 2.5, u * 8, T.sky[0]);
  } else {
    const g = c.createRadialGradient(sunX, sunY, 0, sunX, sunY, u * 55);
    g.addColorStop(0, T.glow); g.addColorStop(1, T.glow.replace(/[^,]+\)$/, "0)"));
    c.globalAlpha = painted && sky === "day" ? 0.45 : 1;
    c.fillStyle = g; c.fillRect(sunX - u * 55, sunY - u * 55, u * 110, u * 110); c.globalAlpha = 1;
    if (!painted) circ(c, sunX, sunY, u * 8, T.sun);
    // 动漫里常见的光芒
    if (!painted) { c.save(); c.globalAlpha = 0.18; c.fillStyle = T.sun;
    for (let i = 0; i < 6; i++) { const a = i * 0.5 + 0.2; poly(c, [sunX, sunY, sunX + Math.cos(a) * u * 120, sunY + Math.sin(a) * u * 120, sunX + Math.cos(a + 0.06) * u * 120, sunY + Math.sin(a + 0.06) * u * 120], T.sun); }
    c.restore(); }
  }
  // 积云（原画还没下载完时的替代）
  if (!painted) for (let x = r() * u * 40; x < W; x += u * (70 + r() * 70)) {
    if (r() < 0.25) continue;
    cumulus(c, x, H * (0.2 + r() * 0.25), u * (8 + r() * 10), T.cloud, r);
  }
  // 远景
  if (!(painted && city)) farLayer(c, W, H, art.far, P, r); // 城市：原画里已经有天际线了

  // 物体层：单独画，再按时间统一上色
  const ov = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(Math.max(1, W * d), Math.max(1, H * d)) : Object.assign(document.createElement("canvas"), { width: Math.max(1, W * d), height: Math.max(1, H * d) });
  const o = ov.getContext("2d");
  o.scale(d, d);
  ground(o, W, H, WATERY.has(art.kind) ? "grass" : PAVED.has(art.kind) ? "paved" : "grass", P, r);
  // 两边的配景：离主画面远一点，不挡主画面
  let k = 0;
  for (let x = u * 10 + r() * u * 10; x < W; x += u * (38 + r() * 22), k++) {
    if (Math.abs(x - hx) < u * 150) continue;
    extra(o, art.extras[k % art.extras.length], x, gy, u, P, r);
  }
  (HERO[art.kind] || HERO.skyline)(o, hx, gy, u, P, art.variant || "", r);
  // 按时间上色（黄昏偏橙紫、夜晚偏蓝），只染物体，不染天空
  o.globalCompositeOperation = "source-atop";
  o.fillStyle = T.tint; o.fillRect(0, 0, W, H);
  // 太阳方向的边缘光
  const rim = o.createLinearGradient(sunX - u * 150, 0, sunX + u * 150, 0);
  rim.addColorStop(0, "rgba(255,255,255,0)"); rim.addColorStop(0.5, P.night ? "rgba(255,240,200,.05)" : "rgba(255,250,225,.12)"); rim.addColorStop(1, "rgba(255,255,255,0)");
  o.fillStyle = rim; o.fillRect(0, 0, W, H);
  // 笔触：一层很淡的明暗短笔，盖在所有平涂色块上，有手绘的感觉
  for (const [col, n] of [["rgba(255,244,214,.07)", 170], ["rgba(24,40,84,.032)", 170]]) {
    o.fillStyle = col;
    for (let i = 0; i < (W / H) * n; i++) {
      const a = -0.5 + r() * 0.35, k = u * (1.5 + r() * 5);
      o.beginPath(); o.ellipse(r() * W, r() * H, k, k * (0.12 + r() * 0.12), a, 0, TAU); o.fill();
    }
  }
  // 上亮下暗：平涂的色块有了体积，和手绘背景更搭
  o.fillStyle = lin(o, 0, H * 0.25, 0, H, ["rgba(255,236,200,.2)", "rgba(255,236,200,0)", "rgba(16,34,72,.26)"]); o.fillRect(0, 0, W, H);
  o.globalCompositeOperation = "source-over";
  c.drawImage(ov, 0, 0, W, H);
  // 夜晚：窗户、灯笼发光
  if (P.night) {
    c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.25;
    const lg = c.createRadialGradient(hx, gy - u * 30, 0, hx, gy - u * 30, u * 90);
    lg.addColorStop(0, "rgba(255,200,120,.8)"); lg.addColorStop(1, "rgba(255,200,120,0)");
    c.fillStyle = lg; c.fillRect(hx - u * 90, gy - u * 120, u * 180, u * 180);
    c.restore();
  }
  // 顶部压暗一点，像灯箱画
  c.fillStyle = lin(c, 0, 0, 0, H * 0.25, ["rgba(0,0,0,.18)", "rgba(0,0,0,0)"]); c.fillRect(0, 0, W, H * 0.25);
  return { cv, W, H };
}

// ---------- 每一帧：贴长图 + 现画会动的东西 ----------
// R 墙面区域；X(米)→屏幕横坐标；startM/endM 墙从哪到哪（米）；stopM 停车点；sc 每米像素；t 秒
export function drawStationArt(c, name, R, X, startM, endM, stopM, sc, t) {
  const art = stationArt(name);
  const Hpx = R.bot - R.top;
  const d = Math.min(2, (c.getTransform && Math.abs(c.getTransform().a)) || 1);
  const key = `${coverReady(SKY_OF[art.time] || "day")}|${name}|${Math.round(sc * 100)}|${Math.round(Hpx)}|${d}`;
  let pano = CACHE.get(key);
  if (!pano) {
    pano = renderPanorama(art, endM - startM, Hpx, sc, stopM - 12 - startM, d);
    CACHE.set(key, pano);
    if (CACHE.size > 4) CACHE.delete(CACHE.keys().next().value);
  }
  const x0 = X(startM);
  c.save();
  c.beginPath(); c.rect(R.a, R.top, R.b - R.a, Hpx); c.clip();
  c.drawImage(pano.cv, x0, R.top, pano.W, pano.H);
  // 会动的：季节飘落物、飞鸟
  const u = Hpx / 100;
  const n = 18;
  for (let i = 0; i < n; i++) {
    const ph = ((t * (0.06 + (i % 5) * 0.015) + i * 0.137) % 1);
    const px = R.a + (((i * 97.3) % 100) / 100) * (R.b - R.a) + Math.sin(t * 1.3 + i) * u * 6;
    const py = R.top + ph * Hpx;
    if (art.season === "wi") circ(c, px, py, Math.max(1, u * 0.8), "rgba(255,255,255,.85)");
    else if (art.season === "sp" && /blossom|apricot|peach|crabapple|magnolia/.test(art.kind + art.extras.join())) ell(c, px, py, u * 1.2, u * 0.7, "rgba(255,190,210,.85)");
    else if (art.season === "au" && i % 2) ell(c, px, py, u * 1.1, u * 0.6, i % 4 === 1 ? "rgba(240,150,50,.85)" : "rgba(250,200,70,.85)");
    else if (art.time === "ni" && i % 3 === 0) circ(c, px, R.top + Hpx * (0.4 + 0.5 * ((i * 0.31) % 1)) + Math.sin(t * 2 + i) * u * 3, Math.max(1, u * 0.6), "rgba(255,240,150,.7)");
  }
  if (!["ni", "du"].includes(art.time)) {
    for (let i = 0; i < 3; i++) {
      const bx = R.a + (((t * 18 * u + i * 260) % (R.b - R.a + 200)) - 100);
      bird(c, bx, R.top + Hpx * (0.18 + i * 0.06) + Math.sin(t * 3 + i) * u * 2, u * 2.2, "rgba(40,40,60,.7)");
    }
  }
  c.restore();
}
