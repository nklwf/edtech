require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const clientModule = require('../lib/supabase/client.ts');

let rpcCall = null;
let rpcResponse = { data: [{ report_id: 'report-1', duplicate: false }], error: null };
clientModule.getSupabase = () => ({ rpc: async (name, payload) => { rpcCall = { name, payload }; return rpcResponse; } });
const { validateQuestionReport, buildQuestionReportSnapshot, submitQuestionReport } = require('../lib/question-reports.ts');

const question = {
  question_id: 'paper_q1', subject: 'physics', paper: 1, format: 'mcq',
  prompt: { mode: 'text', images: ['/q1.png'], text: 'Question text' }, options: { A: 'A', B: 'B', C: 'C', D: 'D' },
  answer: { correct_option: 'B', verified: true }, taxonomy: { chapter_id: 'F4_C2', chapter: 'Force and Motion I', form: 4 },
  difficulty: { label: 'medium' }, explanation: null, provenance: { type: 'source', source_id: 'paper' },
};

test('question report validation rejects missing categories and oversized comments', () => {
  assert.match(validateQuestionReport('', ''), /Choose/);
  assert.match(validateQuestionReport('other', 'x'.repeat(1001)), /1,000/);
  assert.equal(validateQuestionReport('wrong_answer', 'Please check this.'), null);
});

test('question report captures bounded question and session context', async () => {
  const result = await submitQuestionReport({ question, selectedOption: 'A', sessionId: 'session-1', context: 'practice', reportType: 'wrong_answer', details: '  Please check this.  ' });
  assert.deepEqual(result, { id: 'report-1', duplicate: false });
  assert.equal(rpcCall.name, 'submit_question_report');
  assert.equal(rpcCall.payload.p_question_id, 'paper_q1');
  assert.equal(rpcCall.payload.p_session_id, 'session-1');
  assert.equal(rpcCall.payload.p_details, 'Please check this.');
  assert.deepEqual(rpcCall.payload.p_question_context, buildQuestionReportSnapshot(question, 'A'));
  assert.equal(rpcCall.payload.p_question_context.correct_option, 'B');
});

test('duplicate open reports return the existing report safely', async () => {
  rpcResponse = { data: [{ report_id: 'report-1', duplicate: true }], error: null };
  assert.equal((await submitQuestionReport({ question, selectedOption: null, context: 'mock', reportType: 'wrong_answer', details: '' })).duplicate, true);
  rpcResponse = { data: null, error: new Error('Too many reports submitted') };
  await assert.rejects(submitQuestionReport({ question, selectedOption: null, context: 'mock', reportType: 'other', details: '' }), /Too many/);
});
