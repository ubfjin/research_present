import { useEffect, useState, type ReactNode } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, Download, FileText, Plus, Upload } from 'lucide-react';
import './app.css';
import './dialogue.css';
import { PresentationDialogue, type DialogueMessage, type CoachSnapshot } from './PresentationDialogue';
import { FlowAssistant } from './FlowAssistant';
import { askAI, getAIStatus, observeAIRequests, verifyAICode, type ServerStatus } from './aiClient';
import { AudienceReview } from './AudienceReview';
import { CoachingPanel } from './CoachingPanel';
import { ScriptPanel } from './ScriptPanel';
import { RevisionPanel } from './RevisionPanel';
import { ResearchMaterials, type Material, type PdfSource } from './ResearchMaterials';
import { AIConnectionPanel } from './AIConnectionPanel';
import { aiMode, codeStatus } from './aiState.mjs';
import { demoCoaching, demoScript, hasResearcherDirection, normalizeProject, shouldBuildRequestedScript } from './coachLogic.mjs';
import { materialContext, researchExcerpt } from './materialUtils.mjs';

type Part = { id: string; title: string; purpose: string; minutes: number; claim: string; evidence: string; visual: string; visualMaterialId?: string; concern: string; explanation?: string };
type Coaching = { id: string; partId: string; target: string; issue: string; reason: string; proposal: string; needsConfirmation: boolean; status: 'pending' | 'accepted' | 'rejected' | 'held'; finalText: string; source: 'ai' | 'demo' };
type Revision = { id: string; target: string; original: string; proposal: string; decision: string; final: string; status: string; source?: 'ai' | 'demo' | 'researcher'; at: string };
type ScriptSection = { partId: string; text: string };
type Project = { id: string; title: string; research: string; materials?: Material[]; pdfSources?: PdfSource[]; audience: string; knowledge: string; relevance: string; context: string; minutes: number; message: string; initialExplanation?: string; requestedScript?: boolean; coach?: CoachSnapshot; coaching?: Coaching[]; revisions?: Revision[]; script?: ScriptSection[]; scriptSource?: 'ai' | 'demo'; reviewChoice?: 'accepted' | 'skipped'; outlineDialogueCount?: number; answers: string[]; dialogue?: DialogueMessage[]; parts: Part[]; outlineSource?: 'ai' | 'demo'; updated: string };
const KEY = 'research-story-studio-v1';
const steps = ['연구와 청중', '구조 설계 대화', '발표 흐름', '스토리보드·대본', '이해 점검'];
const id = () => Math.random().toString(36).slice(2, 10);
const fresh = (): Project => ({ id: id(), title: '', research: '', materials: [], pdfSources: [], audience: '', knowledge: '', relevance: '', context: '', minutes: 10, message: '', initialExplanation: '', requestedScript: false, coaching: [], revisions: [], script: [], answers: ['', '', ''], dialogue: [], parts: [], updated: new Date().toISOString() });
const sections = (p: Project): Part[] => [
  ['왜 이 문제인가', '청중의 관심과 문제를 연결합니다.', .18],
  ['무엇이 아직 밝혀지지 않았나', '기존 지식의 빈틈을 보여줍니다.', .15],
  ['우리는 무엇을 했나', '연구 질문과 접근을 이해시킵니다.', .2],
  ['무엇을 발견했나', '가장 중요한 결과를 근거와 함께 제시합니다.', .32],
  ['그래서 무엇이 달라지나', '의미와 적용 범위를 정리합니다.', .15],
].map(([title, purpose, weight], index) => {
  const replies = (p.dialogue || []).filter(x => x.role === 'researcher').map(x => x.text);
  const contextualPurpose = index === 0 && replies[0] ? `${purpose} 연구자의 설명: ${replies[0].slice(0, 140)}` : index === 1 && replies[2] ? `${purpose} 필요한 배경: ${replies[2].slice(0, 140)}` : purpose;
  return { id: id(), title: String(title), purpose: String(contextualPurpose), minutes: Math.round(p.minutes * Number(weight) * 2) / 2, claim: index === 4 ? p.message : '', evidence: index === 3 && replies[3] ? replies[3].slice(0, 160) : '', visual: '', concern: '' };
});
function load(): Project[] { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v.map(x => normalizeProject(x, fresh())) : []; } catch { return []; } }
function download(p: Project) { const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'research-story-studio', project: p }, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = u; a.download = (p.title || '발표 프로젝트').replace(/[\\/:*?"<>|]/g, '-') + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); }
const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;

export default function App() {
  const [projects, setProjects] = useState<Project[]>(load);
  const [selected, setSelected] = useState<string | null>(null);
  const [draft, setDraft] = useState<Project | null>(null);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState('');
  const [serverStatus, setServerStatus] = useState<ServerStatus>('checking');
  const [accessCode, setAccessCode] = useState(() => sessionStorage.getItem('research-story-ai-code') || '');
  const [verifiedCode, setVerifiedCode] = useState('');
  const [attemptedCode, setAttemptedCode] = useState('');
  const [attemptResult, setAttemptResult] = useState<'invalid' | 'failed' | ''>('');
  const [authBusy, setAuthBusy] = useState(false);
  const [requestFailed, setRequestFailed] = useState(false);
  const [demoChosen, setDemoChosen] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const authStatus = codeStatus(accessCode, verifiedCode, attemptedCode, attemptResult);
  const aiEnabled = aiMode(serverStatus, accessCode, verifiedCode, attemptedCode, attemptResult) && !demoChosen;
  const p = draft || projects.find(x => x.id === selected);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(projects)); } catch { setNotice('브라우저 저장 공간이 부족합니다. 프로젝트를 JSON으로 내보내 보관해 주세요.'); } }, [projects]);
  useEffect(() => { getAIStatus().then(setServerStatus); }, []);
  useEffect(() => { if (accessCode) sessionStorage.setItem('research-story-ai-code', accessCode); else sessionStorage.removeItem('research-story-ai-code'); }, [accessCode]);
  useEffect(() => observeAIRequests((event, code) => {
    if (code !== accessCode) return;
    if (event === 'invalid') {
      setVerifiedCode('');
      setAttemptedCode(code);
      setAttemptResult('invalid');
      setRequestFailed(false);
    } else setRequestFailed(event === 'failed');
  }), [accessCode]);
  const changeCode = (value: string) => {
    setAccessCode(value);
    setVerifiedCode('');
    setAttemptedCode('');
    setAttemptResult('');
    setRequestFailed(false);
    setDemoChosen(false);
  };
  const verifyCode = async () => {
    const candidate = accessCode;
    if (!candidate.trim() || authBusy) return;
    setAuthBusy(true);
    setAttemptedCode(candidate);
    setAttemptResult('');
    setRequestFailed(false);
    try {
      const result = await verifyAICode(candidate);
      if (result === 'authenticated') {
        setVerifiedCode(candidate);
        setDemoChosen(false);
      } else {
        setVerifiedCode('');
        setAttemptResult('invalid');
      }
    } catch {
      setVerifiedCode('');
      setAttemptResult('failed');
    } finally { setAuthBusy(false); }
  };
  const update = (patch: Partial<Project>) => { if (!p) return; const stamp = new Date().toISOString(); if (draft) setDraft(x => x ? { ...x, ...patch, updated: stamp } : x); else setProjects(xs => xs.map(x => x.id === p.id ? { ...x, ...patch, updated: stamp } : x)); };
  const setPart = (partId: string, patch: Partial<Part>) => update({ parts: p!.parts.map(x => x.id === partId ? { ...x, ...patch } : x) });
  const home = () => { setDraft(null); setSelected(null); setNotice(''); };
  const createScript = async (parts: Part[], context = p) => {
    if (!context || !parts.length) return;
    setAiBusy(true);
    try {
      let script: ScriptSection[];
      if (aiEnabled) {
        const result = await askAI<{ sections: { sectionIndex: number; text: string }[] }>('script', {
          audience: context.audience, knowledge: context.knowledge, minutes: context.minutes,
          sections: parts.map(({ id: _id, ...rest }) => rest), materials: materialContext(context.materials),
          confirmedCoaching: (context.coaching || []).filter(x => x.status === 'accepted').map(x => ({ partId: x.partId, text: x.finalText || x.proposal })),
          unresolved: (context.coaching || []).filter(x => x.needsConfirmation && x.status !== 'accepted').map(x => x.target),
        }, accessCode);
        if (!Array.isArray(result.sections) || result.sections.length !== parts.length) throw new Error('대본 구간 수를 확인할 수 없습니다.');
        script = parts.map((part, index) => ({ partId: part.id, text: result.sections.find(x => x.sectionIndex === index)?.text || '[이 구간의 대본 확인 필요]' }));
      } else script = demoScript(parts);
      update({ script, scriptSource: aiEnabled ? 'ai' : 'demo' });
      setNotice(aiEnabled ? 'AI 대본 초안을 만들었습니다. 근거와 표현을 확인해 주세요.' : '규칙 기반 대본 틀을 만들었습니다. 연구 내용을 직접 채워 주세요.');
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : '대본 초안을 만들지 못했습니다.'); }
    finally { setAiBusy(false); }
  };
  const decideCoaching = (item: Coaching, status: Coaching['status'], finalText = '') => {
    const next = (p?.coaching || []).map(x => x.id === item.id ? { ...x, status, finalText } : x);
    const parts = status === 'accepted' ? p!.parts.map(x => x.id === item.partId ? { ...x, explanation: finalText || item.proposal } : x) : p!.parts;
    const script = status === 'accepted' ? (p?.script || []).map(x => x.partId === item.partId && !x.text.includes(finalText || item.proposal) ? { ...x, text: `${x.text}\n청중을 위한 풀이: ${finalText || item.proposal}` } : x) : p?.script || [];
    const entry: Revision = { id: id(), target: item.target, original: item.target, proposal: item.proposal, decision: status, final: status === 'accepted' ? finalText || item.proposal : '', status, source: item.source, at: new Date().toISOString() };
    update({ coaching: next, parts, script, revisions: [...(p?.revisions || []), entry] });
  };
  const buildOutline = async () => {
    if (!p || aiBusy) return false;
    if (!hasResearcherDirection(p.message, p.dialogue || [])) { setNotice('연구자의 발표 방향을 먼저 듣고 초안을 만들겠습니다.'); return false; }
    setAiBusy(true);
    try {
      let parts: Part[];
      let coaching: Coaching[];
      let source: 'ai' | 'demo';
      let rationale = '';
      if (aiEnabled) {
        const result = await askAI<{ rationale: string; sections: Omit<Part, 'id'>[]; coaching: { sectionIndex: number; target: string; issue: string; reason: string; proposal: string; needsConfirmation: boolean }[] }>('outline', {
          research: researchExcerpt(p.research), materials: materialContext(p.materials), audience: p.audience, knowledge: p.knowledge,
          relevance: p.relevance, context: p.context, minutes: p.minutes, message: p.message,
          dialogue: (p.dialogue || []).slice(-16),
        }, accessCode);
        if (!Array.isArray(result.sections) || result.sections.length < 2 || result.sections.length > 10) throw new Error('발표 흐름 초안 형식을 확인할 수 없습니다.');
        parts = result.sections.map(s => ({ ...s, id: id(), minutes: Math.max(.5, Number(s.minutes) || 1) }));
        coaching = (result.coaching || []).slice(0, 2).filter(x => Number.isInteger(x.sectionIndex) && parts[x.sectionIndex]).map(x => {
          const part = parts[x.sectionIndex];
          const target = `${part.title} ${part.purpose} ${part.claim}`.includes(x.target) && x.target.trim() ? x.target : part.claim || part.purpose;
          return { ...x, target, id: id(), partId: part.id, status: x.needsConfirmation ? 'held' as const : 'pending' as const, finalText: '', source: 'ai' as const };
        });
        source = 'ai'; rationale = result.rationale;
      } else {
        parts = sections(p);
        coaching = demoCoaching(parts).map(x => ({ ...x, status: 'pending' as const, source: 'demo' as const }));
        source = 'demo';
      }
      const revisions = p.parts.length ? [...(p.revisions || []), { id: id(), target: '발표 흐름 재작성', original: p.parts.map(x => x.title).join(' → '), proposal: rationale || '대화 반영 규칙 기반 초안', decision: '새 초안 요청', final: parts.map(x => x.title).join(' → '), status: 'accepted', source, at: new Date().toISOString() }] : p.revisions || [];
      update({ parts, coaching, outlineSource: source, outlineDialogueCount: (p.dialogue || []).filter(x => x.role === 'researcher').length, revisions, script: [] });
      setNotice(rationale || '대화를 반영한 발표 흐름 초안을 만들었습니다.');
      if (shouldBuildRequestedScript(p.requestedScript, parts)) await createScript(parts, { ...p, coaching });
      return true;
    } catch (reason) { setNotice(reason instanceof Error ? reason.message : '발표 흐름 초안을 만들지 못했습니다.'); return false; }
    finally { setAiBusy(false); }
  };
  const next = async () => {
    if (!p || aiBusy) return;
    if (step === 0 && draft) {
      if (!p.research.trim() && !p.message.trim() && !(p.materials || []).some(m => m.caption.trim() || (m.analysis && m.confirmed))) { setNotice('연구 내용이나 이번 발표에서 전하고 싶은 내용을 먼저 적어 주세요.'); return; }
      const saved = { ...p, title: p.title.trim() || '새 발표', audience: p.audience.trim() || '인접 분야 연구자 (임시 가정)', initialExplanation: p.initialExplanation || p.message.trim() };
      setProjects(xs => [saved, ...xs]); setSelected(saved.id); setDraft(null);
    }
    if (step === 1 && !p.parts.length) {
      if (!(await buildOutline())) return;
    }
    setStep(Math.min(4, step + 1));
  };
  const importFile = async (f?: File) => { if (!f) return; try { const v = JSON.parse(await f.text()); if (v.app !== 'research-story-studio' || !v.project?.title || !Array.isArray(v.project.parts)) throw Error(); const item: Project = { ...normalizeProject(v.project, fresh()), id: id() }; setProjects(xs => [item, ...xs]); setSelected(item.id); setStep(0); setNotice('프로젝트를 가져왔습니다.'); } catch { setNotice('이 앱에서 내보낸 JSON 파일을 선택해 주세요.'); } };
  const total = p?.parts.reduce((n, x) => n + Number(x.minutes || 0), 0) || 0;
  const dialogueCount = (p?.dialogue || []).filter(x => x.role === 'researcher').length;
  const outlineStale = !!p?.parts.length && dialogueCount > (p.outlineDialogueCount ?? 0);
  return <div className="app">
    <header className="header"><button className="brand" onClick={home}><span className="brand-icon"><BookOpen size={20}/></span><span>연구의 이야기<small>Research Story Studio</small></span></button><AIConnectionPanel server={serverStatus} code={accessCode} auth={authStatus} checking={authBusy} requestFailed={requestFailed} demoChosen={demoChosen} onCodeChange={changeCode} onVerify={verifyCode} onUseDemo={() => setDemoChosen(true)} onUseAI={() => { setDemoChosen(false); setRequestFailed(false); }} onRetryStatus={() => { setServerStatus('checking'); getAIStatus().then(setServerStatus); }}/></header>
    {!p ? <main className="home"><section className="hero"><span className="eyebrow">연구 발표 설계 워크스페이스</span><h1>내 연구를,<br/><em>청중이 이해하는 이야기</em>로.</h1><p>연구를 정리하고, 청중의 질문을 살펴보고, 발표를 설계하고, 전달된 메시지를 점검하세요.</p><button className="primary" onClick={() => { setDraft(fresh()); setStep(0); }}><Plus size={18}/> 새 발표 시작하기 <ArrowRight size={17}/></button></section><section className="home-projects"><div className="row"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>내 발표 프로젝트</h2></div><label className="secondary upload"><Upload size={16}/> 가져오기<input type="file" accept=".json" onChange={e => importFile(e.target.files?.[0])}/></label></div>{projects.length ? <div className="projects">{projects.map(x => <button className="project" key={x.id} onClick={() => { setSelected(x.id); setStep(0); }}><span className="project-icon"><FileText size={22}/></span><strong>{x.title}</strong><small>{x.audience} · {x.minutes}분</small><span className="project-foot">마지막 수정 {new Date(x.updated).toLocaleDateString('ko-KR')} <ArrowRight size={16}/></span></button>)}</div> : <div className="empty"><BookOpen size={30}/><strong>아직 만든 발표가 없습니다</strong><span>첫 연구 발표를 시작해 보세요.</span></div>}</section></main> :
    <div className="workspace"><aside className="sidebar"><button className="back" onClick={home}><ArrowLeft size={16}/> 모든 프로젝트</button><div className="side-title"><span className="eyebrow">CURRENT PROJECT</span><strong>{p.title || '새 발표'}</strong><small>{p.audience || '청중 미입력'} · {p.minutes}분</small></div><nav>{steps.map((name, i) => <button key={name} className={step === i ? 'active' : ''} disabled={!!draft && i > 0} onClick={() => setStep(i)}><span>{String(i + 1).padStart(2, '0')}</span>{name}<ArrowRight size={15}/></button>)}</nav><div className="side-bottom"><button onClick={() => download(p)}><Download size={16}/> 프로젝트 내보내기</button>{!draft && <button onClick={() => { if (confirm('이 프로젝트를 삭제할까요?')) { setProjects(xs => xs.filter(x => x.id !== p.id)); home(); } }}>프로젝트 삭제</button>}</div></aside>
    <main className="main"><div className="main-head"><div><span className="eyebrow">STEP {String(step + 1).padStart(2, '0')} / 05</span><h1>{steps[step]}</h1></div><small>{draft ? '작성 중' : '이 브라우저에 자동 저장'}</small></div>
    {step === 0 && <div className="stack"><div className="intro"><BookOpen size={21}/><div><strong>발표의 기준점부터 정해 보세요</strong><p>핵심 메시지는 처음에는 임시 문장이어도 됩니다. 작업하며 수정할 수 있어요.</p></div></div><div className="card"><h2>연구 내용</h2><Field label="발표 제목 (선택)"><input value={p.title} onChange={e => update({ title: e.target.value })} placeholder="예: AI 기반 학습 지원의 효과"/></Field><Field label="초록 또는 원고의 핵심 내용 (선택)" hint="PDF 텍스트와 OCR로 추출한 내용은 이 입력란에 추가됩니다. 수치와 수식은 원본과 대조해 주세요."><textarea rows={8} value={p.research} onChange={e => update({ research: e.target.value })} placeholder="연구 문제, 방법, 주요 결과, 한계..."/><label className="secondary upload"><Upload size={16}/> .txt / .md 불러오기<input type="file" accept=".txt,.md" onChange={async e => { const f = e.target.files?.[0]; if (f) update({ research: await f.text() }); }}/></label></Field></div><ResearchMaterials research={p.research} materials={p.materials || []} sources={p.pdfSources || []} onResearchChange={research => update({ research })} onMaterialsChange={materials => update({ materials })} onSourcesChange={pdfSources => update({ pdfSources })} aiEnabled={aiEnabled} accessCode={accessCode}/><div className="card"><h2>청중과 발표 상황</h2><div className="grid2"><Field label="주요 청중 (선택)"><input value={p.audience} onChange={e => update({ audience: e.target.value })} placeholder="예: 타 분야 대학원생"/></Field><Field label="발표 시간 (분)"><input type="number" min="5" value={p.minutes} onChange={e => update({ minutes: Math.max(5, Number(e.target.value) || 5) })}/></Field></div><Field label="청중이 이미 아는 것"><input value={p.knowledge} onChange={e => update({ knowledge: e.target.value })} placeholder="예: 분야는 알지만 분석 방법은 모름"/></Field><Field label="청중이 관심을 가질 이유"><input value={p.relevance} onChange={e => update({ relevance: e.target.value })} placeholder="예: 자신의 발표에도 적용 가능"/></Field><Field label="발표 맥락"><input value={p.context} onChange={e => update({ context: e.target.value })} placeholder="예: 학회 구두발표"/></Field></div><div className="card key-card"><h2>청중이 한 가지만 기억한다면?</h2><p>발표 후 청중이 자기 말로 설명하길 바라는 내용을 적어 주세요.</p><textarea rows={3} value={p.message} onChange={e => update({ message: e.target.value })} placeholder="예: 우리 연구는 ○○ 조건에서 △△가 효과적임을 보여준다."/><label className="coach-request"><input type="checkbox" checked={!!p.requestedScript} onChange={e => update({ requestedScript: e.target.checked })}/> 발표 흐름이 잡히면 대본 초안도 이어서 작성</label><small>자료만 입력해도 시작할 수 있습니다. 결론은 다음 대화에서 연구자의 말로 먼저 확인합니다.</small></div><div className="actions"><button className="primary" onClick={next}>저장하고 구조 설계 대화 시작 <ArrowRight size={17}/></button></div></div>}
    {step === 1 && <PresentationDialogue project={p} onUpdate={update} onContinue={next} aiEnabled={aiEnabled} accessCode={accessCode}/>}
    {step === 2 && <div className="flow-layout"><div className="stack"><div className="intro"><BookOpen size={21}/><div><strong>청중과의 대화에서 발표 흐름으로</strong><p>대화 내용을 반영한 초안입니다. 구간을 직접 수정하거나 오른쪽 도우미의 변경안을 확인해 적용하세요.</p></div></div><div className="note">{p.outlineSource === 'ai' ? 'OpenAI가 연구 자료와 청중 대화를 바탕으로 만든 초안입니다. 주장과 근거를 직접 확인해 주세요.' : '데모 모드: 이 초안은 기본 구조와 대화 일부를 조합했습니다. 실제 AI 분석 결과가 아닙니다.'}</div>{outlineStale && <div className="note">대화에 새 답변이 추가되었습니다. 현재 흐름은 유지됩니다. 새 답변을 반영하려면 새 초안을 만들어 기존 흐름을 교체하세요. <button className="secondary" disabled={aiBusy} onClick={() => buildOutline()}>대화 반영해 새 초안 만들기</button></div>}<CoachingPanel items={p.coaching || []} onDecide={decideCoaching}/><div className="metrics"><div>목표 시간<strong>{p.minutes}분</strong></div><div>현재 배분<strong>{total}분</strong></div><div>핵심 메시지<strong>{p.message}</strong></div></div>{Math.abs(total - p.minutes) > 1 && <div className="note">목표 시간과 배분 시간이 {Math.abs(total - p.minutes)}분 차이 납니다.</div>}{p.parts.map((x, i) => <div className="part" key={x.id}><span className="part-no">{String(i + 1).padStart(2, '0')}</span><div><input className="part-title" value={x.title} onChange={e => setPart(x.id, { title: e.target.value })}/><textarea rows={2} value={x.purpose} onChange={e => setPart(x.id, { purpose: e.target.value })}/><div className="part-actions"><label>시간 <input type="number" min=".5" step=".5" value={x.minutes} onChange={e => setPart(x.id, { minutes: Number(e.target.value) || .5 })}/> 분</label><button disabled={i === 0} onClick={() => { const a = [...p.parts]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; update({ parts: a }); }}>↑ 위로</button><button disabled={i === p.parts.length - 1} onClick={() => { const a = [...p.parts]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; update({ parts: a }); }}>↓ 아래로</button><button onClick={() => update({ parts: p.parts.filter(y => y.id !== x.id) })}>삭제</button></div></div></div>)}<button className="add" onClick={() => update({ parts: [...p.parts, { id: id(), title: '새 구간', purpose: '', minutes: 1, claim: '', evidence: '', visual: '', concern: '' }] })}><Plus size={17}/> 구간 추가</button><div className="actions"><button className="secondary" onClick={() => setStep(1)}>청중 대화로</button><button className="primary" onClick={next}>스토리보드 만들기 <ArrowRight size={17}/></button></div></div><FlowAssistant parts={p.parts} onApply={(parts, detail) => update({ parts, revisions: [...(p.revisions || []), { id: id(), target: '발표 흐름', original: p.parts.map(x => x.title).join(' → '), proposal: detail, decision: '적용', final: parts.map(x => x.title).join(' → '), status: 'accepted', source: aiEnabled ? 'ai' : 'demo', at: new Date().toISOString() }] })} onReject={detail => update({ revisions: [...(p.revisions || []), { id: id(), target: '발표 흐름', original: p.parts.map(x => x.title).join(' → '), proposal: detail, decision: '거절', final: '', status: 'rejected', source: aiEnabled ? 'ai' : 'demo', at: new Date().toISOString() }] })} aiEnabled={aiEnabled} accessCode={accessCode} context={{ research: `${researchExcerpt(p.research)}\n${materialContext(p.materials)}`, audience: p.audience, knowledge: p.knowledge, message: p.message, minutes: p.minutes }}/></div>}
    {step === 3 && <div className="stack"><div className="intro"><FileText size={21}/><div><strong>슬라이드마다 하나의 핵심 메시지와 근거</strong><p>각 슬라이드의 주장과 근거, 보여줄 자료, 예상 시간을 확인하고 수정해 주세요.</p></div></div>{p.parts.map((x, i) => <div className="card story" key={x.id}><div className="story-head"><span className="eyebrow">SLIDE {String(i + 1).padStart(2, '0')}</span><strong>{x.title}</strong><small>{x.minutes}분</small></div><Field label="청중에게 전달할 주장"><input value={x.claim} onChange={e => setPart(x.id, { claim: e.target.value })} placeholder="이 구간의 핵심 한 문장"/></Field><Field label="근거 · 원자료 위치"><input value={x.evidence} onChange={e => setPart(x.id, { evidence: e.target.value })} placeholder="예: Figure 2, 결과 표 3"/></Field><div className="grid2"><Field label="보여줄 시각 자료">{(p.materials || []).length > 0 && <><select value={x.visualMaterialId || ""} onChange={e => { const item = (p.materials || []).find(m => m.id === e.target.value); setPart(x.id, { visualMaterialId: e.target.value || undefined, visual: item ? `${item.name}${item.page ? ` ${item.page}쪽` : ""}${item.caption ? `: ${item.caption}` : ""}` : x.visual }); }}><option value="">첨부 그림 선택 (선택)</option>{(p.materials || []).map(item => <option key={item.id} value={item.id}>{item.name}{item.page ? ` ${item.page}쪽` : ""}</option>)}</select>{(p.materials || []).find(m => m.id === x.visualMaterialId) && <img className="story-figure" src={(p.materials || []).find(m => m.id === x.visualMaterialId)!.previewDataUrl} alt="선택한 그림 미리보기"/>}</>}<input value={x.visual} onChange={e => setPart(x.id, { visual: e.target.value })} placeholder="그래프·도식 아이디어"/></Field><Field label="예상 질문 또는 오해"><input value={x.concern} onChange={e => setPart(x.id, { concern: e.target.value })} placeholder="용어, 비교 기준, 한계"/></Field></div><Field label="청중을 위한 짧은 풀이"><textarea rows={2} value={x.explanation || ''} onChange={e => setPart(x.id, { explanation: e.target.value })} placeholder="핵심 용어·숨은 전제·전환 문장을 짧게 풀어 주세요."/></Field></div>)}<RevisionPanel initial={p.initialExplanation || ''} message={p.message} revisions={p.revisions || []}/><ScriptPanel parts={p.parts} script={p.script || []} onChange={script => update({ script })} onGenerate={() => createScript(p.parts)} busy={aiBusy} source={p.scriptSource || 'demo'}/><div className="actions"><button className="secondary" onClick={() => setStep(2)}>흐름으로</button><button className="primary" onClick={next}>가상 청중 검토 선택 <ArrowRight size={17}/></button></div></div>}
    {step === 4 && <AudienceReview project={p} aiEnabled={aiEnabled} accessCode={accessCode} onNavigate={setStep} choice={p.reviewChoice} onChoice={reviewChoice => update({ reviewChoice })}/>}
    </main></div>}
    {notice && <div className="toast" role="status">{notice}<button onClick={() => setNotice('')}>닫기</button></div>}
  </div>;
}
