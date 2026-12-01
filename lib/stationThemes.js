// 车站主题：按站名和周边特色，给站台墙画不同的壁画（components/murals.js 负责画）
// 顺序有讲究：先匹配到的优先，例如“工大翡翠湖校区”算大学校园，不算湖景。

const RULES = [
  [/包公|包河/, "bao"], // 包公园、包河苑：包公文化、包河荷花
  [/徽园/, "hui"], // 徽派园林
  [/量子|科学|先研院|科大|科技/, "science"], // 科学城
  [/大学|学院|中学|七中|六中|校区|职教城|幼儿师范|安农大|大学城|工大/, "campus"],
  [/医院|附院/, "health"], // 医院站：红十字、爱心
  [/火车站|南站|西站|肥东站|高铁|南广场/, "rail"],
  [/博物|图书馆|剧院|非遗|渡江|稻香楼|文化/, "culture"],
  [/骆岗/, "airport"], // 原骆岗机场，现在是骆岗公园
  [/万达城/, "fun"],
  [/政务|行政|会展|要素|明珠广场|天都路/, "skyline"], // 滨湖新区、政务区的高楼
  [/蜀山|嵩山|华山|黄山/, "mountain"], // 大蜀山，以及用名山命名的路
  [/黄河|扬子江|长江|淮河/, "lake"], // 用大江大河命名的路
  [/天鹅湖/, "swan"],
  [/湖|塘西河|翡翠|南沙河|对河|店埠河|十五里河|淝南/, "lake"],
  [/公园|杏花|海棠|花园|园/, "park"],
  [/^(朱岗|洪岗|卫岗|鸭林冲|窦桥湾|沈湾|清水冲)$/, "hui"], // 名字像村子、其实在城里的站
  // 城郊站：油菜花田、农家小院（安徽乡村）
  [/集$|郢|岗$|圩$|埠$|村$|铺$|洼$|冲$|湾$|凉亭|芮祠|乐平|撮镇|伏龙|龙塘|魏庄|排头|祥和|桂王|马桥/, "village"],
];

export function themeFor(name) {
  for (const [re, theme] of RULES) if (re.test(name)) return theme;
  return "hui"; // 其他站：徽派建筑（白墙黑瓦马头墙），合肥、安徽的特色
}

// 同一主题里按站名细分画什么（例如文化场馆：博物馆画鼎，图书馆画书）
export function variantFor(name) {
  if (/图书馆/.test(name)) return "books";
  if (/剧院/.test(name)) return "theater";
  if (/非遗|文化/.test(name)) return "papercut";
  if (/渡江/.test(name)) return "river";
  if (/博物/.test(name)) return "ding";
  if (/稻香楼/.test(name)) return "garden";
  // 徽派站再分三种画法，相邻的站不容易重样：街巷、牌坊、水墨小桥
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return ["street", "paifang", "bridge"][h % 3];
}

export const THEME_NAMES = {
  hui: "徽派建筑", bao: "包公文化", science: "科学城", campus: "大学校园", rail: "火车站", culture: "文化场馆",
  airport: "骆岗公园", fun: "游乐城", skyline: "滨湖新区", mountain: "大蜀山", swan: "天鹅湖", lake: "湖景", park: "公园花海",
  health: "健康医院", village: "田园乡村",
};
