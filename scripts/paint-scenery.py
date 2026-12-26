"""给每条线路画一幅沿线风景，输出 public/art/line/*.webp（左右两头接得上，可以无限延伸）。
云、楼群取自封面原画 public/last-light.webp 再按时段重新上色；山、树、水、房子用同一套笔触画出来，
保证几幅画和封面是同一种画风。要改风景就改最下面的 SCENES，然后重新运行：
  python3 scripts/paint-scenery.py [名字…]     需要 pillow、numpy、opencv-python-headless"""
import sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent.parent / "public"
S = 2                      # 先画两倍大再缩小，边缘才细腻
W, H = 1652 * S, 688 * S
cover = np.asarray(Image.open(root / "last-light.webp").convert("RGB")).astype(np.float32)


def rgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32)


def ramp(cols, t):
    """cols 从暗到亮，t 0..1"""
    cs = np.stack([rgb(c) if isinstance(c, str) else c for c in cols])
    t = np.clip(np.asarray(t, np.float32), 0, 1) * (len(cs) - 1)
    i = np.minimum(t.astype(int), len(cs) - 2)
    f = (t - i)[..., None]
    f = f * f * (3 - 2 * f)
    return cs[i] * (1 - f) + cs[i + 1] * f


def mix(a, b, t):
    a, b = (rgb(x) if isinstance(x, str) else x for x in (a, b))
    return a * (1 - t) + b * t


