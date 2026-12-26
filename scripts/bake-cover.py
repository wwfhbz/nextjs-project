"""从封面原画 public/last-light.webp 取出没有列车的左半边，做成游戏里的背景（黄昏 / 白天 / 夜晚）。
换了封面以后重新运行：python3 scripts/bake-cover.py（需要 pillow、numpy）
输出 public/art/{dusk,day,night}.webp，左右两头接得上，可以无限延伸。"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

root = Path(__file__).resolve().parent.parent / "public"
CW, CH = 826, 688  # 裁到列车左边、栏杆上面
im = np.asarray(Image.open(root / "last-light.webp").convert("RGB")).astype(float)[:CH, :CW]

# 右上角有几根电线：那块天空很干净，按“每一行的天空颜色”补上
x0, y1 = 664, 132
row = im[:y1, 480:660].mean(axis=1)
slope = im[:y1, 640:660].mean(axis=1) - im[:y1, 480:500].mean(axis=1)
xs = np.arange(CW - x0)[None, :, None] / 160
rng = np.random.default_rng(1)
fill = im[:y1, 640:660].mean(axis=1)[:, None] + slope[:, None] * xs * 0.6 + rng.normal(0, 1.2, (y1, CW - x0, 1))
mask = np.zeros((CH, CW)); mask[:y1 - 12, x0 + 8:] = 1
mask = np.asarray(Image.fromarray((mask * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(5))) / 255.0
im[:y1, x0:] = im[:y1, x0:] * (1 - mask[:y1, x0:, None]) + fill * mask[:y1, x0:, None]
# 左边缘的几丝薄云接上镜像后会变成一个尖山的形状，抹掉
clean = im[222:338, 250:440].mean(axis=1)[:, None] + rng.normal(0, 1.2, (116, 240, 1))
mask = np.zeros((116, 240)); mask[14:-14, :206] = 1
pad = np.pad(mask, ((0, 0), (30, 0)), mode="edge")
mask = np.asarray(Image.fromarray((pad * 255).astype("uint8")).filter(ImageFilter.GaussianBlur(7)))[:, 30:, None] / 255.0
im[222:338, :240] = im[222:338, :240] * (1 - mask) + clean * mask
im = im.clip(0, 255)

R, G, B = im[..., 0], im[..., 1], im[..., 2]
lum = im @ [0.3, 0.59, 0.11]
warm = ((R - B + 26) / 70).clip(0, 1) * ((R - G + 14) / 26).clip(0, 1)  # 霞光染到的地方（树是绿的，不算）

yy, xx = np.mgrid[:CH, :CW]
air = 1 - ((yy - 560) / 24).clip(0, 1)  # 1 = 天空和楼，0 = 树和水面

# 白天：霞光云变成白云，天空提亮；树保持绿色，水面去掉橙色
t = ((lum - 95) / 145).clip(0, 1)[..., None] ** 1.25
white = np.array([128, 168, 212]) * (1 - t) + np.array([255, 255, 252]) * t
w = (warm * air)[..., None]
day = im * (1 - w) + white * w
sky = 1 - ((yy - 380) / 180).clip(0, 1)[..., None]
day = day * (1 + 0.16 * sky) + np.array([6, 20, 30]) * sky
low = (1 - air)[..., None]
day = day * (1 - low) + (im * [0.8, 1.06, 1.12] + [0, 8, 10]) * low

# 夜晚：整体压成深蓝，楼里亮灯
n = (lum / 255)[..., None]
night = np.array([6, 16, 46]) * (1 - n) + np.array([104, 128, 190]) * n
night = night * 0.84 + im * 0.06
for l, u, r, d in ((4, 532, 58, 574), (85, 522, 128, 580), (458, 542, 482, 574), (508, 536, 555, 584), (581, 478, 611, 582),
                   (634, 486, 663, 582), (704, 540, 741, 558), (758, 520, 791, 574), (395, 567, 448, 583)):
    lit = (xx >= l) & (xx < r) & (yy >= u) & (yy < d) & (xx % 4 < 2) & (yy % 5 < 2) & ((xx // 4 * 7 + yy // 5 * 13) % 5 < 2)
    night[lit] = [255, 208, 120]

def panorama(a):
    """右边接上自己的镜像。为了看不出对称：镜像那半边的云左右拉伸、上下错开，双子塔换成普通楼。"""
    m = a[:, ::-1].copy()
    m[448:592, CW - 670:CW - 572] = a[448:592, 470:568] * 1.0
    for k in range(10):  # 换楼的两条边羽化
        f = (k + 1) / 11
        for x, src in ((CW - 670 + k, 470 + k), (CW - 573 - k, 567 - k)):
            m[448:592, x] = a[448:592, src] * f + a[448:592, ::-1][:, x] * (1 - f)
    d = np.arange(CW)
    bend = np.sin(np.pi * d / (CW - 1))
    sx = np.clip(d - 125 * bend, 0, CW - 1)
    fade = 1 - ((np.arange(CH) - 330) / 110).clip(0, 1)
    fade = fade * fade * (3 - 2 * fade)
    X = d[None] * (1 - fade[:, None]) + sx[None] * fade[:, None]
    Y = (np.arange(CH)[:, None] - 62 * bend[None] * fade[:, None]).clip(0, CH - 1)
    xi, yi = X.astype(int), Y.astype(int)
    fx, fy = (X - xi)[..., None], (Y - yi)[..., None]
    x2, y2 = np.minimum(xi + 1, CW - 1), np.minimum(yi + 1, CH - 1)
    w = (m[yi, xi] * (1 - fx) + m[yi, x2] * fx) * (1 - fy) + (m[y2, xi] * (1 - fx) + m[y2, x2] * fx) * fy
    return np.concatenate([a, w], axis=1)

out = root / "art"; out.mkdir(exist_ok=True)
for name, a in (("dusk", im), ("day", day), ("night", night)):
    Image.fromarray(panorama(a).clip(0, 255).astype("uint8")).save(out / f"{name}.webp", quality=84, method=6)
    print(name, (out / f"{name}.webp").stat().st_size // 1024, "KB")
