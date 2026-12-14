// 与 Drive 的积分器共用制动力。预测只读取状态，不干预速度、到站判定或计分。
const BRK = 3.2;

function forecast(v, remaining, tolerance, hints, braking = false) {
  if (!hints) return null;
  const distance = v * v / (2 * BRK);
  const offset = distance - remaining; // 正值越过停车标
  const precise = tolerance * 0.4;
  const lead = Math.min(precise, v * 0.25);
  let cue = "正常行驶", tone = "go";
  if (v === 0) {
    cue = Math.abs(remaining) <= tolerance ? "停车确认" : "继续前进";
  } else if (offset > precise) {
    cue = "持续刹车";
    tone = "danger";
  } else if (offset >= -lead || (braking && offset >= -precise)) {
    cue = braking ? "保持制动" : "现在刹车";
    tone = "brake";
  } else if (remaining < distance * 1.5 + 45) {
    cue = braking ? "松开刹车" : "准备刹车";
    tone = "approach";
  }
  return { distance, offset, cue, tone };
}

// 每个键、每根手指和手柄独立记录，松开其中一个不影响其他输入。
function controls() {
  const held = new Map();
  return {
    set(source, action) {
      if (action) held.set(source, action);
      else held.delete(source);
    },
    clear() { held.clear(); },
    read() {
      let acc = false, brk = false;
      for (const action of held.values()) {
        if (action === "brk") brk = true;
        if (action === "acc") acc = true;
      }
      return { acc, brk };
    },
  };
}

function keyAction(e) {
  const key = (e.key || "").toLowerCase();
  if (["w", "arrowup", "arrowright"].includes(key) || e.code === "KeyW") return "acc";
  if (["s", "arrowdown", "arrowleft", " ", "spacebar"].includes(key) ||
      e.code === "KeyS" || e.code === "Space") return "brk";
  if (key === "escape" || key === "p") return "pause";
  if (key === "enter") return "confirm";
  if (key === "b" || key === "h") return "event";
  if (key === "m") return "mute";
  return null;
}

// 在没有设备的桌面上不要每帧同步探测设备。连接状态跨场景保留。
const connected = new Set();
if (typeof window !== "undefined") {
  window.addEventListener("gamepadconnected", e => connected.add(e.gamepad.index));
  window.addEventListener("gamepaddisconnected", e => connected.delete(e.gamepad.index));
}
function devices() {
  if (!connected.size) return [];
  try { return navigator.getGamepads?.() || []; } catch { return []; }
}

// 浏览器标准映射。只有按下的第一帧会触发菜单动作，恢复时先等踏板回中。
function gamepadInput(pad) {
  if (!pad || pad.connected === false || pad.mapping !== "standard") return null;
  const down = (i) => {
    const b = pad.buttons[i];
    return !!b && (b.pressed || b.value > 0.35);
  };
  const [x, y] = pad.axes || [];
  return {
    acc: down(7) || down(12) || y < -0.55,
    brk: down(6) || down(13) || y > 0.55,
    confirm: down(0), cancel: down(1), event: down(2) || down(3),
    pause: down(9), mute: down(8),
    left: down(14) || x < -0.55, right: down(15) || x > 0.55,
  };
}

function padReader() {
  let last = {}, blocked = false;
  return {
    reset() { blocked = true; },
    sample(state) {
      const edge = (key) => !!state[key] && !last[key];
      const actions = {
        pause: edge("pause"), confirm: edge("confirm"), cancel: edge("cancel"),
        event: edge("event"), mute: edge("mute"),
        prev: edge("left") || edge("acc"), next: edge("right") || edge("brk"),
      };
      if (!state.acc && !state.brk && !state.confirm && !state.cancel) blocked = false;
      last = state;
      return { ...actions, acc: !blocked && state.acc, brk: !blocked && state.brk };
    },
  };
}

module.exports = { BRK, forecast, controls, keyAction, gamepadInput, padReader, devices };
