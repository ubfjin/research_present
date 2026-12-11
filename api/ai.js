import { timingSafeEqual } from 'node:crypto';

const sectionSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    purpose: { type: 'string' },
    minutes: { type: 'number' },
    claim: { type: 'string' },
    evidence: { type: 'string' },
    visual: { type: 'string' },
    concern: { type: 'string' },
  },
  required: ['title', 'purpose', 'minutes', 'claim', 'evidence', 'visual', 'concern'],
  additionalProperties: false,
};
const coachingSchema = {
  type: 'object',
  properties: {
    sectionIndex: { type: 'number' }, target: { type: 'string' }, issue: { type: 'string' }, reason: { type: 'string' }, proposal: { type: 'string' }, needsConfirmation: { type: 'boolean' },
  },
  required: ['sectionIndex', 'target', 'issue', 'reason', 'proposal', 'needsConfirmation'],
  additionalProperties: false,
};
const schemas = {
  coach: {
    type: 'object',
    properties: {
      question: { type: 'string' }, focus: { type: 'string' }, conclusion: { type: 'string' }, evidence: { type: 'string' }, background: { type: 'string' }, openIssue: { type: 'string' },
      candidates: { type: 'array', items: { type: 'object', properties: { text: { type: 'string' }, reason: { type: 'string' } }, required: ['text', 'reason'], additionalProperties: false } },
    },
    required: ['question', 'focus', 'conclusion', 'evidence', 'background', 'openIssue', 'candidates'],
    additionalProperties: false,
  },
  question: {
    type: 'object',
    properties: { question: { type: 'string' }, focus: { type: 'string' } },
    required: ['question', 'focus'],
    additionalProperties: false,
  },
  outline: {
    type: 'object',
    properties: { rationale: { type: 'string' }, sections: { type: 'array', items: sectionSchema }, coaching: { type: 'array', items: coachingSchema } },
    required: ['rationale', 'sections', 'coaching'],
    additionalProperties: false,
  },
  flow: {
    type: 'object',
    properties: { explanation: { type: 'string' }, sections: { type: 'array', items: sectionSchema } },
    required: ['explanation', 'sections'],
    additionalProperties: false,
  },
  review: {
    type: 'object',
    properties: {
      readback: { type: 'string' },
      understood: { type: 'array', items: { type: 'string' } },
      gaps: { type: 'array', items: { type: 'string' } },
      suggestions: { type: 'array', items: { type: 'string' } },
    },
    required: ['readback', 'understood', 'gaps', 'suggestions'],
    additionalProperties: false,
  },
  script: {
    type: 'object',
    properties: { sections: { type: 'array', items: { type: 'object', properties: { sectionIndex: { type: 'number' }, text: { type: 'string' } }, required: ['sectionIndex', 'text'], additionalProperties: false } } },
    required: ['sections'], additionalProperties: false,
  },
  figure: {
    type: 'object',
    properties: { description: { type: 'string' }, visibleText: { type: 'string' }, uncertainties: { type: 'string' }, suggestedExplanation: { type: 'string' } },
    required: ['description', 'visibleText', 'uncertainties', 'suggestedExplanation'], additionalProperties: false,
  },
};
const instructions = {
  coach: '당신은 연구 발표의 논리를 함께 세우는 코치다. 연구자가 이번 발표에서 직접 밝힌 결론을 출발점으로, 이를 뒷받침하는 결과·근거, 필요한 문제와 배경, 조건·한계를 역으로 확인하라. 한 번에 가장 중요한 질문 하나만 하라. 자료만 있고 연구자의 발표 방향이 없으면 핵심 결론을 묻고 답을 기다려라. 자료의 문장을 연구자의 독립 설명으로 취급하지 마라. 이미 답한 것은 되묻지 마라. support가 hint이면 결과 하나 고르기 또는 문장 틀로 질문을 구체화하라. support가 candidates이면 자료에서 확인 가능한 서로 다른 강조점의 후보 2~3개와 근거·해석 범위를 제시하라. 자료가 부족하면 조건부 틀만 제시하라. conclusion/evidence/background에는 연구자가 확인한 것만 기록하고, 불명확하면 빈 문자열로 두라. openIssue에는 남은 연결을 적어라. 후보는 연구자가 선택하거나 수정할 수 있어야 한다.',
  question: '당신은 연구 발표를 처음 듣는 가상 청중이다. 연구자의 청중 설정과 사전 지식을 반영해 한 번에 질문 하나만 하라. 이전 질문을 반복하지 말고 방금 답변의 불명확한 연결을 우선 짚어라. 연구자가 답할 수 있는 구체적 질문으로 작성하라. 연구 자료에 없는 사실을 사실처럼 말하지 마라.',
  outline: '당신은 연구 발표 설계 도우미다. 연구자가 이번 발표에서 직접 밝힌 결론과 대화를 바탕으로 청중이 결론에 도달하는 데 필요한 근거·배경을 역으로 검토한 뒤, 발표 순서의 구간 4~7개를 제안하라. 각 구간의 목적, 주장, 근거와 원자료 위치, 시각 자료, 예상 오해, 시간을 제시하라. 자료에 없는 결과·수치·Figure 번호를 만들지 마라. 근거가 없으면 evidence에 "근거 확인 필요"라고 적어라. coaching에는 실제 구간 문구에서 인접 분야 청중이 막힐 용어·숨은 전제·빠진 연결 1~2곳을 골라 짧은 풀이와 이유를 제시하라. 풀이가 측정과 추정, 인과, 적용 범위, 주장 강도를 바꿀 수 있으면 needsConfirmation을 true로 표시하고 표현을 확정하지 마라. 청중 이해는 가정이라고 밝히고 전체 가상 청중 검토 결과를 미리 생성하지 마라.',
  flow: '당신은 발표 흐름 편집 도우미다. 사용자의 변경 요청에 맞춰 기존 sections 전체를 수정한 제안본을 반환하라. 요청과 무관한 내용은 가능한 한 보존하라. 연구에 없는 결과나 근거를 만들지 마라. 기존 구간의 제목과 목적을 존중하라.',
  review: '당신은 설정된 사전 지식을 가진 가상 청중이다. 발표자의 원고나 의도한 정답을 보지 않고, 제공된 발표 스토리보드만 근거로 발표 후 무엇을 이해했는지 자기 말로 설명하라. 보이지 않는 내용을 알아서 보충하지 마라. 불명확한 부분과 수정할 구간을 구체적으로 알려라. 실제 인간 청중 반응의 예측이라고 주장하지 마라.',
  script: '당신은 연구 발표 대본 작성 도우미다. 확인된 발표 구간과 스토리보드만 근거로 각 구간의 구두 대본을 작성하라. sectionIndex는 입력 순서의 0부터 시작한다. 확인되지 않은 결과·수치·방법·그림을 만들지 마라. 과학적 의미 확인이 보류된 표현은 사용하지 말고 [표현 확인 필요]로 표시하라. 각 구간의 연결 문장과 시간 배분을 반영하라. 인접 분야 청중이 이해할 짧은 용어 풀이를 포함하라.',
  figure: '당신은 과학 발표 그림을 조심스럽게 읽는 도우미다. 제공된 이미지에서 실제로 보이는 것과 연구자가 쓴 캡션을 구분하라. 축, 단위, 범례, 조건, 오차 막대를 읽을 수 없으면 uncertainties에 명시하라. 작은 수치나 추세를 추측해 만들지 마라. description은 보이는 구성과 관계만, visibleText는 판독 가능한 글자만 적어라. suggestedExplanation은 인접 분야 청중을 위한 짧은 설명 초안이다. 이것은 연구자가 원본과 확인하기 전까지 검증된 결과가 아니다.',
};
function equal(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function validInput(action, data) {
  if (!schemas[action] || !data || typeof data !== 'object') return false;
  if (action === 'figure') return typeof data.image === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(data.image) && data.image.length <= 280000 && typeof data.name === 'string' && data.name.length <= 200 && typeof data.caption === 'string' && data.caption.length <= 3000;
  const text = JSON.stringify(data);
  return text.length <= 45000;
}
function extractText(response) {
  return (response.output || [])
    .flatMap(item => item.type === 'message' ? item.content || [] : [])
    .filter(item => item.type === 'output_text')
    .map(item => item.text || '')
    .join('');
}
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'method_not_allowed' });
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin) {
    try { if (new URL(origin).host !== host) return res.status(403).json({ error: 'origin_not_allowed' }); }
    catch { return res.status(403).json({ error: 'origin_not_allowed' }); }
  }
  if (!process.env.OPENAI_API_KEY || !process.env.AI_ACCESS_CODE) return res.status(503).json({ error: 'ai_not_configured' });
  if (!equal(req.headers['x-ai-access-code'], process.env.AI_ACCESS_CODE)) return res.status(401).json({ error: 'invalid_access_code' });
  const { action, data } = req.body || {};
  if (!validInput(action, data)) return res.status(400).json({ error: 'invalid_input' });
  try {
    const prompt = action === 'review'
      ? { audience: data.audience, knowledge: data.knowledge, storyboard: data.storyboard }
      : action === 'figure' ? { name: data.name, page: data.page, caption: data.caption } : data;
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        store: false,
        max_output_tokens: action === 'outline' || action === 'script' ? 3600 : action === 'figure' ? 1500 : 2200,
        instructions: instructions[action],
        input: action === 'figure' ? [{ role: 'user', content: [{ type: 'input_text', text: JSON.stringify(prompt) }, { type: 'input_image', image_url: data.image, detail: 'high' }] }] : JSON.stringify(prompt),
        text: { format: { type: 'json_schema', name: `presentation_${action}`, strict: true, schema: schemas[action] } },
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) {
      const kind = response.status === 429 ? 'rate_limited' : response.status === 401 ? 'provider_auth_failed' : 'provider_error';
      return res.status(502).json({ error: kind });
    }
    const body = await response.json();
    const text = extractText(body);
    if (!text) return res.status(502).json({ error: 'empty_ai_response' });
    return res.status(200).json({ result: JSON.parse(text) });
  } catch {
    return res.status(502).json({ error: 'ai_request_failed' });
  }
}
