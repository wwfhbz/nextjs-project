const test = require("node:test");
const assert = require("node:assert/strict");

test("暂时性启动失败可恢复，连续失败和断言错误必停",async () => {
  const { retry } = await import("../scripts/retry.mjs");
  let attempts=0;
  function fail() { attempts++; throw Object.assign(Error("busy"),{code:"EBUSY"}); }
  assert.equal(retry(() => attempts ? 42 : fail()),42);
  attempts=0;
  assert.throws(()=>retry(fail),/busy/);
  assert.equal(attempts,2);
  attempts=0;
  assert.throws(()=>retry(()=>{attempts++;assert.fail("regression");}),/regression/);
  assert.equal(attempts,1);
});

test("全部线路正反向全部练习区间可互换，无随机事件与临时限速",async ()=>{
  const { practiceTrip }=await import("../lib/practice.js");
  const { ALL_LINES }=await import("../lib/lines.js");
  for(const line of ALL_LINES) for(const [index] of line.stations.entries()) for(const dir of [1,-1]) {
    const trip=practiceTrip(line,index,dir), segment=trip.segs[0];
    assert.ok(segment.len>0 && segment.from && segment.to);
    assert.ok(!segment.vip && !segment.late && !segment.limit && !segment.event);
    const reverse=practiceTrip(line,trip.endIndex,-trip.dir);
    assert.deepEqual(reverse.names,trip.names.slice().reverse());
    assert.equal(reverse.segs[0].len, segment.len);
  }
});

test("24 关有可用区间或护送任务，12 个目的地都有路线",async ()=>{
  const { LEVEL_LIST,levelPlan }=await import("../lib/levels.js");
  const { STORY_MISSIONS, bestRoute }=await import("../lib/escort.js");
  assert.equal(LEVEL_LIST.length,24);
  assert.equal(STORY_MISSIONS.length,12);
  for (const m of STORY_MISSIONS) {
    const {legs}=bestRoute(m.from,m.to);
    assert.equal(legs[0].from,m.from);
    assert.equal(legs.at(-1).to,m.to);
  }
  for (const level of LEVEL_LIST) {
    if (level.escort) { assert.ok(STORY_MISSIONS.find(m => m.id===level.escort)); continue; }
    const {trip}=levelPlan(level);
    assert.equal(trip.segs.length,level.stops);
    assert.ok(trip.segs.every(s=>s.from && s.to && s.len>0));
    if(level.want) assert.ok(level.want(trip));
  }
});
