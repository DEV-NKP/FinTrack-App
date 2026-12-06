import assert from 'node:assert/strict';
import { afterRemove, belongsTo, upsertProfile } from '../src/domain/profiles';
import type { Profile } from '../src/state/session';

// Queue ops are scoped to their Sheet; legacy ops (no sheetId) belong to the connected Sheet.
assert.equal(belongsTo({ sheetId: 'A' }, 'A'), true);
assert.equal(belongsTo({ sheetId: 'A' }, 'B'), false);
assert.equal(belongsTo({}, 'B'), true);

// upsert: first profile gets a friendly default, second a numbered one, same Sheet never duplicates.
let r = upsertProfile([], { id: 'p1', spreadsheetId: 'S1', url: 'u1' });
assert.equal(r.list.length, 1);
assert.equal(r.profile.name, 'My money');
r = upsertProfile(r.list, { id: 'p2', spreadsheetId: 'S2', url: 'u2', name: ' Dipanwita ' });
assert.equal(r.list.length, 2);
assert.equal(r.profile.name, 'Dipanwita');
const again = upsertProfile(r.list, { id: 'p3', spreadsheetId: 'S2', url: 'u2b', templateVersion: '1.2.0' });
assert.equal(again.list.length, 2);
assert.equal(again.profile.id, 'p2');
assert.equal(again.profile.name, 'Dipanwita');
assert.equal(again.profile.url, 'u2b');
assert.equal(upsertProfile(r.list, { id: 'p4', spreadsheetId: 'S3', url: 'u3' }).profile.name, 'Profile 3');

// remove: active removed -> first remaining becomes active; other removed -> active unchanged.
const list: Profile[] = [
  { id: 'a', name: 'A', spreadsheetId: 'SA', url: '' },
  { id: 'b', name: 'B', spreadsheetId: 'SB', url: '' },
  { id: 'c', name: 'C', spreadsheetId: 'SC', url: '' },
];
assert.equal(afterRemove(list, 'a', 'a').active?.id, 'b');
assert.equal(afterRemove(list, 'b', 'a').active?.id, 'b');
assert.equal(afterRemove(list, 'c', 'c').list.length, 2);
assert.equal(afterRemove([list[0]!], 'a', 'a').active, undefined);
console.log('PROFILES TESTS OK');
