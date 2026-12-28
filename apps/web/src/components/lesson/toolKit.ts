/** Shared look and helpers of the interactive lesson tools. */
export const box = 'rounded-xl border border-line/70 bg-graphite/60 p-4 sm:p-5';
export const btn =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border border-line bg-ink/40 px-3 text-sm font-medium text-white/90 transition hover:border-lime-brand/60 disabled:cursor-not-allowed disabled:opacity-40';
export const primary =
  'inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-lg bg-lime-brand px-4 text-sm font-semibold text-ink transition hover:brightness-110 disabled:opacity-40';

/** Saves a text or image the student made here to their device. */
export function download(name: string, blob: Blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const field =
  'mt-1 min-h-10 w-full rounded-lg border border-line bg-ink/60 px-3 text-sm text-white placeholder:text-muted-fg focus:border-lime-brand focus:outline-none';
