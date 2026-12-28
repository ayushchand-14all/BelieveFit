import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/layout/AppShell';
import { useBelieveFit } from '../context/BelieveFitContext';
import { validateAndCompressImage } from '../lib/utils/imageUpload';

export const ProgressImagesPage: React.FC = () => {
  const { store, addProgressImage, removeProgressImage } = useBelieveFit();
  const [label, setLabel] = useState('Monthly check-in');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const processed = await validateAndCompressImage(file);
      addProgressImage({
        date: new Date().toISOString(),
        label: label.trim() || 'Progress check-in',
        notes: notes.trim(),
        dataUrl: processed.dataUrl,
        width: processed.width,
        height: processed.height,
        sizeBytes: processed.sizeBytes,
      });
      setNotes('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <AppShell title="Progress Images">
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625] p-6">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Upload Check-In Photo
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Accepts JPEG, PNG, or WebP up to 5 MB. Images are validated and compressed on-device
            before storage to stay within free-tier quotas.
          </p>

          <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="img-label" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Label
              </label>
              <input
                id="img-label"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="img-notes" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Notes (optional)
              </label>
              <input
                id="img-notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Morning lighting, front view"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3.5 py-2 text-sm focus:border-cyan-400 focus:outline-none"
              />
            </div>
          </div>

          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition-colors hover:bg-cyan-400 disabled:opacity-60"
            >
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
              {busy ? 'Compressing…' : 'Select Photo'}
            </button>
            {error && (
              <p role="alert" className="text-xs text-rose-500">
                {error}
              </p>
            )}
          </div>
        </section>

        {store.progressImages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No progress photos uploaded yet. Photos remain stored locally in your browser.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {store.progressImages.map((img) => (
              <article
                key={img.id}
                className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0f1625]"
              >
                <div className="aspect-[3/4] w-full overflow-hidden bg-slate-900">
                  <img src={img.dataUrl} alt={img.label} className="h-full w-full object-cover" />
                </div>
                <div className="p-4 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{img.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {new Date(img.date).toLocaleDateString()} · {Math.round(img.sizeBytes / 1024)} KB
                    </p>
                    {img.notes && (
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{img.notes}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Delete ${img.label}`}
                    onClick={() => removeProgressImage(img.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/10 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
};
