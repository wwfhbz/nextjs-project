// 驾驶画面绘制：6 节编组 B 型地铁列车、隧道、车站、站台门
import { drawStationArt } from "./stationArt";
import { LIGHT, TUNNEL, sceneOf, stationView } from "../lib/scenery";
import { ART_H, ART_W, coverReady, coverStrip, loadCover } from "./coverArt";
import { VIPS } from "../lib/vips";
import { badgeOf } from "../lib/lines";
import { SKY_TRAIN } from "../lib/skins";

// 坐标：水平方向以“米”为单位沿轨道，车头位置 = s.x；垂直方向按车高 3.8 米缩放

export const CAR_LEN = 19.6; // 每节车长（米）
export const CARS = 6; // 合肥地铁 6 节编组
export const TRAIN_LEN = CAR_LEN * CARS;
export const PLATFORM_LEN = 124; // 站台长度（米）
// 站厅（墙、吊顶、壁画）比站台长：车头前面还有一段，发车后要开一会儿才进隧道
export const STATION_AHEAD = 70;
const STATION_BEHIND = 16;
const DOOR_POS = [0.14, 0.38, 0.62, 0.86]; // 每节车 4 对车门（中心位置占车长比例）
const DOOR_W = 1.4; // 车门宽（米）

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// 左侧开门的站：整个画面左右翻转（列车从右往左开，站台仍在靠近屏幕的一侧 = 列车左侧）。
// 文字要再翻回来，否则是反的。
let MIRROR = false;
// ---------- 站台电子屏（PIDS） ----------
// 下一班间隔：每个站固定（4~7 分钟），看起来像真的时刻表
function headway(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return 4 + (h % 4);
}
// 这块屏现在该显示什么：本次列车（就是小朋友开的这趟车）+ 下一班
function pidsInfo(s, mark, seg, name) {
  const hw = headway(name);
  if (mark === 0) {
    // 出发站：车停着 = 已到站；车尾还没离开站台 = 列车出站；开走以后显示后面的车
    if (s.phase === "ready") return { now: "已到站", tone: "here", next: hw };
    if (s.x - TRAIN_LEN < mark + 4) return { now: "列车出站", tone: "leave", next: hw };
    return { now: `${hw}分钟`, tone: "", next: hw * 2, later: true };
  }
  if (s.phase === "open" || s.phase === "closing" || s.phase === "done") return { now: "已到站", tone: "here", next: hw };
  const remain = mark - s.x;
  if (remain < 400) return { now: "即将进站", tone: "soon", next: hw };
  // 按平均 16 米/秒（约 58 公里/时）估算，和真的屏一样只显示整分钟
  return { now: `${Math.max(1, Math.ceil(remain / 16 / 60))}分钟`, tone: "", next: hw };
}
function drawPids(c, px, ceil, y, fsz, info, terminal, line, now) {
  // 画面左右翻转时，把这块屏再翻回来：屏上的排版保持“线路号在左、分钟在右”
  const wasMirror = MIRROR;
  c.save();
  if (wasMirror) { c.translate(px, 0); c.scale(-1, 1); c.translate(-px, 0); MIRROR = false; }
  try { pidsBody(c, px, ceil, y, fsz, info, terminal, line, now); } finally { MIRROR = wasMirror; c.restore(); }
}
function pidsBody(c, px, ceil, y, fsz, info, terminal, line, now) {
  const w = fsz * 12, rh = fsz * 1.45, hh = rh * 2 + fsz * 0.5;
  // 吊杆 + 黑色外框
  c.fillStyle = "#6b7280"; c.fillRect(px - w * 0.3, ceil, 2, y - ceil); c.fillRect(px + w * 0.3, ceil, 2, y - ceil);
  c.fillStyle = "#30363f";
  roundRect(c, px - w / 2 - 3, y - 3, w + 6, hh + 6, 6); c.fill();
  c.fillStyle = "#05070b";
  roundRect(c, px - w / 2, y, w, hh, 4); c.fill();
  const L = px - w / 2 + fsz * 0.45, R = px + w / 2 - fsz * 0.45;
  c.textBaseline = "middle";
  // 第一行：线路号 + 开往 + 状态
  const y1 = y + fsz * 0.25 + rh / 2;
  c.fillStyle = line.color;
  c.beginPath(); c.arc(L + fsz * 0.55, y1, fsz * 0.55, 0, 7); c.fill();
  c.fillStyle = "#fff"; c.textAlign = "center";
  c.font = `900 ${fsz * 0.75}px sans-serif`;
  T(c, badgeOf(line), L + fsz * 0.55, y1 + 1);
  // 先量右边状态有多宽，左边“开往”再用剩下的地方，两段字不会叠在一起
  const statusFont = `900 ${fsz * 1.05}px "PingFang SC","Microsoft YaHei",sans-serif`;
  c.font = statusFont;
  const sw = Math.min(c.measureText(info.now).width, (R - L) * 0.4);
  c.textAlign = "left"; c.fillStyle = "#ffb02e";
  c.font = `bold ${fsz}px "PingFang SC","Microsoft YaHei",sans-serif`;
  T(c, `开往 ${terminal}`, L + fsz * 1.35, y1 + 1, Math.max(10, R - L - fsz * 1.35 - sw - fsz * 0.6));
  const blink = info.tone === "soon" && Math.floor(now / 450) % 2 === 0;
  c.textAlign = "right";
  c.fillStyle = info.tone === "here" ? "#4ade80" : info.tone === "soon" ? (blink ? "#fde047" : "#f97316") : info.tone === "leave" ? "#93c5fd" : "#ffb02e";
  c.font = statusFont;
  T(c, info.now, R, y1 + 1, sw);
  // 分隔线
  c.fillStyle = "rgba(255,176,46,.25)";
  c.fillRect(L, y + fsz * 0.25 + rh, R - L, 1);
  // 第二行：再下一班
  const y2 = y1 + rh + fsz * 0.1;
  c.textAlign = "left"; c.fillStyle = "#c58a2a";
  c.font = `bold ${fsz * 0.85}px "PingFang SC","Microsoft YaHei",sans-serif`;
  T(c, info.later ? "再下一班" : "下一班", L + fsz * 0.1, y2, w * 0.5);
  c.textAlign = "right";
  T(c, `${info.next}分钟`, R, y2);
}

function T(c, str, x, y, maxW) {
  if (!MIRROR) return maxW ? c.fillText(str, x, y, maxW) : c.fillText(str, x, y);
  c.save();
  c.translate(x, y);
  c.scale(-1, 1);
  if (maxW) c.fillText(str, 0, 0, maxW); else c.fillText(str, 0, 0);
  c.restore();
}

