import { useState } from "react";
import { bestError, practiceTrip } from "../lib/practice";

export function Practice({ line, start }) {
  const [index,setIndex] = useState(0);
  const [dir,setDir] = useState(1);
  const trip = practiceTrip(line, index, dir);
  const best = bestError(trip);
  const change = by => setIndex((index + by + line.stations.length) % line.stations.length);
  return <section className="panel practice">
    <h3>单站特训</h3>
    <p className="note">选择出发站，只练进站制动。没有途中事件和临时限速，不影响线路进度、金币与排名。</p>
    <div className="practice-route">
      <button aria-label="上一站" onClick={() => change(-1)}>‹</button>
      <strong>{trip.names.join(" → ")}<small>{trip.segs[0].len} 米　个人最佳 {best === null ? "—" : best.toFixed(2) + " 米"}</small></strong>
      <button aria-label="下一站" onClick={() => change(1)}>›</button>
    </div>
    <div className="row">
      <button className="big alt" onClick={() => { setIndex(trip.endIndex); setDir(-trip.dir); }}>交换起终点</button>
      <button className="big go" onClick={() => start(trip)}>开始特训</button>
    </div>
  </section>;
}

export function Debrief({ trip, result, record, retry, next, leave }) {
  const err = Math.abs(result.err);
  const label = result.missed ? "冲过站台" : err <= 0.5 ? "完美对标" : result.kind === "precise" ? "精准停车" : "完成停靠";
  return <main className="page center debrief">
    <section className="panel">
      <p className="note">单站特训　/　{trip.names.join(" → ")}</p>
      <h1>{label}</h1>
      <strong>{result.missed ? "—" : err.toFixed(2)} <small>米</small></strong>
      <p>{result.missed ? "下一次提早制动，留足停车距离。" : err < 0.005 ? "车头正好对齐停车标。" :
        result.err > 0 ? "越过停车标，尝试提早一点刹车。" : "未到停车标，尝试稍晚一点刹车。"}</p>
      <p className="note">{record.unsaved ? "存储不可用，成绩未保存" : record.improved ? "刷新个人最佳！" : ""}
        {record.previous !== null && "　此前最佳 " + record.previous.toFixed(2) + " 米"}</p>
      <div className="row"><button data-primary className="big go" onClick={retry}>再练一次</button>
        <button className="big alt" onClick={next}>下一站</button>
        <button className="big alt" onClick={leave}>选择区间</button></div>
    </section>
  </main>;
}
