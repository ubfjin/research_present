import test from 'node:test';
import assert from 'node:assert/strict';
import ai from '../api/ai.js';
import { canApplyCoaching, demoCandidates, demoCoaching, demoScript, hasResearcherDirection, isBlockedAnswer, nextCoachPrompt, normalizeProject, requestedSupport, shouldBuildRequestedScript, shouldRunAudienceReview } from '../src/app/coachLogic.mjs';

test('자료만 제공하면 연구자 결론을 먼저 묻고 답변 전에는 구조를 확정하지 않는다', () => {
  assert.equal(hasResearcherDirection('', []), false);
  assert.match(nextCoachPrompt({ message: '', dialogue: [] }), /기억했으면 하는 결론/);
  assert.equal(hasResearcherDirection('오늘의 발표는 연구 소개', []), true);
  assert.match(nextCoachPrompt({ message: '우리 연구의 주요 발견', dialogue: [] }), /근거/);
});

test('막힌 답변은 발표 방향으로 취급하지 않고 힌트 다음 후보로 낮춘다', () => {
  assert.equal(isBlockedAnswer('잘 모르겠어요'), true);
  assert.equal(requestedSupport('후보 2개 보여 주세요'), 'candidates');
  assert.equal(requestedSupport('힌트 주세요'), 'hint');
  assert.equal(hasResearcherDirection('', [{ role: 'researcher', text: '잘 모르겠어요', kind: 'blocked' }]), false);
  assert.match(nextCoachPrompt({ message: '', dialogue: [], support: 'hint' }), /결과 하나/);
  assert.equal(demoCandidates('자료가 아직 충분하지 않습니다.').length, 2);
  assert.ok(demoCandidates('')[0].text.includes('[조건]'));
});

test('과학적 의미 확인이 필요한 풀이를 자동 반영하지 않는다', () => {
  const item = { status: 'held', needsConfirmation: true, proposal: 'GIA 자체를 추정했다' };
  assert.equal(canApplyCoaching(item, item.proposal, false), false);
  assert.equal(canApplyCoaching(item, '장기 NSL 성분을 추정했다', true), true);
  assert.equal(canApplyCoaching({ status: 'pending', needsConfirmation: false }, '[조건]에서 확인', true), false);
  const part = { id: 'one', title: '결과', purpose: '주요 결과를 설명', minutes: 2, claim: '', evidence: '', visual: '', concern: '' };
  assert.equal(demoCoaching([part])[0].source, 'demo');
  assert.equal(demoCoaching([part])[0].status, 'pending');
});

test('가상 청중 검토는 수락할 때만 AI 요청 경로로 진행한다', () => {
  assert.equal(shouldRunAudienceReview(undefined, true), false);
  assert.equal(shouldRunAudienceReview('skipped', true), false);
  assert.equal(shouldRunAudienceReview('accepted', true), true);
  assert.equal(shouldRunAudienceReview('accepted', false), false);
});

test('이미 요청한 대본은 흐름이 생기는 즉시 생성 대상으로 유지한다', () => {
  const part = { id: 'one', title: '결과', purpose: '결과 설명', minutes: 2, claim: '', evidence: '' };
  assert.equal(shouldBuildRequestedScript(true, [part]), true);
  assert.equal(shouldBuildRequestedScript(true, []), false);
  assert.equal(shouldBuildRequestedScript(false, [part]), false);
  assert.match(demoScript([part])[0].text, /근거와 원자료 위치를 확인/);
});

test('이전 저장 데이터는 새 기록 필드 없이도 가져올 수 있다', () => {
  const project = normalizeProject({ title: '이전 발표', parts: [] }, { id: 'new', message: '', revisions: ['should be replaced'] });
  assert.equal(project.title, '이전 발표');
  assert.deepEqual(project.revisions, []);
  assert.deepEqual(project.coaching, []);
  assert.deepEqual(project.script, []);
  assert.equal(project.initialExplanation, '');
});

test('AI 개요는 짧은 표현 코칭을 같은 응답으로 받고, 대본은 별도 요청 시 생성한다', async () => {
  const oldFetch = globalThis.fetch;
  process.env.OPENAI_API_KEY = 'test-provider-key';
  process.env.AI_ACCESS_CODE = 'test-code';
  const calls = [];
  globalThis.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    return { ok: true, json: async () => ({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(body.text.format.name === 'presentation_outline' ? { rationale: '연결 확인', sections: [], coaching: [{ sectionIndex: 0, target: 'GIA', issue: '용어가 낯섦', reason: '청중 가정', proposal: '지구의 장기 반응', needsConfirmation: true }] } : { sections: [{ sectionIndex: 0, text: '대본 초안' }] }) }] }] }) };
  };
  const req = (action, data) => ({ method: 'POST', headers: { host: 'example.test', origin: 'https://example.test', 'x-ai-access-code': 'test-code' }, body: { action, data } });
  const res = () => ({ code: 200, status(code) { this.code = code; return this; }, json(body) { this.body = body; return this; }, setHeader() {} });
  try {
    const outline = res();
    await ai(req('outline', { message: '연구자가 밝힌 결론' }), outline);
    assert.equal(outline.code, 200);
    assert.equal(outline.body.result.coaching[0].needsConfirmation, true);
    assert.equal(calls.length, 1);
    const script = res();
    await ai(req('script', { sections: [{ title: '결과' }] }), script);
    assert.equal(script.body.result.sections[0].text, '대본 초안');
    assert.equal(calls.length, 2);
  } finally { globalThis.fetch = oldFetch; }
});
