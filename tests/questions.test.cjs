const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const context = {window:{}, Math};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/course.js'), 'utf8'), context);
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/questions.js'), 'utf8'), context);
const quiz = context.window.Quiz;

test('reached multiplier matches the five markers placed along the book stairs',()=>{
  const course=context.window.Course;
  for(const [books,multiplier] of [[0,0],[5,0],[6,1],[17,1],[18,2],[28,2],[30,3],[42,4],[54,5],[60,5]])assert.equal(course.multiplierForBooks(books),multiplier);
});

test('each stage places at most 20 books and the 60-book staircase reaches the original summit', () => {
  const course=context.window.Course;
  assert.equal(course.booksPerLevel,20);
  for(const level of course.gatePickups)assert.equal(level.reduce((sum,pickups)=>sum+pickups.length,0),20);
  assert.equal(course.requiredBooks,60);
  assert.ok(Math.abs(course.requiredBooks*course.stepHeight-7.2)<1e-9);
  assert.ok(Math.abs(course.requiredBooks*course.stepDepth-17.4)<1e-9);
});

test('each run has exactly five questions across levels of two, two, and one', () => {
  for (let i = 0; i < 300; i++) {
    const run = quiz.createRun();
    assert.equal(run.length, 3);
    run.forEach((level,index)=>assert.equal(level.length,[2,2,1][index]));
    assert.equal(new Set(run.flat().map(question => question.expression)).size, 5);
    assert.ok(run[0].some(question => question.operator === '+'));
    assert.ok(run[0].some(question => question.operator === '−'));
    assert.ok(run[1].some(question => question.operator === '×'));
    assert.ok(run[1].some(question => question.operator === '÷'));
    assert.ok(run[2].every(question => question.operator === 'power'));
  }
  assert.equal(quiz.totalQuestions, 5);
});

test('random answers satisfy the inverse arithmetic operations and offer one unique correct choice', () => {
  const answerPositions = new Set();
  const expressions = new Set();
  for (let i = 0; i < 1000; i++) {
    for (const q of quiz.createRun().flat()) {
      expressions.add(q.expression);
      assert.ok(Number.isInteger(q.answer) && q.answer > 0 && q.answer <= 4096);
      if (q.operator === '+') assert.equal(q.answer - q.a, q.b);
      if (q.operator === '−') assert.equal(q.answer + q.b, q.a);
      if (q.operator === '×') {assert.equal(q.answer / q.a, q.b);assert.match(q.displayExpression,/ X /);}
      if (q.operator === '÷') {
        assert.match(q.displayExpression,/ \/ /);
        assert.notEqual(q.b, 0);
        assert.equal(q.answer * q.b, q.a);
      }
      if (q.operator === 'power') assert.ok(Math.abs(Math.log(q.answer) / Math.log(q.a) - q.b) < 1e-10);
      assert.equal(q.options.length, 3);
      assert.equal(new Set(q.options).size, 3);
      assert.equal(q.options.filter(value => value === q.answer).length, 1);
      assert.ok(q.options.every(value => Number.isInteger(value) && value > 0 && value <= 9999));
      answerPositions.add(q.options.indexOf(q.answer));
    }
  }
  assert.equal(answerPositions.size, 3);
  assert.ok(expressions.size > 200);
});
