// 每条线路沿途的风景。画由 scripts/paint-scenery.py 生成，和封面同一种画风。
// 站间背景 = 外景（ART 里的一幅画）或者隧道；每条线路至少有一幅自己独有的主景。
export const TUNNEL = "tunnel";

// upTo：到第几个区间为止（区间按站序编号，0 = 第 1 站到第 2 站），最后一段不用写
const ZONES = {
  1: [{ upTo: 10, art: "chaohu" }, { upTo: 13, art: "swan" }, { art: "chaohu" }], // 一路向南到滨湖、巢湖
  2: [{ upTo: 24, art: "shushan" }, { art: "fields" }],                            // 大蜀山；东头是肥东的田野
  3: [{ upTo: 11, art: "fields" }, { upTo: 17, art: "swan" }, { art: "fields" }],  // 城郊田野；中段经过天鹅湖
  4: [{ upTo: 26, art: "swan" }, { art: "shushan" }],                              // 天鹅湖晚霞；西头望得见山
  5: [{ upTo: 22, art: "autumn" }, { upTo: 27, art: "chaohu" }, { art: "autumn" }], // 湿地水杉林；中段到巢湖边
  6: [{ art: "night" }],                                                             // 科学城夜景
  7: [{ upTo: 10, art: "blossom" }, { art: "chaohu" }],                            // 翡翠湖樱花、徽派民居；南头到滨湖
  sky: [{ upTo: 2, art: "guanggu" }, { upTo: 8, art: "shonan" }, { art: "wupper" }], // 武汉光谷；湘南海岸和富士山；德国的河谷小城
};

function zoneArt(lineId, k) {
  const zones = ZONES[lineId] || ZONES[4];
  return zones.find((z) => z.upTo === undefined || k <= z.upTo).art;
}

// 这个区间窗外是什么。每三个区间钻一次隧道，两头方向开都一样。
export function sceneOf(line, from, to) {
  const k = Math.max(0, Math.min(line.stations.indexOf(from), line.stations.indexOf(to)));
  // 空中单轨线几乎全程在空中；湘南单轨真的有隧道，所以只在片濑山到江之岛之间钻一次
  return { art: zoneArt(line.id, k), tunnel: line.suspended ? k === 7 : k % 3 === 1 };
}

// 车站玻璃天棚外的风景：跟着车站走，不会因为换了区间就突然变样
export function stationView(line, name) {
  return zoneArt(line.id, Math.max(0, Math.min(line.stations.indexOf(name), line.stations.length - 2)));
}

// 每幅画的光线：桥边护墙、扶手和立柱的受光色 / 背光色；sun 是太阳的颜色（没有就不画）
export const LIGHT = {
  swan:    { rim: "#ffd9a8", wall: ["#d99a78", "#a97f78", "#4b4a5c"], sun: ["255,248,214", "255,190,110"] },
  chaohu:  { rim: "#ffe6bd", wall: ["#e6b58f", "#a98e8c", "#505872"] },
  shushan: { rim: "#ffffff", wall: ["#e9efee", "#a9bcc4", "#4c6475"] },
  fields:  { rim: "#fffbe2", wall: ["#f0eee0", "#b4bfbd", "#53686f"] },
  autumn:  { rim: "#ffe9b6", wall: ["#e0b987", "#a08a76", "#4d4a4d"] },
  night:   { rim: "#9fd0ff", wall: ["#5966b4", "#343f86", "#141b46"] },
  blossom: { rim: "#fff3f6", wall: ["#f1e3ea", "#b3b5cc", "#56657f"] },
  guanggu: { rim: "#ffffff", wall: ["#e8f0f4", "#a8bccb", "#4b6178"] },
  shonan:  { rim: "#fff2dc", wall: ["#efe3d8", "#aebccc", "#51677f"] },
  wupper:  { rim: "#ffeec8", wall: ["#a9c9b4", "#5f8f7c", "#2c5450"] },
};
