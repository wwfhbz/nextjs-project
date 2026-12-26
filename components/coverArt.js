// 封面美术：从首页封面原画里取出的天空、霞光云、合肥天际线和湖面（scripts/bake-cover.py 生成）。
// 游戏里的高架桥背景、站台壁画的天空、车窗上的倒影都用它，保证和封面是同一种画风。
export const ART = { dusk: "/art/dusk.webp", day: "/art/day.webp", night: "/art/night.webp" };
export const ART_W = 1652, ART_H = 688;
export const ART_SKY = 452; // 这一行以上只有天空和云（再往下是楼）
const imgs = {};

export function loadCover() {
  if (typeof Image === "undefined") return;
  Object.keys(ART).forEach((k) => {
    if (imgs[k]) return;
    const im = imgs[k] = new Image();
    im.decoding = "async";
    im.onerror = () => { delete imgs[k]; }; // 网络不好时先用渐变色代替，下次再试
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
  if (!coverReady(k)) return false;
  const im = imgs[k], tw = ART_W * scale;
  const sh = Math.min(base, (bottom - y) / scale), dy = bottom - sh * scale;
  c.save();
  c.beginPath(); c.rect(x, y, w, bottom - y); c.clip();
  if (dy > y) { // 画面比原画还高：上面接着天空最顶上的颜色
    c.fillStyle = { dusk: "#006b8c", day: "#0a86c2", night: "#1d2d55" }[k];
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
