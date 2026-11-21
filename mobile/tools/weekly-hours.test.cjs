const test = require('node:test')
const assert = require('node:assert/strict')
const { readWeek, changeTime, periodRows, clockLabel } = require('../lib/weeklyHours.ts')
const row = (day, start, end, next) => ({ iso_day_of_week:day, opens_at:start, closes_at:end, closes_next_day:next })

test('preserves closed days, split shifts and untouched seconds', () => {
  const rows = [row(2,'11:00:12','13:30:00',false), row(2,'19:00:00','02:00:00',true)]
  assert.deepEqual(periodRows(readWeek(rows)), rows)
  const week = readWeek(rows)
  week[1][0] = changeTime(week[1][0], 'start', '11:00')
  assert.deepEqual(periodRows(week), rows)
  week[1][1] = changeTime(week[1][1], 'end', '00:00')
  assert.equal(clockLabel(week[1][1].end), '00:00')
  assert.deepEqual(periodRows(week)[1], row(2,'19:00:00','24:00:00',false))
})

test('all-week legacy midnight row can become six full days and a rest day', () => {
  const week = readWeek([row(5,'00:00:00','00:00:00',true)])
  week[2] = []
  assert.deepEqual(periodRows(week), [1,2,4,5,6,7].map(day => row(day,'00:00:00','24:00:00',false)))
})

test('Sunday overnight may end when Monday opens, but must not overlap', () => {
  const rows = [row(1,'02:00:00','12:00:00',false), row(7,'17:00:00','02:00:00',true)]
  const week = readWeek(rows)
  assert.deepEqual(periodRows(week), rows)
  week[6][0] = changeTime(week[6][0], 'end', '02:01')
  assert.throws(() => periodRows(week), /重叠/)
})