function roundRect(c, x, y, w, h, r, add) { // add：加到当前路径里，不另起一条
  r = Math.min(r, w / 2, h / 2);
  if (!add) c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

// 车门中心位置（米）：车头在 head 时，第 i 节车（0 = 车头那节）的第 k 个门
export function doorCenters(head) {
  const out = [];
  for (let i = 0; i < CARS; i++) {
    const rear = head - (i + 1) * CAR_LEN;
    DOOR_POS.forEach((f) => out.push(rear + CAR_LEN * f));
  }
  return out;
}

// 小人：站台上等车的乘客
function person(c, x, foot, h, look) {
  const head = h * 0.17;
  c.fillStyle = look.body;
  roundRect(c, x - h * 0.13, foot - h * 0.66, h * 0.26, h * 0.42, h * 0.08);
  c.fill();
  c.fillStyle = look.legs;
  c.fillRect(x - h * 0.1, foot - h * 0.26, h * 0.08, h * 0.26);
  c.fillRect(x + h * 0.02, foot - h * 0.26, h * 0.08, h * 0.26);
  c.fillStyle = "#f6cfa8";
  c.beginPath();
  c.arc(x, foot - h * 0.8, head, 0, 7);
  c.fill();
  c.fillStyle = look.hair;
  c.beginPath();
  c.arc(x, foot - h * 0.84, head * 0.95, Math.PI, 0);
  c.fill();
  if (look.bag) {
    c.fillStyle = look.bag;
    roundRect(c, x + h * 0.1, foot - h * 0.6, h * 0.12, h * 0.22, 3);
    c.fill();
  }
}
const LOOKS = [
  { body: "#ff7043", legs: "#37474f", hair: "#3e2723", bag: "#ffd54f" },
  { body: "#42a5f5", legs: "#263238", hair: "#212121" },
  { body: "#ab47bc", legs: "#455a64", hair: "#5d4037", bag: "#80cbc4" },
  { body: "#66bb6a", legs: "#37474f", hair: "#212121" },
  { body: "#ffca28", legs: "#3949ab", hair: "#6d4c41", bag: "#ef5350" },
  { body: "#26c6da", legs: "#424242", hair: "#9e9e9e" },
];

export function drawScene(c, W, H, s, o) {
  MIRROR = !!o.mirror;
  c.save();
  if (MIRROR) { c.translate(W, 0); c.scale(-1, 1); }
  drawSceneInner(c, W, H, s, o);
  c.restore();
  MIRROR = false;
}

function drawSceneInner(c, W, H, s, o) {
  const { seg, line, terminal, doorsOpen } = o;
  const sky = !!line.suspended; // 空中单轨线：轨道梁在头顶，车挂在下面
  const skin = sky ? SKY_TRAIN : o.skin;
  // 每米像素：横向尽量拉长车厢，接近真实比例
  // 竖屏（手机）时画面更高，放大一些，列车不至于太小
  // 画面比例只看宽度：面板高度、浏览器地址栏怎么变，画面都不会放大缩小
  const sc = clamp(W / 90, 4, 13);
  const headX = W * 0.56;
  const X = (m) => headX + (m - s.x) * sc;
  const ty = H * 0.85; // 轨面
  // 车高（含车顶设备）像素；限制高度让车厢保持修长
  const th = clamp(Math.min(H * 0.34, CAR_LEN * sc * 0.5), 56, 170); // 车高只跟比例走（画面不会太矮时），留出上方墙面画壁画
  const vs = th / 3.8; // 每米像素（竖直）
  const bodyBot = ty - 0.95 * vs; // 车体底部（地板）
  const bodyTop = bodyBot - 2.95 * vs; // 车顶
  const wireY = bodyTop - 0.85 * vs; // 接触网
  const beamTop = bodyTop - BEAM[0] * vs; // 轨道梁上沿
  const roadY = sky ? beamTop : ty; // 施工人员、限速牌站在哪里：钢轨边，或者轨道梁上面
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const atStation = [0, seg.len].map((mark) => {
    const a = X(mark - PLATFORM_LEN), b = X(mark + 4);
    const wa = X(mark - PLATFORM_LEN - STATION_BEHIND), wb = X(mark + STATION_AHEAD);
    return { mark, a, b, wa, wb, on: b > 0 && a < W, onWall: wb > 0 && wa < W, name: mark === 0 ? seg.from : seg.to };
  });
  // 车头在不在站厅里（出了站才画速度线）
  const inStation = [0, seg.len].some((mark) => s.x > mark - PLATFORM_LEN - STATION_BEHIND && s.x - TRAIN_LEN < mark + STATION_AHEAD);

  // ---------- 站与站之间：高架桥外的沿线风景，或者隧道（每条线、每个区间不一样，见 lib/scenery.js） ----------
  const env = sceneOf(line, seg.from, seg.to);
  const views = [seg.from, seg.to].map((n) => stationView(line, n));
  loadCover(["dusk", "day", "nightSky", env.tunnel ? TUNNEL : env.art, ...views]);
  const G = { X, sc, vs, ty, bodyTop, wireY, headX, art: env.art, color: line.color };
  if (env.tunnel) drawTunnel(c, W, H, s, G); else if (sky) drawSkyway(c, W, H, s, G); else drawViaduct(c, W, H, s, G);

  // ---------- 车站：站厅比站台长，车头前面还要开一段才出站 ----------
  atStation.forEach(({ mark, wa, wb, onWall, name }) => {
    if (!onWall) return;
    // 墙高固定（按车的大小算），画面再高也不会把壁画、时钟放大；多出来的上方是深色吊顶
    const top = 0, ceil = sky ? Math.max(H * 0.05, beamTop - 5.4 * vs) : Math.max(H * 0.075, bodyTop - 8 * vs);
    if (sky) drawOpenStation(c, W, { X, sc, vs, wa, wb, mark, name, ceil, beamTop, now });
    else {
    const g = c.createLinearGradient(0, top, 0, ty);
    g.addColorStop(0, "#f7f9fc");
    g.addColorStop(1, "#dfe6ef");
    c.fillStyle = g;
    c.fillRect(wa, ceil, wb - wa, ty - ceil);
    // 站台墙上的壁画：每一站一幅不同的风景（站名由来、当地特色），见 components/stationArt.js
    const R = { a: wa, b: wb, top: ceil, bot: bodyTop - 0.25 * vs };
    if (R.bot - R.top > 20) {
      drawStationArt(c, name, R, X, mark - PLATFORM_LEN - STATION_BEHIND, mark + STATION_AHEAD, mark, sc, now / 1000);
    }
    // 吊顶：深色铝板 + 一条条灯带，灯光往下洒在壁画上
    const cg = c.createLinearGradient(0, 0, 0, ceil);
    cg.addColorStop(0, "#082036"); cg.addColorStop(1, "#1b4259");
    // 画面高（手机竖屏）时上面是玻璃天棚，看得见外面的晚霞；矮的时候就是普通吊顶
    const slab = ceil > H * 0.16 ? 0.7 * vs : ceil;
    if (slab < ceil) {
      const view = views[mark === 0 ? 0 : 1];
      if (env.tunnel || view !== env.art) {
        const x = Math.max(0, wa), w = Math.min(W, wb) - x;
        if (w > 0) coverStrip(c, view, { x, w, bottom: ceil, ...farView(s, view, ty - 0.95 * vs, W, sc, x), base: ART_H - (ty - 0.95 * vs - ceil) / farView(s, view, ty - 0.95 * vs, W, sc, x).scale });
      }
      const roof = c.createLinearGradient(0, 0, 0, ceil);
      roof.addColorStop(0, "rgba(6,32,54,.62)"); roof.addColorStop(1, "rgba(6,32,54,.12)");
      c.fillStyle = roof; c.fillRect(wa, 0, wb - wa, ceil);
      c.fillStyle = "#12344b";
      for (let y = ceil - slab - 3.1 * vs; y > 0; y -= 3.1 * vs) c.fillRect(wa, y, wb - wa, 0.12 * vs);
      for (let m = Math.ceil((mark - PLATFORM_LEN - STATION_BEHIND) / 12) * 12; m <= mark + STATION_AHEAD; m += 12) {
        const px = X(m); c.fillStyle = "#12344b"; c.fillRect(px - 0.14 * vs, 0, 0.28 * vs, ceil); c.fillStyle = "#e8a878"; c.fillRect(px + 0.1 * vs, 0, 0.05 * vs, ceil);
      }
    }
    c.fillStyle = cg;
    c.fillRect(wa, ceil - slab, wb - wa, slab);
    for (let m = Math.ceil((mark - PLATFORM_LEN - STATION_BEHIND) / 6) * 6; m <= mark + STATION_AHEAD; m += 6) {
      const px = X(m);
      if (px < wa - 40 || px > wb + 40) continue;
      c.fillStyle = "rgba(0,0,0,.25)"; c.fillRect(px - 1, ceil - slab, 2, slab); // 吊顶接缝
      const lw = 3.6 * sc;
      c.fillStyle = "#fffbea"; c.fillRect(px + 1.2 * sc, ceil - 5, lw, 4);
      const lg = c.createLinearGradient(0, ceil, 0, ceil + 1.6 * vs);
      lg.addColorStop(0, "rgba(255,251,230,.35)"); lg.addColorStop(1, "rgba(255,251,230,0)");
      c.fillStyle = lg;
      c.beginPath(); c.moveTo(px + 1.2 * sc, ceil); c.lineTo(px + 1.2 * sc + lw, ceil);
      c.lineTo(px + 1.2 * sc + lw + 0.8 * sc, ceil + 1.6 * vs); c.lineTo(px + 0.4 * sc, ceil + 1.6 * vs); c.closePath(); c.fill();
    }
    // 线路色腰带
    c.fillStyle = line.color;
    c.fillRect(wa, bodyTop - 0.25 * vs, wb - wa, 0.18 * vs);
    // 腰带下面的轨行区墙：深色墙砖 + 壁柱（站台尽头往前那段看得最清楚）
    const lw0 = bodyTop - 0.07 * vs;
    const lwg = c.createLinearGradient(0, lw0, 0, ty);
    lwg.addColorStop(0, "#6f93a3"); lwg.addColorStop(1, "#2f4d62");
    c.fillStyle = lwg;
    c.fillRect(wa, lw0, wb - wa, ty - lw0);
    c.strokeStyle = "rgba(255,255,255,.12)"; c.lineWidth = 1;
    for (let y = lw0 + 0.5 * vs; y < ty; y += 0.5 * vs) { c.beginPath(); c.moveTo(wa, y); c.lineTo(wb, y); c.stroke(); }
    for (let m = Math.ceil((mark - PLATFORM_LEN - STATION_BEHIND) / 6) * 6; m <= mark + STATION_AHEAD; m += 6) {
      const px = X(m);
      if (px < wa - 30 || px > wb + 30) continue;
      c.fillStyle = "#24435a"; c.fillRect(px - 0.25 * sc, lw0, 0.5 * sc, ty - lw0);
      c.fillStyle = "rgba(255,255,255,.18)"; c.fillRect(px - 0.25 * sc, lw0, 2, ty - lw0);
    }
    }
    // 悬挂的电子屏（像真的站台一样：本次列车还有几分钟到、下一班几分钟）和出口指示牌
    const fsz = clamp(vs * 0.3, 10, 17);
    const info = pidsInfo(s, mark, seg, name);
    // 露天车站的牌子只挂在雨棚下面，给地标留出位置
    const signs = sky ? [-108, -70, -32] : [0, 1, 2, 3, 4].map((k) => k * 42 + 20 - PLATFORM_LEN).filter((m) => m < STATION_AHEAD - 10);
    for (const [k, at] of signs.entries()) {
      const m = mark + at, px = X(m);
      if (px < -160 || px > W + 160) continue;
      const exit = sky ? k === 1 : Math.round(at / 42) % 2 !== 0;
      if (exit) {
        const w = fsz * 4.6, hh = fsz * 1.7, y = ceil + 0.15 * vs;
        c.fillStyle = "#6b7280"; c.fillRect(px - w * 0.3, ceil, 2, y - ceil); c.fillRect(px + w * 0.3, ceil, 2, y - ceil);
        c.fillStyle = "#15803d";
        roundRect(c, px - w / 2, y, w, hh, 4); c.fill();
        c.strokeStyle = "#9ca3af"; c.lineWidth = 1.5; c.stroke();
        c.font = `bold ${fsz}px "PingFang SC","Microsoft YaHei",sans-serif`;
        c.textAlign = "center"; c.textBaseline = "middle";
        c.fillStyle = "#fff";
        T(c, "出口 →", px, y + hh / 2 + 1, w - 8);
      } else drawPids(c, px, ceil, ceil + 0.15 * vs, clamp(vs * 0.5, 13, 22), info, terminal, line, now);
    }
    // 站名牌（沿站台）
    const fs = clamp(vs * 0.62, 14, 34);
    c.font = `900 ${fs}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    const tw = c.measureText(name).width + fs * 2.6;
    const gap = Math.max(28, (tw * 1.6) / sc);
    for (let m = mark - PLATFORM_LEN + gap * 0.6; m < mark + STATION_AHEAD - 12; m += gap) {
      // 站名牌要高过车头箭头，不能互相遮挡
      const cx = X(m), cy = sky ? beamTop - fs * 1.15 : Math.min(bodyTop - 1.3 * vs, bodyTop - 0.55 * vs - 22 - fs * 0.85);
      if (cx + tw < 0 || cx - tw > W) continue;
      if (Math.abs(cx - X(mark)) < tw / 2 + Math.max(30, vs * 1.4)) continue; // 别挡住“停”字牌
      c.fillStyle = "rgba(0,0,0,.18)";
      roundRect(c, cx - tw / 2 + 3, cy - fs * 0.85 + 4, tw, fs * 1.7, 6); c.fill();
      c.fillStyle = "#082b41";
      roundRect(c, cx - tw / 2, cy - fs * 0.85, tw, fs * 1.7, 6);
      c.fill();
      c.fillStyle = line.color;
      c.beginPath();
      c.arc(cx - tw / 2 + fs * 0.95, cy, fs * 0.6, 0, 7);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `900 ${fs * 0.72}px sans-serif`;
      T(c, badgeOf(line), cx - tw / 2 + fs * 0.95, cy + 1);
      c.font = `900 ${fs}px "PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif`;
      T(c, name, cx + fs * 0.5, cy + 1);
    }
    if (sky) return; // 露天车站两头没有门洞
    // 站厅两头：混凝土门洞，外面就是高架桥
    [wa, wb].forEach((ex, k) => {
      const dir = k === 0 ? -1 : 1, w = Math.max(14, 1.4 * sc);
      const pg = c.createLinearGradient(ex, 0, ex + dir * w, 0);
      pg.addColorStop(0, k === 0 ? "#6d5c62" : "#ffe1b8"); pg.addColorStop(1, k === 0 ? "#3a3d4d" : "#b98468");
      c.fillStyle = pg;
      c.fillRect(Math.min(ex, ex + dir * w), 0, w, ty);
      for (let y = ty - 0.6 * vs; y < ty; y += 10) { // 黄黑警示条
        c.fillStyle = Math.floor(y / 10) % 2 ? "#facc15" : "#111827";
        c.fillRect(Math.min(ex, ex + dir * w), y, w, 5);
      }
    });
  });

  if (sky) drawBeam(c, W, H, s, { X, sc, vs, ty, bodyTop, headX });
  else {
  // ---------- 接触网 ----------
  c.strokeStyle = "#1c3145";
  c.lineWidth = Math.max(1.5, vs * 0.05);
  c.beginPath(); c.moveTo(0, wireY); c.lineTo(W, wireY); c.stroke();

  // ---------- 桥面和钢轨：夕阳把钢轨照成金色 ----------
  const deck = c.createLinearGradient(0, ty, 0, H);
  deck.addColorStop(0, "#4a4650"); deck.addColorStop(0.35, "#2c3240"); deck.addColorStop(1, "#141d2b");
  c.fillStyle = deck;
  c.fillRect(0, ty, W, H - ty);
  const slp = 0.6 * sc * 1.5;
  for (let px = -((s.x * sc) % slp); px < W; px += slp) {
    c.fillStyle = "#6d6468"; c.fillRect(px, ty + 3, slp * 0.45, Math.max(4, vs * 0.16));
    c.fillStyle = "rgba(255,176,96,.4)"; c.fillRect(px, ty + 3, slp * 0.45, 1);
  }
  c.fillStyle = "#ffd9a0";
  c.fillRect(0, ty - 2, W, 4);
  c.fillStyle = "#a86a45";
  c.fillRect(0, ty + 2, W, 2);
  // 靠近镜头的另一条轨道和护栏边，填满手机上比较高的桥面
  const near = ty + (H - ty) * 0.5;
  if (H - ty > 46) {
    const np = slp * 1.35;
    for (let px = -((s.x * sc * 1.35) % np); px < W; px += np) {
      c.fillStyle = "rgba(120,106,108,.6)"; c.fillRect(px, near + 4, np * 0.45, Math.max(5, vs * 0.2));
    }
    const ng = c.createLinearGradient(0, near - 2, 0, near + 6);
    ng.addColorStop(0, "#ffe0a8"); ng.addColorStop(0.45, "#e98a45"); ng.addColorStop(1, "#4b3037");
    c.fillStyle = ng; c.fillRect(0, near - 2, W, 7);
  }
  }

  // ---------- 限速牌 ----------
  if (seg.limit) {
    [[seg.limit.from, String(seg.limit.kmh), "#e53935"], [seg.limit.to, "解除", "#43a047"]].forEach(([m, txt, col]) => {
      const px = X(m);
      if (px < -40 || px > W + 40) return;
      const r = clamp(vs * 0.55, 13, 26);
      const cy = sky ? roadY - 0.9 * vs : bodyTop - 1.05 * vs;
      c.fillStyle = "#9aa3b5";
      c.fillRect(px - 2, cy, 4, roadY - cy);
      c.beginPath(); c.arc(px, cy, r, 0, 7);
      c.fillStyle = "#fff"; c.fill();
      c.lineWidth = r * 0.24; c.strokeStyle = col; c.stroke();
      c.fillStyle = "#1d2433";
      c.font = `900 ${r * (txt.length > 2 ? 0.62 : 0.85)}px sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      T(c, txt, px, cy + 1);
    });
  }

  // ---------- 施工区：护栏 + 限速牌 ----------
  const zone = seg.event && seg.event.zone;
  if (zone) {
    const a = X(zone.from), b = X(zone.to);
    if (b > -40 && a < W + 40) {
      const top = roadY - (sky ? 0.55 : 0.75) * vs, h = 0.55 * vs, stripe = Math.max(8, 0.5 * sc);
      c.save();
      c.beginPath(); c.rect(a, top, b - a, h); c.clip();
      for (let x = a - h; x < b + h; x += stripe * 2) {
        c.fillStyle = "#f97316";
        c.beginPath(); c.moveTo(x, top + h); c.lineTo(x + stripe, top + h); c.lineTo(x + stripe + h, top); c.lineTo(x + h, top); c.closePath(); c.fill();
      }
      c.restore();
      c.fillStyle = "#fff";
      c.globalCompositeOperation = "destination-over";
      c.fillRect(a, top, b - a, h);
      c.globalCompositeOperation = "source-over";
      [[zone.from, String(zone.kmh), "#e53935"], [zone.to, "解除", "#43a047"]].forEach(([m, txt, col]) => {
        const px = X(m);
        const r = clamp(vs * 0.55, 13, 26), cy = sky ? roadY - 0.9 * vs : bodyTop - 1.05 * vs;
        c.fillStyle = "#9aa3b5"; c.fillRect(px - 2, cy, 4, roadY - cy);
        c.beginPath(); c.arc(px, cy, r, 0, 7); c.fillStyle = "#fff"; c.fill();
        c.lineWidth = r * 0.24; c.strokeStyle = col; c.stroke();
        c.fillStyle = "#1d2433"; c.font = `900 ${r * (txt.length > 2 ? 0.62 : 0.85)}px sans-serif`;
        c.textAlign = "center"; c.textBaseline = "middle";
        T(c, txt, px, cy + 1);
      });
      const px = X(zone.from) + 2.5 * sc;
      c.fillStyle = "#facc15";
      c.beginPath(); c.moveTo(px, top - 1.05 * vs); c.lineTo(px + 0.55 * vs, top - 0.1 * vs); c.lineTo(px - 0.55 * vs, top - 0.1 * vs); c.closePath(); c.fill();
      c.fillStyle = "#1d2433"; c.font = `900 ${clamp(vs * 0.38, 10, 18)}px "PingFang SC","Microsoft YaHei",sans-serif`;
      T(c, "施工", px, top - 0.38 * vs);
    }
  }

  // ---------- 施工人员（鸣笛事件）：鸣笛后让到一边 ----------
  if (seg.event && seg.event.type === "horn" && s.evResult !== "ok") {
    const base = seg.event.at + 22; // 就在前方不远处，按鸣笛时能看到
    [0, 2.2].forEach((dm, k) => {
      const px = X(base + dm);
      if (px < -40 || px > W + 40) return;
      const hgt = clamp(vs * 1.6, 28, 90), foot = roadY - 0.02 * vs;
      person(c, px, foot, hgt, { body: "#f97316", legs: "#1e3a8a", hair: "#facc15" });
      c.fillStyle = "#fde047"; // 反光条
      c.fillRect(px - hgt * 0.13, foot - hgt * 0.5, hgt * 0.26, hgt * 0.05);
      if (k === 0 && s.ev) {
        c.fillStyle = "#fff"; c.font = `bold ${clamp(vs * 0.42, 11, 18)}px "PingFang SC","Microsoft YaHei",sans-serif`;
        c.textAlign = "center"; c.textBaseline = "middle";
        T(c, "⚠️", px, foot - hgt * 1.15);
      }
    });
  }

  // 车底阴影
  if (!sky) {
    const x0 = X(s.x - TRAIN_LEN), x1 = X(s.x);
    const sh = c.createLinearGradient(0, ty - 0.15 * vs, 0, ty + 0.5 * vs);
    sh.addColorStop(0, "rgba(0,0,0,.45)"); sh.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = sh;
    c.fillRect(x0, ty - 0.15 * vs, x1 - x0, 0.65 * vs);
  }

  drawStartSignal(c, s, X, ty, vs, bodyTop, now, sky);
  drawTrain(c, W, H, s, { X, sc, vs, ty, bodyTop, bodyBot, wireY, line, terminal, doorsOpen, skin, view: env.tunnel ? null : env.art });

  // ---------- 光影：车灯光束里的灰尘、铁轨反光、速度线 ----------
  {
    const tx0 = X(s.x - TRAIN_LEN), tx1 = X(s.x);
    const lift = ((skin && skin.lift) || 0) * vs;
    // 铁轨反光：灯下的一小段钢轨发亮
    const lampGap2 = 12 * sc;
    if (!sky) for (let px = -((s.x * sc) % lampGap2); px < W + lampGap2; px += lampGap2) {
      const rg = c.createLinearGradient(px - 2 * sc, 0, px + 2 * sc, 0);
      rg.addColorStop(0, "rgba(255,255,240,0)"); rg.addColorStop(0.5, "rgba(255,255,240,.9)"); rg.addColorStop(1, "rgba(255,255,240,0)");
      c.fillStyle = rg;
      c.fillRect(px - 2 * sc, ty - 2, 4 * sc, 3);
    }
    // 车灯光束里飘着的灰尘
    if (s.v > 0.3) {
      for (let k = 0; k < 18; k++) {
        const ph = ((now / 1000) * (0.4 + (k % 5) * 0.12) + k * 0.137) % 1;
        const px = tx1 + ph * 13 * sc;
        const py = bodyBot - lift - 1.4 * vs + ((k * 0.618) % 1) * 2.2 * vs * (0.4 + ph * 0.6);
        c.fillStyle = `rgba(255,250,220,${0.5 * (1 - ph)})`;
        c.beginPath(); c.arc(px, py, 1 + (k % 3) * 0.6, 0, 7); c.fill();
      }
    }
    // 开得快：出现速度线
    const kmh = s.v * 3.6;
    if (!inStation && kmh > 45) {
      const a = Math.min(0.35, (kmh - 45) / 100);
      for (let k = 0; k < 14; k++) {
        const y = H * (0.1 + ((k * 0.381) % 1) * 0.7);
        const len = (0.15 + ((k * 0.7) % 1) * 0.25) * W;
        const x = W - (((now / 1000) * W * (1.4 + (k % 4) * 0.3) + k * 173) % (W + len));
        const lg = c.createLinearGradient(x, 0, x + len, 0);
        lg.addColorStop(0, `rgba(255,236,205,${a})`); lg.addColorStop(1, "rgba(255,236,205,0)");
        c.fillStyle = lg;
        c.fillRect(x, y, len, 1.5);
      }
    }
  }

  // ---------- 乘客紧急呼叫：3 号车厢车顶红灯闪烁 ----------
  if (s.ev && s.ev.type === "intercom" && Math.floor(performance.now() / 250) % 2 === 0) {
    const px = X(s.x - 2.5 * CAR_LEN);
    c.fillStyle = "#ef4444";
    c.beginPath(); c.arc(px, bodyTop - 0.45 * vs, Math.max(6, 0.25 * vs), 0, 7); c.fill();
    c.fillStyle = "rgba(239,68,68,.25)";
    c.beginPath(); c.arc(px, bodyTop - 0.45 * vs, Math.max(14, 0.7 * vs), 0, 7); c.fill();
  }

  // ---------- 站台（前景）、站台门、候车乘客 ----------
  atStation.forEach(({ mark, a, b, on }) => {
    if (!on) return;
    const floor = bodyBot + 0.1 * vs;
    // 站台门：全高玻璃，门单元与列车车门一一对应
    const psdTop = bodyTop - 0.15 * vs;
    const dest = mark === seg.len;
    const open = dest ? doorsOpen : 0;
    c.fillStyle = "rgba(190,225,255,.10)";
    c.fillRect(a, psdTop, b - a, floor - psdTop);
    c.fillStyle = "#aeb7c6";
    c.fillRect(a, psdTop - 0.32 * vs, b - a, 0.32 * vs);
    c.fillStyle = line.color;
    c.fillRect(a, psdTop - 0.32 * vs, b - a, 0.08 * vs);
    doorCenters(mark).forEach((m) => {
      const half = (DOOR_W / 2) * sc;
      const x = X(m);
      if (x + half * 2 < 0 || x - half * 2 > W) return;
      // 门头指示灯
      c.fillStyle = open > 0.05 ? "#ff9800" : "#4caf50";
      c.fillRect(x - half * 0.4, psdTop - 0.24 * vs, half * 0.8, 0.1 * vs);
      // 滑动门扇：淡淡的玻璃 + 细边框
      const slide = half * open;
      c.strokeStyle = "rgba(220,228,240,.25)";
      c.lineWidth = 1.5;
      [x - half - slide, x + slide].forEach((lx) => {
        c.fillStyle = "rgba(200,232,255,.08)";
        c.fillRect(lx, psdTop, half, floor - psdTop);
        c.strokeRect(lx, psdTop, half, floor - psdTop);
      });
    });
    // 站台地面：磨光花岗岩，地砖缝 + 吊顶灯的倒影
    const pg = c.createLinearGradient(0, floor, 0, H);
    pg.addColorStop(0, "#f2e6dc");
    pg.addColorStop(0.45, "#b9bfca");
    pg.addColorStop(1, "#66809a");
    c.fillStyle = pg;
    c.fillRect(a, floor, b - a, H - floor);
    for (let m = Math.ceil((mark - PLATFORM_LEN) / 6) * 6; m < mark + 4; m += 6) {
      const px = X(m + 2.9);
      if (px < a - 60 || px > b + 60) continue;
      const rg = c.createLinearGradient(0, floor, 0, H);
      rg.addColorStop(0, "rgba(255,255,255,.5)"); rg.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = rg;
      c.fillRect(px - 1.4 * sc, floor + 0.3 * vs, 2.8 * sc, H - floor);
    }
    c.strokeStyle = "rgba(90,100,120,.18)"; c.lineWidth = 1;
    for (let m = Math.ceil((mark - PLATFORM_LEN) / 1.2) * 1.2; m < mark + 4; m += 1.2) {
      const px = X(m);
      if (px < a || px > b) continue;
      c.beginPath(); c.moveTo(px, floor + 0.3 * vs); c.lineTo(px, H); c.stroke();
    }
    c.fillStyle = "#f8fafc"; // 站台边缘
    c.fillRect(a, floor, b - a, Math.max(2, 0.06 * vs));
    // 黄色盲道（带凸点）
    const ty0 = floor + 0.12 * vs, th0 = Math.max(5, 0.18 * vs);
    c.fillStyle = "#ffc93f";
    c.fillRect(a, ty0, b - a, th0);
    c.fillStyle = "#eab308";
    for (let m = Math.ceil((mark - PLATFORM_LEN) / 0.35) * 0.35; m < mark + 4; m += 0.35) {
      const px = X(m);
      if (px < a || px > b) continue;
      c.beginPath(); c.arc(px, ty0 + th0 / 2, Math.max(1, th0 * 0.2), 0, 7); c.fill();
    }
    // 站台尽头：白色栏杆 + 红白警示门
    const gx = b;
    if (gx > -40 && gx < W + 40) {
      c.fillStyle = "#e5e7eb"; c.fillRect(gx - 3, floor - 0.9 * vs, 6, 0.9 * vs + (H - floor));
      for (let k = 0; k < 4; k++) {
        c.fillStyle = k % 2 ? "#ef4444" : "#fff";
        c.fillRect(gx, floor - 0.8 * vs + k * 0.15 * vs, 0.9 * sc, 0.15 * vs);
      }
    }
    // 候车乘客：站在站台门前排队；停准开门后走进车厢，只留一两位
    const foot = Math.min(H - 4, floor + 0.85 * vs);
    const big = clamp(vs * 1.5, 30, 92);
    doorCenters(mark).forEach((m, i) => {
      if (i % 3 !== 1) return;
      const n = (i - 1) / 3;
      let t = 0; // 0 = 在排队，1 = 已上车
      if (mark === 0) t = n >= 2 ? 1 : 0;
      else if (dest && s.boarded) t = n >= 2 ? s.boardAnim : 0;
      if (t >= 1) return;
      const door = X(m);
      if (door < -60 || door > W + 60) return;
      c.globalAlpha = 1 - t * t;
      const walk = (x0) => x0 + (door - x0) * t;
      person(c, walk(door - 1.0 * sc - big * 0.15), foot - t * 0.5 * vs, big, LOOKS[n % LOOKS.length]);
      if (n % 2 === 0) person(c, walk(door + 0.9 * sc + big * 0.15), foot + 2 - t * 0.5 * vs, big * 0.78, LOOKS[(n + 3) % LOOKS.length]);
      c.globalAlpha = 1;
    });
    // 特殊乘客：发车前在出发站车门口等着，头顶一个大图标；发车后就上车了
    if (mark === 0 && seg.vip && s.phase === "ready") {
      const doors = doorCenters(mark);
      const target = doors.reduce((best, m) => (Math.abs(X(m) - W * 0.42) < Math.abs(X(best) - W * 0.42) ? m : best), doors[0]);
      const vx = X(target) + 1.2 * sc;
      const bob = Math.sin(now / 300) * 3;
      person(c, vx, foot, big * 1.05, { body: "#facc15", legs: "#1e3a8a", hair: "#9ca3af" });
      const r = clamp(vs * 0.65, 18, 34), by = foot - big * 1.05 - r * 1.25 + bob;
      c.fillStyle = "#fff"; c.strokeStyle = "#f59e0b"; c.lineWidth = 3;
      c.beginPath(); c.arc(vx, by, r, 0, 7); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(vx - 5, by + r - 1); c.lineTo(vx + 5, by + r - 1); c.lineTo(vx, by + r + 8); c.closePath(); c.fill();
      c.font = `${r * 1.15}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      T(c, VIPS[seg.vip].icon, vx, by + 2);
    }
    // 最后一刻跑来的乘客：从站台后面跑向车门
    if (dest && s.late) {
      const doors = doorCenters(mark);
      const target = doors.reduce((best, m) => (Math.abs(X(m) - W * 0.4) < Math.abs(X(best) - W * 0.4) ? m : best), doors[0]);
      // 从画面边缘外一点点开始跑，手机和电脑上都能马上看到
      const tx = X(target), sx = tx - Math.max(W * 0.5, 120);
      const t = Math.min(1, s.late.t);
      const x = sx + (tx - sx) * t;
      const bob = Math.abs(Math.sin(s.late.t * 18)) * vs * 0.12;
      c.globalAlpha = s.late.inside ? Math.max(0, 1 - (s.late.t - 1) * 2) : 1;
      if (c.globalAlpha > 0) person(c, x, foot - bob - (s.late.inside ? (s.late.t - 1) * 0.5 * vs : 0), big * 0.95, LOOKS[2]);
      c.globalAlpha = 1;
      if (!s.late.inside && t < 1) {
        // 对话气泡：白底深色字，在浅色墙面上也看得清
        const fsz = clamp(vs * 0.5, 13, 20);
        c.font = `bold ${fsz}px "PingFang SC","Microsoft YaHei",sans-serif`;
        c.textAlign = "center"; c.textBaseline = "middle";
        const bw = fsz * 5, bh = fsz * 1.7, by = foot - big * 1.25;
        c.fillStyle = "#ef4444";
        roundRect(c, x - bw / 2, by - bh / 2, bw, bh, bh / 2);
        c.fill();
        c.beginPath(); c.moveTo(x - 5, by + bh / 2 - 1); c.lineTo(x + 5, by + bh / 2 - 1); c.lineTo(x, by + bh / 2 + 7); c.closePath(); c.fill();
        c.fillStyle = "#fff";
        T(c, "等等我！", x, by + 1);
      }
    }
  });

  // ---------- 停车标（站台末端） ----------
  const mx = X(seg.len);
  if (mx > -60 && mx < W + 60) {
    const top = bodyTop - 1.15 * vs;
    c.strokeStyle = "rgba(255,61,113,.8)";
    c.lineWidth = 3;
    c.setLineDash([8, 6]);
    c.beginPath(); c.moveTo(mx, top); c.lineTo(mx, H); c.stroke();
    c.setLineDash([]);
    const w = clamp(vs * 1.1, 26, 52), h = w * 1.15;
    c.fillStyle = "#fff";
    roundRect(c, mx - w / 2 - 3, top - h - 3, w + 6, h + 6, 8);
    c.fill();
    c.fillStyle = "#e53935";
    roundRect(c, mx - w / 2, top - h, w, h, 6);
    c.fill();
    c.fillStyle = "#fff";
    c.textAlign = "center"; c.textBaseline = "middle";
    c.font = `900 ${w * 0.55}px "PingFang SC","Microsoft YaHei",sans-serif`;
    T(c, "停", mx, top - h * 0.6);
    c.font = `bold ${w * 0.26}px sans-serif`;
    T(c, "6节", mx, top - h * 0.18);
  }

  // 四周暗角，让画面更有层次（站里轻一点）
  const vg = c.createRadialGradient(W / 2, H * 0.55, Math.min(W, H) * 0.35, W / 2, H * 0.55, Math.max(W, H) * 0.75);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, inStation ? "rgba(8,28,48,.3)" : "rgba(6,30,52,.34)");
  c.fillStyle = vg;
  c.fillRect(0, 0, W, H);
}

