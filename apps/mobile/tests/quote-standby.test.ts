import assert from 'node:assert/strict';
import test from 'node:test';
import { STANDBY_PRO_HINT, STANDBY_PRO_TEXT, proMayChangeQuote } from '../lib/quote-standby.ts';

test('a pro on standby is told they are still on the list', () => {
  assert.match(STANDBY_PRO_TEXT, /chosen another pro/);
  assert.match(STANDBY_PRO_TEXT, /still on the list/);
  assert.match(STANDBY_PRO_HINT, /contact details stay private/);
});

test('a pro cannot change a price that is accepted or on standby', () => {
  assert.equal(proMayChangeQuote('standby'), false);
  assert.equal(proMayChangeQuote('accepted'), false);
  assert.equal(proMayChangeQuote('sent'), true);
  assert.equal(proMayChangeQuote('declined'), true);
  assert.equal(proMayChangeQuote(undefined), true);
});
