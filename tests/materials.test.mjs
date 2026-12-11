import test from 'node:test';
import assert from 'node:assert/strict';
import { pdfPageMode, validateFigureDataUrl, materialContext, researchExcerpt } from '../src/app/materialUtils.mjs';
import { normalizeProject } from '../src/app/coachLogic.mjs';

test('short or scanned PDF pages need OCR, while text pages retain extracted text', () => {
  assert.equal(pdfPageMode('Figure 1'), 'ocr');
  assert.equal(pdfPageMode('선택할 수 있는 본문 글자 '.repeat(5)), 'text');
});
test('only bounded JPEG previews qualify for figure analysis', () => {
  assert.equal(validateFigureDataUrl('data:image/jpeg;base64,AAAA'), true);
  assert.equal(validateFigureDataUrl('data:image/png;base64,AAAA'), false);
});
test('researcher caption and confirmed visual analysis are distinguished', () => {
  const item = { kind: 'pdf-page', name: 'paper.pdf', page: 3, caption: '연구자 캡션', analysis: { description: 'AI 설명', visibleText: '', uncertainties: '', suggestedExplanation: '' }, confirmed: false };
  assert.match(materialContext([item]), /연구자 캡션/);
  assert.doesNotMatch(materialContext([item]), /AI 설명/);
  assert.match(materialContext([{ ...item, confirmed: true }]), /AI 설명/);
});
test('long PDF imports retain opening and conclusion and disclose omission', () => {
  const excerpt = researchExcerpt(`START${'x'.repeat(200)}END`, 100);
  assert.match(excerpt, /^START/);
  assert.match(excerpt, /END$/);
  assert.match(excerpt, /생략됨/);
});
test('old projects load with empty PDF and figure collections', () => {
  const project = normalizeProject({ title: 'old' }, { materials: [], pdfSources: [] });
  assert.deepEqual(project.materials, []);
  assert.deepEqual(project.pdfSources, []);
});
