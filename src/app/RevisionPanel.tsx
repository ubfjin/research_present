type Revision = { id: string; target: string; proposal: string; decision: string; final: string; status: string; source?: 'ai' | 'demo' | 'researcher' };
export function RevisionPanel({ initial, message, revisions }: { initial: string; message: string; revisions: Revision[] }) {
  return <section className="card revision-panel"><h2>설명과 판단 기록</h2><div><small>연구자의 최초 설명</small><p>{initial || '아직 독립적인 최초 설명이 없습니다.'}</p></div><div><small>현재 핵심 메시지</small><p>{message || '대화에서 확인 중입니다.'}</p></div>
    {revisions.length > 0 && <div><small>제안과 연구자의 판단</small>{revisions.map(item => <article key={item.id}><strong>{item.status === 'accepted' ? '반영' : item.status === 'rejected' ? '미반영' : '보류'} · {item.target}</strong><p>{item.source === 'ai' ? 'AI 제안' : item.source === 'demo' ? '규칙 기반 데모 제안' : '제안'}: {item.proposal}</p><p>연구자가 선택·수정한 표현: {item.final || '반영하지 않음'}</p></article>)}</div>}
    <small>초기 설명과 최종 설명의 차이는 발표 준비 기록이며, 청중 이해 향상의 증거는 아닙니다.</small>
  </section>;
}
