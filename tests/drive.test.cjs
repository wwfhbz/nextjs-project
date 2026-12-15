const test = require("node:test");
const assert = require("node:assert/strict");
const { BRK, forecast, controls, keyAction, gamepadInput, padReader } = require("../lib/driving");

test("制动距离与既有积分器一致，高手不返回任何预测", () => {
  assert.equal(BRK, 3.2);
  for (const v of [0, 3, 12, 80 / 3.6]) {
    for (const dt of [1 / 120, 1 / 60, 1 / 30, .05]) {
      let actual = 0, speed = v;
      while (speed > 0) {
        speed = Math.max(0, speed - BRK * dt);
        actual += speed * dt;
      }
      const expected = forecast(v, 100, 15, true);
      assert.ok(Math.abs(expected.distance - actual) < .56);
      assert.equal(expected.offset, expected.distance - 100);
      assert.equal(forecast(v, 100, 10, false), null);
    }
  }
});

test("进站、提前制动、保持制动和越站风险分开反馈", () => {
  assert.equal(forecast(16, 200, 15, true).tone, "go");
  assert.equal(forecast(16, 65, 15, true).cue, "准备刹车");
  assert.equal(forecast(16, 65, 15, true, true).cue, "松开刹车");
  assert.equal(forecast(16, 43, 15, true).cue, "现在刹车");
  assert.equal(forecast(16, 40, 15, true, true).cue, "保持制动");
  assert.equal(forecast(16, 30, 15, true).tone, "danger");
  assert.equal(forecast(0, 4, 15, true).cue, "停车确认");
});

test("键盘别名和混合输入独立释放", () => {
  for (const key of ["W", "w", "ArrowUp", "ArrowRight"]) assert.equal(keyAction({ key }), "acc");
  for (const key of ["S", "s", "ArrowDown", "ArrowLeft", " "]) assert.equal(keyAction({ key }), "brk");
  assert.equal(keyAction({ code: "Space" }), "brk");
  assert.equal(keyAction({ key: "Escape" }), "pause");
  const input = controls();
  input.set("W", "acc");
  input.set("finger", "acc");
  input.set("pad", "brk");
  input.set("W", null);
  assert.deepEqual(input.read(), { acc: true, brk: true });
  input.clear();
  assert.deepEqual(input.read(), { acc: false, brk: false });
});

test("标准手柄扳机、摇杆死区、单次暂停和恢复前回中", () => {
  const pad = { mapping: "standard", buttons: [], axes: [0, .2] };
  const reader = padReader();
  assert.equal(gamepadInput({ ...pad, mapping: "" }), null);
  assert.equal(gamepadInput(pad).brk, false);
  pad.axes[1] = -.6;
  pad.buttons[9] = { pressed: true };
  const start = gamepadInput(pad);
  assert.ok(start.acc && reader.sample(start).pause);
  assert.equal(reader.sample(start).pause, false);
  reader.reset();
  assert.equal(reader.sample(start).acc, false);
  reader.sample({});
  pad.buttons[6] = { value: .8 };
  assert.equal(reader.sample(gamepadInput(pad)).brk, true);
});
