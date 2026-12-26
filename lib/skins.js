// 列车进化：用金币一代一代升级车型（不是换颜色，而是换外形）
//
// 外形参数（components/scene.js 的 drawTrain 读取）：
//   body   车体从上到下的渐变色         lower  下半截车身另一种颜色（双色漆）
//   stripe 腰带色（null = 线路色）       accent 腰带下面的细线颜色
//         roof   车顶颜色
//   nose   驾驶室车头长度（米）          tip    车头最前端的高度（0 = 车顶，1 = 车底）
//   windows small 小窗 / separate 分段大窗 / band 整条全景窗     glass 车窗玻璃色
//   wheels bogie 转向架 / skirt 裙板遮住车轮 / levitate 磁悬浮（悬浮架+发光磁隙，整列车浮在轨道上）
//          maglev 磁悬浮光带 / hover 悬浮推进
//   panto  diamond 菱形受电弓 / arm 单臂受电弓 / none 没有
//   lights round 两只圆车灯 / normal      led roller 老式线路牌 / orange / cyan
//   glow   车身发光灯带颜色               lift  车身离开轨道的高度（米）
//   rivets 铆钉   ac 车顶空调   fins 尾翼   thrusters 喷火   trail 星光尾迹

export const SKINS = [
  {
    id: "vintage", stage: 1, name: "老式地铁", price: 0, desc: "方头方脑的老车：双色漆、铆钉、圆圆的车灯",
    body: ["#f8f1dc", "#f0e5c6", "#e6d7ad", "#d6c393"], lower: "#2f6b45", stripe: "#c9a14a", roof: "#5b4a3a",
    nose: 0.4, tip: 0.12, windows: "small", glass: ["#3a4a5c", "#55677c"], wheels: "bogie", panto: "diamond",
    lights: "round", led: "roller", rivets: true, ac: false,
  },
  {
    id: "modern", stage: 2, name: "现代地铁", price: 300, desc: "封面上的那辆车：白色车身、青绿腰带加一道橙线",
    body: ["#fffdf8", "#f7f1e9", "#ebe2da", "#d3c8c3"], stripe: "#0fa3a0", accent: "#ff8f1f", roof: "#e6e2df",
    nose: 1.9, tip: 0.62, windows: "separate", wheels: "bogie", panto: "arm", lights: "normal", led: "orange", ac: true,
  },
  {
    id: "super", stage: 3, name: "超级地铁", price: 1000, desc: "磁悬浮列车：没有车轮，整列车悬浮在轨道上，靠磁力飘着跑",
    body: ["#ffffff", "#f4f7fb", "#e2e8f0", "#c9d2de"], stripe: null, roof: "#d5dce6",
    nose: 3.0, tip: 0.66, windows: "band", glass: ["#16243a", "#2a4466"], wheels: "levitate", panto: "none",
    lights: "normal", led: "orange", glow: "#38bdf8", lift: 0.3, ac: true,
  },
  {
    id: "future", stage: 4, name: "未来列车", price: 2500, desc: "未来子弹头：更尖的车头，飘在蓝色光带上",
    body: ["#ffffff", "#eef4fb", "#dbe7f3", "#c2d3e6"], stripe: "#06b6d4", roof: "#e6edf5",
    nose: 4.2, tip: 0.8, windows: "band", glass: ["#0b2540", "#0e7490"], wheels: "maglev", panto: "none",
    lights: "normal", led: "cyan", glow: "#22d3ee", lift: 0.35, ac: false,
  },
  {
    id: "star", stage: 5, name: "星际地铁", price: 5000, desc: "像飞船一样：发光船体、尾翼、喷火和星光尾迹",
    body: ["#4c3a8c", "#2e2163", "#1d1442", "#120b2b"], stripe: "#a855f7", roof: "#1d1442",
    nose: 4.6, tip: 0.72, windows: "band", glass: ["#1e1b4b", "#6d28d9"], wheels: "hover", panto: "none",
    lights: "normal", led: "cyan", glow: "#c084fc", lift: 0.55, ac: false, fins: true, thrusters: true, trail: true,
  },
];

// 空中单轨线专用车：挂在头顶的轨道梁下面跑。只在那条线上开，不参加进化。
//   wheels suspend 车底没有轮子，车顶的吊臂伸进轨道梁里
export const SKY_TRAIN = {
  id: "sky", name: "空中单轨列车", desc: "悬挂式单轨列车：轮子藏在头顶的轨道梁里，车厢挂在下面，像在空中飞",
  body: ["#ffffff", "#f6f8fc", "#e6ebf5", "#c3cce0"], stripe: "#3f51b5", accent: "#ffb300", roof: "#cfd6e6",
  nose: 2.6, tip: 0.6, windows: "band", glass: ["#14233f", "#2d4f7d"], wheels: "suspend", panto: "none",
  lights: "normal", led: "orange", ac: false,
};

export function skinById(id) {
  return SKINS.find((s) => s.id === id) || SKINS[0];
}
