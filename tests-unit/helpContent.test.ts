import assert from 'node:assert/strict';
import { test } from 'node:test';
import { introFor, pageFor, STEP_IDS, stepForPath, stepsFor, TIP_IDS, tipFor, type HelpRole } from '../src/lib/help/helpContent.ts';
import { applyChange, EMPTY_PROGRESS, welcomeMayAutoOpen } from '../src/lib/help/helpProgress.ts';

const ROLES: HelpRole[] = ['Administrator', 'Operations', 'Customer Service'];

test('every role gets at most four steps, each with a known id', () => {
  for (const role of ROLES) {
    const steps = stepsFor(role);
    assert.ok(steps.length > 0 && steps.length <= 4, role);
    for (const step of steps) assert.ok((STEP_IDS as readonly string[]).includes(step.id), step.id);
  }
  assert.deepEqual(stepsFor(null), []);
});

test('a step opens a page that ticks that same step', () => {
  for (const role of ROLES) for (const step of stepsFor(role)) {
    const [pathname, query = ''] = step.to.split('?');
    assert.equal(stepForPath(role, pathname, query), step.id, `${role} ${step.id}`);
  }
});

test('a page ticks only the steps its role has', () => {
  assert.equal(stepForPath('Operations', '/operations/job-order'), 'job-order');
  assert.equal(stepForPath('Administrator', '/admin/job-order'), null);
  assert.equal(stepForPath('Customer Service', '/cs/bookings'), 'bookings');
  assert.equal(stepForPath(null, '/admin/booking'), null);
});

test('pages are found from the address, whichever role prefix it has', () => {
  assert.equal(pageFor('/admin/booking'), 'bookings');
  assert.equal(pageFor('/admin/booking/123'), 'bookings');
  assert.equal(pageFor('/cs/bookings'), 'bookings');
  assert.equal(pageFor('/operations/vehicle-availability'), 'availability');
  assert.equal(pageFor('/admin/crew'), 'team');
  assert.equal(pageFor('/admin/activity-logs'), null);
  assert.equal(pageFor('/login'), null);
});

test('every tip has a title and short text for every role', () => {
  for (const id of TIP_IDS) for (const role of ROLES) {
    const tip = tipFor(id, role);
    assert.ok(tip.title.length > 0 && tip.text.length > 0 && tip.text.length <= 260, `${id} ${role}`);
  }
});

test('the intro names no role and always has a line', () => {
  for (const role of ROLES) assert.ok(introFor(role).length > 0);
  assert.equal(introFor(null), 'Here is where to start.');
});

test('a change is applied once, and the first dismissal is kept', () => {
  const a = applyChange(EMPTY_PROGRESS, { stepDone: 'bookings' });
  assert.deepEqual(applyChange(a, { stepDone: 'bookings' }), a);
  assert.deepEqual(applyChange(a, { tipSeen: 'team' }).tipsSeen, ['team']);
  const first = applyChange(a, { dismissWelcome: true }, new Date('2026-12-21T01:00:00Z'));
  assert.equal(applyChange(first, { dismissWelcome: true }, new Date('2026-12-22T01:00:00Z')).welcomeDismissedAt, '2026-12-21T01:00:00.000Z');
});

test('Getting started opens by itself only while it is not dismissed and a step is left', () => {
  const ids = stepsFor('Operations').map((step) => step.id);
  assert.equal(welcomeMayAutoOpen(EMPTY_PROGRESS, ids), true);
  assert.equal(welcomeMayAutoOpen({ ...EMPTY_PROGRESS, welcomeDismissedAt: '2026-12-21T01:00:00Z' }, ids), false);
  assert.equal(welcomeMayAutoOpen({ ...EMPTY_PROGRESS, stepsDone: ids }, ids), false);
  assert.equal(welcomeMayAutoOpen(EMPTY_PROGRESS, []), false);
});
