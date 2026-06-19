import assert from 'node:assert/strict';
import { parseGenericIDText } from './parsers';
import { mergeParsedIDData } from './ocrParsing';

const sample = `
JOHN DOE
ID NO: 123456789
DOB: 1990-01-01
`;

const parsed = parseGenericIDText(sample);
assert.equal(parsed.firstName, 'John');
assert.equal(parsed.lastName, 'Doe');
assert.equal(parsed.idNumber, '123456789');
assert.equal(parsed.dob, '1990-01-01');

const sample2 = `
HANE DIOES
Passport No. 987654321
Date of Birth 2001/02/03
`;

const parsed2 = parseGenericIDText(sample2);
assert.equal(parsed2.firstName, 'Hane');
assert.equal(parsed2.lastName, 'Dioes');
assert.equal(parsed2.idNumber, '987654321');
assert.equal(parsed2.dob, '2001-02-03');

const sample3 = `
Driver License
A1234567
1953-09-15
`;

const parsed3 = parseGenericIDText(sample3);
assert.equal(parsed3.firstName, undefined);
assert.equal(parsed3.lastName, undefined);
assert.equal(parsed3.idNumber, 'A1234567');
assert.equal(parsed3.dob, '1953-09-15');

const sample4 = `
Go Dl
221234567
2021-01-21
`;

const parsed4 = parseGenericIDText(sample4);
assert.equal(parsed4.firstName, undefined);
assert.equal(parsed4.lastName, undefined);
assert.equal(parsed4.idNumber, '221234567');
assert.equal(parsed4.dob, '2021-01-21');

const sample5 = `
Image
---
A1234567
1953-09-15
`;

const parsed5 = parseGenericIDText(sample5);
assert.equal(parsed5.firstName, undefined);
assert.equal(parsed5.lastName, undefined);
assert.equal(parsed5.idNumber, 'A1234567');
assert.equal(parsed5.dob, '1953-09-15');

const merged = mergeParsedIDData({ firstName: 'Image', lastName: '---', idNumber: 'A1234567' }, { firstName: 'John', lastName: 'Doe' });
assert.equal(merged.firstName, 'John');
assert.equal(merged.lastName, 'Doe');
assert.equal(merged.idNumber, 'A1234567');

console.log('parsers.test.ts: ok');
