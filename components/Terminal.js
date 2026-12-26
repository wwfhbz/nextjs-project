import { useEffect, useRef, useState } from "react";
import { exportProgress, importProgress, saveStatus, withSaveLock } from "../lib/progress";
import { setMusicScene, sfx, watchMusicError } from "../lib/sound";
import { tracks } from "../lib/music";

const icons = {
  train: "M8 18l-3 4m11-4 3 4M5 14V6q0-4 7-4t7 4v8q0 4-4 4H9q-4 0-4-4ZM5 11h14M5 6h14m-11 8h1m6 0h1",
  flag: "M5 21V4q3-3 7-1t8 0v11q-4 2-8 0t-7 1",
  map: "M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2ZM9 3v16M15 5v16",
  swap: "M3 7h17l-4-4m4 14H3l4 4M3 7v2m17 6v2",
  date: "M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18m-13 5 3 3 5-5",
  book: "M12 6q-4-4-10-2v15q6-2 10 2 4-4 10-2V4q-6-2-10 2Zm0 0v15",
  driver: "M8 9a4 4 0 1 0 8 0m-8 0h8l3-4-7-3-7 3Zm-5 12q1-6 9-6t9 6Z",
  sound: "M3 9h4l5-5v16l-5-5H3ZM16 8q4 4 0 8M19 5q7 7 0 14",
  muted: "M3 9h4l5-5v16l-5-5H3ZM16 9l6 6m0-6-6 6",
  gear: "M3 6h5m4 0h9M3 18h9m4 0h5M3 12h12m4 0h2M8 4v4h4V4ZM15 10v4h4v-4ZM12 16v4h4v-4Z",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 5 2.25Q12 12 12 14m0 3h.1",
  star: "M12 2l3 6.5L22 10l-5 5 1 7-6-3.5L6 22l1-7-5-5 7-1.5Z",
  coin: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7l4 5-4 5-4-5Z",
  arrow: "M5 12h14m-6-6 6 6-6 6",
};
export function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
    strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

export function Terminal({ go, play, target, progress, stars, rank, daily, openDaily, mute, toggle, stations }) {
  const completed = progress && progress.levels[target.id];
  return (
    <main className="terminal">
      <header className="train-top">
        <div className="rail-brand"><Icon name="train" /> 合肥轨道 <i /> HEFEI METRO</div>
        <div className="balance">
          <span><Icon name="driver" />{rank.name}</span>
          <span><Icon name="star" />{stars}</span><span><Icon name="coin" />{progress?.coins || 0}</span>
        </div>
        <button aria-label={mute ? "打开声音" : "关闭声音"} onClick={toggle}><Icon name={mute ? "muted" : "sound"} /></button>
        <button aria-label="游戏设置" onClick={() => go("settings")}><Icon name="gear" /></button>
      </header>
      <section className="terminal-main">
        <div className="wordmark">
          <h1>地铁<span>冲冲冲</span><i>!</i></h1>
          <div><i/> METRO RUSH <i/></div>
        </div>
        <nav aria-label="游戏模式">
          <button data-primary className="depart" onClick={() => play(target)}>
            <svg aria-hidden="true" viewBox="0 0 30 28"><path fill="currentColor" d="M4 2q-2-1-2 2v20q0 3 2 2l20-11q2-1 0-2Z"/></svg>
            <b>{completed ? "重温旅程" : target.id === 1 ? "开始游戏" : "继续旅程"}</b>
            <small>第 {target.id} 关 · {target.title}</small>
          </button>
          {[
            ["flag", "闯关模式", "levels", "24 关"],
            ["map", "自由驾驶", "lines", "单人 / 双人"],
            ["swap", "换乘挑战", "escortList", (progress?.escortCards.length || 0) + " / 12"],
            ["date", "今日挑战", null, daily ? daily.line.name + " · 5 站" : "5 站"],
          ].map(([icon, text, dest, extra]) =>
            <button key={icon} className="mode" data-mode={dest || "daily"} disabled={!dest && !daily} onClick={dest ? () => go(dest) : openDaily}>
              <Icon name={icon}/><b>{text}</b><small>{extra}</small><Icon name="arrow"/>
            </button>)}
        </nav>
      </section>
      <footer className="train-footer">
        <button onClick={() => go("garage")}><Icon name="train"/>列车车库</button>
        <button onClick={() => go("album")}><Icon name="book"/>集站手册 <small>{stations}</small></button>
        <button onClick={() => go("how")}><Icon name="help"/>驾驶指南</button>
        <span className="key-legend"><kbd>↑</kbd><kbd>↓</kbd> 选择　<kbd>Enter</kbd> 确认</span>
      </footer>
    </main>
  );
}

