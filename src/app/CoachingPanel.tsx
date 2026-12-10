import { useState } from 'react';
import { canApplyCoaching } from './coachLogic.mjs';

type Item = { id: string; partId: string; target: string; issue: string; reason: string; proposal: string; needsConfirmation: boolean; status: 'pending' | 'accepted' | 'rejected' | 'held'; finalText: string; source: 'ai' | 'demo' };
export function CoachingPanel({ items, onDecide }: { items: Item[]; onDecide: (item: Item, status: Item['status'], finalText?: string) => void }) {
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  if (!items.length) return null;
  return <section className="card coaching-panel"><h2>청중이 막힐 수 있는 지점 · 짧은 풀이</h2><p>현재 문구에서 골랐습니다. 인접 분야 청중의 이해는 잠정적인 가정이며, 연구의 의미는 직접 확인해 주세요.</p>
    {items.map(item => <div className="coaching-item" key={item.id}>
      <small>{item.source === 'ai' ? 'AI 코치 제안' : '규칙 기반 데모 예시'} · {item.status === 'accepted' ? '반영됨' : item.status === 'rejected' ? '거절됨' : item.needsConfirmation ? '과학적 의미 확인 필요' : '검토 중'}</small>
      <strong>실제 문구: {item.target}</strong><p>{item.issue}</p><p className="coaching-reason">{item.reason}</p>
      <label>짧은 풀이 또는 연구자가 수정한 표현<textarea rows={2} value={drafts[item.id] ?? (item.finalText || item.proposal)} onChange={e => setDrafts(x => ({ ...x, [item.id]: e.target.value }))}/></label>
      {item.needsConfirmation && item.status !== 'accepted' && <div className="note">이 풀이가 연구의 주장이나 측정·추정 대상을 바꿀 수 있습니다. 의도를 확인한 뒤 위 문구를 수정해 적용하세요. 확인 전에는 대본에 반영하지 않습니다.</div>}
      <div className="coaching-actions"><button className="primary" disabled={!canApplyCoaching(item, drafts[item.id] ?? (item.finalText || item.proposal), drafts[item.id] !== undefined)} onClick={() => onDecide(item, 'accepted', drafts[item.id] ?? (item.finalText || item.proposal))}>{item.needsConfirmation ? '의도 확인 후 적용' : '이 풀이 적용'}</button><button className="secondary" onClick={() => onDecide(item, 'rejected')}>적용하지 않기</button></div>
    </div>)}
  </section>;
}