// 远景铺多大、滚到哪里：每 900 米正好滚过整数张画
function farView(s, art, wall, W, sc, x = 0) {
  const scale = Math.max(wall / ART_H, (W * 0.62) / 826), tw = ART_W * scale;
  const far = Math.max(1, Math.round((900 * sc * 0.1) / tw)) * tw;
  return { scale, shift: (s.x / 900) * far + tw * (VIEW_START[art] ?? 0.2) + x };
}
// 刚开出车站时先看到画的哪一段（挑每幅画最好看的地方）
const VIEW_START = { guanggu: 0.02, shonan: 0.12, wupper: 0.1, shushan: 0.12, chaohu: 0.08, fields: 0.02, night: 0.2, blossom: 0.02, autumn: 0.3 };

// 隧道：手绘的管片墙、灯和电缆跟着列车一样快地往后退；灯带是本线路的颜色
function drawTunnel(c, W, H, s, { X, sc, vs, ty, bodyTop, wireY, headX, color }) {
  const wall = ty - 0.42 * vs, scale = Math.max(wall / ART_H, W * 0.68 / 1000);
  const n = Math.max(1, Math.floor((900 * sc) / (ART_W * scale)));      // 900 米里铺几张（宁大勿小，顶上才不会露边）
  const k = (900 * sc) / n / ART_W;
  coverStrip(c, TUNNEL, { w: W, bottom: wall + 1, scale: k, shift: s.x * sc - headX + n * ART_W * k });
  const m0 = s.x + (0 - headX) / sc, m1 = s.x + (W - headX) / sc;
  // 线路色灯带
  const by = bodyTop - 1.75 * vs, bh = Math.max(3, 0.16 * vs);
  const gl = c.createLinearGradient(0, by - 1.1 * vs, 0, by + 1.1 * vs);
  gl.addColorStop(0, rgba(color, 0)); gl.addColorStop(0.5, rgba(color, 0.5)); gl.addColorStop(1, rgba(color, 0));
  c.fillStyle = gl; c.fillRect(0, by - 1.1 * vs, W, 2.2 * vs);
  c.fillStyle = color; c.fillRect(0, by - bh / 2, W, bh);
  c.fillStyle = "rgba(255,255,255,.65)"; c.fillRect(0, by - bh / 6, W, bh / 3);
  // 刚性接触网的吊架，每 6 米一个
  c.fillStyle = "#1b2c3c";
  for (let j = Math.floor(m0 / 6); j * 6 < m1 + 6; j++) {
    const px = X(j * 6); c.fillRect(px - 0.05 * vs, wireY - 0.5 * vs, 0.1 * vs, 0.5 * vs); c.fillRect(px - 0.3 * vs, wireY - 0.55 * vs, 0.6 * vs, 0.1 * vs);
  }
  // 疏散平台：混凝土边台 + 黄线
  const g = c.createLinearGradient(0, wall, 0, ty);
  g.addColorStop(0, "#8d8f92"); g.addColorStop(0.25, "#5a6672"); g.addColorStop(1, "#223140");
  c.fillStyle = g; c.fillRect(0, wall, W, ty - wall);
  c.fillStyle = "#ffce53"; c.fillRect(0, wall, W, Math.max(1.5, 0.06 * vs));
  milestones(c, m0, m1, X, vs, wall + 0.09 * vs, 0.24);
}