export const initialSettings = { music: 0.55, effects: 0.75, train: 0.65, voice: 0.9, mute: false, calm: false };
const KEY = "metro-rush-settings-v1";
export function useSettings() {
  const [prefs, setPrefs] = useState(initialSettings);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY));
      const next = { ...initialSettings };
      if (saved?.effects === 0 && saved.train === 0 && saved.voice === 0) next.music = 0;
      for (const [k,v] of Object.entries(next)) {
        const n = saved?.[k];
        if (typeof n === typeof v && (typeof n !== "number" || (n >= 0 && n <= 1))) next[k] = n;
      }
      setPrefs(next);
    } catch { /* 无持久化时仍可玩 */ }
  }, []);
  function change(part) {
    const next = { ...prefs, ...part };
    setPrefs(next);
    try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {}
  }
  return [prefs, change];
}

export function Settings({ prefs, change, restored }) {
  const [preview, setPreview] = useState("menu");
  const [unavailable, setUnavailable] = useState(null);
  useEffect(() => {
    setMusicScene("menu");
    return watchMusicError(setUnavailable);
  }, []);
  const input = useRef();
  const selection = useRef(0);
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(null);
  const status = saveStatus();
  async function download() {
    try {
      const data = await withSaveLock(exportProgress);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([data], { type: "application/json" }));
      a.download = "MetroRush-" + new Date().toISOString().slice(0,10) + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch { setNotice("无法导出，请检查本机存储权限。"); }
  }
  async function choose(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const id = ++selection.current;
    setPending(null);
    if (file.size > 1024 * 1024) return setNotice("文件过大，请选择游戏导出的存档。");
    try {
      const text = await file.text();
      if (id !== selection.current) return;
      setPending({ name: file.name, text, id }); setNotice("");
    } catch { if (id === selection.current) setNotice("无法读取文件，原进度未变。"); }
  }
  async function confirm() {
    setPending(null);
    try {
      await withSaveLock(() => {
        if (pending.id !== selection.current) return;
        restored(importProgress(pending.text));
        setNotice("已导入进度。");
      });
    } catch { setNotice("导入失败，请检查文件内容与存储权限。"); }
  }
  return <main className="page settings">
    <h1 className="logo small"><Icon name="gear" />游戏设置</h1>
    <section className="panel">
      <h3>声音</h3>
      <div className="track-picker" role="group" aria-label="原声试听">
        {Object.entries(tracks).map(([key, track]) =>
          <button key={key} aria-pressed={key === preview} onClick={() => { setPreview(key); setMusicScene(key, true); }}>
            <span aria-hidden="true">♫</span>
            <span><small>{key === "menu" ? "菜单主题" : "行车主题"}</small>{track.title}</span>
          </button>)}
      </div>
      {unavailable && <p role="status">《{tracks[unavailable].title}》暂时无法播放，点选曲目可重试。</p>}
      <p className="note">{prefs.mute ? "总静音已开启，关闭静音即可试听。" : prefs.music === 0 ? "调高背景音乐音量即可试听。" : "选择曲目试听。游戏中会自动切换，报站时音乐自动减弱。"}</p>
      {Object.entries({music:"背景音乐",effects:"界面与提示音",train:"列车与轨道",voice:"语音播报"}).map(([key,name]) =>
        <label className="slider" key={key}>{name}<input type="range" aria-label={name} min="0" max="100"
          value={Math.round(prefs[key]*100)} onChange={e => change({[key]:Number(e.target.value)/100})}
          onPointerUp={() => key !== "music" && sfx.select()}/><b>{Math.round(prefs[key]*100)}%</b></label>)}
      <div className="pref-row">
        <button aria-pressed={prefs.mute} onClick={() => change({mute:!prefs.mute})}>静音　{prefs.mute ? "开" : "关"}</button>
        <button aria-pressed={prefs.calm} onClick={() => change({calm:!prefs.calm})}>减少界面动态　{prefs.calm ? "开" : "关"}</button>
        <button onClick={() => change(initialSettings)}>恢复默认设置</button>
      </div>
      <p className="note">报站依赖系统语音。无可用语音时，请看驾驶台字幕。</p>
    </section>
    <section className="panel">
      <h3>本机存档</h3>
      <p className="note">在浏览器与桌面版之间转移关卡、车库、成就、集站和每日最佳成绩。单站练习、本机排行榜和偏好设置保留在当前设备。</p>
      {status !== "ok" && <p role="alert">{status === "recovered" ? "已从自动备份恢复进度。" : "本机存储不可用，请及时导出存档。"}</p>}
      <div className="pref-row">
        <button onClick={download}>导出存档</button>
        <button onClick={() => input.current.click()}>读取存档文件</button>
        <input ref={input} type="file" accept=".json,application/json" hidden onChange={choose}/>
      </div>
      {pending !== null && <div className="pref-row" role="group" aria-label="确认导入">
        将使用「{pending.name}」替换当前进度，建议先导出。
        <button onClick={() => setPending(null)}>取消</button><button onClick={confirm}>确认替换</button>
      </div>}
      <p role="status">{notice}</p>
    </section>
  </main>;
}
