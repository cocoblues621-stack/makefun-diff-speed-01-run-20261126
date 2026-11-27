import assert from 'node:assert/strict';
import { run } from '../solve.js';

const cases = [
  {
    name: 'empty texts',
    input: { old: '', new: '' },
    expected: 'makefun-diff/1 old=0 new=0 hunks=0 deleted=0 inserted=0\n',
  },
  {
    name: 'identical text',
    input: { old: 'alpha\nbeta', new: 'alpha\nbeta' },
    expected: 'makefun-diff/1 old=2 new=2 hunks=0 deleted=0 inserted=0\n',
  },
  {
    name: 'replacement with final newlines',
    input: { old: 'a\n', new: 'b\n' },
    expected: 'makefun-diff/1 old=1 new=1 hunks=1 deleted=1 inserted=1\n@ 1 1 1 1\n-a\n+b\n',
  },
  {
    name: 'replacement without final newlines',
    input: { old: 'a', new: 'b' },
    expected: 'makefun-diff/1 old=1 new=1 hunks=1 deleted=1 inserted=1\n@ 1 1 1 1\n-a\n%\n+b\n%\n',
  },
];

for (const testCase of cases) {
  assert.equal(run(testCase.input), testCase.expected, testCase.name);
}

console.log(`Passed ${cases.length} smoke tests.`);
