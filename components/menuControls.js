import { useEffect } from "react";
import { devices, gamepadInput } from "../lib/driving";
import { sfx } from "../lib/sound";

// 方向键与手柄按页面的阅读顺序移动。每次切屏都先等手柄回中。
export function useMenuControls(screen, poster) {
  useEffect(() => {
    if (screen === "play") return;
    const scope = () => document.querySelector(poster ? ".poster-box" : ".app");
    const buttons = () => [...(scope()?.querySelectorAll("button:enabled, a[download], input[type=range]") || [])]
      .filter(b => b.getClientRects().length);
    const initial = () => scope()?.querySelector("[data-primary], .start-btn, .row .go, .level-node:enabled, .line-card, .page button:enabled") || buttons()[0];
    const focus = el => {
      if (!el) return;
      document.body.classList.add("navigating");
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: "nearest" });
    };
    function move(dir) {
      if (screen === "album") {
        const album = document.querySelector(".album");
        album?.scrollBy({top: dir * album.clientHeight * 0.65});
        return;
      }
      const list = buttons(), at = list.indexOf(document.activeElement);
      if (at < 0) return focus(initial());
      focus(list[(at + dir + list.length) % list.length]);
    }
    function accept() {
      const el = document.activeElement;
      (buttons().includes(el) ? el : initial())?.click();
    }
    function back() {
      document.querySelector(poster ? ".poster-box button.alt" : ".back-fab")?.click();
    }
    const pointer = () => document.body.classList.remove("navigating");
    function key(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (e.key === "Escape") {
        if (!e.repeat) back();
        return;
      }
      if (e.target.matches("textarea,select,input:not([type=range])")) return;
      if (e.target.type === "range" && ["ArrowLeft","ArrowRight"].includes(e.key)) return;
      if (e.key.startsWith("Arrow")) {
        e.preventDefault();
        move(["ArrowLeft","ArrowUp"].includes(e.key) ? -1 : 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (!e.repeat) accept();
      }
    }
    let last = new Map(), timer;
    function poll() {
      if (!document.hasFocus() || document.hidden) { last.clear(); return; }
      const pads = devices();
      if (!pads.length && !last.size) return;
      const next = new Map(), edges = new Set();
      for (const device of pads) {
        const pad = gamepadInput(device);
        if (!pad) continue;
        const prior = last.get(device.index);
        if (prior) for (const key of Object.keys(pad)) if (pad[key] && !prior[key]) edges.add(key);
        next.set(device.index,pad);
      }
      last = next;
      const edge = key => edges.has(key);
      if (edge("cancel")) back();
      else if (edge("confirm")) accept();
      else if (edge("left") || edge("right")) {
        const el = document.activeElement;
        if (el?.type === "range") {
          if (edge("left")) el.stepDown(5); else el.stepUp(5);
          el.dispatchEvent(new Event("input", { bubbles: true }));
        } else move(edge("left") ? -1 : 1);
      } else if (edge("acc") || edge("brk")) move(edge("acc") ? -1 : 1);
    }
    const click = e => { if (e.target.closest("button:enabled")) sfx.select(); };
    if (document.body.classList.contains("navigating") || poster) focus(initial());
    if (navigator.getGamepads) timer = setInterval(poll, 45);
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", pointer);
    document.addEventListener("click", click, true);
    return () => {
      clearInterval(timer);
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", pointer);
      document.removeEventListener("click", click, true);
    };
  }, [screen, poster]);
}