class Paint:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)
        self.im = np.zeros((H, W, 3), np.float32)

    # ---- 基本笔触（超出右边的部分从左边接着画）----
    def _wrap(self, x, reach):
        x = x % W
        return [x] + ([x - W] if x + reach > W else []) + ([x + W] if x - reach < 0 else [])

    def dab(self, x, y, a, b, ang, col):
        col = tuple(float(v) for v in col)
        for px in self._wrap(x, max(a, b) + 2):
            cv2.ellipse(self.im, (int(px * 8), int(y * 8)), (max(4, int(a * 8)), max(4, int(b * 8))), ang, 0, 360, col, -1, cv2.LINE_AA, 3)

    def poly(self, pts, col):
        pts = np.asarray(pts, np.float32)
        base = np.floor(pts[:, 0].min() / W) * W
        pts = pts - [base, 0]
        for off in ([0, -W] if pts[:, 0].max() > W else [0]):
            cv2.fillPoly(self.im, [((pts + [off, 0]) * 8).astype(np.int32)], tuple(float(v) for v in (rgb(col) if isinstance(col, str) else col)), cv2.LINE_AA, 3)

    def quad_shade(self, x0, y0, x1, y1, top, bottom):
        """竖向渐变的方块（墙面）"""
        n = max(2, int((y1 - y0) / 6))
        for i in range(n):
            a, b = y0 + (y1 - y0) * i / n, y0 + (y1 - y0) * (i + 1) / n + 1
            self.poly([(x0, a), (x1, a), (x1, b), (x0, b)], mix(top, bottom, i / (n - 1)))

    def noise(self, step, rows=1):
        """横向首尾相接的平滑噪声 -1..1"""
        n = max(3, round(W / step))
        g = self.r.uniform(-1, 1, (rows, n)).astype(np.float32)
        g = np.concatenate([g[:, -2:], g, g[:, :2]], 1)
        big = cv2.resize(g, (int(W * (n + 4) / n), H if rows > 1 else 1), interpolation=cv2.INTER_CUBIC)
        o = int(W * 2 / n)
        return big[:, o:o + W] if rows > 1 else big[0, o:o + W]

    # ---- 天空和云 ----
    def sky(self, cols, bottom):
        y = np.linspace(0, 1, bottom * S)[:, None]
        t = y + 0.02 * self.noise(500 * S, 7)[:bottom * S]
        self.im[:bottom * S] = ramp(cols, t)
        self.im[bottom * S:] = rgb(cols[-1])

    def glow(self, x, y, rad, col, a):
        yy, xx = np.mgrid[:H, :W].astype(np.float32)
        dx = np.abs(xx - x * S); dx = np.minimum(dx, W - dx)
        d = np.sqrt(dx ** 2 + ((yy - y * S) * 1.5) ** 2) / (rad * S)
        k = (a * np.exp(-d * d * 2.4))[..., None]
        self.im = 255 - (255 - self.im) * (1 - k * rgb(col) / 255)

    def cloud(self, piece, x, y, scale, cols, flip=False, alpha=1.0):
        tex, al = CLOUDS[piece]
        w, h = int(tex.shape[1] * scale * S), int(tex.shape[0] * scale * S)
        t = cv2.resize(tex, (w, h), interpolation=cv2.INTER_CUBIC)
        a = np.clip(cv2.resize(al, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1) * alpha
        if flip: t, a = t[:, ::-1], a[:, ::-1]
        self.stamp(ramp(cols, t), a, x, y)

    def bank(self, x, y, k, cols, alpha=1.0):
        """一大团云：左右两半叠在一起，大小不同就不会对称"""
        self.cloud("low", x + 205 * k, y - 22 * k, k * 1.18, cols, True, alpha)
        self.cloud("low", x, y, k, cols, False, alpha)

    def stamp(self, tex, a, x, y):
        h, w = a.shape; x0, y0 = int(x * S) % W, int(y * S)
        ys = max(0, -y0); ye = min(h, H - y0)
        idx = (np.arange(w) + x0) % W
        reg = self.im[y0 + ys:y0 + ye][:, idx]
        k = a[ys:ye, :, None]
        reg = reg * (1 - k) + tex[ys:ye] * k
        self.im[y0 + ys:y0 + ye][:, idx] = reg

    def wisps(self, n, y0, y1, cols, a=0.7):
        lay = self.im.copy()
        for _ in range(n):
            x, y, L = self.r.uniform(0, W), self.r.uniform(y0, y1) * S, self.r.uniform(30, 110) * S
            for _ in range(int(L / 5)):
                dx = self.r.normal(0, 0.32)
                k = self.r.uniform(1.0, 3.6) * S * max(0.25, 1 - abs(dx))
                yy = y + self.r.normal(0, 2.2) * S - abs(np.cos(dx * 6)) * 2 * S
                self.dab(x + dx * L, yy, k * self.r.uniform(2, 4.5), k * 0.8, 0, ramp(cols, 0.75 - (yy - y) / (9 * S) + self.r.normal(0, .12)))
        self.im = lay * (1 - a) + self.im * a

    def stars(self, n, y1):
        for _ in range(n):
            k = self.r.uniform(.35, 1.1) * S
            self.dab(self.r.uniform(0, W), self.r.uniform(0, y1) * S, k, k, 0, mix("#8fb0ff", "#fffbe6", self.r.uniform()))

    # ---- 山、树、草、水 ----
    def ridge(self, y, amp, step, top, bottom, depth=120, rough=1.0):
        """远山：一条起伏的轮廓，上深下浅，像隔着一层雾"""
        line = (y + amp * (self.noise(step * S) + 0.35 * self.noise(step * S / 3) + 0.05 * rough * self.noise(step * S / 12))) * S
        yy = np.arange(H, dtype=np.float32)[:, None]
        m = np.clip(yy - line[None], 0, 1)[..., None]
        t = np.clip((yy - line[None]) / (depth * S), 0, 1) + 0.12 * self.noise(60 * S, 40)
        self.im = self.im * (1 - m) + ramp([top, bottom], t) * m
        return line / S

    def crown(self, x, y, rad, cols, dabs=26, squash=0.85, light=(-0.45, -0.9), tone=0.0, leaf=0.24):
        """一团树冠：先铺暗部，再往受光面点亮叶团，和封面桥边的树一个画法"""
        r = self.r
        self.dab(x, y, rad * .92, rad * squash * .9, 0, ramp(cols, .06 + tone))
        a = r.uniform(0, 2 * np.pi, dabs); q = np.sqrt(r.uniform(0, 1, dabs))
        dx, dy = np.cos(a) * q, np.sin(a) * q
        t = .42 + .5 * (dx * light[0] + dy * light[1]) + r.normal(0, .09, dabs) + tone
        for i in np.argsort(t):
            k = rad * leaf * r.uniform(.65, 1.25) * (1.15 - .45 * t[i])
            self.dab(x + dx[i] * rad, y + dy[i] * rad * squash, k * 1.25, k * .8, r.uniform(-35, 35), ramp(cols, t[i]))

    def tree(self, x, gy, h, cols, trunk="#5a3b2c", dabs=60):
        x, gy, h = x * S, gy * S, h * S
        self.poly([(x - h * .035, gy), (x - h * .015, gy - h * .5), (x + h * .015, gy - h * .5), (x + h * .04, gy)], trunk)
        for dx, dy, k in ((-.2, -.46, .2), (.21, -.48, .2), (0, -.56, .27), (-.1, -.74, .21), (.12, -.72, .2)):
            self.crown(x + dx * h, gy + dy * h, k * h, cols, dabs, tone=(-.72 - dy) * -.35, leaf=.2)

    def conifer(self, x, gy, h, cols, trunk="#4b3326"):
        """水杉：细高的尖塔形"""
        x, gy, h = x * S, gy * S, h * S; r = self.r
        self.poly([(x - h * .018, gy), (x, gy - h * .9), (x + h * .018, gy)], trunk)
        for i in range(38):
            t = i / 37; y = gy - h * (.13 + .85 * t); w = h * .17 * (1 - t) ** .75 + h * .012
            for _ in range(7):
                u = r.uniform(-1, 1)
                self.dab(x + u * w, y + abs(u) * w * .3, w * .26 + S, w * .11 + S * .7, u * 30, ramp(cols, .5 - u * .32 + r.normal(0, .1)))

    def forest(self, line, y1, size, cols, haze=None, dens=1.0, near=1.0, relief=0.3):
        """整面山坡的树：从远到近一层层盖下来，按山势起伏分明暗"""
        r = self.r; form = self.noise(150 * S, 5)
        yy = np.arange(H, dtype=np.float32)[:, None]
        m = np.clip((yy - (line[None] + size * .2) * S) / S, 0, 1) * (yy < y1 * S)
        self.im = self.im * (1 - m[..., None]) + ramp([mix(q, haze or q, .3) for q in cols[:2]], .4) * m[..., None]
        n = int(1652 * (y1 - np.min(line)) / (size * size) * 1.5 * dens)
        xs = r.uniform(0, W, n); ys = r.uniform(np.min(line), y1, n)
        for i in np.argsort(ys):
            top = line[int(xs[i]) % W]
            if ys[i] < top: continue
            d = (ys[i] - top) / max(1, y1 - np.min(line))
            k = size * S * (.6 + .75 * d * near) * r.uniform(.75, 1.25)
            tone = relief * form[min(H - 1, int(ys[i] * S)), int(xs[i]) % W] + .1 - .22 * d
            c = cols if haze is None else [mix(q, haze, .5 * max(0, 1 - d * 1.6)) for q in cols]
            self.crown(xs[i], ys[i] * S, k, c, 14 if size < 8 else 20, tone=tone, leaf=.27)

    def treeline(self, y, size, cols, dens=1.0, jitter=.35, wave=5):
        r = self.r; form = self.noise(90 * S)
        for row, k in ((0, 1.0), (1, .8)):
            for x in np.arange(0, W, size * S * (.95 - .2 * row) / dens):
                s = size * S * k * r.uniform(.7, 1.3)
                self.crown(x + r.normal(0, size * .3 * S), (y + row * size * .55 - wave * form[int(x) % W] * (1 - row)) * S, s, cols, 20, tone=r.normal(0, jitter * .3) - row * .08)

    def ground(self, y0, y1, cols, blades=5000, blade=1.0, light="#fff3b0"):
        """草地 / 田野：近处笔触大，远处细"""
        r = self.r
        t = np.clip((np.arange(H) / S - y0) / (y1 - y0), 0, 1)[:, None] + .16 * self.noise(120 * S, 40)
        m = np.clip(np.arange(H) - y0 * S, 0, 1)[:, None, None]
        self.im = self.im * (1 - m) + ramp(cols, t) * m
        for y in np.sort(y0 + (y1 - y0) * r.uniform(0, 1, blades) ** 1.3):
            d = (y - y0) / (y1 - y0); k = (1.2 + 7 * d) * S * blade
            c = ramp(cols, d + r.normal(0, .28)); c = mix(c, light, .22 * (r.uniform() < .25))
            self.dab(r.uniform(0, W), y * S, k * r.uniform(1, 2.6), k * .2, r.uniform(-5, 5), c)

    def water(self, y0, y1, deep, shine, sparkle=300, mirror=.62):
        """水面：岸上的景物倒过来、上下拖长、横向抖碎，再盖上水波"""
        a, b = int(y0 * S), min(H, int(y1 * S)); h = b - a; r = self.r
        src = np.clip(a - 1 - (np.arange(h) * .95).astype(int), 0, H - 1)
        ref = cv2.blur(self.im[src], (1, 21 * S))
        d = np.arange(h) / h
        rip = np.repeat(r.normal(0, 1, (h // (2 * S) + 1,)), 2 * S)[:h] * (1 + 7 * d) * S * .7
        ref = np.stack([np.roll(ref[i], int(rip[i]), 0) for i in range(h)])
        k = (mirror * (1 - .5 * d))[:, None, None]
        self.im[a:b] = ref * k + ramp(deep, d)[:, None] * (1 - k)
        self.im[b:] = rgb(deep[-1])
        for _ in range(sparkle * 3):
            t = r.uniform() ** 1.2; y = a + t * h; L = (4 + 26 * t) * S * r.uniform(.5, 1.5)
            base = self.im[min(H - 1, int(y)), int(r.uniform(0, W))]
            self.dab(r.uniform(0, W), y, L, (.35 + 1.1 * t) * S, 0, mix(base, shine if r.uniform() < .55 else deep[0], r.uniform(.2, .65)))

    # ---- 建筑 ----
    def facade(self, x, gy, w, h, lit, dark, glass, rows=0, cols_=0, lights=None, on=.3, top=None):
        """一栋楼：左面受光、右侧面背光，窗格一排排"""
        x, gy, w, h = x * S, gy * S, w * S, h * S; r = self.r; sw = w * .3
        self.quad_shade(x, gy - h, x + w, gy, lit, mix(lit, dark, .45))
        self.quad_shade(x + w - sw, gy - h, x + w, gy, mix(lit, dark, .75), dark)
        rows = rows or max(3, int(h / (6.5 * S))); n = cols_ or max(3, int((w - sw) / (6 * S)))
        for i in range(rows):
            y = gy - h + h * (i + .45) / (rows + .4); hh = h / rows * .5
            for j in range(n):
                cx = x + (w - sw) * (j + .22) / n; cw = (w - sw) / n * .58
                c = lights if lights and r.uniform() < on else mix(glass, lit, r.uniform(0, .3))
                self.poly([(cx, y), (cx + cw, y), (cx + cw, y + hh), (cx, y + hh)], c)
            for j in range(2):
                cx = x + w - sw + sw * (j + .25) / 2; cw = sw / 2 * .5
                c = mix(lights, dark, .3) if lights and r.uniform() < on * .7 else mix(glass, dark, .5)
                self.poly([(cx, y), (cx + cw, y), (cx + cw, y + hh), (cx, y + hh)], c)
        self.poly([(x - S, gy - h - 1.6 * S), (x + w + S, gy - h - 1.6 * S), (x + w + S, gy - h + S), (x - S, gy - h + S)], mix(lit, "#ffffff", .35))
        if top:
            self.poly([(x + w * .3, gy - h), (x + w * .3, gy - h - 5 * S), (x + w * .6, gy - h - 5 * S), (x + w * .6, gy - h)], mix(lit, dark, .5))

    def hui(self, x, gy, w, h, wall=("#fffdf6", "#d9dbe2"), roof="#31404f", lamp=None):
        """徽派民居：白墙、黛瓦、一级级的马头墙"""
        s, g = x * S, gy * S; w, h = w * S, h * S; r = self.r
        self.dab(s + w * .54, g, w * .56, 3 * S, 0, rgb("#4d6a3f"))
        self.quad_shade(s, g - h * .72, s + w, g, wall[0], wall[1])
        ry = g - h * .72                                             # 中间的坡屋顶
        self.poly([(s, ry), (s + w * .1, ry - h * .2), (s + w * .9, ry - h * .2), (s + w, ry)], roof)
        for i in range(int(w / (3 * S))):
            px = s + w * .1 + (w * .8) * i / (w / (3 * S))
            cv = mix(roof, "#8b9db0", .35 if i % 2 else .1)
            self.poly([(px, ry - h * .19), (px + S, ry - h * .19), (px + S + (px - s - w / 2) * .13, ry - S), (px + (px - s - w / 2) * .13, ry - S)], cv)
        for side in (0, 1):                                          # 两头的马头墙
            for k, (a, b) in enumerate(((0, .92), (.1, 1.0), (.2, 1.08))):
                aw = w * .1; x0 = s + a * w * .8 if side == 0 else s + w - a * w * .8 - aw
                top = g - h * b
                self.quad_shade(x0, top, x0 + aw + S, ry + h * .06, wall[0], mix(wall[0], wall[1], .6))
                self.poly([(x0 - 2.5 * S, top), (x0 - 3.5 * S, top - 2.5 * S), (x0 + aw + 3.5 * S, top - 2.5 * S), (x0 + aw + 2.5 * S, top)], roof)
                self.poly([(x0 - 2.5 * S, top + S), (x0 + aw + 2.5 * S, top + S), (x0 + aw + 2 * S, top + 2.4 * S), (x0 - 2 * S, top + 2.4 * S)], mix(roof, wall[1], .5))
        n = max(2, int(w / (26 * S)))
        for i in range(n):
            cx = s + w * (i + .5) / n; ww = 4 * S
            self.poly([(cx - ww, g - h * .5), (cx + ww, g - h * .5), (cx + ww, g - h * .34), (cx - ww, g - h * .34)], lamp or "#46515e")
            self.poly([(cx - ww * 1.3, g - h * .52), (cx + ww * 1.3, g - h * .52), (cx + ww * 1.3, g - h * .5), (cx - ww * 1.3, g - h * .5)], roof)
        dx = s + w * .5
        self.poly([(dx - 5 * S, g), (dx - 5 * S, g - h * .27), (dx + 5 * S, g - h * .27), (dx + 5 * S, g)], "#5d3b2a")

    def cutout(self, box, x, gy, scale=1.0, flip=False, grade=None, key=None):
        """从封面原画剪下来的建筑；key = 天空和建筑分界的多边形（原画坐标）"""
        x0, y0, x1, y1 = box
        t = cover[y0:y1, x0:x1]
        m = np.zeros(t.shape[:2], np.float32)
        cv2.fillPoly(m, [((np.array(key) - [x0, y0]) * 8).astype(np.int32)], 1.0, cv2.LINE_AA, 3)
        w, h = int(t.shape[1] * scale * S), int(t.shape[0] * scale * S)
        t = np.clip(cv2.resize(t, (w, h), interpolation=cv2.INTER_CUBIC), 0, 255)
        m = np.clip(cv2.resize(m, (w, h), interpolation=cv2.INTER_CUBIC), 0, 1)
        if flip: t, m = t[:, ::-1], m[:, ::-1]
        if grade is not None: t = grade(t)
        self.stamp(t, m, x, gy - (y1 - y0) * scale)

    def boat(self, x, y, h, sail=("#fff4dc", "#e8b98c"), hull="#6b3f2a"):
        x, y, h = x * S, y * S, h * S
        self.poly([(x - h * .5, y - h * .1), (x + h * .55, y - h * .1), (x + h * .38, y + h * .06), (x - h * .36, y + h * .06)], hull)
        self.poly([(x - h * .02, y - h), (x + h * .42, y - h * .16), (x - h * .02, y - h * .16)], sail[0])
        self.poly([(x - h * .06, y - h * .92), (x - h * .34, y - h * .16), (x - h * .06, y - h * .16)], sail[1])

    def reeds(self, y, n, size, cols, plume):
        r = self.r
        for _ in range(n):
            x = r.uniform(0, W); hh = size * S * r.uniform(.6, 1.25); lean = r.normal(.12, .1) * hh; yb = (y + r.uniform(-3, 5)) * S
            self.poly([(x - S * .8, yb), (x + lean, yb - hh), (x + S * .8, yb)], ramp(cols, r.uniform()))
            if r.uniform() < .4: self.dab(x + lean, yb - hh, hh * .1, S * 1.3, 75, rgb(plume))

    def petals(self, n, col, y0=250, y1=688):
        for _ in range(n):
            k = self.r.uniform(.8, 2.2) * S
            self.dab(self.r.uniform(0, W), self.r.uniform(y0, y1) * S, k * 1.3, k * .7, self.r.uniform(0, 180), rgb(col))

    def save(self, name):
        im = cv2.resize(self.im.astype(np.float32), (W // S, H // S), interpolation=cv2.INTER_AREA)
        # 统一的收尾：把细碎的边缘合成色块，再加一点画纸颗粒
        soft = cv2.bilateralFilter(np.concatenate([im[:, -20:], im, im[:, :20]], 1), 5, 22, 2.2)[:, 20:-20]
        im = soft + (im - soft) * .35 + self.r.normal(0, 1.1, im.shape[:2])[..., None]
        grey = im.mean(axis=2, keepdims=True); im = grey + (im - grey) * 1.1
        out = root / "art" / "line"; out.mkdir(parents=True, exist_ok=True)
        f = out / f"{name}.webp"
        Image.fromarray(np.clip(im, 0, 255).astype("uint8")).save(f, quality=84, method=6)
        print(name, f.stat().st_size // 1024, "KB")


# ---- 从封面里抠云：偏暖的是云，青蓝的是天；电线用周围的颜色补掉 ----
def cut_cloud(x0, y0, x1, y1, right=0, bottom=60, left=0, dome=0):
    p = cover[y0:y1, x0:x1].astype(np.uint8)
    l = cv2.cvtColor(p, cv2.COLOR_RGB2GRAY)
    m = (cv2.morphologyEx(l, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))).astype(int) - l > 34)
    m = cv2.dilate(m.astype(np.uint8) * 255, np.ones((5, 5)))
    p = cv2.inpaint(p, m, 5, cv2.INPAINT_TELEA).astype(np.float32)
    a = np.clip((p[..., 0] - p[..., 2] * .86 + 18) / 60, 0, 1)
    h, w = a.shape
    a *= np.clip((h - np.arange(h)) / bottom, 0, 1)[:, None] ** .8
    if right: a *= np.clip((w - np.arange(w)) / right, 0, 1)[None]
    if left: a *= np.clip(np.arange(w) / left, 0, 1)[None]
    lum = np.clip((p @ np.array([.42, .5, .08], np.float32) - 118) / 122, 0, 1)
    if dome:  # 原画里云顶出了画面，是平的：把它揉成一个个圆鼓鼓的云头
        x = np.arange(w)
        d = dome * (1 - np.abs(np.sin(x / 37 + .6)) ** .5) + dome * .55 * (1 - np.abs(np.sin(x / 15 + 1)) ** .6) + dome * 1.5 * ((x - w * .52) / (w * .5)) ** 2
        yy = np.arange(h + dome * 2)[:, None] - d[None]
        mx, my = np.broadcast_to(x[None], yy.shape).astype(np.float32), yy.astype(np.float32)
        a = cv2.remap(a.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderValue=0)
        lum = cv2.remap(lum.astype(np.float32), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
    return lum, a


CLOUDS = {"big": cut_cloud(962, 3, 1545, 178, right=60, bottom=70, left=70, dome=16), 
          "low": cut_cloud(430, 318, 760, 452, right=120, bottom=40)}
TOWERS = dict(box=(570, 450, 672, 590), key=[(574, 590), (575, 458), (592, 456), (606, 466), (615, 485), (615, 588), (629, 588), (629, 484), (650, 470), (665, 469), (667, 590)])
ARENA = dict(box=(600, 555, 812, 598), key=[(604, 597), (606, 585), (636, 586), (655, 572), (690, 562), (722, 561), (755, 568), (785, 585), (810, 586), (810, 597)])
PAGODA = dict(box=(314, 530, 374, 584), key=[(320, 582), (322, 570), (318, 566), (326, 558), (321, 554), (330, 550), (326, 545), (341, 540), (343, 532), (345, 540), (360, 545), (357, 550), (366, 554), (361, 558), (370, 566), (365, 570), (368, 582)])


def cool(t):  # 傍晚的楼换成白天的颜色
    l = (t @ np.array([.3, .59, .11], np.float32))[..., None]
    return np.clip(l * np.array([.98, 1.06, 1.14]) * 1.12 * .75 + t * .3 + 8, 0, 255)


def neon(t):
    l = (t @ np.array([.3, .59, .11], np.float32))[..., None] / 255
    return np.clip(np.array([10, 20, 58]) * (1 - l) + np.array([110, 190, 255]) * l * 1.1, 0, 255)


DAY_CLOUD = ["#7f9fce", "#b9cdea", "#f1f6ff", "#ffffff"]


# ==================== 七条线，七幅画 ====================
def chaohu(p):  # 1 号线：一路向南到滨湖、巢湖 —— 清晨金色的大湖和帆影
    c = ["#a06f9c", "#ee9690", "#ffc48f", "#fff0c4"]
    p.sky(["#1f7fb4", "#5fa9c8", "#ffcf9f", "#ffb37c"], 520)
    p.glow(1120, 470, 330, "#ffd98a", .75); p.glow(1120, 470, 60, "#fff6d0", 1)
    p.cloud("big", 130, 185, 1.1, c); p.cloud("low", 700, 330, .8, c, True); p.bank(1130, 190, .95, c); p.wisps(16, 350, 480, c)
    p.ridge(492, 13, 260, "#a69dbb", "#e5bfb4", 40)
    p.ridge(508, 7, 180, "#7f8dae", "#dcb3a8", 24)
    p.water(520, 688, ["#e9b795", "#6f9fb8", "#2f6d8c"], "#fff0c2", 420, .55)
    for x, y, h in ((210, 545, 40), (285, 538, 26), (640, 552, 52), (905, 536, 24), (1330, 548, 44), (1405, 540, 30)): p.boat(x, y, h)
    p.reeds(655, 900, 62, ["#4d5a35", "#8a8a43", "#d9b25d"], "#f7dcae"); p.reeds(690, 900, 72, ["#26403a", "#4d6a3c", "#a39a48"], "#f0cf98")


def shushan(p):  # 2 号线：大蜀山 —— 晴天，满山的树，山顶电视塔
    p.sky(["#0368b4", "#1c93d6", "#7ccbee", "#d8f2f0"], 520)
    p.cloud("big", 930, 185, 1.25, DAY_CLOUD); p.bank(90, 215, 1.0, DAY_CLOUD); p.wisps(14, 320, 440, DAY_CLOUD)
    p.ridge(455, 26, 320, "#7fb0cc", "#c4e0e2", 90)
    x = np.arange(W) / S
    bump = lambda cx, w, h: h * np.exp(-(((x - cx + 826) % 1652 - 826) / w) ** 2)
    far = 520 - bump(1180, 230, 95) - bump(120, 200, 70) + 6 * p.noise(120 * S)
    p.forest(far, 560, 7.5, ["#2f6f6a", "#4d9a72", "#8cc47e", "#d3e79a"], "#9fcbd2")
    main = 535 - bump(640, 250, 215) - bump(860, 210, 90) - bump(400, 180, 60) + 4 * p.noise(60 * S) + 2.5 * p.noise(18 * S)
    tx, ty = 640, float(main[640 * S]) + 4                               # 电视塔
    P = lambda *q: [((tx + a) * S, (ty + b) * S) for a, b in q]
    p.poly(P((-9, 4), (-2.4, -58), (2.4, -58), (9, 4)), "#e8edf2"); p.poly(P((2, 4), (1, -58), (2.4, -58), (9, 4)), "#9fb3c4")
    p.poly(P((-11, -56), (11, -56), (8, -66), (-8, -66)), "#f8fbff"); p.poly(P((-9, -58), (9, -58), (8.5, -61), (-8.5, -61)), "#3c7ea6")
    for i in range(5): p.poly(P((-1.7 + i * .25, -66 - i * 11), (1.7 - i * .25, -66 - i * 11), (1.4 - i * .25, -78 - i * 11), (-1.4 + i * .25, -78 - i * 11)), "#e2483d" if i % 2 == 0 else "#ffffff")
    p.forest(main, 610, 10, ["#0f4a3c", "#1f7a48", "#5cb052", "#c9e36b"], "#6fb39a", 1.1, relief=.42)
    for x0, w, h in ((1010, 40, 58), (1056, 34, 80), (1440, 38, 72), (1484, 46, 52), (1300, 34, 64), (90, 40, 66), (136, 34, 48)): p.facade(x0, 590, w, h, "#f7f4ea", "#8fa9bd", "#5f97b8", top=1)
    p.treeline(588, 17, ["#0f4a3c", "#25834a", "#6cbc55", "#d6ea78"], 1.2)
    p.ground(606, 690, ["#8fd05c", "#57ab4c", "#2c7f45"], 4200)
    p.treeline(668, 30, ["#0b3b33", "#1b6b41", "#4fa44c", "#bfe066"], .55, wave=10)


def fields(p):  # 3 号线：城郊的高架段 —— 春天的油菜花田、村庄和水塘
    c = ["#8fa8cf", "#c9d6ee", "#fbf6ee", "#ffffff"]
    p.sky(["#0b72bd", "#2fa0dc", "#9cd8ee", "#fdf1cf"], 500)
    p.bank(120, 240, 1.3, c); p.cloud("big", 900, 215, .95, c, True); p.wisps(20, 120, 420, c)
    p.ridge(470, 16, 300, "#8fb7cf", "#d3e6dc", 50); p.ridge(490, 9, 170, "#6fa39c", "#bcd9b4", 34)
    p.treeline(505, 9, ["#2c6b57", "#4c9660", "#93c56e", "#dcec9c"], 1.2, wave=3)
    p.ground(510, 690, ["#cfd95a", "#f0cf2c", "#e6b41c"], 0)
    r = p.r                                                             # 一垄垄花田，向远处收拢
    for y in np.sort(512 + 178 * r.uniform(0, 1, 15000) ** 1.25):
        d = (y - 512) / 178; x = r.uniform(0, W)
        band = np.sin((x / S) / 1652 * 2 * np.pi * 5 + np.sin(y / 23) * .8 + d * 4) + .9 * np.sin(d * 21)
        c2 = ["#4f8f3a", "#8dbb45", "#d6e07a"] if band < -.75 else ["#b9860f", "#f2c81e", "#ffee6a"]
        k = (.9 + 4.6 * d) * S
        p.dab(x, y * S, k * r.uniform(.8, 1.8), k * .55, r.uniform(-15, 15), ramp(c2, r.uniform()))
    for x0, w, h in ((250, 74, 44), (318, 60, 36), (1010, 80, 46), (1086, 58, 36), (1150, 66, 42)): p.hui(x0, 556, w, h)
    for x0, h in ((225, 62), (392, 74), (985, 66), (1228, 80), (700, 50), (1480, 58)): p.tree(x0, 560, h, ["#1f5b3c", "#3f9150", "#8cc659", "#e2ef8a"])
    p.treeline(676, 15, ["#1f5b3c", "#3f9150", "#8cc659", "#e2ef8a"], .7, wave=8)


def swan(p):  # 4 号线：天鹅湖 —— 封面上那片晚霞、双塔和大剧院
    p.im = cv2.resize(np.asarray(Image.open(root / "art" / "dusk.webp").convert("RGB")).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)


def autumn(p):  # 5 号线：滨湖湿地森林 —— 深秋的水杉林倒映在水里
    c = ["#a07f98", "#eab597", "#ffdca6", "#fff6dc"]
    p.sky(["#1b749f", "#4ea0b8", "#f3d7a4", "#ffc77e"], 520)
    p.glow(420, 400, 300, "#ffdc9a", .6)
    p.cloud("big", 820, 175, 1.05, c); p.bank(110, 215, .95, c); p.wisps(16, 200, 400, c)
    p.ridge(470, 16, 280, "#93a7ad", "#ecd2ac", 50)
    r = p.r
    for x0 in np.arange(0, 1652, 9): p.conifer(x0 + r.normal(0, 4), 566, 95 * r.uniform(.75, 1.15) + 16 * np.sin(x0 / 1652 * 2 * np.pi * 3), [mix(q, "#edcf9f", .42) for q in ("#8a4a2a", "#d07a36", "#f5b358", "#ffe39a")])
    for x0 in np.arange(0, 1652, 21): p.conifer(x0 + r.normal(0, 7), 574, 150 * r.uniform(.7, 1.15) + 26 * np.sin(x0 / 1652 * 2 * np.pi * 2 + 1), [["#6b2a1c", "#c2511f", "#f0922f", "#ffd76a"], ["#7a2d14", "#d9671f", "#f7ab3d", "#ffe48a"], ["#4e4a1e", "#93852c", "#d6b43f", "#ffec92"]][r.integers(3)])
    p.treeline(572, 9, ["#5a3a1c", "#a3682a", "#dba043", "#ffe08a"], 1.2, wave=2)
    p.water(580, 690, ["#c98f55", "#5d7f7c", "#264d5a"], "#ffe9b0", 300, .8)
    for x0, y in ((330, 612), (352, 618), (1090, 606), (1112, 611), (1130, 604)):   # 白鹭
        p.dab(x0 * S, y * S, 5.5 * S, 2.6 * S, -14, rgb("#fffdf6")); p.poly([((x0 + 3) * S, (y - 1) * S), ((x0 + 6) * S, (y - 11) * S), ((x0 + 10) * S, (y - 11) * S), ((x0 + 6.4) * S, (y - 9) * S), ((x0 + 5) * S, y * S)], "#ffffff")
    p.reeds(692, 700, 46, ["#4a3a22", "#8a6a2e", "#d9a24a"], "#ffe6b8")


def night(p):  # 6 号线：量子科学中心、科学城 —— 蓝紫色的科技城夜景
    c = ["#1c2560", "#36408c", "#6a62b8", "#b79ae0"]
    p.sky(["#070f38", "#142260", "#3c3a8c", "#8a5aa8"], 560); p.stars(420, 400)
    p.cloud("big", 200, 215, 1.05, c, alpha=.9); p.bank(1010, 290, .8, c, .85); p.wisps(12, 330, 470, c, .5)
    mx, my = 960, 285; p.glow(mx, my, 150, "#8fa8ff", .55); p.dab(mx * S, my * S, 30 * S, 30 * S, 0, rgb("#fff6d8"))
    for a, b, k in ((-9, -6, 7), (8, 8, 9), (3, -13, 4), (-12, 11, 5)): p.dab((mx + a) * S, (my + b) * S, k * S, k * .8 * S, 0, rgb("#efdfb6"))
    p.glow(700, 560, 520, "#7a4fc0", .5); r = p.r
    for x0 in np.arange(0, 1652, 24): p.facade(x0 + r.uniform(-6, 6), 590, r.uniform(20, 34), r.uniform(30, 100), "#34408c", "#1d2560", "#2b3678", lights="#8a86d8", on=.35)
    for x0 in np.arange(10, 1652, 74):
        w, h = r.uniform(36, 56), r.uniform(70, 175)
        p.facade(x0 + r.uniform(-12, 12), 600, w, h, "#2b3f86", "#131b4c", "#1b2a64", lights=["#ffd98a", "#8fe9ff", "#ffc06a"][r.integers(3)], on=.42, top=1)
    p.cutout(x=1130, gy=602, scale=1.55, grade=neon, **TOWERS)
    qx, qy = 560, 600                                                   # 量子中心：一圈圈发光的环形大楼
    for i in range(6):
        y = qy - 6 - i * 11; w = 92 - i * 5
        p.dab(qx * S, y * S, w * S, 9 * S, 0, rgb("#16225c")); p.dab(qx * S, (y - 2.6) * S, w * S, 7 * S, 0, rgb("#7ff0ff" if i % 2 == 0 else "#c7a4ff")); p.dab(qx * S, (y - 4.6) * S, (w - 1.5) * S, 6.6 * S, 0, rgb("#2a3d8a"))
    p.glow(qx, 560, 120, "#54c8ff", .4)
    p.treeline(604, 13, ["#0a1840", "#16305e", "#2d5a86", "#6fb0c0"], 1.1, wave=4)
    p.water(614, 690, ["#28307c", "#141d58", "#0a123c"], "#6f8fe0", 170, .95)


def blossom(p):  # 7 号线：翡翠湖、徽园 —— 樱花、白墙黛瓦、一汪碧水
    c = ["#a9a4d6", "#dcc7e6", "#fdeaf0", "#ffffff"]; pink = ["#b25f8a", "#e88fb0", "#ffc2d4", "#fff0f3"]
    p.sky(["#1f86cc", "#5fb7e4", "#c8d8f2", "#ffd6de"], 510)
    p.bank(60, 230, 1.05, c); p.cloud("big", 850, 205, 1.05, c, True); p.wisps(18, 180, 430, c)
    p.ridge(462, 24, 260, "#9fb3d6", "#ecdcea", 60); p.ridge(490, 12, 190, "#7faeb0", "#cfe3d8", 40)
    p.treeline(520, 12, ["#2d6f62", "#4f9d78", "#93cc92", "#dff0b0"], 1.2, wave=4)
    p.ground(524, 690, ["#5fa878", "#a9d583", "#c4dd86"], 2600, .5, "#ffd6e2")
    for x0, w, h in ((110, 90, 62), (196, 72, 50), (262, 96, 70), (610, 84, 58), (690, 104, 74), (1050, 78, 54), (1124, 100, 72), (1220, 74, 52), (1470, 92, 62)): p.hui(x0, 566, w, h)
    r = p.r
    for x0, h in ((80, 92), (185, 70), (372, 104), (440, 84), (560, 96), (806, 108), (880, 82), (960, 74), (1030, 90), (1310, 110), (1385, 88), (1450, 72), (1580, 100)): p.tree(x0, 572, h, pink, "#6b4438", 75)
    p.ground(568, 588, ["#c4dd86", "#7fbf6c", "#5aa565"], 1400, .5, "#ffd6e2")
    p.water(586, 690, ["#8fd8c4", "#3faea6", "#1b7f86"], "#fff2f5", 380, .7)
    for _ in range(420): p.dab(r.uniform(0, W), r.uniform(594, 688) * S, r.uniform(1.5, 3.4) * S, .8 * S, 0, rgb("#ffd3e0"))
    for x0 in (30, 700, 1240): p.crown(x0 * S, 700 * S, 58 * S, pink, 130, leaf=.13); p.crown((x0 + 70) * S, 712 * S, 48 * S, pink, 110, leaf=.14)
    p.petals(240, "#ffdbe6")


def tunnel(p):  # 隧道：一环环管片、暖黄的灯、墙上的电缆和水管（16 环，横向正好首尾相接）
    r = p.r; ring = W / 16
    yy = np.linspace(0, 1, H, dtype=np.float32)[:, None]
    p.im = ramp(["#0c1f31", "#17354a", "#2c5165", "#4d7280", "#3b5a68"], yy + .05 * p.noise(260 * S, 9))
    base = p.im[:, 0].copy()
    for i in range(16):                                                 # 每块管片深浅不一
        for j in range(7):
            y0 = H * j / 7 + (H / 14 if i % 2 else 0)
            col = mix(base[min(H - 1, int(y0 + H / 14))], "#8fb0b4" if r.uniform() < .5 else "#0c2234", r.uniform(.03, .16))
            p.poly([(i * ring, y0), ((i + 1) * ring, y0), ((i + 1) * ring, y0 + H / 7), (i * ring, y0 + H / 7)], col)
            p.poly([(i * ring, y0), ((i + 1) * ring, y0), ((i + 1) * ring, y0 + 1.6 * S), (i * ring, y0 + 1.6 * S)], mix(col, "#b8d2d0", .3))
            p.poly([(i * ring, y0 - 1.8 * S), ((i + 1) * ring, y0 - 1.8 * S), ((i + 1) * ring, y0), (i * ring, y0)], mix(col, "#04101c", .6))
            for q in (.2, .8): p.dab((i + q) * ring, y0 + H / 14, 3 * S, 3.6 * S, 0, mix(col, "#04101c", .45)); p.dab((i + q) * ring + S, y0 + H / 14 + S, 2 * S, 2.4 * S, 0, mix(col, "#b8d2d0", .2))
    for _ in range(9000):                                               # 墙面笔触
        x, y = r.uniform(0, W), r.uniform(0, H); k = r.uniform(1.5, 7) * S
        p.dab(x, y, k * 1.8, k * .3, r.uniform(-14, 4), mix(p.im[int(y), int(x)], "#a9cdca" if r.uniform() < .5 else "#071826", r.uniform(.05, .17)))
    for i in range(16):                                                 # 环缝：一边暗一边亮
        x = i * ring
        p.poly([(x - 2.4 * S, 0), (x + 1.2 * S, 0), (x + 1.2 * S, H), (x - 2.4 * S, H)], "#0a1c2b")
        p.poly([(x + 1.2 * S, 0), (x + 3 * S, 0), (x + 3 * S, H), (x + 1.2 * S, H)], "#6d9298")
    for i in range(8):                                                  # 灯光：先在墙上洒一片暖光
        x = (i + .25) * 2 * ring / S
        p.glow(x, 455, 105, "#ffb35e", .5); p.glow(x, 430, 40, "#ffe0a0", .55)
    for n, (y, col) in enumerate(((548, "#101c28"), (556, "#2b3d4b"), (564, "#0f1a26"), (572, "#7a3b2a"), (580, "#16242f"))):   # 电缆：每环一个挂钩，中间垂一点
        t = np.linspace(0, 1, 13)
        for i in range(16):
            xs = (i + t) * ring; ys = (y + 5 * np.sin(np.pi * t)) * S
            up, dn = np.stack([xs, ys], 1), np.stack([xs, ys + 4.4 * S], 1)[::-1]
            p.poly(np.concatenate([up, dn]), col); p.poly(np.concatenate([up, (up + [0, 1.3 * S])[::-1]]), mix(col, "#ffd9a0", .45))
    for i in range(16):
        x = i * ring; p.poly([(x - 3 * S, 540 * S), (x + 3 * S, 540 * S), (x + 3 * S, 592 * S), (x - 3 * S, 592 * S)], "#8ba3a9"); p.poly([(x + S, 540 * S), (x + 3 * S, 540 * S), (x + 3 * S, 592 * S), (x + S, 592 * S)], "#3c5663")
    p.quad_shade(0, 622 * S, W - 1, 638 * S, "#e2604a", "#7d2621"); p.quad_shade(0, 622 * S, W - 1, 626 * S, "#ffb08d", "#e2604a")          # 消防水管
    for i in range(8): p.quad_shade((2 * i + 1) * ring - 6 * S, 618 * S, (2 * i + 1) * ring + 6 * S, 642 * S, "#f0826a", "#6b1f1c")
    for i in range(8):                                                  # 灯
        x = (i + .25) * 2 * ring
        p.poly([(x - 26 * S, 418 * S), (x + 26 * S, 418 * S), (x + 22 * S, 409 * S), (x - 22 * S, 409 * S)], "#1a2b39")
        p.poly([(x - 24 * S, 418 * S), (x + 24 * S, 418 * S), (x + 24 * S, 427 * S), (x - 24 * S, 427 * S)], "#ffd98c"); p.poly([(x - 21 * S, 419.5 * S), (x + 21 * S, 419.5 * S), (x + 21 * S, 424 * S), (x - 21 * S, 424 * S)], "#fffbe6")
    for i, col in ((3, "#1f7d6e"), (11, "#2f6c9a")):                      # 疏散门、设备箱
        x = (i + .28) * ring
        p.quad_shade(x - 4 * S, 556 * S, x + 50 * S, 688 * S, "#93a9ad", "#40596a"); p.quad_shade(x, 561 * S, x + 46 * S, 688 * S, mix(col, "#ffffff", .22), col)
        p.poly([(x + 22 * S, 561 * S), (x + 24 * S, 561 * S), (x + 24 * S, 688 * S), (x + 22 * S, 688 * S)], mix(col, "#04101c", .5))
        p.quad_shade(x + 6 * S, 536 * S, x + 40 * S, 550 * S, "#7ff0a8", "#25b868"); p.glow((x + 23 * S) / S, 543, 34, "#5cf0a0", .35)


def guanggu(p):  # 空中单轨线·武汉光谷：青山环抱的科技城，玻璃高楼之间是大片绿地
    p.sky(["#0a74c0", "#36a4de", "#94d6ee", "#e2f5ee"], 500)
    p.bank(560, 210, 1.15, DAY_CLOUD); p.cloud("big", 1080, 195, 1.0, DAY_CLOUD, True); p.wisps(16, 300, 430, DAY_CLOUD)
    x = np.arange(W) / S; r = p.r
    bump = lambda cx, w, h: h * np.exp(-(((x - cx + 826) % 1652 - 826) / w) ** 2)
    p.ridge(452, 16, 280, "#86b4d0", "#cfe6e4", 70)
    hills = 512 - sum(bump(120 + i * 184, 74, 44 + 26 * ((i * 5) % 4) / 3) for i in range(9)) + 5 * p.noise(80 * S)   # 九座连在一起的山头
    p.forest(hills, 566, 8, ["#256a5c", "#3f9468", "#83c472", "#d3ea94"], "#94c8c6")
    for x0, w, h in ((90, 46, 120), (142, 38, 168), (186, 52, 96), (560, 44, 132), (612, 54, 92), (980, 50, 150), (1036, 40, 196), (1082, 56, 118), (1420, 48, 136), (1474, 40, 88)): p.facade(x0, 590, w, h, "#e6f3f8", "#6c97b8", "#4d9cc6", top=1)
    for x0 in (300, 720, 1200):                                        # 白色流线形的科技馆
        p.dab(x0 * S, 586 * S, 74 * S, 34 * S, 0, rgb("#7fa3ba")); p.dab(x0 * S, 582 * S, 74 * S, 32 * S, 0, rgb("#f7fbfd")); p.dab((x0 + 12) * S, 590 * S, 58 * S, 22 * S, 0, rgb("#5fb0d2")); p.dab((x0 + 16) * S, 595 * S, 54 * S, 20 * S, 0, rgb("#3c87b0"))
    p.treeline(592, 15, ["#14523f", "#2d8a50", "#76c25e", "#dcee86"], 1.2)
    p.ground(606, 690, ["#a5db68", "#63b552", "#2f8649"], 4200)
    for x0, h in ((40, 84), (250, 70), (420, 92), (660, 76), (880, 96), (1150, 80), (1340, 90), (1560, 74)): p.tree(x0, 634, h, ["#14523f", "#2d8a50", "#76c25e", "#e4f294"])
    p.treeline(676, 26, ["#0e4337", "#207447", "#5bb050", "#c8e76e"], .6, wave=8)


def shonan(p):  # 空中单轨线·湘南海岸：远处雪顶的富士山，海上的江之岛和灯塔
    c = ["#9a93c4", "#e8b3b6", "#ffe0c4", "#fffaf0"]; r = p.r
    p.sky(["#1c7fc0", "#5fb3da", "#cfe0ea", "#ffd9bd"], 520)
    p.glow(1330, 470, 300, "#ffdca8", .55)
    p.bank(1040, 200, 1.05, c); p.cloud("big", 60, 160, .8, c, True); p.wisps(18, 330, 460, c)
    fx, top, base = 640, 262, 506                                       # 富士山：两条往外撇的弧线
    t = np.linspace(0, 1, 40); half = 34 + 400 * t ** 1.55
    ys = top + (base - top) * t
    p.poly(np.concatenate([np.stack([(fx - half) * S, ys * S], 1), np.stack([(fx + half * 1.05) * S, ys * S], 1)[::-1]]), "#7f9cc8")
    p.poly(np.concatenate([np.stack([(fx + 10 + half * .1) * S, ys * S], 1), np.stack([(fx + half * 1.05) * S, ys * S], 1)[::-1]]), "#7390be")
    snow = t < .5; edge = [(fx - half[snow][-1] + i * 2 * half[snow][-1] / 14, ys[snow][-1] + (r.uniform(16, 34) if i % 2 else 0)) for i in range(15)]
    p.poly([((fx - a) * S, y * S) for a, y in zip(half[snow], ys[snow])] + [(a * S, b * S) for a, b in edge] + [((fx + a * 1.05) * S, y * S) for a, y in zip(half[snow][::-1], ys[snow][::-1])], "#fffdf8")
    p.poly([((fx + 8) * S, (top + 2) * S), ((fx + 34) * S, top * S)] + [((fx + a * 1.03) * S, y * S) for a, y in zip(half[snow], ys[snow])] + [((fx + 76) * S, (ys[snow][-1] - 2) * S), ((fx + 46) * S, (ys[snow][-1] - 20) * S)], "#dbe5f4")
    for _ in range(420):                                                # 山坡笔触
        k = r.uniform(.5, 1); y = top + (base - top) * k; a = r.uniform(-1, 1); hw = 34 + 400 * k ** 1.55
        p.dab((fx + a * hw * .95) * S, y * S, r.uniform(5, 16) * S, 1.5 * S, 32 * a, mix("#7f9cc8", "#a9bfdc" if a < 0 else "#5877aa", r.uniform(.2, .7)))
    p.ridge(498, 8, 240, "#8aa6bf", "#c8d5dc", 26)
    p.water(512, 640, ["#bfd9e4", "#4fa3c4", "#1f6f9c"], "#fffaf0", 420, .4)
    ix = 1260; x = np.arange(W) / S                                      # 江之岛：海里一座绿树覆盖的小岛
    isl = 700 - 0 * x; d = np.abs((x - ix + 826) % 1652 - 826); m = d < 170; isl[m] = 546 - 74 * (1 - (d[m] / 170) ** 2) ** .7 - 6 * np.sin(x[m] / 13)
    lx, ly = ix + 30, 478                                               # 岛上的灯塔（展望台）
    p.poly([((lx - 5) * S, ly * S), ((lx - 2.5) * S, (ly - 58) * S), ((lx + 2.5) * S, (ly - 58) * S), ((lx + 5) * S, ly * S)], "#f4f7fa"); p.poly([((lx - 13) * S, (ly - 58) * S), ((lx + 13) * S, (ly - 58) * S), ((lx + 9) * S, (ly - 48) * S), ((lx - 9) * S, (ly - 48) * S)], "#dfe7ee"); p.poly([((lx - 7) * S, (ly - 70) * S), ((lx + 7) * S, (ly - 70) * S), ((lx + 7) * S, (ly - 58) * S), ((lx - 7) * S, (ly - 58) * S)], "#7fc0dc")
    p.forest(np.where(m, isl, 548), 548, 8, ["#1c5a4a", "#35875a", "#76b862", "#d5e58c"], relief=.2)
    p.poly([((ix - 170) * S, 545 * S), ((ix + 170) * S, 545 * S), ((ix + 150) * S, 554 * S), ((ix - 150) * S, 554 * S)], "#c9b08c")
    p.poly([((ix - 470) * S, 552 * S), ((ix - 150) * S, 541 * S), ((ix - 150) * S, 545 * S), ((ix - 470) * S, 558 * S)], "#f2ebe0")     # 通往小岛的大桥
    for i in range(12): bx = ix - 460 + i * 27; p.poly([(bx * S, (555 - i * .95) * S), ((bx + 4) * S, (555 - i * .95) * S), ((bx + 4) * S, 566 * S), (bx * S, 566 * S)], "#c9c2ba")
    for a, y, h in ((180, 560, 30), (260, 574, 40), (420, 556, 24), (900, 584, 46), (1540, 566, 34)): p.boat(a, y, h, ("#ffffff", "#f3c7a8"), "#38597a")
    p.ground(626, 690, ["#f3e3bd", "#e6cd98", "#cfae78"], 1500, .5, "#fffaf0")
    for x0, w, h in ((60, 70, 44), (150, 56, 36), (380, 76, 48), (470, 58, 38), (760, 72, 46), (850, 54, 36), (1080, 70, 42), (1480, 74, 46)):   # 海边人家
        p.quad_shade(x0 * S, (664 - h * .6) * S, (x0 + w) * S, 668 * S, "#fffaf0", "#d8cfca")
        roof = ["#4f6f94", "#b5654a", "#5d8078"][x0 % 3]
        p.poly([((x0 - 6) * S, (665 - h * .6) * S), ((x0 + w * .2) * S, (664 - h) * S), ((x0 + w * .8) * S, (664 - h) * S), ((x0 + w + 6) * S, (665 - h * .6) * S)], roof)
        for i in range(3): a = x0 + w * (.14 + i * .29); p.poly([(a * S, (666 - h * .45) * S), ((a + w * .16) * S, (666 - h * .45) * S), ((a + w * .16) * S, (666 - h * .18) * S), (a * S, (666 - h * .18) * S)], "#7fb4d0")
    for x0, h in ((20, 96), (320, 110), (560, 88), (690, 104), (980, 98), (1190, 90), (1400, 108), (1600, 92)): p.tree(x0, 680, h, ["#123f3a", "#1f6a4e", "#4f9d5c", "#b9d678"], "#6b4a38")
    p.treeline(684, 17, ["#164a40", "#2c7c50", "#73b65c", "#d8e88a"], .8, wave=5)


def wupper(p):  # 空中单轨线·德国伍珀塔尔：河谷里的小城，红瓦尖顶、木筋房、教堂和一条小河
    c = ["#93a3c0", "#d9cfd0", "#fff0d2", "#fffdf6"]; r = p.r
    p.sky(["#2a86b8", "#6fb9d6", "#d3e6e2", "#ffe6b4"], 500)
    p.cloud("big", 420, 180, 1.1, c); p.bank(1180, 220, 1.0, c); p.wisps(18, 280, 430, c)
    p.ridge(446, 24, 330, "#8fb2c4", "#d6e2d4", 80)
    line = 470 + 26 * p.noise(300 * S) + 5 * p.noise(50 * S)
    p.forest(line, 570, 9, ["#2c5b3f", "#5b8f45", "#b0b04c", "#f0d878"], "#c3d3b4", relief=.45)
    walls = ["#fff4dc", "#f6dcb4", "#f3cfc0", "#dfe8e6", "#fbe7a6"]; roofs = ["#b5452f", "#9c3a2c", "#c9603c", "#6a4a48"]
    def house(x0, gy, w, h, k):
        wl = walls[k % 5]; rf = roofs[(k * 3) % 4]
        p.quad_shade(x0 * S, (gy - h) * S, (x0 + w) * S, gy * S, wl, mix(wl, "#7a7f96", .38))
        p.poly([((x0 - 3) * S, (gy - h + 1) * S), ((x0 + w / 2) * S, (gy - h - w * .72) * S), ((x0 + w + 3) * S, (gy - h + 1) * S)], rf)
        p.poly([((x0 + w / 2) * S, (gy - h - w * .72) * S), ((x0 + w + 3) * S, (gy - h + 1) * S), ((x0 + w * .72) * S, (gy - h + 1) * S)], mix(rf, "#2a2038", .3))
        if k % 2 == 0:                                                   # 木筋房：深色木条
            for q in (0, .33, .66, .96): p.poly([((x0 + w * q) * S, (gy - h) * S), ((x0 + w * q + 2) * S, (gy - h) * S), ((x0 + w * q + 2) * S, gy * S), ((x0 + w * q) * S, gy * S)], "#6a4632")
            for q in (0, .36, .72): p.poly([(x0 * S, (gy - h + h * q) * S), ((x0 + w) * S, (gy - h + h * q) * S), ((x0 + w) * S, (gy - h + h * q + 2) * S), (x0 * S, (gy - h + h * q + 2) * S)], "#6a4632")
        for a in range(3):
            for b in range(2):
                q = x0 + w * (.12 + a * .3); y = gy - h * (.86 - b * .38)
                p.poly([(q * S, y * S), ((q + w * .15) * S, y * S), ((q + w * .15) * S, (y + h * .2) * S), (q * S, (y + h * .2) * S)], "#ffe9a6" if r.uniform() < .2 else "#5f87a0")
        p.poly([((x0 + w * .42) * S, (gy - h - w * .3) * S), ((x0 + w * .58) * S, (gy - h - w * .3) * S), ((x0 + w * .58) * S, (gy - h - w * .12) * S), ((x0 + w * .42) * S, (gy - h - w * .12) * S)], "#5f87a0")
    for i, x0 in enumerate(np.arange(0, 1652, 46)): house(x0 + r.uniform(-5, 5), 584, r.uniform(34, 44), r.uniform(30, 48), i + 1)
    for cx, k in ((330, 1.0), (1240, .85)):                               # 教堂尖塔
        p.facade(cx, 594, 34 * k, 120 * k, "#efe0c4", "#93887e", "#5a7488", rows=5, cols_=2)
        g = 594 - 120 * k; p.poly([((cx - 4) * S, g * S), ((cx + 17 * k) * S, (g - 96 * k) * S), ((cx + 34 * k + 4) * S, g * S)], "#4f8f86"); p.poly([((cx + 17 * k) * S, (g - 96 * k) * S), ((cx + 34 * k + 4) * S, g * S), ((cx + 22 * k) * S, g * S)], "#35675f")
    for i, x0 in enumerate(np.arange(20, 1652, 68)):
        house(x0 + r.uniform(-6, 6), 612, r.uniform(48, 60), r.uniform(44, 62), i)
    p.treeline(612, 11, ["#28533a", "#4f8a45", "#a3b550", "#ecdc80"], .8, wave=3)
    p.quad_shade(0, 616 * S, W - 1, 628 * S, "#d8c3a2", "#8d7c72")          # 石头河岸
    p.water(628, 690, ["#b9cfae", "#5b9a92", "#2a6a70"], "#fff3cf", 320, .8)
    for x0 in (90, 520, 900, 1430): p.crown(x0 * S, 694 * S, 40 * S, ["#28533a", "#4f8a45", "#a3b550", "#ecdc80"], 90, leaf=.14); p.crown((x0 + 50) * S, 700 * S, 32 * S, ["#28533a", "#4f8a45", "#a3b550", "#ecdc80"], 70, leaf=.15)


SCENES = dict(tunnel=tunnel, chaohu=chaohu, shushan=shushan, fields=fields, swan=swan, autumn=autumn, night=night, blossom=blossom, guanggu=guanggu, shonan=shonan, wupper=wupper)

if __name__ == "__main__":
    for i, (name, fn) in enumerate(SCENES.items()):
        if len(sys.argv) > 1 and name not in sys.argv[1:]: continue
        if name == "swan" and len(sys.argv) < 2: continue               # 直接用 art/dusk.webp，不另存一份
        p = Paint(i + 10); fn(p); p.save(name)