// 高架桥：远处是沿线风景（慢慢移动），近处是接触网立柱和桥边护栏（跟着列车一样快）。
// 所有东西每 900 米完全重复一次，见 Drive.js 的 SCENE_PERIOD。
function drawViaduct(c, W, H, s, { X, sc, vs, ty, bodyTop, wireY, headX, art }) {
  const wall = ty - 0.95 * vs, rail = ty - 2.05 * vs; // 护墙顶、扶手
  const L = LIGHT[art], view = farView(s, art, wall, W, sc), scale = view.scale;
  coverStrip(c, art, { w: W, bottom: wall + 1, ...view });
  if (L.sun) { // 车头前方贴着地平线的夕阳
  const sx = W * 0.88, sy = wall - 175 * scale, sr = Math.min(W * 0.55, 330 * scale);
  c.save(); c.translate(sx, sy); c.scale(1, 0.62);
  const sg = c.createRadialGradient(0, 0, 0, 0, 0, sr);
  sg.addColorStop(0, `rgba(${L.sun[0]},.95)`); sg.addColorStop(0.1, "rgba(255,222,140,.7)"); sg.addColorStop(0.35, "rgba(255,170,96,.32)"); sg.addColorStop(1, "rgba(255,140,90,0)");
  c.fillStyle = sg; c.fillRect(-sr, -sr, sr * 2, sr * 2);
  c.restore();
  }
  const m0 = s.x + (0 - headX) / sc, m1 = s.x + (W - headX) / sc;
  // 接触网立柱：每 30 米一根，伸出横臂吊住电线
  const metal = (px, w) => { const g = c.createLinearGradient(px - w / 2, 0, px + w / 2, 0); g.addColorStop(0, "#26394c"); g.addColorStop(0.6, "#5b6472"); g.addColorStop(1, L.rim); return g; };
  const top = Math.max(6, wireY - 1.7 * vs), mw = Math.max(5, 0.32 * vs);
  c.strokeStyle = "rgba(20,42,60,.8)"; c.lineWidth = Math.max(1, 0.035 * vs);
  for (let k = Math.floor(m0 / 30) - 1; k * 30 < m1 + 30; k++) {
    const px = X(k * 30), nx = X(k * 30 + 30);
    c.beginPath(); c.moveTo(px, top + 0.35 * vs); c.quadraticCurveTo((px + nx) / 2, wireY - 0.1 * vs, nx, top + 0.35 * vs); c.stroke(); // 承力索
    for (let j = 1; j < 6; j++) { // 吊弦
      const t = j / 6, qx = px + (nx - px) * t, y0 = top + 0.35 * vs, yy = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (wireY - 0.1 * vs) + t * t * y0;
      c.beginPath(); c.moveTo(qx, yy); c.lineTo(qx, wireY); c.stroke();
    }
    c.fillStyle = metal(px, mw); c.fillRect(px - mw / 2, top, mw, wall - top);
    c.strokeStyle = "#33475a"; c.lineWidth = Math.max(2, 0.09 * vs);
    c.beginPath(); c.moveTo(px, top + 0.35 * vs); c.lineTo(px + 2.2 * sc, top + 0.35 * vs); c.moveTo(px, wireY - 0.15 * vs); c.lineTo(px + 1.8 * sc, top + 0.35 * vs); c.stroke();
    c.strokeStyle = "rgba(20,42,60,.8)"; c.lineWidth = Math.max(1, 0.035 * vs);
  }
  // 桥边护墙 + 金属扶手
  const wg = c.createLinearGradient(0, wall, 0, ty);
  wg.addColorStop(0, L.wall[0]); wg.addColorStop(0.12, L.wall[1]); wg.addColorStop(1, L.wall[2]);
  c.fillStyle = wg; c.fillRect(0, wall, W, ty - wall);
  c.fillStyle = L.rim; c.fillRect(0, wall, W, Math.max(1.5, 0.07 * vs));
  for (let k = Math.floor(m0 / 3); k * 3 < m1; k++) {
    const px = X(k * 3), w = Math.max(3, 0.2 * vs);
    c.fillStyle = "rgba(30,30,50,.35)"; c.fillRect(px + 1.5 * sc, wall + 0.07 * vs, 1.5, ty - wall);
    c.fillStyle = metal(px, w); c.fillRect(px - w / 2, rail, w, wall - rail);
  }
  [[rail, 0.13], [rail + 0.52 * vs, 0.07]].forEach(([y, h]) => {
    const g = c.createLinearGradient(0, y, 0, y + h * vs);
    g.addColorStop(0, L.rim); g.addColorStop(0.5, L.wall[1]); g.addColorStop(1, "#2f3f52");
    c.fillStyle = g; c.fillRect(0, y, W, Math.max(2, h * vs));
  });
  milestones(c, m0, m1, X, vs, wall + 0.22 * vs, 0.3);
}

