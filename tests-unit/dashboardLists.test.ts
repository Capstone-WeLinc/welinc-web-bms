import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jobsToShow, VISIBLE_TODAYS_JOBS } from '../src/lib/dashboard-lists.ts';

const jobs = (count: number) => Array.from({ length: count }, (_, i) => ({ id: i + 1, past: false }));
const pastUpTo = (list: { id: number; past: boolean }[], n: number) => list.map((job) => ({ ...job, past: job.id <= n }));
const ids = (list: { id: number }[]) => list.map((job) => job.id);
const isPast = (job: { past: boolean }) => job.past;

test('the list holds 10 jobs', () => {
  assert.equal(VISIBLE_TODAYS_JOBS, 10);
});

test('10 or fewer jobs are all shown, in the same order', () => {
  assert.deepEqual(ids(jobsToShow(jobs(0), isPast)), []);
  assert.deepEqual(ids(jobsToShow(jobs(4), isPast)), [1, 2, 3, 4]);
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(10), 6), isPast)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('with more than 10, it starts at the first job still to come', () => {
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(25), 0), isPast)), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(25), 8), isPast)), [9, 10, 11, 12, 13, 14, 15, 16, 17, 18]);
});

test('near the end of the day it fills the list with the latest earlier jobs', () => {
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(25), 22), isPast)), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(25), 25), isPast)), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
});

test('the number shown can be changed', () => {
  assert.deepEqual(ids(jobsToShow(pastUpTo(jobs(12), 3), isPast, 5)), [4, 5, 6, 7, 8]);
});
