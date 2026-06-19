import assert from 'node:assert/strict';
import { screenAgainstWatchlist } from './ofac';

const janeDoe = screenAgainstWatchlist({ firstName: 'Jane', lastName: 'Doe' });
assert.equal(janeDoe.status, 'clear');

const johnDoe = screenAgainstWatchlist({ firstName: 'John', lastName: 'Doe' });
assert.equal(johnDoe.status, 'flagged');

console.log('ofac.test.ts: ok');