// ---------- 空中单轨线 ----------
const BEAM = [1.5, 0.62]; // 轨道梁上沿、下沿离车顶多高（米）
// 站与站之间：脚下就是风景，没有桥面。每 30 米一根倒 L 形的钢柱，把轨道梁吊在半空
function drawSkyway(c, W, H, s, { X, sc, vs, bodyTop, headX, art }) {
  coverStrip(c, art, { w: W, bottom: H, ...farView(s, art, H, W, sc) });
  const L = LIGHT[art], beamTop = bodyTop - BEAM[0] * vs;
  const m0 = s.x + (0 - headX) / sc, m1 = s.x + (W - headX) / sc, w = Math.max(9, 0.62 * vs);
  for (let k = Math.floor(m0 / 30) - 1; k * 30 < m1 + 30; k++) {
    const px = X(k * 30), top = beamTop - 0.85 * vs;
    const g = c.createLinearGradient(px - w / 2, 0, px + w / 2, 0);
    g.addColorStop(0, L.wall[2]); g.addColorStop(0.45, L.wall[1]); g.addColorStop(0.85, L.wall[0]); g.addColorStop(1, L.rim);
    c.fillStyle = g;
    c.beginPath(); // 越往下越粗的柱子
    c.moveTo(px - w * 0.42, top); c.lineTo(px + w * 0.42, top); c.lineTo(px + w * 0.62, H); c.lineTo(px - w * 0.62, H); c.closePath(); c.fill();
    c.fillStyle = L.wall[1]; // 柱顶的托架，抱住轨道梁
    c.beginPath(); c.moveTo(px - w * 1.5, beamTop); c.lineTo(px - w * 0.6, top); c.lineTo(px + w * 0.6, top); c.lineTo(px + w * 1.5, beamTop); c.closePath(); c.fill();
    c.fillStyle = L.rim; c.fillRect(px - w * 0.6, top, w * 1.2, Math.max(1.5, 0.06 * vs));
  }
}
// 露天车站：没有墙和天花板，这一站的地标直接立在风景里；头顶只有一条薄薄的玻璃雨棚
function drawOpenStation(c, W, { X, sc, vs, wa, wb, mark, name, ceil, beamTop, now }) {
  const top = Math.max(0, beamTop - 15 * vs), m0 = mark - PLATFORM_LEN - STATION_BEHIND, m1 = mark + STATION_AHEAD;
  drawStationArt(c, name, { a: wa, b: wb, top, bot: beamTop + 2 }, X, m0, m1, mark, sc, now / 1000, true);
  const a = X(mark - PLATFORM_LEN), b = X(mark + 4), h = 0.26 * vs;
  if (b < 0 || a > W) return;
  for (let m = mark - PLATFORM_LEN + 5; m <= mark + 2; m += 18) { // 细细的柱子
    const px = X(m), w = Math.max(3, 0.17 * vs);
    if (px < -20 || px > W + 20) continue;
    c.fillStyle = "#f4f8fb"; c.fillRect(px - w / 2, ceil, w, beamTop - ceil);
    c.fillStyle = "rgba(40,64,92,.45)"; c.fillRect(px, ceil, w / 2, beamTop - ceil);
    c.strokeStyle = "#e6edf3"; c.lineWidth = Math.max(1.5, 0.1 * vs);
    c.beginPath(); c.moveTo(px - 1.6 * sc, ceil); c.quadraticCurveTo(px, ceil + 0.1 * vs, px, ceil + 1.1 * vs); c.quadraticCurveTo(px, ceil + 0.1 * vs, px + 1.6 * sc, ceil); c.stroke();
  }
  const g = c.createLinearGradient(0, ceil - h, 0, ceil);
  g.addColorStop(0, "rgba(226,246,255,.95)"); g.addColorStop(0.6, "rgba(140,205,232,.8)"); g.addColorStop(1, "#ffffff");
  c.fillStyle = g; roundRect(c, a, ceil - h, b - a, h, h / 2); c.fill();
}
// 轨道梁：下面开口的钢箱，列车的轮子藏在里面跑
function drawBeam(c, W, H, s, { X, sc, vs, ty, bodyTop, headX }) {
  const top = bodyTop - BEAM[0] * vs, bot = bodyTop - BEAM[1] * vs, h = bot - top;
  const m0 = s.x + (0 - headX) / sc, m1 = s.x + (W - headX) / sc;
  c.fillStyle = "rgba(10,30,60,.18)"; c.fillRect(0, bot, W, 0.14 * vs);
  const g = c.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, "#fdfefe"); g.addColorStop(0.14, "#dfe6ee"); g.addColorStop(0.6, "#a9b6c6"); g.addColorStop(1, "#67778c");
  c.fillStyle = g; c.fillRect(0, top, W, h);
  c.fillStyle = "#1f2c3d"; c.fillRect(0, bot - 0.1 * vs, W, 0.1 * vs); // 底下的开口
  for (let k = Math.floor(m0 / 3); k * 3 < m1 + 3; k++) { // 加强筋，每 3 米一道；每 15 米一道接缝
    const px = X(k * 3), joint = k % 5 === 0;
    c.fillStyle = joint ? "rgba(30,44,62,.75)" : "rgba(60,78,100,.35)"; c.fillRect(px - (joint ? 1.5 : 1), top, joint ? 3 : 2, h - 0.1 * vs);
    c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(px + (joint ? 1.5 : 1), top, 1, h - 0.1 * vs);
  }
  milestones(c, m0, m1, X, vs, top + 0.22 * vs, 0.3);
}

