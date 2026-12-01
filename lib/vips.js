// 特殊乘客：在出发站等车，带着一个小要求。做到了就送一张感谢卡（收进乘客图鉴）和金币。
// check(r) 读这一站的结果 r（见 components/Drive.js 的 finalize）：
//   r.kind 停车结果、r.err 误差（米）、r.bonus 准点分（0–20）、r.maxKmh 这一段的最高时速

export const VIP_COINS = 30;

export const VIPS = {
  grandpa: {
    icon: "👴", name: "去博物馆的老爷爷", need: "全程不超过 60",
    say: "这位老爷爷年纪大了，怕开太快。全程速度不要超过六十哦！",
    thanks: "老爷爷：开得真稳，谢谢小司机！",
    check: (r) => !r.missed && r.maxKmh <= 61,
  },
  student: {
    icon: "🎒", name: "赶着上学的小学生", need: "准点到站",
    say: "这个小学生上学快迟到了！要准点到站，别磨蹭哦！",
    thanks: "小学生：准时到啦，谢谢司机哥哥姐姐！",
    check: (r) => !r.missed && r.bonus >= 15,
  },
  mom: {
    icon: "👶", name: "抱宝宝的妈妈", need: "精准停车",
    say: "这位妈妈抱着小宝宝，要停得特别准，让她方便下车！",
    thanks: "妈妈：停得真准，宝宝都没醒！",
    check: (r) => r.kind === "precise",
  },
  tourist: {
    icon: "🌏", name: "外国游客 Tom", need: "误差 3 米以内",
    say: "这位外国游客第一次来合肥，拿着行李箱。停车误差要在三米以内，让他方便下车！",
    thanks: "Tom: Thank you! 谢谢！",
    check: (r) => !r.missed && Math.abs(r.err) <= 3,
  },
  courier: {
    icon: "📦", name: "送快递的小哥", need: "开到 70 以上",
    say: "快递小哥赶时间！路上要把速度开到七十以上！",
    thanks: "快递小哥：太快啦，包裹准时送到！",
    check: (r) => !r.missed && r.maxKmh >= 70,
  },
  astronaut: {
    icon: "🧑‍🚀", name: "宇航员（稀有）", need: "误差 1 米以内",
    say: "哇，是一位宇航员！他要去科学城，停车误差要在一米以内！",
    thanks: "宇航员：精准对接，完美！",
    check: (r) => !r.missed && Math.abs(r.err) <= 1,
  },
};

export const VIP_ORDER = ["grandpa", "student", "mom", "tourist", "courier", "astronaut"];

// 按目的站的特色挑乘客：去博物馆的老爷爷、去学校的小学生、去科学城的宇航员……
export function vipForStation(name, h) {
  if (/博物|文化|剧院|图书馆/.test(name)) return "grandpa";
  if (/大学|学院|中学|七中|六中|校区|职教城|幼儿师范|大学城/.test(name)) return "student";
  if (/医院|附院/.test(name)) return "mom";
  if (/量子|科学|先研院|科大/.test(name)) return "astronaut";
  if (/火车站|南站|西站|骆岗/.test(name)) return "tourist";
  return ["grandpa", "student", "mom", "tourist", "courier"][Math.floor(h * 5)];
}
