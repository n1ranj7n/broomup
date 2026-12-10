import { useRef, useState } from 'react';
import { Camera } from 'lucide-react';
import type { Report } from '@broomup/shared';
import type { ClearInput } from '../lib/data';

/** Design B5 "Mark cleared" dialog: after photo required, kg, bottles prefilled from AI, crew note. */
export function ClearDialog({ report, onCancel, onSubmit }: { report: Report; onCancel: () => void; onSubmit: (i: ClearInput) => Promise<void> }) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [kg, setKg] = useState('');
  const [bottles, setBottles] = useState(String(report.bottle_count ?? 0));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const preview = photo ? URL.createObjectURL(photo) : null;

  const submit = async () => {
    if (!photo) return;
    setBusy(true); setErr(null);
    try {
      await onSubmit({ photo, kgRemoved: kg ? Number(kg) : null, bottles: bottles ? Number(bottles) : null, note });
    } catch (e) {
      setErr(`Couldn't mark it cleared: ${(e as Error).message}. Try again.`);
      setBusy(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>Mark {report.ref_code} cleared</h3>
        <div
          className={`drop ${photo ? 'has' : ''}`}
          onClick={() => input.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f?.type.startsWith('image/')) setPhoto(f); }}
        >
          {preview ? <img src={preview} alt="After photo preview" /> : <Camera size={22} />}
          {photo ? photo.name : 'Drop the after photo here, or click to choose (required)'}
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
        </div>
        <div className="grid2">
          <label className="field">kg removed<input type="number" min={0} step={0.5} value={kg} onChange={(e) => setKg(e.target.value)} /></label>
          <label className="field">Plastic bottles removed<input type="number" min={0} value={bottles} onChange={(e) => setBottles(e.target.value)} /></label>
        </div>
        <label className="field">Crew note<textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></label>
        {err && <div className="err">{err}</div>}
        <div className="actions" style={{ justifyContent: 'flex-end' }}>
          <button className="btn" onClick={onCancel}>Cancel</button>
          <button className="btn primary" disabled={!photo || busy} onClick={submit}>{busy ? 'Saving…' : 'Mark cleared'}</button>
        </div>
        <div className="note">Points go to the reporter when it is cleared. A confirmed bottle count adds a bonus.</div>
      </div>
    </div>
  );
}
