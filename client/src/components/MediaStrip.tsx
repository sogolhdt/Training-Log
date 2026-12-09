import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { mediaUrl } from '../lib/api';
import { db, type Doc, type MediaData } from '../lib/db';
import { removeMedia } from '../lib/store';

/** A local copy (just taken, or not uploaded yet) wins over the server URL. */
function useMediaSrc(mediaId: string) {
  const blob = useLiveQuery(() => db.blobs.get(mediaId), [mediaId]);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return setUrl(null);
    const u = URL.createObjectURL(blob.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url ?? mediaUrl(mediaId);
}

function Thumb({ doc, label, onOpen }: { doc: Doc<MediaData>; label: string; onOpen: (src: string, kind: string) => void }) {
  const m = doc.data!;
  const src = useMediaSrc(m.mediaId);
  const [sure, setSure] = useState(false);
  return (
    <figure>
      <button className="thumb" onClick={() => onOpen(src, m.kind)} aria-label={`Open ${m.kind} for ${label}`}>
        {m.kind === 'video' ? <video src={`${src}#t=0.1`} muted playsInline preload="metadata" /> : <img src={src} alt="" loading="lazy" />}
        {m.kind === 'video' && <span className="play">▶</span>}
      </button>
      <button
        className="x"
        onClick={() => (sure ? void removeMedia(doc.id, m.mediaId) : setSure(true))}
        onBlur={() => setSure(false)}
        aria-label="Remove"
      >
        {sure ? 'Remove?' : '✕'}
      </button>
    </figure>
  );
}

export function MediaStrip({ items, label }: { items: Doc<MediaData>[]; label: string }) {
  const [open, setOpen] = useState<{ src: string; kind: string } | null>(null);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [open]);
  return (
    <>
      <div className="media">
        {items.map((d) => (
          <Thumb key={d.id} doc={d} label={label} onOpen={(src, kind) => setOpen({ src, kind })} />
        ))}
      </div>
      {open && (
        <div className="lb" role="dialog" aria-label={label} onClick={(e) => e.target === e.currentTarget && setOpen(null)}>
          {open.kind === 'video' ? <video src={open.src} controls autoPlay playsInline /> : <img src={open.src} alt={label} />}
          <button className="btn pri" onClick={() => setOpen(null)}>
            Close
          </button>
        </div>
      )}
    </>
  );
}
