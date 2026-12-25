import assert from 'node:assert/strict';
import {waitForReducedMotionReady} from './browser-reduced-motion-ready.mjs';
let checks=0;
await waitForReducedMotionReady({evaluate:async()=>++checks===3},500,10);
assert.equal(checks,3,'Runner reads actual state until it becomes ready');
await assert.rejects(waitForReducedMotionReady({evaluate:async()=>false},40,5),/Timeout 40ms exceeded/);
await assert.rejects(waitForReducedMotionReady({evaluate:async()=>new Promise(()=>{})},40,5),/Timeout 40ms exceeded/);
await assert.rejects(waitForReducedMotionReady({evaluate:async()=>{throw Error('page closed')}},500,10),/page closed/);
console.log('REDUCED_MOTION_RUNNER_POLL_PASS ready state, unchanged bounded deadline, stuck page and navigation errors');
