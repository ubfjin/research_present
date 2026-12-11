import { useRef, useState } from 'react';
import { askAI } from './aiClient';
import { MAX_FIGURES } from './materialUtils.mjs';
import { imageFileToStoredImage, importPdf, renderPdfPage, canvasToStoredImage, type PdfPageStatus } from './pdfReader';

export type Material = { id: string; name: string; kind: 'figure' | 'pdf-page'; page?: number; previewDataUrl: string; caption: string; analysis?: { description: string; visibleText: string; uncertainties: string; suggestedExplanation: string }; confirmed?: boolean };
export type PdfSource = { name: string; pages: number; statuses: PdfPageStatus[] };
const uid = () => Math.random().toString(36).slice(2, 10);

export function ResearchMaterials({ research, materials, sources, onResearchChange, onMaterialsChange, onSourcesChange, aiEnabled, accessCode }: {
  research: string; materials: Material[]; sources: PdfSource[];
  onResearchChange: (value: string) => void; onMaterialsChange: (value: Material[]) => void; onSourcesChange: (value: PdfSource[]) => void;
  aiEnabled: boolean; accessCode: string;
}) {
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const [analysing, setAnalysing] = useState('');
  const pdfRef = useRef<any>(null);
  const latestPdf = sources.at(-1);

  const readPdf = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(''); setProgress('PDF를 여는 중');
    try {
      const result = await importPdf(file, setProgress);
      if (pdfRef.current) await pdfRef.current.destroy();
      pdfRef.current = result.document;
      onResearchChange(`${research}${research.trim() ? '\n\n' : ''}${result.text}`);
      onSourcesChange([...sources, { name: result.name, pages: result.pages, statuses: result.statuses }]);
      setProgress(`${result.pages}쪽 처리 완료. OCR 문구와 수치, 그림의 해석을 직접 확인해 주세요.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'PDF를 읽지 못했습니다.'); setProgress(''); }
    finally { setBusy(false); }
  };

  const addImage = async (file?: File) => {
    if (!file) return;
    if (materials.length >= MAX_FIGURES) { setError('그림은 프로젝트당 최대 6개까지 첨부할 수 있습니다.'); return; }
    setBusy(true); setError('');
    try {
      const previewDataUrl = await imageFileToStoredImage(file);
      onMaterialsChange([...materials, { id: uid(), name: file.name, kind: 'figure', previewDataUrl, caption: '', confirmed: false }]);
      setProgress(`${file.name} 미리보기를 이 브라우저에 저장했습니다. 그림 내용은 아직 AI가 읽지 않았습니다.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '그림을 열지 못했습니다.'); }
    finally { setBusy(false); }
  };

  const addPdfPage = async (page: number) => {
    if (!pdfRef.current) { setError('PDF를 다시 선택해야 해당 페이지를 그림으로 추가할 수 있습니다.'); return; }
    if (materials.length >= MAX_FIGURES) { setError('그림은 프로젝트당 최대 6개까지 첨부할 수 있습니다.'); return; }
    setBusy(true); setError('');
    try {
      const canvas = await renderPdfPage(pdfRef.current, page, 1500);
      const previewDataUrl = await canvasToStoredImage(canvas);
      onMaterialsChange([...materials, { id: uid(), name: latestPdf?.name || 'PDF', kind: 'pdf-page', page, previewDataUrl, caption: '', confirmed: false }]);
      setProgress(`${page}쪽을 그림으로 추가했습니다. 축·범례·수치를 원본과 대조해 주세요.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : '페이지 그림을 추가하지 못했습니다.'); }
    finally { setBusy(false); }
  };

  const analyse = async (item: Material) => {
    if (!aiEnabled || analysing) return;
    setAnalysing(item.id); setError('');
    try {
      const analysis = await askAI<NonNullable<Material['analysis']>>('figure', { image: item.previewDataUrl, name: item.name, page: item.page || null, caption: item.caption }, accessCode);
      onMaterialsChange(materials.map(x => x.id === item.id ? { ...x, analysis, confirmed: false } : x));
      setProgress('AI가 그림을 살펴본 결과입니다. 연구자가 확인하기 전에는 발표 근거로 사용하지 않습니다.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : '그림 분석에 실패했습니다.'); }
    finally { setAnalysing(''); }
  };

  return <section className="card materials-panel"><h2>PDF와 그림 자료</h2><p>PDF 텍스트와 OCR은 이 브라우저에서 추출합니다. 원본 PDF 파일은 저장하지 않습니다. 그림 AI 분석은 버튼을 누를 때만 OpenAI로 전송됩니다.</p>
    <div className="material-upload"><label className="secondary upload">PDF 읽기<input type="file" accept=".pdf,application/pdf" disabled={busy} onChange={e => { readPdf(e.target.files?.[0]); e.target.value = ''; }}/></label><label className="secondary upload">그림 추가<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={e => { addImage(e.target.files?.[0]); e.target.value = ''; }}/></label></div>
    {busy && <div className="note" role="status">{progress || '자료를 처리하고 있습니다…'}</div>}{error && <div className="note" role="alert">{error}</div>}{!busy && progress && <small>{progress}</small>}
    {sources.map((source, index) => <div className="pdf-source" key={`${source.name}-${index}`}><strong>{source.name} · {source.pages}쪽</strong><small>선택 가능한 글자 {source.statuses.filter(x => x.mode === 'text').length}쪽 · OCR {source.statuses.filter(x => x.mode === 'ocr').length}쪽 · 읽지 못함 {source.statuses.filter(x => x.mode === 'unreadable').length}쪽</small>{index === sources.length - 1 && <div className="pdf-pages">{source.statuses.map(item => <button className="secondary" key={item.page} disabled={busy || !pdfRef.current} onClick={() => addPdfPage(item.page)}>{item.page}쪽 · {item.mode === 'text' ? '텍스트' : item.mode === 'ocr' ? 'OCR' : '미확인'} · 그림으로 추가</button>)}</div>}</div>)}
    {materials.map(item => <div className="material-item" key={item.id}><img src={item.previewDataUrl} alt={`${item.name}${item.page ? ` ${item.page}쪽` : ''} 미리보기`}/><div><strong>{item.name}{item.page ? ` · ${item.page}쪽` : ''}</strong><label>연구자가 쓴 캡션<textarea rows={2} value={item.caption} onChange={e => onMaterialsChange(materials.map(x => x.id === item.id ? { ...x, caption: e.target.value, confirmed: false } : x))} placeholder="그림이 실제로 보여주는 내용과 조건을 적어 주세요."/></label>{item.analysis && <div className="material-analysis"><small>AI가 실제 그림을 본 결과 · 연구자 확인 {item.confirmed ? '완료' : '전'}</small><p>{item.analysis.description}</p><p>읽힌 글자: {item.analysis.visibleText || '확인되지 않음'}</p><p>불확실: {item.analysis.uncertainties || '없음으로 보고됨'}</p><p>설명 제안: {item.analysis.suggestedExplanation}</p><label><input type="checkbox" checked={!!item.confirmed} onChange={e => onMaterialsChange(materials.map(x => x.id === item.id ? { ...x, confirmed: e.target.checked } : x))}/> 원본과 대조했고 이 설명을 대화에 사용</label></div>}<div className="material-actions">{aiEnabled && <button className="secondary" disabled={!!analysing} onClick={() => analyse(item)}>{analysing === item.id ? '분석 중…' : 'AI로 그림 분석'}</button>}<button className="secondary" onClick={() => onMaterialsChange(materials.filter(x => x.id !== item.id))}>그림 제거</button></div></div></div>)}
    <small>그림 미리보기는 저장 공간을 위해 축소됩니다. 정량 결과와 작은 글자는 원본을 직접 확인해 주세요. AI 대화에는 연구자 캡션과 확인된 분석만 전달합니다.</small>
  </section>;
}
