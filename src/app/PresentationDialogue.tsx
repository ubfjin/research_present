import { useState } from 'react';
import { ArrowRight, MessageCircle, Send } from 'lucide-react';
import { askAI } from './aiClient';
import { demoCandidates, hasResearcherDirection, nextCoachPrompt, requestedSupport } from './coachLogic.mjs';
import { materialContext, researchExcerpt } from './materialUtils.mjs';

export type DialogueMessage = { role: 'audience' | 'researcher'; text: string; source?: 'ai' | 'demo'; kind?: 'answer' | 'blocked' | 'candidate' };
export type CoachSnapshot = { question: string; focus: string; conclusion: string; evidence: string; background: string; openIssue: string; candidates: { text: string; reason: string }[]; source: 'ai' | 'demo' };
type Project = { research: string; materials?: { kind: string; name: string; page?: number; caption: string; analysis?: { description: string; visibleText: string; uncertainties: string; suggestedExplanation: string }; confirmed?: boolean }[]; audience: string; knowledge: string; relevance: string; message: string; initialExplanation?: string; dialogue?: DialogueMessage[]; coach?: CoachSnapshot };

export function PresentationDialogue({ project, onUpdate, onContinue, aiEnabled, accessCode }: {
  project: Project;
  onUpdate: (patch: { dialogue?: DialogueMessage[]; message?: string; initialExplanation?: string; coach?: CoachSnapshot }) => void;
  onContinue: () => void;
  aiEnabled: boolean;
  accessCode: string;
}) {
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [support, setSupport] = useState<'question' | 'hint' | 'candidates'>('question');
  const [localCoach, setLocalCoach] = useState<CoachSnapshot | null>(null);
  const messages = project.dialogue || [];
  const coach = localCoach || project.coach;
  const hasDirection = hasResearcherDirection(project.message, messages);
  const current = coach?.question || nextCoachPrompt({ message: project.message, dialogue: messages, support });
  const aiCandidates = Boolean(aiEnabled && coach?.source === 'ai' && coach.candidates?.length >= 2);
  const candidates = support === 'candidates' ? (aiCandidates ? coach!.candidates : demoCandidates(project.research)) : [];

  const respond = async (updated: DialogueMessage[], level: 'question' | 'hint' | 'candidates', currentMessage = project.message) => {
    if (!aiEnabled) {
      const next: CoachSnapshot = { question: nextCoachPrompt({ message: currentMessage, dialogue: updated, support: level }), focus: level, conclusion: '', evidence: '', background: '', openIssue: '', candidates: level === 'candidates' ? demoCandidates(project.research) : [], source: 'demo' };
      setLocalCoach(next);
      onUpdate({ dialogue: updated, coach: next });
      return;
    }
    setBusy(true);
    setError('');
    try {
      const result = await askAI<Omit<CoachSnapshot, 'source'>>('coach', {
        research: researchExcerpt(project.research), materials: materialContext(project.materials), audience: project.audience, knowledge: project.knowledge,
        relevance: project.relevance, message: currentMessage, dialogue: updated.slice(-16), support: level,
      }, accessCode);
      const next: CoachSnapshot = { ...result, source: 'ai' };
      setLocalCoach(next);
      onUpdate({ dialogue: updated, coach: next });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '질문을 준비하지 못했습니다.');
      onUpdate({ dialogue: updated });
    } finally { setBusy(false); }
  };

  const send = async (value = input, kind: DialogueMessage['kind'] = 'answer') => {
    const answer = value.trim();
    if (!answer || busy) return;
    if (kind === 'candidate' && /\[[^\]]+\]/.test(answer)) { setError('문장 틀의 [ ] 부분을 연구 내용으로 채우거나 수정한 뒤 보내 주세요.'); return; }
    const requestedLevel = requestedSupport(answer);
    if (requestedLevel !== 'question') kind = 'blocked';
    const updated: DialogueMessage[] = [...messages, { role: 'audience', text: current, source: coach?.source || 'demo' }, { role: 'researcher', text: answer, kind }];
    const patch: { dialogue: DialogueMessage[]; message?: string; initialExplanation?: string; coach?: CoachSnapshot } = { dialogue: updated };
    if (!project.initialExplanation && !messages.some(x => x.role === 'researcher')) patch.initialExplanation = answer;
    if (!project.message.trim() && kind !== 'blocked') patch.message = answer;
    const nextLevel = requestedLevel !== 'question' ? requestedLevel : kind === 'blocked' ? 'hint' : 'question';
    setInput(''); setSupport(nextLevel); setLocalCoach(null);
    onUpdate(patch);
    await respond(updated, nextLevel, patch.message || project.message);
  };

  const askForHelp = async () => {
    const level = support === 'question' ? 'hint' : 'candidates';
    setSupport(level);
    if (level === 'hint' && !project.initialExplanation && !messages.some(x => x.role === 'researcher')) onUpdate({ initialExplanation: '답하기 어렵다고 응답함' });
    await respond(messages, level);
  };

  return <div className="stack">
    <div className="intro"><MessageCircle size={21}/><div><strong>결론에서 거꾸로 발표의 논리를 쌓아 봅니다</strong><p>한 번에 중요한 연결 하나를 묻습니다. 답을 이어가거나, 필요할 때 직접 흐름 초안을 요청하세요.</p></div></div>
    <div className="note">{aiEnabled ? 'AI 코치가 연구 자료와 연구자의 답변을 함께 읽습니다. AI 정리는 연구자가 확인하기 전까지 제안입니다.' : '규칙 기반 데모: 질문과 문장 틀은 연구 내용의 의미를 분석하지 않은 예시입니다.'}</div>
    <div className="coach-map"><strong>지금까지의 발표 논리</strong><div><span>전하고 싶은 결론</span><p>{project.message || coach?.conclusion || '연구자의 설명을 기다리고 있습니다.'}</p></div><div><span>뒷받침할 결과·근거</span><p>{coach?.evidence || '대화에서 확인할 내용'}</p></div><div><span>앞에서 필요한 문제·배경</span><p>{coach?.background || '대화에서 확인할 내용'}</p></div><div><span>남은 연결</span><p>{coach?.openIssue || '연구자와 함께 확인할 내용'}</p></div>{coach?.source === 'ai' && <small>결론 외 항목은 AI가 대화를 정리한 초안입니다. 연구 자료와 의도를 확인해 주세요.</small>}</div>
    <div className="dialogue-thread">
      {messages.map((m, i) => <div key={i} className={`chat-bubble ${m.role}`}><small>{m.role === 'audience' ? (m.source === 'ai' ? 'AI 코치' : '코치 · 데모') : '나의 답변'}</small><p>{m.text}</p></div>)}
      <div className="chat-bubble audience current"><small>코치 · 다음 질문</small><p>{busy ? '다음 연결을 살펴보고 있습니다…' : current}</p></div>
    </div>
    {error && <div className="note">{error} <button className="secondary" onClick={() => respond(messages, support)}>다시 요청</button></div>}
    {candidates.length > 0 && <div className="card coach-candidates"><strong>{aiCandidates ? '자료를 바탕으로 한 후보 · 연구자가 선택·수정' : '데모 문장 틀 · 실제 결과를 채워 주세요'}</strong>{candidates.slice(0, 3).map((item, i) => <div key={i}><p>{item.text}</p><small>{item.reason}</small><button className="secondary" onClick={() => setInput(item.text)}>입력창에서 수정</button></div>)}</div>}
    <div className="chat-compose"><textarea rows={3} value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) send(); }} placeholder="연구자의 말로 편하게 적어 주세요..."/><button className="primary" onClick={() => send(input, support === 'candidates' ? 'candidate' : 'answer')} disabled={!input.trim() || busy}><Send size={16}/> 답변 보내기</button></div>
    <div className="coach-controls"><button className="secondary" disabled={busy || support === 'candidates'} onClick={askForHelp}>{support === 'question' ? '답하기 어려워요 · 힌트' : '그래도 어려워요 · 후보 보기'}</button>{hasDirection && <span>이미 답한 내용은 다음 질문에 반영합니다.</span>}</div>
    <div className="actions"><span className="subtle">연구자 답변 {messages.filter(x => x.role === 'researcher').length}개 · 언제든 더 대화할 수 있습니다</span><button className="primary" onClick={onContinue} disabled={!hasDirection || busy}>현재 판단으로 흐름 초안 만들기 <ArrowRight size={17}/></button></div>
  </div>;
}
