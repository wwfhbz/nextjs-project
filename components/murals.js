// 车站壁画：按车站主题（lib/stationThemes.js）在站台对面的墙上画当地特色
// 坐标：R = { a, b, top, bot } 是墙面区域（像素），X(m) 把“米”换成屏幕横坐标，M(x) 反过来。
// 图案按“米”摆放，所以会跟着列车一起移动；带动画的元素（飞机、摩天轮、原子）用时间 t。

const TAU = Math.PI * 2;
const hash = (k) => {
  const x = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function sky(c, R, c0, c1) {
  const g = c.createLinearGradient(0, R.top, 0, R.bot);
  g.addColorStop(0, c0); g.addColorStop(1, c1);
  c.fillStyle = g;
  c.fillRect(R.a, R.top, R.b - R.a, R.bot - R.top);
}
// 起伏的山脊/波浪：按世界坐标算高度，随列车滚动
function ridge(c, R, M, base, amp, f1, f2, color) {
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(R.a, R.bot);
  for (let x = R.a; x <= R.b + 8; x += 8) {
    const m = M(x);
    c.lineTo(x, base - amp * (0.6 * Math.sin(m / f1) + 0.4 * Math.sin(m / f2 + 1.3)));
  }
  c.lineTo(R.b, R.bot);
  c.closePath();
  c.fill();
}
// 每隔 period 米放一个图案
function each(R, X, mark, len, period, offset, fn) {
  let k = 0;
  for (let m = mark - len + offset; m < mark; m += period, k++) {
    const x = X(m);
    if (x < R.a - 260 || x > R.b + 260) continue;
    fn(x, k, m);
  }
}

// ---------- 各种小图案 ----------
function huiHouse(c, x, ground, w, h, k) {
  // 白墙黑瓦 + 马头墙
  c.fillStyle = "#fbfbf8";
  c.fillRect(x - w / 2, ground - h, w, h);
  c.fillStyle = "#2b2f36";
  c.fillRect(x - w / 2 - 2, ground - h - h * 0.06, w + 4, h * 0.08);
  const step = w * 0.16, sh = h * 0.13;
  [-1, 1].forEach((d) => {
    for (let j = 0; j < 3; j++) {
      const sx = x + d * (w / 2 - step * j) - (d > 0 ? step : 0);
      const sy = ground - h - sh * (j + 1);
      c.fillStyle = "#fbfbf8";
      c.fillRect(sx, sy, step, sh * (j + 1));
      c.fillStyle = "#2b2f36";
      c.fillRect(sx - 2, sy - h * 0.05, step + 4, h * 0.06);
    }
  });
  c.fillStyle = "#3a3f47";
  for (let j = 0; j < 2; j++) c.fillRect(x - w * 0.3 + j * w * 0.45, ground - h * 0.62, w * 0.15, h * 0.18);
  c.beginPath();
  c.moveTo(x - w * 0.1, ground); c.lineTo(x - w * 0.1, ground - h * 0.3);
  c.arc(x, ground - h * 0.3, w * 0.1, Math.PI, 0); c.lineTo(x + w * 0.1, ground); c.fill();
  if (k % 2 === 0) { // 红灯笼
    c.fillStyle = "#dc2626";
    c.beginPath(); c.ellipse(x + w * 0.22, ground - h * 0.36, w * 0.045, h * 0.07, 0, 0, TAU); c.fill();
  }
}
function paifang(c, x, ground, w, h) {
  c.fillStyle = "#9ca3af";
  [-0.45, -0.15, 0.15, 0.45].forEach((f) => c.fillRect(x + w * f - w * 0.035, ground - h, w * 0.07, h));
  c.fillStyle = "#4b5563";
  c.fillRect(x - w * 0.55, ground - h * 1.02, w * 1.1, h * 0.1);
  c.fillRect(x - w * 0.32, ground - h * 1.22, w * 0.64, h * 0.12);
  c.fillStyle = "#b45309";
  c.fillRect(x - w * 0.12, ground - h * 0.9, w * 0.24, h * 0.13);
}
function bridge(c, x, ground, w, h) {
  c.strokeStyle = "#6b7280"; c.lineWidth = Math.max(2, h * 0.06);
  c.beginPath(); c.arc(x, ground + h * 0.2, w * 0.5, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  c.fillStyle = "#9ca3af";
  c.beginPath();
  c.moveTo(x - w * 0.6, ground); c.quadraticCurveTo(x, ground - h * 0.75, x + w * 0.6, ground);
  c.lineTo(x + w * 0.6, ground + 4); c.quadraticCurveTo(x, ground - h * 0.6, x - w * 0.6, ground + 4); c.fill();
}
function tree(c, x, ground, h, blossom, k) {
  c.fillStyle = "#7c4a2a";
  c.fillRect(x - h * 0.05, ground - h * 0.55, h * 0.1, h * 0.55);
  const cols = blossom ? ["#f9a8d4", "#fbcfe8", "#f472b6", "#fff1f2"] : ["#4ade80", "#22c55e", "#16a34a"];
  for (let j = 0; j < 7; j++) {
    c.fillStyle = cols[(j + k) % cols.length];
    c.beginPath();
    c.arc(x + (hash(k * 9 + j) - 0.5) * h * 0.55, ground - h * (0.62 + hash(k * 7 + j) * 0.32), h * (0.14 + hash(j + k) * 0.08), 0, TAU);
    c.fill();
  }
}
function pine(c, x, ground, h) {
  c.fillStyle = "#14532d";
  for (let j = 0; j < 3; j++) {
    c.beginPath();
    c.moveTo(x, ground - h * (1 - j * 0.22)); c.lineTo(x - h * (0.22 + j * 0.06), ground - h * (0.45 - j * 0.15));
    c.lineTo(x + h * (0.22 + j * 0.06), ground - h * (0.45 - j * 0.15)); c.closePath(); c.fill();
  }
  c.fillStyle = "#713f12"; c.fillRect(x - h * 0.04, ground - h * 0.2, h * 0.08, h * 0.2);
}
function pagoda(c, x, ground, h) {
  for (let j = 0; j < 5; j++) {
    const w = h * (0.42 - j * 0.06), y = ground - h * (j + 1) * 0.18;
    c.fillStyle = "#fde68a"; c.fillRect(x - w * 0.35, y, w * 0.7, h * 0.15);
    c.fillStyle = "#7f1d1d";
    c.beginPath(); c.moveTo(x - w * 0.6, y + 2); c.lineTo(x + w * 0.6, y + 2); c.lineTo(x + w * 0.4, y - h * 0.04); c.lineTo(x - w * 0.4, y - h * 0.04); c.fill();
  }
  c.fillStyle = "#7f1d1d"; c.fillRect(x - 1.5, ground - h * 1.05, 3, h * 0.12);
}
function boat(c, x, y, s, flag) {
  c.fillStyle = "#7c4a2a";
  c.beginPath(); c.moveTo(x - s, y); c.lineTo(x + s, y); c.lineTo(x + s * 0.7, y + s * 0.35); c.lineTo(x - s * 0.7, y + s * 0.35); c.fill();
  c.fillStyle = "#fff7ed";
  c.beginPath(); c.moveTo(x, y - s * 1.4); c.lineTo(x, y - 2); c.lineTo(x + s * 0.8, y - 2); c.fill();
  c.fillStyle = flag || "#fde68a";
  c.beginPath(); c.moveTo(x, y - s * 1.4); c.lineTo(x - s * 0.7, y - 2); c.lineTo(x, y - 2); c.fill();
  if (flag) { c.fillStyle = "#dc2626"; c.fillRect(x, y - s * 1.75, s * 0.45, s * 0.3); }
}
function swan(c, x, y, s, dir) {
  c.fillStyle = "#fff";
  c.beginPath(); c.ellipse(x, y, s, s * 0.45, 0, 0, TAU); c.fill();
  c.strokeStyle = "#fff"; c.lineWidth = s * 0.22; c.lineCap = "round";
  c.beginPath(); c.moveTo(x + dir * s * 0.6, y - s * 0.1);
  c.bezierCurveTo(x + dir * s * 1.3, y - s * 0.6, x + dir * s * 0.5, y - s * 1.2, x + dir * s * 0.95, y - s * 1.45); c.stroke();
  c.lineCap = "butt";
  c.fillStyle = "#f97316";
  c.beginPath(); c.moveTo(x + dir * s * 0.95, y - s * 1.52); c.lineTo(x + dir * s * 1.35, y - s * 1.4); c.lineTo(x + dir * s * 0.95, y - s * 1.36); c.fill();
}
function baoFace(c, x, y, r) {
  c.fillStyle = "#111827"; // 官帽
  c.fillRect(x - r * 0.95, y - r * 1.55, r * 1.9, r * 0.7);
  c.fillRect(x - r * 2.2, y - r * 1.32, r * 4.4, r * 0.16);
  c.fillStyle = "#1f2937";
  c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = "#fff"; c.lineWidth = Math.max(2, r * 0.12);
  c.beginPath(); c.arc(x, y - r * 0.62, r * 0.2, Math.PI * 0.15, Math.PI * 0.85, true); c.stroke(); // 月牙
  c.beginPath(); c.arc(x - r * 0.38, y - r * 0.1, r * 0.22, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.beginPath(); c.arc(x + r * 0.38, y - r * 0.1, r * 0.22, Math.PI * 1.1, Math.PI * 1.9); c.stroke();
  c.fillStyle = "#fff";
  c.beginPath(); c.arc(x - r * 0.36, y + r * 0.08, r * 0.08, 0, TAU); c.arc(x + r * 0.36, y + r * 0.08, r * 0.08, 0, TAU); c.fill();
  c.fillStyle = "#111827"; // 胡须
  c.beginPath(); c.moveTo(x - r * 0.5, y + r * 0.6); c.lineTo(x + r * 0.5, y + r * 0.6); c.lineTo(x, y + r * 1.5); c.fill();
}
function lotus(c, x, y, s, k) {
  c.fillStyle = "#16a34a";
  c.beginPath(); c.ellipse(x + s * 0.8, y + s * 0.4, s * 1.1, s * 0.35, 0, 0, TAU); c.fill();
  if (k % 2) return;
  c.fillStyle = "#f9a8d4";
  for (let j = -2; j <= 2; j++) {
    c.beginPath(); c.ellipse(x + j * s * 0.22, y - s * 0.3, s * 0.18, s * 0.5, j * 0.35, 0, TAU); c.fill();
  }
}
function atom(c, x, y, r, t) {
  c.strokeStyle = "rgba(103,232,249,.9)"; c.lineWidth = Math.max(1.5, r * 0.06);
  for (let j = 0; j < 3; j++) {
    c.beginPath(); c.ellipse(x, y, r, r * 0.36, j * Math.PI / 3, 0, TAU); c.stroke();
    const a = t * 1.6 + j * 2.1;
    const ex = Math.cos(a) * r, ey = Math.sin(a) * r * 0.36, rot = j * Math.PI / 3;
    c.fillStyle = "#fde047";
    c.beginPath(); c.arc(x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot), r * 0.1, 0, TAU); c.fill();
  }
  c.fillStyle = "#f472b6"; c.beginPath(); c.arc(x, y, r * 0.18, 0, TAU); c.fill();
}
function rocket(c, x, y, s) {
  c.fillStyle = "#f97316"; c.beginPath(); c.moveTo(x - s * 0.25, y + s * 0.9); c.lineTo(x, y + s * 1.5); c.lineTo(x + s * 0.25, y + s * 0.9); c.fill();
  c.fillStyle = "#e5e7eb"; rr(c, x - s * 0.3, y - s * 0.6, s * 0.6, s * 1.5, s * 0.3); c.fill();
  c.fillStyle = "#ef4444";
  c.beginPath(); c.moveTo(x - s * 0.3, y + s * 0.5); c.lineTo(x - s * 0.6, y + s * 0.95); c.lineTo(x - s * 0.3, y + s * 0.85); c.fill();
  c.beginPath(); c.moveTo(x + s * 0.3, y + s * 0.5); c.lineTo(x + s * 0.6, y + s * 0.95); c.lineTo(x + s * 0.3, y + s * 0.85); c.fill();
  c.fillStyle = "#38bdf8"; c.beginPath(); c.arc(x, y - s * 0.05, s * 0.14, 0, TAU); c.fill();
}
function plane(c, x, y, s) {
  c.fillStyle = "#fff";
  rr(c, x - s * 1.5, y - s * 0.18, s * 3, s * 0.36, s * 0.18); c.fill();
  c.fillStyle = "#e5e7eb";
  c.beginPath(); c.moveTo(x - s * 0.2, y); c.lineTo(x - s * 0.8, y + s * 0.9); c.lineTo(x - s * 0.4, y + s * 0.9); c.lineTo(x + s * 0.4, y); c.fill();
  c.beginPath(); c.moveTo(x - s * 1.2, y - s * 0.1); c.lineTo(x - s * 1.55, y - s * 0.7); c.lineTo(x - s * 1.3, y - s * 0.7); c.lineTo(x - s * 0.9, y - s * 0.1); c.fill();
  c.fillStyle = "#3b82f6"; c.fillRect(x - s * 1.2, y - s * 0.03, s * 2.4, s * 0.07);
}
function cloud(c, x, y, s) {
  c.fillStyle = "rgba(255,255,255,.9)";
  c.beginPath(); c.arc(x, y, s, 0, TAU); c.arc(x + s, y + s * 0.2, s * 0.8, 0, TAU); c.arc(x - s, y + s * 0.25, s * 0.7, 0, TAU); c.fill();
}

// ---------- 主函数 ----------
export function drawMural(c, theme, variant, R, X, M, mark, len, sc, t) {
  const h = R.bot - R.top, ground = R.bot;
  c.save();
  c.beginPath(); c.rect(R.a, R.top, R.b - R.a, h); c.clip();

  switch (theme) {
    case "bao": {
      sky(c, R, "#fbf3df", "#efe0bb");
      c.fillStyle = "#86c5a0"; c.fillRect(R.a, ground - h * 0.22, R.b - R.a, h * 0.22); // 包河
      each(R, X, mark, len, 30, 14, (x) => baoFace(c, x, R.top + h * 0.45, h * 0.16));
      each(R, X, mark, len, 6, 2, (x, k) => lotus(c, x, ground - h * 0.12, h * 0.09, k));
      break;
    }
    case "science": {
      sky(c, R, "#0b1638", "#1e3a8a");
      for (let k = 0; k < 40; k++) {
        c.fillStyle = `rgba(255,255,255,${0.3 + hash(k) * 0.6})`;
        const m = mark - len + hash(k + 3) * len;
        c.beginPath(); c.arc(X(m), R.top + hash(k + 9) * h, 1.2 + hash(k + 1) * 1.5, 0, TAU); c.fill();
      }
      each(R, X, mark, len, 16, 6, (x, k) => (k % 3 === 2 ? rocket(c, x, R.top + h * 0.4, h * 0.2) : atom(c, x, R.top + h * (0.4 + (k % 2) * 0.12), h * 0.24, t + k)));
      break;
    }
    case "campus": {
      sky(c, R, "#fff8e6", "#ffe8b0");
      each(R, X, mark, len, 30, 12, (x) => {
        const w = h * 1.3, bh = h * 0.5;
        c.fillStyle = "#c2410c"; c.fillRect(x - w / 2, ground - bh, w, bh);
        c.fillStyle = "#9a3412"; c.fillRect(x - w * 0.12, ground - bh - h * 0.28, w * 0.24, h * 0.3);
        c.fillStyle = "#fff"; c.beginPath(); c.arc(x, ground - bh - h * 0.15, h * 0.08, 0, TAU); c.fill();
        c.strokeStyle = "#1f2937"; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x, ground - bh - h * 0.15); c.lineTo(x, ground - bh - h * 0.21); c.moveTo(x, ground - bh - h * 0.15); c.lineTo(x + h * 0.05, ground - bh - h * 0.15); c.stroke();
        c.fillStyle = "#fef3c7";
        for (let j = 0; j < 4; j++) for (let r = 0; r < 2; r++) c.fillRect(x - w * 0.42 + j * w * 0.22, ground - bh + h * 0.08 + r * h * 0.17, w * 0.1, h * 0.1);
      });
      each(R, X, mark, len, 30, 27, (x, k) => {
        ["#3b82f6", "#ef4444", "#22c55e"].forEach((col, j) => { c.fillStyle = col; c.fillRect(x - h * 0.22 + j * 3, ground - h * (0.1 + j * 0.09), h * 0.44, h * 0.08); });
        c.fillStyle = "#111827"; // 学士帽
        const cy = R.top + h * (0.3 + (k % 2) * 0.1);
        c.beginPath(); c.moveTo(x, cy - h * 0.08); c.lineTo(x + h * 0.2, cy); c.lineTo(x, cy + h * 0.08); c.lineTo(x - h * 0.2, cy); c.fill();
        c.fillStyle = "#facc15"; c.fillRect(x + h * 0.12, cy, 2, h * 0.14);
      });
      break;
    }
    case "rail": {
      sky(c, R, "#e0f2fe", "#bae6fd");
      each(R, X, mark, len, 26, 10, (x, k) => cloud(c, x, R.top + h * (0.18 + (k % 2) * 0.1), h * 0.07));
      each(R, X, mark, len, 40, 20, (x) => {
        c.fillStyle = "#fff"; c.beginPath(); c.arc(x, R.top + h * 0.4, h * 0.16, 0, TAU); c.fill();
        c.strokeStyle = "#1e3a8a"; c.lineWidth = 3; c.stroke();
        c.beginPath(); c.moveTo(x, R.top + h * 0.4); c.lineTo(x, R.top + h * 0.3); c.moveTo(x, R.top + h * 0.4); c.lineTo(x + h * 0.08, R.top + h * 0.4); c.stroke();
      });
      // 高铁：自己在墙上跑
      const ty = ground - h * 0.16;
      c.fillStyle = "#64748b"; c.fillRect(R.a, ty + h * 0.08, R.b - R.a, 3);
      const L = h * 3.4, span = (R.b - R.a) + L * 2;
      const hx = R.a - L + ((t * h * 1.6) % span);
      c.fillStyle = "#fff";
      c.beginPath(); c.moveTo(hx - L, ty - h * 0.12); c.lineTo(hx, ty - h * 0.12);
      c.quadraticCurveTo(hx + h * 0.55, ty - h * 0.1, hx + h * 0.6, ty + h * 0.07); c.lineTo(hx - L, ty + h * 0.07); c.fill();
      c.fillStyle = "#2563eb"; c.fillRect(hx - L, ty - h * 0.01, L + h * 0.5, h * 0.035);
      c.fillStyle = "#1e293b";
      for (let x = hx - L + h * 0.15; x < hx - h * 0.1; x += h * 0.22) c.fillRect(x, ty - h * 0.08, h * 0.13, h * 0.05);
      each(R, X, mark, len, 22, 4, (x, k) => {
        c.fillStyle = ["#f97316", "#a855f7", "#14b8a6"][k % 3];
        rr(c, x - h * 0.09, ground - h * 0.32, h * 0.18, h * 0.24, 5); c.fill();
        c.strokeStyle = "#334155"; c.lineWidth = 2; c.strokeRect(x - h * 0.04, ground - h * 0.37, h * 0.08, h * 0.05);
      });
      break;
    }
    case "culture": {
      if (variant === "river") {
        sky(c, R, "#fde68a", "#93c5fd");
        c.fillStyle = "#3b82f6"; c.fillRect(R.a, ground - h * 0.32, R.b - R.a, h * 0.32);
        each(R, X, mark, len, 14, 4, (x, k) => boat(c, x + Math.sin(t + k) * 4, ground - h * (0.2 - (k % 2) * 0.06), h * 0.14, "#fff"));
      } else if (variant === "books") {
        sky(c, R, "#7c4a2a", "#5b3420");
        const rowH = h / 4;
        for (let r = 0; r < 4; r++) {
          const y = R.top + r * rowH;
          c.fillStyle = "#3f2414"; c.fillRect(R.a, y + rowH - 5, R.b - R.a, 5);
          for (let m = Math.floor(M(R.a)); m < M(R.b) + 1; m += 0.5) {
            const x = X(m), bw = sc * (0.25 + hash(m * 3 + r) * 0.2), bh = rowH * (0.55 + hash(m + r * 7) * 0.35);
            c.fillStyle = ["#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7", "#f97316"][Math.floor(hash(m * 5 + r) * 6)];
            c.fillRect(x, y + rowH - 5 - bh, bw, bh);
          }
        }
      } else if (variant === "theater") {
        sky(c, R, "#7f1d1d", "#450a0a");
        for (let m = Math.floor(M(R.a) / 1.6) * 1.6; m < M(R.b) + 2; m += 1.6) {
          const x = X(m), fw = 1.6 * sc;
          const g = c.createLinearGradient(x, 0, x + fw, 0);
          g.addColorStop(0, "#7f1d1d"); g.addColorStop(0.5, "#dc2626"); g.addColorStop(1, "#7f1d1d");
          c.fillStyle = g; c.fillRect(x, R.top, fw, h);
        }
        c.fillStyle = "#b45309"; c.fillRect(R.a, R.top, R.b - R.a, h * 0.12);
        each(R, X, mark, len, 8, 3, (x) => { c.fillStyle = "#facc15"; c.beginPath(); c.arc(x, R.top + h * 0.14, h * 0.035, 0, TAU); c.fill(); });
        each(R, X, mark, len, 24, 10, (x) => { // 京剧脸谱
          c.fillStyle = "#fef3c7"; c.beginPath(); c.ellipse(x, R.top + h * 0.5, h * 0.13, h * 0.17, 0, 0, TAU); c.fill();
          c.fillStyle = "#dc2626"; c.beginPath(); c.ellipse(x, R.top + h * 0.46, h * 0.05, h * 0.1, 0, 0, TAU); c.fill();
          c.fillStyle = "#111827"; c.fillRect(x - h * 0.1, R.top + h * 0.44, h * 0.06, h * 0.03); c.fillRect(x + h * 0.04, R.top + h * 0.44, h * 0.06, h * 0.03);
        });
      } else if (variant === "papercut") {
        sky(c, R, "#fff7ed", "#ffedd5");
        each(R, X, mark, len, 12, 4, (x, k) => {
          const y = R.top + h * (0.42 + (k % 2) * 0.1), r = h * 0.2;
          c.fillStyle = "#dc2626"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
          c.fillStyle = "#fff7ed";
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * TAU;
            c.beginPath(); c.ellipse(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.22, r * 0.09, a, 0, TAU); c.fill();
          }
          c.beginPath(); c.arc(x, y, r * 0.16, 0, TAU); c.fill();
        });
      } else if (variant === "garden") {
        sky(c, R, "#ecfccb", "#bbf7d0");
        each(R, X, mark, len, 9, 2, (x, k) => tree(c, x, ground, h * 0.7, false, k));
        each(R, X, mark, len, 30, 15, (x) => huiHouse(c, x, ground, h * 0.9, h * 0.38, 1));
      } else { // 博物馆：青铜鼎
        sky(c, R, "#f5ecdf", "#e7d5b8");
        each(R, X, mark, len, 20, 8, (x) => {
          const s = h * 0.3, y = R.top + h * 0.35;
          c.fillStyle = "#7c6a3c";
          c.fillRect(x - s * 0.55, y + s * 0.9, s * 0.12, s * 0.7); c.fillRect(x + s * 0.43, y + s * 0.9, s * 0.12, s * 0.7); c.fillRect(x - s * 0.06, y + s * 0.95, s * 0.12, s * 0.65);
          c.beginPath(); c.moveTo(x - s * 0.8, y); c.lineTo(x + s * 0.8, y); c.lineTo(x + s * 0.6, y + s); c.lineTo(x - s * 0.6, y + s); c.fill();
          c.strokeStyle = "#7c6a3c"; c.lineWidth = s * 0.1;
          c.beginPath(); c.arc(x - s * 0.5, y - s * 0.15, s * 0.18, Math.PI, 0); c.arc(x + s * 0.5, y - s * 0.15, s * 0.18, Math.PI, 0); c.stroke();
          c.strokeStyle = "#d6b46a"; c.lineWidth = 2;
          c.beginPath(); c.moveTo(x - s * 0.7, y + s * 0.3); c.lineTo(x + s * 0.7, y + s * 0.3); c.stroke();
        });
      }
      break;
    }
    case "airport": {
      sky(c, R, "#7dd3fc", "#e0f2fe");
      each(R, X, mark, len, 28, 8, (x, k) => cloud(c, x, R.top + h * (0.2 + (k % 2) * 0.12), h * 0.08));
      for (let k = 0; k < 2; k++) {
        const span = (R.b - R.a) + h * 3;
        const px = R.a - h + ((t * h * (0.7 + k * 0.25) + k * span * 0.5) % span);
        plane(c, px, R.top + h * (0.3 + k * 0.18), h * 0.13);
      }
      c.fillStyle = "#475569"; c.fillRect(R.a, ground - h * 0.14, R.b - R.a, h * 0.14);
      c.fillStyle = "#fff";
      for (let m = Math.floor(M(R.a) / 4) * 4; m < M(R.b) + 4; m += 4) c.fillRect(X(m), ground - h * 0.08, 1.8 * sc, 3);
      each(R, X, mark, len, 50, 30, (x) => {
        c.fillStyle = "#e2e8f0"; c.fillRect(x - h * 0.05, ground - h * 0.6, h * 0.1, h * 0.46);
        c.fillStyle = "#38bdf8"; c.fillRect(x - h * 0.12, ground - h * 0.72, h * 0.24, h * 0.13);
      });
      break;
    }
    case "fun": {
      sky(c, R, "#fbcfe8", "#fde68a");
      each(R, X, mark, len, 40, 20, (x) => {
        const cy = R.top + h * 0.5, r = h * 0.38, a0 = t * 0.4;
        c.strokeStyle = "#64748b"; c.lineWidth = 3;
        c.beginPath(); c.arc(x, cy, r, 0, TAU); c.stroke();
        for (let j = 0; j < 10; j++) {
          const a = a0 + (j / 10) * TAU;
          c.beginPath(); c.moveTo(x, cy); c.lineTo(x + Math.cos(a) * r, cy + Math.sin(a) * r); c.stroke();
          c.fillStyle = ["#ef4444", "#3b82f6", "#22c55e", "#eab308", "#a855f7"][j % 5];
          rr(c, x + Math.cos(a) * r - h * 0.045, cy + Math.sin(a) * r, h * 0.09, h * 0.08, 3); c.fill();
        }
        c.beginPath(); c.moveTo(x, cy); c.lineTo(x - r * 0.5, ground); c.moveTo(x, cy); c.lineTo(x + r * 0.5, ground); c.stroke();
      });
      each(R, X, mark, len, 7, 3, (x, k) => {
        const y = R.top + h * (0.2 + hash(k) * 0.4) + Math.sin(t * 1.5 + k) * 4;
        c.fillStyle = ["#ef4444", "#22c55e", "#3b82f6", "#f97316"][k % 4];
        c.beginPath(); c.ellipse(x, y, h * 0.045, h * 0.06, 0, 0, TAU); c.fill();
        c.strokeStyle = "#94a3b8"; c.lineWidth = 1; c.beginPath(); c.moveTo(x, y + h * 0.06); c.lineTo(x, y + h * 0.2); c.stroke();
      });
      break;
    }
    case "skyline": {
      sky(c, R, "#fed7aa", "#93c5fd");
      for (let m = Math.floor(M(R.a) / 5) * 5; m < M(R.b) + 5; m += 5) {
        const x = X(m), bw = 4 * sc, bh = h * (0.35 + hash(m) * 0.55);
        c.fillStyle = hash(m + 1) > 0.5 ? "#1e3a8a" : "#334155";
        c.fillRect(x, ground - h * 0.12 - bh, bw, bh);
        c.fillStyle = "rgba(254,240,138,.9)";
        for (let wy = ground - h * 0.12 - bh + 6; wy < ground - h * 0.16; wy += 10)
          for (let wx = x + 4; wx < x + bw - 6; wx += 9) if (hash(wx * 0.1 + wy) > 0.45) c.fillRect(wx, wy, 4, 5);
      }
      c.fillStyle = "rgba(59,130,246,.55)"; c.fillRect(R.a, ground - h * 0.12, R.b - R.a, h * 0.12); // 巢湖
      break;
    }
    case "mountain": {
      sky(c, R, "#bae6fd", "#ecfeff");
      ridge(c, R, M, R.top + h * 0.45, h * 0.18, 21, 9, "#86efac");
      ridge(c, R, M, R.top + h * 0.62, h * 0.12, 13, 6, "#22c55e");
      each(R, X, mark, len, 45, 22, (x) => pagoda(c, x, R.top + h * 0.42, h * 0.32));
      each(R, X, mark, len, 5, 1, (x, k) => pine(c, x, ground, h * (0.22 + hash(k) * 0.12)));
      break;
    }
    case "swan":
    case "lake": {
      sky(c, R, "#bae6fd", "#e0f2fe");
      c.fillStyle = "#fde047"; c.beginPath(); c.arc(X(mark - len * 0.3), R.top + h * 0.2, h * 0.09, 0, TAU); c.fill();
      const wy = ground - h * 0.42;
      const wg = c.createLinearGradient(0, wy, 0, ground);
      wg.addColorStop(0, "#38bdf8"); wg.addColorStop(1, "#0369a1");
      c.fillStyle = wg; c.fillRect(R.a, wy, R.b - R.a, ground - wy);
      c.strokeStyle = "rgba(255,255,255,.6)"; c.lineWidth = 2;
      each(R, X, mark, len, 3, 0.5, (x, k) => { const y = wy + h * (0.1 + (k % 4) * 0.08); c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + sc, y - 4, x + 2 * sc, y); c.stroke(); });
      if (theme === "swan") each(R, X, mark, len, 11, 4, (x, k) => swan(c, x + Math.sin(t * 0.6 + k) * 6, wy + h * (0.18 + (k % 2) * 0.1), h * 0.08, k % 2 ? 1 : -1));
      else each(R, X, mark, len, 16, 6, (x, k) => boat(c, x + Math.sin(t * 0.7 + k) * 5, wy + h * 0.08, h * 0.12));
      each(R, X, mark, len, 9, 2, (x, k) => { // 岸边芦苇
        c.strokeStyle = "#65a30d"; c.lineWidth = 2;
        for (let j = 0; j < 4; j++) { c.beginPath(); c.moveTo(x + j * 4, ground); c.lineTo(x + j * 4 + 3, ground - h * (0.18 + hash(k + j) * 0.1)); c.stroke(); }
      });
      break;
    }
    case "park": {
      sky(c, R, "#bae6fd", "#f0f9ff");
      c.fillStyle = "#86efac"; c.fillRect(R.a, ground - h * 0.16, R.b - R.a, h * 0.16);
      each(R, X, mark, len, 7, 1, (x, k) => tree(c, x, ground - h * 0.05, h * (0.6 + hash(k) * 0.25), k % 3 !== 2, k));
      each(R, X, mark, len, 2.5, 0.7, (x, k) => {
        c.fillStyle = ["#f43f5e", "#facc15", "#a855f7", "#fff"][k % 4];
        c.beginPath(); c.arc(x, ground - h * 0.05, h * 0.025, 0, TAU); c.fill();
      });
      each(R, X, mark, len, 13, 5, (x, k) => { // 蝴蝶
        const y = R.top + h * (0.25 + hash(k) * 0.2) + Math.sin(t * 2 + k) * 6, f = Math.abs(Math.sin(t * 8 + k));
        c.fillStyle = "#f472b6";
        c.beginPath(); c.ellipse(x - 5 * f, y, 6 * f + 1, 5, 0, 0, TAU); c.ellipse(x + 5 * f, y, 6 * f + 1, 5, 0, 0, TAU); c.fill();
      });
      break;
    }
    case "health": {
      sky(c, R, "#f0fdfa", "#ccfbf1");
      each(R, X, mark, len, 14, 5, (x, k) => {
        const y = R.top + h * (0.42 + (k % 2) * 0.08), r = h * 0.17;
        if (k % 2 === 0) {
          c.fillStyle = "#fff"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
          c.fillStyle = "#ef4444"; c.fillRect(x - r * 0.18, y - r * 0.6, r * 0.36, r * 1.2); c.fillRect(x - r * 0.6, y - r * 0.18, r * 1.2, r * 0.36);
        } else {
          c.fillStyle = "#fb7185"; // 爱心
          c.beginPath(); c.moveTo(x, y + r * 0.7);
          c.bezierCurveTo(x - r * 1.3, y - r * 0.2, x - r * 0.5, y - r, x, y - r * 0.35);
          c.bezierCurveTo(x + r * 0.5, y - r, x + r * 1.3, y - r * 0.2, x, y + r * 0.7); c.fill();
        }
      });
      each(R, X, mark, len, 14, 12, (x) => { // 胶囊
        c.save(); c.translate(x, R.top + h * 0.22); c.rotate(-0.5);
        c.fillStyle = "#38bdf8"; rr(c, -h * 0.1, -h * 0.035, h * 0.1, h * 0.07, h * 0.035); c.fill();
        c.fillStyle = "#fff"; rr(c, 0, -h * 0.035, h * 0.1, h * 0.07, h * 0.035); c.fill();
        c.restore();
      });
      break;
    }
    case "village": {
      sky(c, R, "#bae6fd", "#f0f9ff");
      ridge(c, R, M, R.top + h * 0.5, h * 0.1, 17, 7, "#a7c4a0");
      each(R, X, mark, len, 26, 9, (x, k) => huiHouse(c, x, R.top + h * 0.62, h * 0.7, h * 0.26, k));
      const fy = R.top + h * 0.62;
      c.fillStyle = "#facc15"; c.fillRect(R.a, fy, R.b - R.a, ground - fy); // 油菜花田
      c.fillStyle = "#eab308";
      for (let m = Math.floor(M(R.a)); m < M(R.b) + 1; m += 0.7) for (let j = 0; j < 4; j++) {
        c.beginPath(); c.arc(X(m + hash(m + j) * 0.5), fy + (j + 0.5) * (ground - fy) / 4, 2.2, 0, TAU); c.fill();
      }
      c.fillStyle = "#65a30d";
      for (let j = 1; j < 4; j++) c.fillRect(R.a, fy + j * (ground - fy) / 4, R.b - R.a, 1.5);
      break;
    }
    default: { // hui 徽派建筑
      sky(c, R, "#f8fafb", "#e5e9ed");
      ridge(c, R, M, R.top + h * 0.42, h * 0.12, 19, 8, "rgba(100,116,139,.18)");
      ridge(c, R, M, R.top + h * 0.55, h * 0.08, 11, 5, "rgba(71,85,105,.22)");
      if (variant === "paifang") {
        each(R, X, mark, len, 34, 16, (x) => paifang(c, x, ground, h * 0.8, h * 0.62));
        each(R, X, mark, len, 34, 33, (x, k) => huiHouse(c, x, ground, h * 0.9, h * 0.4, k));
      } else if (variant === "bridge") {
        c.fillStyle = "rgba(147,197,253,.55)"; c.fillRect(R.a, ground - h * 0.12, R.b - R.a, h * 0.12);
        each(R, X, mark, len, 30, 12, (x) => bridge(c, x, ground - h * 0.12, h * 0.9, h * 0.35));
        each(R, X, mark, len, 30, 27, (x, k) => huiHouse(c, x, ground - h * 0.12, h * 0.85, h * 0.36, k));
      } else {
        each(R, X, mark, len, 16, 6, (x, k) => huiHouse(c, x, ground, h * (0.85 + hash(k) * 0.2), h * (0.38 + hash(k + 3) * 0.08), k));
      }
      break;
    }
  }
  c.restore();
}
