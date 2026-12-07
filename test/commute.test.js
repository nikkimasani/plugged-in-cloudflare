import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { spokenTraffic } from '../lib/commute.js';
import { houstonMinutes, weekdayHouston } from '../lib/util.js';

test('departure cron covers the same four local times in winter and summer', async () => {
  const { crons } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url)));
  const { schedule } = crons.find((job) => job.path === '/api/morning?traffic=1');
  const [minutes, hours, , , weekdays] = schedule.split(' ');
  assert.equal(weekdays, '1-5');
  for (const day of ['2026-12-07', '2026-07-06']) {
    const scheduled = hours.split(',').flatMap((h) => minutes.split(',').map((m) => new Date(`${day}T${h}:${m}:00Z`)));
    assert.ok(scheduled.every((date) => weekdayHouston(date) === 1));
    assert.deepEqual(scheduled.map(houstonMinutes).filter((time) => time >= 375 && time <= 390), [375, 380, 385, 390]);
  }
});

test('traffic narration labels forecasts and timestamps live estimates without inventing a baseline', () => {
  const forecast = { mode: 'forecast', departAt: '2026-12-07T06:30:00-06:00', minutes: 21, via: ['TX-288 N'], incidents: [] };
  assert.match(spokenTraffic(forecast), /6:30 AM departure.*21 minutes to work via Highway 288 North/);
  assert.doesNotMatch(spokenTraffic(forecast), /usual|free-flow/);

  const live = { ...forecast, mode: 'live', at: '2026-12-07T12:20:00Z', minutes: 30, trafficDelayMinutes: 10 };
  assert.match(spokenTraffic(live), /6:20 AM traffic check.*30 minutes.*10 minutes slower than free-flow/);
});
