import assert from 'node:assert/strict';
import {neutralTouchStick, readTouchStick} from '../apps/web/src/pages/games/samurai-touch-stick.ts';
for (const size of [65, 82, 102]) {
  const read = (x,y,prior) => readTouchStick(x*size,y*size,size,prior);
  assert.deepEqual(read(.04,.01),neutralTouchStick);
  assert.equal(read(.7,.4).x,1);
  assert.equal(read(-.7,-.4).x,-1);
  assert.equal(read(.7,.4).down,false);
  assert.equal(read(-.7,-.4).jump,false);
  assert.ok(read(.10,0).x > 0 && read(.10,0).x < read(.29,0).x);
  assert.ok(read(.32,-.30).jump && read(-.32,-.30).jump,'Up diagonals launch in both directions');
  assert.equal(readTouchStick(.32*size,-.30*size,size,'move',false).jump,false,'Private match keeps the old vertical cone');
  const jump=read(.14,-.31);
  assert.ok(jump.jump && jump.x>0,'directed jump can still move laterally');
  assert.equal(read(.02,-.14,jump.intent).jump,false);
  assert.equal(read(.02,-.31,jump.intent).jump,false);
  const neutral=read(0,-.06,jump.intent);
  assert.equal(neutral.intent,'move');
  assert.equal(read(0,-.31,neutral.intent).jump,true);
  const crouch=read(.11,.27);
  assert.ok(crouch.down && crouch.x===0);
  assert.equal(read(.13,.15,crouch.intent).down,true);
  assert.ok(!read(.26,.16,crouch.intent).down && read(.26,.16,crouch.intent).x>0);
}
assert.equal(readTouchStick(Infinity,0,75),neutralTouchStick);
assert.equal(readTouchStick(0,0,0),neutralTouchStick);
console.log('Samurai Touch Stick PASS: dead zone, progressive movement, diagonal intent and jump/crouch hysteresis.');
