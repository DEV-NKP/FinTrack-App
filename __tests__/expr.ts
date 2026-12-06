import assert from 'node:assert/strict';
import { evalExpr, isExpression } from '../src/lib/expr';

const cases: [string, number | null][] = [
  ['100+120', 220],
  ['100 + 120', 220],
  ['1,000+500', 1500],
  ['50*3', 150],
  ['50×3', 150],
  ['100/4', 25],
  ['100÷4', 25],
  ['100-30', 70],
  ['100−30', 70],
  ['2+3*4', 14],
  ['(2+3)*4', 20],
  ['-500', -500],
  ['--5', 5],
  ['12.5+0.5', 13],
  ['0.1+0.2', 0.3],
  ['200+10%', 220],
  ['200-10%', 180],
  ['50%', 0.5],
  ['200*10%', 20],
  ['1/0', null],
  ['abc', null],
  ['', null],
  ['5+', null],
  ['(2+3', null],
  ['2++3', 5],
  ['1e5', null],
  ['.5+.5', 1],
];
for (const [input, want] of cases) assert.equal(evalExpr(input), want, `evalExpr(${JSON.stringify(input)})`);
assert.equal(evalExpr('100+', true), 100);
assert.equal(evalExpr('100+20*', true), 120);
assert.equal(evalExpr('(', true), null);
assert.equal(isExpression('100'), false);
assert.equal(isExpression('-100'), false);
assert.equal(isExpression('100+1'), true);
assert.equal(isExpression('5%'), true);
console.log('EXPR TESTS OK');
