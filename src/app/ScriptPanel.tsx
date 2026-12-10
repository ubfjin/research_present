type Part = { id: string; title: string; minutes: number };
type Script = { partId: string; text: string };
export function ScriptPanel({ parts, script, onChange, onGenerate, busy, source }: { parts: Part[]; script: Script[]; onChange: (script: Script[]) => void; onGenerate: () => void; busy: boolean; source: 'ai' | 'demo' }) {
  return <section className="card script-panel"><h2>발표 대본</h2><p>슬라이드별 메시지와 시간 배분을 바탕으로 대본을 작성합니다. 원자료와 과학적 표현을 확인하고 직접 수정하세요.</p><button className="secondary" onClick={onGenerate} disabled={busy || !parts.length}>{busy ? '대본 작성 중…' : script.length ? '대본 다시 만들기' : '대본 초안 만들기'}</button>
    {script.length > 0 && <div className="note">{source === 'ai' ? 'AI 대본 초안입니다. 확인되지 않은 근거는 실제 연구 자료와 대조해 주세요.' : '규칙 기반 데모의 대본 틀입니다. 연구 내용을 이해해 생성한 완성 대본이 아닙니다.'}</div>}
    {parts.map(part => { const index = script.findIndex(x => x.partId === part.id); if (index < 0) return null; return <label className="field" key={part.id}><span>{part.title} · {part.minutes}분</span><textarea rows={8} value={script[index].text} onChange={e => onChange(script.map((x, i) => i === index ? { ...x, text: e.target.value } : x))}/></label>; })}
  </section>;
}
