export type Copy = { mac: string; mine: boolean; latest: boolean; path: string; size: number; at: number };
export type Cloud = { options: { id: string; name: string }[]; on: string | null; last: number | null; error: string | null; file: { cloud: boolean | null; uploaded: boolean | null; error: string | null } | null; copies: Copy[] };
export const cloudName = (c: Cloud | null): string => c?.options.find(o => o.id === c.on)?.name ?? (c?.on === 'icloud' ? 'iCloud Drive' : 'Google Drive');
/** What the system says about the newest copy. MOG only writes the file; iCloud or Google Drive uploads it. */
export function cloudState(c: Cloud): { tone: 'ok' | 'wait' | 'bad'; text: string } {
  const f = c.file; if (c.error) return { tone: 'bad', text: c.error }; if (!c.last) return { tone: 'wait', text: 'The first copy is made as soon as your journal has a trade or a note.' };
  if (f?.error) return { tone: 'bad', text: `The upload failed: ${f.error}` }; if (c.on === 'icloud' && f?.cloud === false) return { tone: 'bad', text: 'iCloud Drive is off on this Mac, so nothing is uploaded. Turn it on in System Settings, under your name, iCloud.' };
  return f?.uploaded === true ? { tone: 'ok', text: 'Uploaded' } : f?.uploaded === false ? { tone: 'wait', text: 'Saved on this computer, upload is still running' } : { tone: 'ok', text: `Saved to the ${cloudName(c)} folder` };
}
