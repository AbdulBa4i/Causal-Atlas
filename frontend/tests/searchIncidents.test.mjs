import assert from 'node:assert/strict';
import test from 'node:test';
import { searchIncidents } from '../src/searchIncidents.ts';

const recent = Array.from({ length: 6 }, (_, i) => ({
  incident_id: 'INC-' + i, title: 'Temperature alarm', status: 'Open', root_cause_node: 'rack_a'
}));
const older = {
  incident_id: 'INC-42', title: 'Pump failure', status: 'Resolved', root_cause_node: 'valve_b'
};
const history = [...recent, older];

test('clearing search restores the most recent six in order', () => {
  assert.deepEqual(searchIncidents(history, '   '), recent);
  assert.deepEqual(searchIncidents(history, ''), recent);
});

for (const query of ['inc-42', ' PUMP ', 'resolved', 'VALVE_B']) {
  test('finds an incident beyond the recent six by ' + query, () => {
    assert.deepEqual(searchIncidents(history, query), [older]);
  });
}

test('a search can return more than six results without changing the history', () => {
  assert.deepEqual(searchIncidents(history, 'INC-'), [...recent, older]);
  assert.deepEqual(searchIncidents(history, 'absent'), []);
  assert.deepEqual(history, [...recent, older]);
});
