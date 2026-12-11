export const MAX_PDF_BYTES = 15 * 1024 * 1024;
export const MAX_PDF_PAGES = 20;
export const MAX_FIGURES = 6;
export const MAX_IMAGE_DATA_URL = 280000;

export function pdfPageMode(text = '') {
  return text.replace(/\s/g, '').length >= 40 ? 'text' : 'ocr';
}

export function validateFigureDataUrl(value) {
  return typeof value === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) && value.length <= MAX_IMAGE_DATA_URL;
}

export function materialContext(materials = []) {
  return materials.map(item => {
    const source = item.kind === 'pdf-page' ? `${item.name} ${item.page}쪽 이미지` : item.name;
    const note = item.analysis && item.confirmed ? `연구자가 확인한 AI 시각 분석: ${item.analysis.description}; 읽힌 글자: ${item.analysis.visibleText}; 불확실: ${item.analysis.uncertainties}; 설명 제안: ${item.analysis.suggestedExplanation}` : item.analysis ? 'AI 시각 분석 결과가 있으나 연구자 확인 전' : '이미지 자체는 AI가 아직 보지 않음';
    return `[그림 출처: ${source}; 연구자 캡션: ${item.caption || '없음'}; ${note}]`;
  }).join('\n').slice(0, 5000);
}

export function researchExcerpt(text = '', limit = 18000) {
  if (text.length <= limit) return text;
  const head = Math.floor(limit * .65);
  return `${text.slice(0, head)}\n[중간 부분은 길이 제한으로 AI 입력에서 생략됨]\n${text.slice(-Math.floor(limit * .3))}`;
}
