// 封面美术：从首页封面原画里取出的天空、霞光云、合肥天际线和湖面（scripts/bake-cover.py 生成）。
// 站台壁画的天空用 dusk / day / nightSky；各条线路的风景（scripts/paint-scenery.py 生成）开到了才下载。
export const ART = {
  dusk: "/art/dusk.webp", day: "/art/day.webp", nightSky: "/art/night.webp", swan: "/art/dusk.webp",
  chaohu: "/art/line/chaohu.webp", shushan: "/art/line/shushan.webp", fields: "/art/line/fields.webp",
  autumn: "/art/line/autumn.webp", night: "/art/line/night.webp", blossom: "/art/line/blossom.webp", tunnel: "/art/line/tunnel.webp",
  guanggu: "/art/line/guanggu.webp", shonan: "/art/line/shonan.webp", wupper: "/art/line/wupper.webp", // 空中单轨线
};
// 画的最顶上一行的颜色（画面更高时往上接着涂）和地平线附近的颜色（画还没下载好时用）
const TONE = {
  dusk: ["#006b8c", "#ffb27d"], swan: ["#006b8c", "#ffb27d"], day: ["#0a86c2", "#d8eef6"], nightSky: ["#1d2d55", "#3c4a80"],
  chaohu: ["#1681ba", "#f1bd94"], shushan: ["#0069bc", "#bfe6ea"], fields: ["#0174c6", "#f3e9c0"], autumn: ["#1376a4", "#f0c080"],
  night: ["#050e3b", "#60539d"], blossom: ["#1687d4", "#f4d3de"], tunnel: ["#0a1a2a", "#33485a"],
  guanggu: ["#0175c9", "#d5eef0"], shonan: ["#1380c7", "#ffdcc0"], wupper: ["#2187bd", "#f6e2b4"],
};
export const ART_W = 1652, ART_H = 688;
export const ART_SKY = 452; // 这一行以上只有天空和云（再往下是楼）
const imgs = {}, retryAt = {};

export function loadCover(keys = ["dusk", "day", "nightSky"]) {
  if (typeof Image === "undefined") return;
  keys.forEach((k) => {
    if (imgs[k] || Date.now() < (retryAt[k] || 0)) return;
    const im = imgs[k] = new Image();
    im.decoding = "async";
    im.onerror = () => { delete imgs[k]; retryAt[k] = Date.now() + 5000; }; // 网络不好时先用渐变色代替，5 秒后再试
    im.src = ART[k];
  });
}
export function coverReady(k) {
  const im = imgs[k];
  return !!(im && im.complete && im.naturalWidth);
}

// 在 x..x+w、y..bottom 的范围里铺一条风景：图片左右两头接得上，可以无限延伸。
// scale 每个原图像素画多大；shift 向左滚动了多少像素；base 原图的哪一行对齐 bottom。
export function coverStrip(c, k, { x = 0, w, y = 0, bottom, scale, shift = 0, base = ART_H }) {
  if (!coverReady(k)) {
    const g = c.createLinearGradient(0, y, 0, bottom);
    g.addColorStop(0, TONE[k][0]); g.addColorStop(0.85, TONE[k][1]);
    c.fillStyle = g; c.fillRect(x, y, w, bottom - y);
    return false;
  }
  const im = imgs[k], tw = ART_W * scale;
  const sh = Math.min(base, (bottom - y) / scale), dy = bottom - sh * scale;
  c.save();
  c.beginPath(); c.rect(x, y, w, bottom - y); c.clip();
  if (dy > y) { // 画面比原画还高：上面接着天空最顶上的颜色
    c.fillStyle = TONE[k][0];
    c.fillRect(x, y, w, dy - y + 1);
  }
  const first = Math.floor(shift / tw);
  for (let i = first; ; i++) {
    const px = x + i * tw - shift;
    if (px > x + w) break;
    c.drawImage(im, 0, base - sh, ART_W, sh, px - 0.5, dy, tw + 1, sh * scale);
  }
  c.restore();
  return true;
}
