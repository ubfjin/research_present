export function hasResearcherDirection(message, dialogue = []) {
  return Boolean((message?.trim() && !isBlockedAnswer(message)) || dialogue.some(item => item.role === 'researcher' && item.text?.trim() && item.kind !== 'blocked' && !isBlockedAnswer(item.text)));
}

export function isBlockedAnswer(text = '') {
  return /^(잘\s*)?(모르겠|어렵|막혔|생각이\s*안|답하기\s*어렵)/.test(text.trim());
}

export function requestedSupport(text = '') {
  if (/(후보|선택지|예시).*(보여|알려|줘|주세요)/.test(text) || /(보여|알려|줘|주세요).*(후보|선택지|예시)/.test(text)) return 'candidates';
  if (isBlockedAnswer(text) || /(힌트|도움).*(줘|주세요|필요)/.test(text)) return 'hint';
  return 'question';
}

export function canApplyCoaching(item, text, explicitlyEdited = false) {
  return item.status !== 'accepted' && Boolean(text?.trim()) && !/\[[^\]]+\]/.test(text) && (!item.needsConfirmation || explicitlyEdited);
}

export function shouldRunAudienceReview(choice, aiEnabled) {
  return choice === 'accepted' && Boolean(aiEnabled);
}

export function shouldBuildRequestedScript(requested, parts) {
  return Boolean(requested && parts?.length);
}

export function nextCoachPrompt({ message = '', dialogue = [], support = 'question' }) {
  if (!hasResearcherDirection(message, dialogue)) {
    if (support === 'candidates') return '자료에서 중요하다고 생각하는 결과를 고르거나, 아래 후보를 수정해 주세요.';
    if (support === 'hint') return '가장 보여주고 싶은 결과 하나를 떠올려 보세요. “이 연구는 ___ 조건에서 ___을 보여준다”로 시작해도 됩니다.';
    return '이번 발표가 끝났을 때 청중이 기억했으면 하는 결론이나 발견은 무엇인가요? 완성된 문장이 아니어도 괜찮습니다.';
  }
  const replies = dialogue.filter(item => item.role === 'researcher' && item.kind !== 'blocked').length;
  if (support === 'hint') return '그 결론을 가장 직접적으로 뒷받침하는 결과나 그림 하나를 골라 주세요. “___ 결과가 ___ 주장을 뒷받침한다”로 적어도 됩니다.';
  if (replies < 2) return '그 결론을 청중이 납득하려면 어떤 결과나 근거를 먼저 보아야 하나요?';
  if (replies < 3) return '그 결과가 왜 중요한지 이해하려면, 앞에서 어떤 문제나 기존 지식의 빈틈을 설명해야 하나요?';
  return '지금까지의 결론과 근거 사이에 청중이 놓칠 만한 연결이나 꼭 남겨야 할 조건은 무엇인가요? 더 대화하거나 흐름 초안을 만들 수 있습니다.';
}

export function demoCandidates(research = '') {
  const sentence = research.split(/[.!?。\n]/).map(x => x.trim()).find(x => x.length > 18);
  const anchor = sentence ? `자료에서 확인할 부분: “${sentence.slice(0, 110)}”` : '자료의 실제 결과와 조건을 확인해 채워 주세요.';
  return [
    { text: '이 연구는 [조건]에서 [주요 결과]를 보여준다.', reason: `결과를 중심으로 전달합니다. ${anchor}` },
    { text: '[기존의 빈틈]을 [연구 접근]으로 살펴보아 [확인된 의미]를 제시한다.', reason: `문제와 접근의 연결을 강조합니다. ${anchor}` },
  ];
}

export function demoCoaching(parts = []) {
  const index = parts.findIndex(x => x.claim || x.purpose);
  if (index < 0) return [];
  const part = parts[index];
  return [{ id: `demo-${part.id}`, partId: part.id, target: part.claim || part.purpose, issue: '이 구간의 핵심 용어나 앞뒤 연결이 청중에게 충분히 설명되는지 확인해 보세요.', reason: '규칙 기반 데모는 연구 내용의 과학적 의미를 판정하지 않습니다.', proposal: '이 결과를 이해하려면 먼저 [필요한 배경]을 알아야 합니다. [결과]는 [조건]에서 확인되었습니다.', needsConfirmation: false, status: 'pending', finalText: '', source: 'demo' }];
}

export function demoScript(parts = []) {
  return parts.map((part, index) => ({ partId: part.id, text: `${index + 1}. ${part.title} (${part.minutes}분)\n${part.claim || part.purpose || '[이 구간의 핵심 메시지를 적어 주세요.]'}\n${part.evidence ? `근거: ${part.evidence}` : '근거와 원자료 위치를 확인해 주세요.'}${part.explanation ? `\n청중을 위한 풀이: ${part.explanation}` : ''}\n다음 구간으로 이어지는 문장은 연구자가 직접 확인해 주세요.` }));
}

export function normalizeProject(project, fresh) {
  return {
    ...fresh,
    ...project,
    dialogue: Array.isArray(project?.dialogue) ? project.dialogue : [],
    coaching: Array.isArray(project?.coaching) ? project.coaching : [],
    revisions: Array.isArray(project?.revisions) ? project.revisions : [],
    script: Array.isArray(project?.script) ? project.script : [],
    materials: Array.isArray(project?.materials) ? project.materials : [],
    pdfSources: Array.isArray(project?.pdfSources) ? project.pdfSources : [],
    initialExplanation: project?.initialExplanation || '',
    requestedScript: Boolean(project?.requestedScript),
  };
}