// 公里标：挂在护墙上
function milestones(c, m0, m1, X, vs, y, size) {
  for (let k = Math.floor(m0 / 100); k * 100 + 70 < m1 + 20; k++) {
    const m = k * 100 + 70, px = X(m), fsz = clamp(vs * size, 8, 14);
    c.fillStyle = "#f8fafc"; roundRect(c, px - fsz * 2.6, y, fsz * 5.2, fsz * 1.5, 3); c.fill();
    c.fillStyle = "#082b41"; c.font = `bold ${fsz}px sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
    const mm = Math.max(0, Math.round(m));
    T(c, `K${Math.floor(mm / 1000)}+${String(mm % 1000).padStart(3, "0")}`, px, y + fsz * 0.78);
  }
}

// 颜色 #rrggbb → rgba(…, a)
function rgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// 列车：外形由车型（o.skin，见 lib/skins.js）决定——老式、现代、超级、未来、星际
// ---------- 出站信号机：站台末端，车头前方。红灯时上方倒计时，绿灯才能出发 ----------
export const SIGNAL_AT = 9; // 信号机在车头前方几米
function drawStartSignal(c, s, X, ty, vs, bodyTop, now, sky) {
  const x = X(SIGNAL_AT);
  if (x < -60 || x > c.canvas.width + 60) return;
  const red = s.sigLeft > 0;
  const top = bodyTop - 0.2 * vs;
  // 立柱
  c.fillStyle = "#4b5563";
  if (sky) c.fillRect(x - 0.09 * vs, bodyTop - BEAM[1] * vs, 0.18 * vs, 0.5 * vs); // 挂在轨道梁下面
  else c.fillRect(x - 0.09 * vs, top, 0.18 * vs, ty - top);
  c.fillStyle = "#1f2937";
  if (!sky) c.fillRect(x - 0.35 * vs, ty - 0.12 * vs, 0.7 * vs, 0.12 * vs);
  // 灯箱：上红下绿
  const bw = 0.9 * vs, bh = 1.75 * vs, bx = x - bw / 2, by = top;
  c.fillStyle = "#111827";
  roundRect(c, bx, by, bw, bh, 0.22 * vs); c.fill();
  c.strokeStyle = "#e5e7eb"; c.lineWidth = Math.max(1, 0.05 * vs); c.stroke();
  const lamp = (cy, on, col) => {
    c.beginPath(); c.arc(x, cy, 0.3 * vs, 0, Math.PI * 2);
    c.fillStyle = on ? col : "#374151"; c.fill();
    if (on) {
      const g = c.createRadialGradient(x, cy, 0, x, cy, 1.4 * vs);
      g.addColorStop(0, rgba(col, 0.55)); g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g; c.beginPath(); c.arc(x, cy, 1.4 * vs, 0, Math.PI * 2); c.fill();
    }
  };
  lamp(by + 0.48 * vs, red, "#ef4444");
  lamp(by + 1.27 * vs, !red, "#22c55e");
  // 倒计时屏：只在车站里等待发车时显示
  if (s.phase !== "ready" || s.sigLeft === undefined) return;
  const dw = 1.5 * vs, dh = 1.05 * vs, dx = x - dw / 2, dy = by - dh - 0.18 * vs;
  c.fillStyle = "#0b0f19";
  roundRect(c, dx, dy, dw, dh, 0.16 * vs); c.fill();
  c.strokeStyle = red ? "#ef4444" : "#22c55e"; c.lineWidth = Math.max(1.5, 0.07 * vs); c.stroke();
  const pulse = red ? 1 : 0.75 + 0.25 * Math.sin(now / 120);
  c.globalAlpha = pulse;
  c.fillStyle = red ? "#f87171" : "#4ade80";
  c.font = `900 ${Math.round(0.85 * vs)}px "ZCOOL KuaiLe", system-ui, sans-serif`;
  c.textAlign = "center"; c.textBaseline = "middle";
  T(c, red ? String(Math.ceil(s.sigLeft)) : "GO", x, dy + dh / 2 + 0.04 * vs);
  c.globalAlpha = 1;
  c.textBaseline = "alphabetic";
}

function drawTrain(c, W, H, s, o) {
  const { X, sc, vs, ty, wireY, line, terminal, doorsOpen } = o;
  const sk = o.skin || { body: ["#fbfcfd", "#e3e8ee", "#c9d0da", "#aeb6c2"], stripe: null, roof: "#9aa3b1", nose: 1.6, tip: 0.62, windows: "separate", wheels: "bogie", panto: "arm", led: "orange", ac: true };
  const levitate = sk.wheels === "levitate";
  // 磁悬浮、星际地铁离开轨道；磁悬浮列车还会轻轻上下浮动
  const lift = (sk.lift || 0) * vs + (levitate ? Math.sin((typeof performance !== "undefined" ? performance.now() : 0) / 420) * 0.04 * vs : 0);
  const bodyTop = o.bodyTop - lift, bodyBot = o.bodyBot - lift;
  const carW = CAR_LEN * sc;
  const bodyH = bodyBot - bodyTop;
  const winTop = bodyTop + 0.72 * vs, winBot = bodyTop + 1.72 * vs;
  const doorTop = bodyTop + 0.32 * vs;
  const fill = Math.min(1, s.load / 700);
  const doorOpen = Math.max(s.door, doorsOpen || 0);
  const stripeCol = sk.stripe || line.color;
  const nose = (sk.nose == null ? 1.6 : sk.nose) * sc;
  const tip = sk.tip == null ? 0.62 : sk.tip;
  const pointed = nose > 3 * sc;
  const now = typeof performance !== "undefined" ? performance.now() : 0;
  const moving = s.v > 0.3;

  for (let i = o.onlyFront ? 0 : CARS - 1; i >= 0; i--) {
    const x1 = X(s.x - i * CAR_LEN), x0 = x1 - carW;
    if (x1 < -carW * 1.6 || x0 > W + carW) continue;
    const front = i === 0, rear = i === CARS - 1;
    const L = x0 + 1, R = x1 - 1;
    const r = 0.35 * vs;

    // 星际地铁：车尾喷火 + 星光尾迹（画在车体后面）
    if (rear && sk.thrusters) {
      const flick = 0.75 + 0.25 * Math.sin(now / 45) + 0.1 * Math.sin(now / 17);
      const len = (moving ? 3.2 : 0.8) * sc * flick;
      [0.38, 0.72].forEach((f) => {
        const fy = bodyTop + bodyH * f;
        const fg = c.createLinearGradient(L, 0, L - len, 0);
        fg.addColorStop(0, "#fff7ae"); fg.addColorStop(0.35, "#fb923c"); fg.addColorStop(1, "rgba(239,68,68,0)");
        c.fillStyle = fg;
        c.beginPath(); c.moveTo(L + 2, fy - 0.22 * vs); c.lineTo(L - len, fy); c.lineTo(L + 2, fy + 0.22 * vs); c.closePath(); c.fill();
      });
    }
    if (rear && sk.trail && moving) {
      for (let k = 0; k < 28; k++) {
        const px = L - (k + 1) * 0.9 * sc - ((s.x * 3 + k * 7) % 5) * 0.2 * sc;
        const py = bodyTop + bodyH * (((k * 0.618) % 1) * 0.9 + 0.05);
        c.fillStyle = k % 3 ? rgba("#e9d5ff", 0.9 - k * 0.03) : rgba("#67e8f9", 0.9 - k * 0.03);
        c.beginPath(); c.arc(px, py, Math.max(1.2, 0.12 * vs * (1 - k / 30)), 0, 7); c.fill();
      }
    }

    // ---------- 车体轮廓 ----------
    c.save();
    c.beginPath();
    if (rear) { c.moveTo(L + nose, bodyTop); c.lineTo(R - r, bodyTop); }
    else { c.moveTo(L + r, bodyTop); c.lineTo(front ? R - nose : R - r, bodyTop); }
    if (front) {
      c.bezierCurveTo(R - nose * 0.35, bodyTop, R, bodyTop + bodyH * tip * 0.55, R, bodyTop + bodyH * tip);
      c.lineTo(pointed ? R - nose * 0.12 : R, bodyBot);
    } else {
      c.quadraticCurveTo(R, bodyTop, R, bodyTop + r);
      c.lineTo(R, bodyBot);
    }
    c.lineTo(rear && pointed ? L + nose * 0.12 : L, bodyBot);
    if (rear) {
      c.lineTo(L, bodyTop + bodyH * tip);
      c.bezierCurveTo(L, bodyTop + bodyH * tip * 0.55, L + nose * 0.35, bodyTop, L + nose, bodyTop);
    } else {
      c.lineTo(L, bodyTop + r);
      c.quadraticCurveTo(L, bodyTop, L + r, bodyTop);
    }
    c.closePath();
    const bg = c.createLinearGradient(0, bodyTop, 0, bodyBot);
    bg.addColorStop(0, sk.body[0]); bg.addColorStop(0.45, sk.body[1]); bg.addColorStop(0.8, sk.body[2]); bg.addColorStop(1, sk.body[3]);
    if (sk.glow && (sk.wheels === "maglev" || sk.wheels === "hover" || levitate)) { c.shadowColor = sk.glow; c.shadowBlur = 14; }
    c.fillStyle = bg;
    c.fill();
    c.shadowBlur = 0;
    c.clip();

    // 车顶
    c.fillStyle = sk.roof;
    c.fillRect(x0, bodyTop, carW, 0.22 * vs);
    // 老式地铁：下半截另一种颜色（双色漆）
    if (sk.lower) {
      c.fillStyle = sk.lower;
      c.fillRect(x0, winBot + 0.15 * vs, carW, bodyBot - winBot);
    }

    // ---------- 车窗（乘客在窗里） ----------
    const half = (DOOR_W / 2) * sc;
    const gapM = Math.max(3, 0.25 * sc);
    const cabEdge = Math.max(nose * 1.35, 1.6 * sc);
    let wins = [];
    let wTop = winTop, wBot = winBot, wRad = 0.12 * vs;
    if (sk.windows === "band") {
      // 整条全景窗
      wTop = winTop - 0.12 * vs; wBot = winBot + 0.08 * vs; wRad = 0.3 * vs;
      wins = [[rear ? x0 + cabEdge : x0 + 0.4 * sc, front ? x1 - cabEdge : x1 - 0.4 * sc]];
    } else {
      const edges = [x0 + (front || rear ? 0 : 0.3 * sc), ...DOOR_POS.flatMap((f) => [x0 + carW * f - half, x0 + carW * f + half]), x1 - 0.3 * sc];
      for (let k = 0; k < edges.length; k += 2) {
        let a = edges[k] + gapM, b = edges[k + 1] - gapM;
        if (front && k === edges.length - 2) b = Math.min(b, x1 - cabEdge);
        if (rear && k === 0) a = Math.max(a, x0 + cabEdge);
        if (b - a <= 6) continue;
        if (sk.windows === "small") {
          // 老式：一格一格的小窗
          const n = Math.max(1, Math.round((b - a) / (1.6 * sc)));
          const w = (b - a - gapM * (n - 1)) / n;
          for (let j = 0; j < n; j++) wins.push([a + j * (w + gapM), a + j * (w + gapM) + w]);
        } else wins.push([a, b]);
      }
      if (sk.windows === "small") { wTop = winTop + 0.08 * vs; wBot = winBot - 0.04 * vs; wRad = 0.22 * vs; }
    }
    c.save();
    c.beginPath();
    wins.forEach(([a, b]) => roundRect(c, a, wTop, b - a, wBot - wTop, wRad, true));
    const wg = c.createLinearGradient(0, wTop, 0, wBot);
    wg.addColorStop(0, "#fff4cf"); wg.addColorStop(0.35, "#e9e2c8"); wg.addColorStop(1, "#b8b29d");
    c.fillStyle = wg;
    c.fill();
    c.clip();
    const heads = Math.round(18 * fill);
    for (let k = 0; k < heads; k++) {
      const hx = x0 + carW * ((k * 0.618 + i * 0.37) % 1);
      const hr = 0.2 * vs;
      const hy = winBot - hr * (1.2 + ((k * 7) % 3) * 0.25);
      c.fillStyle = ["#ff7043", "#42a5f5", "#ab47bc", "#66bb6a", "#ffca28", "#26c6da"][(k + i) % 6];
      c.fillRect(hx - hr * 1.1, hy + hr * 0.7, hr * 2.2, hr * 2);
      c.fillStyle = "#f6cfa8";
      c.beginPath(); c.arc(hx, hy, hr * 0.8, 0, 7); c.fill();
      c.fillStyle = ["#2b1d16", "#151515", "#5d4037"][(k + i) % 3];
      c.beginPath(); c.arc(hx, hy - hr * 0.15, hr * 0.82, Math.PI, 0); c.fill();
    }
    const tint = sk.glass || ["#0f2c45", "#1f4a63"];
    const tg = c.createLinearGradient(0, wTop, 0, wBot);
    tg.addColorStop(0, rgba(tint[0], 0.86)); tg.addColorStop(1, rgba(tint[1], 0.5));
    c.fillStyle = tg;
    c.fillRect(x0, wTop, carW, wBot - wTop);
    // 车窗倒映着沿线的天空，随列车前进慢慢滑动；隧道里没有倒影
    if (o.view && coverReady(o.view)) {
      c.globalAlpha = 0.6; c.globalCompositeOperation = "screen";
      coverStrip(c, o.view, { x: x0, w: carW, y: wTop, bottom: wBot, scale: (wBot - wTop) / 190, base: 440, shift: ((s.x / 900) * 6 + i * 0.23 + 0.6) * ART_W * ((wBot - wTop) / 190) });
      c.globalAlpha = 1; c.globalCompositeOperation = "source-over";
    }
    c.fillStyle = "rgba(255,255,255,.22)";
    c.beginPath();
    wins.forEach(([a, b]) => {
      const w = Math.min(b - a, 3 * sc);
      c.moveTo(a + w * 0.15, wTop); c.lineTo(a + w * 0.35, wTop); c.lineTo(a + w * 0.15, wBot); c.lineTo(a - w * 0.05, wBot);
    });
    c.fill();
    c.restore();
    c.strokeStyle = sk.glow ? rgba(sk.glow, 0.8) : "rgba(60,70,90,.55)";
    c.lineWidth = sk.glow ? 2 : 1.5;
    wins.forEach(([a, b]) => { roundRect(c, a, wTop, b - a, wBot - wTop, wRad); c.stroke(); });

    // ---------- 腰带、灯带、铆钉 ----------
    if (sk.lower) {
      c.fillStyle = stripeCol;
      c.fillRect(x0, winBot + 0.1 * vs, carW, 0.09 * vs);
    } else {
      c.fillStyle = stripeCol;
      c.fillRect(x0, winBot + 0.22 * vs, carW, (sk.glow ? 0.2 : 0.34) * vs);
      if (sk.accent) { c.fillStyle = sk.accent; c.fillRect(x0, winBot + 0.56 * vs, carW, Math.max(2, 0.1 * vs)); }
      else c.fillRect(x0, wTop - 0.16 * vs, carW, 0.07 * vs);
    }
    if (sk.glow) {
      c.save();
      c.shadowColor = sk.glow; c.shadowBlur = 12;
      c.fillStyle = sk.glow;
      c.fillRect(x0, winBot + 0.5 * vs, carW, Math.max(2, 0.07 * vs));
      c.restore();
    }
    if (sk.rivets) {
      c.fillStyle = "rgba(60,45,25,.45)";
      for (let m = 0.4; m < CAR_LEN; m += 0.9) {
        [bodyTop + 0.36 * vs, bodyBot - 0.14 * vs].forEach((ry) => {
          c.beginPath(); c.arc(x0 + m * sc, ry, Math.max(1, 0.045 * vs), 0, 7); c.fill();
        });
      }
    }

    // ---------- 车门 ----------
    DOOR_POS.forEach((f) => {
      const cx = x0 + carW * f;
      const slide = half * doorOpen;
      c.fillStyle = "#fff0c2";
      c.fillRect(cx - half, doorTop, half * 2, bodyBot - doorTop);
      [cx - half - slide, cx + slide].forEach((lx) => {
        const dg = c.createLinearGradient(0, doorTop, 0, bodyBot);
        if (sk.lower) { dg.addColorStop(0, sk.body[1]); dg.addColorStop(0.62, sk.body[2]); dg.addColorStop(0.62, sk.lower); dg.addColorStop(1, sk.lower); }
        else { dg.addColorStop(0, sk.body[0]); dg.addColorStop(1, sk.body[2]); }
        c.fillStyle = dg;
        c.fillRect(lx, doorTop, half, bodyBot - doorTop);
        c.fillStyle = sk.glass ? sk.glass[0] : "#33465f";
        roundRect(c, lx + half * 0.2, winTop, half * 0.6, (winBot - winTop) * (sk.windows === "small" ? 0.8 : 1.1), 0.08 * vs);
        c.fill();
      });
      if (sk.accent) { // 腰带从车门上连续穿过去
        [cx - half - slide, cx + slide].forEach((lx) => {
          c.fillStyle = stripeCol; c.fillRect(lx, winBot + 0.22 * vs, half, 0.34 * vs);
          c.fillStyle = sk.accent; c.fillRect(lx, winBot + 0.56 * vs, half, Math.max(2, 0.1 * vs));
        });
      }
      c.fillStyle = sk.glow ? rgba(sk.glow, 0.7) : "rgba(60,70,90,.6)";
      c.fillRect(cx - half - 1, doorTop, 2, bodyBot - doorTop);
      c.fillRect(cx + half - 1, doorTop, 2, bodyBot - doorTop);
      if (doorOpen < 0.05) c.fillRect(cx - 0.5, doorTop, 1, bodyBot - doorTop);
      c.fillStyle = doorOpen > 0.02 ? "#ffb300" : "#6b7380";
      c.fillRect(cx - half * 0.35, doorTop - 0.16 * vs, half * 0.7, 0.08 * vs);
    });

    // ---------- 驾驶室 ----------
    const drawCab = (dir) => {
      const ex = dir > 0 ? R : L;
      if (sk.windows === "small") {
        // 老式：方方的驾驶室侧窗 + 前脸圆车灯
        c.fillStyle = "#24303e";
        roundRect(c, Math.min(ex - dir * 1.5 * sc, ex - dir * 0.3 * sc), winTop - 0.1 * vs, 1.2 * sc, winBot - winTop, 0.1 * vs);
        c.fill();
        const ly = bodyBot - 0.62 * vs;
        c.fillStyle = "#3b3b3b";
        c.beginPath(); c.arc(ex - dir * 0.12 * sc, ly, Math.max(4, 0.24 * vs), 0, 7); c.fill();
        c.fillStyle = dir > 0 ? "#fff7c2" : "#ff1744";
        c.beginPath(); c.arc(ex - dir * 0.12 * sc, ly, Math.max(3, 0.17 * vs), 0, 7); c.fill();
        return;
      }
      c.fillStyle = sk.glass ? sk.glass[0] : "#121a26";
      c.beginPath();
      c.moveTo(ex - dir * nose * 1.25, bodyTop + 0.3 * vs);
      c.lineTo(ex - dir * nose * 0.45, bodyTop + 0.3 * vs);
      c.quadraticCurveTo(ex - dir * 0.15 * sc, bodyTop + bodyH * 0.25, ex - dir * 0.05 * sc, Math.min(bodyTop + bodyH * tip, winBot + 0.1 * vs));
      c.lineTo(ex - dir * nose * 1.25, winBot + 0.1 * vs);
      c.closePath();
      c.fill();
      c.fillStyle = "rgba(255,255,255,.18)";
      c.beginPath();
      c.moveTo(ex - dir * nose * 1.1, bodyTop + 0.4 * vs);
      c.lineTo(ex - dir * nose * 0.75, bodyTop + 0.4 * vs);
      c.lineTo(ex - dir * nose * 1.0, winBot);
      c.lineTo(ex - dir * nose * 1.15, winBot);
      c.closePath();
      c.fill();
      const ly = bodyBot - (pointed ? 0.35 : 0.5) * vs;
      c.fillStyle = dir > 0 ? (sk.led === "cyan" ? "#cffafe" : "#fffde7") : "#ff1744";
      c.beginPath();
      c.ellipse(ex - dir * (pointed ? 0.9 : 0.25) * sc, ly, Math.max(2.5, (pointed ? 0.35 : 0.12) * sc), Math.max(3, 0.08 * vs), 0, 0, 7);
      c.fill();
      c.fillStyle = sk.glow ? sk.body[3] : stripeCol;
      c.fillRect(Math.min(ex, ex - dir * nose * 1.3), bodyBot - 0.3 * vs, nose * 1.3, 0.3 * vs);
    };
    if (front) drawCab(1);
    if (rear) drawCab(-1);
    // 夕阳照在车身上：上沿一道金边、下半截发暗；和封面里的列车一样有立体感
    const sun = c.createLinearGradient(0, bodyTop, 0, bodyBot);
    sun.addColorStop(0, "rgba(255,214,150,.6)"); sun.addColorStop(0.09, "rgba(255,240,215,.14)");
    sun.addColorStop(0.55, "rgba(255,255,255,0)"); sun.addColorStop(0.8, "rgba(40,30,70,.08)"); sun.addColorStop(1, "rgba(20,22,56,.42)");
    c.fillStyle = sun; c.fillRect(x0, bodyTop, carW, bodyH);
    c.fillStyle = "rgba(255,255,255,.5)"; c.fillRect(x0, bodyTop + 0.24 * vs, carW, Math.max(1, 0.035 * vs));
    c.restore();

    // 星际：车体发光描边
    if (sk.wheels === "hover") {
      c.save();
      c.strokeStyle = rgba(sk.glow, 0.85); c.lineWidth = 1.5; c.shadowColor = sk.glow; c.shadowBlur = 10;
      c.beginPath(); c.moveTo(x0 + (rear ? nose : 0), bodyTop + 1); c.lineTo(x1 - (front ? nose : 0), bodyTop + 1); c.stroke();
      c.restore();
    }

    // ---------- 车顶：空调 / 老式通风器 / 尾翼 ----------
    if (sk.ac) {
      c.fillStyle = sk.glow ? sk.body[2] : "#7d8695";
      const acH = (sk.glow ? 0.18 : 0.3) * vs;
      roundRect(c, x0 + carW * 0.18, bodyTop - acH + 2, carW * 0.22, acH, 4); c.fill();
      roundRect(c, x0 + carW * 0.6, bodyTop - acH + 2, carW * 0.22, acH, 4); c.fill();
    } else if (sk.rivets) {
      c.fillStyle = "#6b5a48";
      [0.22, 0.5, 0.78].forEach((f) => {
        c.beginPath(); c.ellipse(x0 + carW * f, bodyTop + 1, 0.5 * sc, 0.16 * vs, 0, Math.PI, 0); c.fill();
      });
    }
    if (sk.fins && (front || rear)) {
      const dir = front ? 1 : -1, ex = front ? R : L;
      c.fillStyle = sk.stripe;
      c.beginPath();
      c.moveTo(ex - dir * nose * 1.1, bodyTop + 2);
      c.lineTo(ex - dir * nose * 1.9, bodyTop - 0.75 * vs);
      c.lineTo(ex - dir * nose * 1.55, bodyTop + 2);
      c.closePath(); c.fill();
    }
    // 受电弓
    if ((i === 1 || i === 4) && sk.panto !== "none") {
      const px = x0 + carW * 0.5;
      c.strokeStyle = "#3c4350";
      c.lineWidth = 2.5;
      c.beginPath();
      if (sk.panto === "diamond") {
        const mid = (bodyTop + wireY) / 2;
        c.moveTo(px, bodyTop - 0.05 * vs); c.lineTo(px - 0.9 * sc, mid); c.lineTo(px, wireY + 3);
        c.lineTo(px + 0.9 * sc, mid); c.closePath();
      } else {
        c.moveTo(px - 1.2 * sc, bodyTop - 0.05 * vs);
        c.lineTo(px + 0.4 * sc, (bodyTop + wireY) / 2);
        c.lineTo(px - 0.4 * sc, wireY + 2);
      }
      c.stroke();
      c.fillStyle = "#3c4350";
      c.fillRect(px - 1.1 * sc, wireY, 1.6 * sc, 3);
    }
    // 车厢连接处
    if (!rear) {
      c.fillStyle = sk.glow ? rgba(sk.glow, 0.6) : "#3b414d";
      c.fillRect(x0 - 3, bodyTop + 0.45 * vs, 5, bodyH - 0.6 * vs);
    }

    // ---------- 走行部：转向架 / 裙板 / 磁悬浮 / 悬浮推进 / 悬挂式单轨 ----------
    if (sk.wheels === "suspend") {
      // 每节车两组吊臂，从车顶伸进轨道梁；吊臂旁边是减震器，车厢吊得稳稳的
      const slot = bodyTop - BEAM[1] * vs;
      [0.2, 0.8].forEach((f) => {
        const px = x0 + carW * f, w = 0.95 * sc;
        c.fillStyle = "#46556a"; c.beginPath();
        c.moveTo(px - w * 0.45, slot - 1); c.lineTo(px + w * 0.45, slot - 1); c.lineTo(px + w, bodyTop + 2); c.lineTo(px - w, bodyTop + 2); c.closePath(); c.fill();
        c.fillStyle = "#8c9bb0"; c.fillRect(px - w * 0.16, slot, w * 0.32, bodyTop - slot);
        c.strokeStyle = "#ffb300"; c.lineWidth = Math.max(2, 0.09 * vs);
        [-1, 1].forEach((d) => { c.beginPath(); c.moveTo(px + d * w * 0.7, slot); c.lineTo(px + d * w * 1.7, bodyTop + 1); c.stroke(); });
      });
      // 车底：一条圆滑的底边和一排看得见脚下风景的玻璃地板
      const a = x0 + (rear ? nose * 0.45 : 3), b = x1 - (front ? nose * 0.45 : 3);
      c.fillStyle = "#5a6a86"; roundRect(c, a, bodyBot - 2, b - a, 0.3 * vs, 0.15 * vs); c.fill();
      c.fillStyle = "#9fe3ff";
      for (let k = 0; k < 4; k++) c.fillRect(a + (b - a) * (0.08 + k * 0.23), bodyBot + 0.1 * vs, (b - a) * 0.14, Math.max(1.5, 0.08 * vs));
    } else if (sk.wheels === "bogie" || sk.wheels === "skirt") {
      [0.17, 0.83].forEach((f) => {
        const bx = x0 + carW * f;
        c.fillStyle = "#2b2f38";
        const bw = Math.max(3 * sc, 0.42 * vs * 4.4);
        roundRect(c, bx - bw / 2, bodyBot, bw, 0.45 * vs, 3); c.fill();
        const wr = 0.42 * vs, dx = Math.max(0.95 * sc, wr * 1.15);
        [-1, 1].forEach((d) => {
          const wx = bx + d * dx, wy = ty - wr;
          c.fillStyle = "#1a1d23";
          c.beginPath(); c.arc(wx, wy, wr, 0, 7); c.fill();
          c.strokeStyle = sk.rivets ? "#a0815a" : "#8c93a0";
          c.lineWidth = 1.5;
          const ang = -(s.x / 0.42) % (Math.PI * 2);
          c.beginPath();
          c.moveTo(wx + Math.cos(ang) * wr * 0.75, wy + Math.sin(ang) * wr * 0.75);
          c.lineTo(wx - Math.cos(ang) * wr * 0.75, wy - Math.sin(ang) * wr * 0.75);
          c.stroke();
          c.fillStyle = sk.rivets ? "#a0815a" : "#8c93a0";
          c.beginPath(); c.arc(wx, wy, wr * 0.25, 0, 7); c.fill();
        });
      });
      c.fillStyle = "#3a3f4b";
      c.fillRect(x0 + carW * 0.3, bodyBot, carW * 0.4, 0.32 * vs);
      if (sk.wheels === "skirt") {
        // 裙板盖住大半个车轮，看起来更流线
        const sg = c.createLinearGradient(0, bodyBot, 0, ty);
        sg.addColorStop(0, sk.body[3]); sg.addColorStop(1, sk.body[2]);
        c.fillStyle = sg;
        c.fillRect(x0 + (rear ? nose * 0.3 : 0), bodyBot - 1, carW - (front ? nose * 0.3 : 0) - (rear ? nose * 0.3 : 0), (ty - bodyBot) * 0.6);
        c.fillStyle = sk.glow;
        c.fillRect(x0 + (rear ? nose * 0.3 : 0), bodyBot + (ty - bodyBot) * 0.6 - 2, carW - (front ? nose * 0.3 : 0) - (rear ? nose * 0.3 : 0), 2);
      }
    } else if (levitate) {
      // 磁悬浮列车：车底是一排悬浮架（电磁铁），和轨道之间留一道发光的磁隙——整列车都浮在轨道上
      const pulse = 0.6 + 0.4 * Math.sin(now / 140 + i * 0.9);
      const a = x0 + (rear ? nose * 0.35 : 2), b = x1 - (front ? nose * 0.35 : 2);
      const skidBot = ty - 0.52 * vs; // 悬浮架底部，离轨面还有一道缝
      // 轨道上的影子：车浮起来，影子淡淡地落在轨面上
      c.fillStyle = "rgba(0,0,0,.28)";
      c.beginPath(); c.ellipse((a + b) / 2, ty + 0.05 * vs, (b - a) / 2, 0.12 * vs, 0, 0, 7); c.fill();
      // 车底裙边
      c.fillStyle = sk.body[3];
      c.fillRect(a, bodyBot - 2, b - a, 0.2 * vs);
      // 悬浮架：每节车 4 个，深灰色电磁铁，底面一条亮蓝色
      const n = 4, gap = 0.5 * sc, mw = (b - a - gap * (n + 1)) / n;
      for (let k = 0; k < n; k++) {
        const mx = a + gap + k * (mw + gap);
        const mg = c.createLinearGradient(0, bodyBot, 0, skidBot);
        mg.addColorStop(0, "#4b5563"); mg.addColorStop(1, "#1f2937");
        c.fillStyle = mg;
        roundRect(c, mx, bodyBot + 0.1 * vs, mw, skidBot - bodyBot - 0.1 * vs, 4); c.fill();
        c.fillStyle = rgba(sk.glow, 0.95);
        c.fillRect(mx + 2, skidBot - 2.5, mw - 4, 2.5);
        // 磁隙：悬浮架和轨道之间发光，中间有一闪一闪的磁力线
        const fg = c.createLinearGradient(0, skidBot, 0, ty);
        fg.addColorStop(0, rgba(sk.glow, 0.9 * pulse)); fg.addColorStop(0.55, rgba(sk.glow, 0.35 * pulse)); fg.addColorStop(1, rgba(sk.glow, 0.75 * pulse));
        c.fillStyle = fg;
        c.fillRect(mx + 3, skidBot, mw - 6, ty - skidBot - 1);
        c.strokeStyle = rgba("#ffffff", 0.9 * pulse);
        c.lineWidth = 1.5;
        const waves = Math.max(2, Math.round(mw / (1.4 * sc)));
        for (let w = 0; w < waves; w++) {
          const wx = mx + (w + 0.5) * (mw / waves), ph = Math.sin(now / 90 + w * 1.7 + k + i) * 0.5 + 0.5;
          c.beginPath();
          c.moveTo(wx, skidBot + 1);
          c.quadraticCurveTo(wx + (ph - 0.5) * 0.6 * sc, (skidBot + ty) / 2, wx, ty - 2);
          c.stroke();
        }
      }
    } else {
      // 磁悬浮 / 悬浮：没有车轮，车底一条发光带
      const pulse = 0.65 + 0.35 * Math.sin(now / 160 + i);
      const gy = bodyBot, gh = o.bodyBot - bodyBot + 0.5 * vs;
      const lg = c.createLinearGradient(0, gy, 0, gy + gh);
      lg.addColorStop(0, rgba(sk.glow, 0.85 * pulse)); lg.addColorStop(1, rgba(sk.glow, 0));
      c.fillStyle = lg;
      c.fillRect(x0 + (rear ? nose * 0.4 : 2), gy, carW - (front ? nose * 0.4 : 2) - (rear ? nose * 0.4 : 2), gh);
      c.fillStyle = sk.body[3];
      c.fillRect(x0 + (rear ? nose * 0.3 : 0), bodyBot - 2, carW - (front ? nose * 0.3 : 0) - (rear ? nose * 0.3 : 0), 0.22 * vs);
      if (sk.wheels === "hover") {
        [0.25, 0.75].forEach((f) => {
          const px = x0 + carW * f;
          const rg = c.createRadialGradient(px, bodyBot + 0.2 * vs, 0, px, bodyBot + 0.2 * vs, 1.6 * sc);
          rg.addColorStop(0, rgba("#67e8f9", 0.9 * pulse)); rg.addColorStop(1, rgba("#67e8f9", 0));
          c.fillStyle = rg;
          c.beginPath(); c.ellipse(px, bodyBot + 0.2 * vs, 1.6 * sc, 0.35 * vs, 0, 0, 7); c.fill();
        });
      }
    }

    // ---------- 车头显示屏 + 车灯光束 ----------
    if (front) {
      const ex = R;
      const ledW = 3.2 * sc, ledH = 0.32 * vs;
      const lx = ex - Math.max(nose * 1.25, 1.8 * sc) - ledW * 0.1, ly = bodyTop + 0.02 * vs + ledH * 0.1;
      const roller = sk.led === "roller";
      c.fillStyle = roller ? "#f5efdc" : sk.led === "cyan" ? "#03121f" : "#0b0b0b";
      roundRect(c, lx - ledW, ly, ledW, ledH, 3); c.fill();
      if (roller) { c.strokeStyle = "#5b4a3a"; c.lineWidth = 1.5; c.stroke(); }
      c.fillStyle = roller ? "#1f1f1f" : sk.led === "cyan" ? "#22d3ee" : "#ffb300";
      c.font = `bold ${Math.max(9, ledH * 0.75)}px "PingFang SC","Microsoft YaHei",sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle";
      T(c, line.suspended ? terminal : `${line.id}号线 ${terminal}`, lx - ledW / 2, ly + ledH / 2 + 1, ledW - 6);
      if (moving) {
        const col = sk.led === "cyan" ? "207,250,254" : "255,250,210";
        const beam = c.createLinearGradient(ex, 0, ex + 14 * sc, 0);
        beam.addColorStop(0, `rgba(${col},.35)`); beam.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = beam;
        c.beginPath();
        c.moveTo(ex, bodyBot - 0.6 * vs); c.lineTo(ex + 14 * sc, bodyBot - 1.6 * vs);
        c.lineTo(ex + 14 * sc, ty + 0.2 * vs); c.lineTo(ex, bodyBot - 0.35 * vs);
        c.closePath(); c.fill();
      }
    }
  }

  // 车头对准箭头
  const hx = X(s.x);
  c.fillStyle = "#00e676";
  c.strokeStyle = "#0b3d23";
  c.lineWidth = 2;
  const ay = o.bodyTop - 0.55 * vs - 14;
  c.beginPath();
  c.moveTo(hx, ay + 14); c.lineTo(hx - 10, ay); c.lineTo(hx + 10, ay);
  c.closePath(); c.fill(); c.stroke();
}

// 列车进化里的车型预览：画一节车头
export function drawTrainPreview(c, W, H, skin, line) {
  c.clearRect(0, 0, W, H);
  const sc = W / (CAR_LEN * 1.15), vs = H / 4.6;
  const ty = H - 0.15 * vs, bodyBot = ty - 0.95 * vs, bodyTop = bodyBot - 2.95 * vs;
  const s = { x: CAR_LEN, v: 0, door: 0, load: 260 };
  const X = (m) => W * 0.04 + m * sc;
  if (skin.wheels === "suspend") {
    const o = { X, sc, vs, ty, bodyTop: bodyTop + 0.6 * vs, bodyBot: bodyBot + 0.6 * vs };
    drawBeam(c, W, H, s, { ...o, headX: X(s.x) });
    drawTrain(c, W, H, s, { ...o, line, terminal: "终点站", doorsOpen: 0, skin, onlyFront: true, view: "dusk" });
    return;
  }
  c.fillStyle = "#2c3240"; c.fillRect(0, ty, W, H); c.fillStyle = "#ffd9a0"; c.fillRect(0, ty - 2, W, 3);
  drawTrain(c, W, H, s, { X, sc, vs, ty, bodyTop, bodyBot, wireY: bodyTop - 0.6 * vs, line, terminal: "终点站", doorsOpen: 0, skin, onlyFront: true, view: "dusk" });
}
