// Client-side export helpers: CSV, SVG and PNG. No data leaves the browser.

export type CsvValue = string | number | boolean | null | undefined;

function csvCell(v: CsvValue): string {
  if (v === null || v === undefined) return '';
  let s = String(v);
  // Neutralise spreadsheet formula injection from user-supplied text (names, club titles).
  if (/^[=+\-@\t\r]/.test(s) && typeof v === 'string') s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  return [headers, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n');
}

export function download(filename: string, content: Blob | string, type = 'text/plain') {
  const blob = typeof content === 'string' ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  // Picked up by InteractionProvider to confirm the download.
  window.dispatchEvent(new CustomEvent('altfit:toast', { detail: { text: `Downloaded ${filename}` } }));
}

export function downloadCsv(name: string, headers: string[], rows: CsvValue[][]) {
  download(`${slug(name)}-${stamp()}.csv`, '﻿' + toCsv(headers, rows), 'text/csv;charset=utf-8');
}

export function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'export';
}

export function stamp() {
  return new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
}

/** Inline computed CSS variables so an exported SVG renders the same outside the app. */
function serializeSvg(svg: SVGSVGElement): { text: string; width: number; height: number } {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const rootStyle = getComputedStyle(document.documentElement);
  const width = svg.clientWidth || Number(svg.getAttribute('width')) || 600;
  const height = svg.clientHeight || Number(svg.getAttribute('height')) || 300;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(width));
  clone.setAttribute('height', String(height));
  clone.setAttribute('viewBox', `0 0 ${width} ${height}`);
  let text = new XMLSerializer().serializeToString(clone);
  text = text.replace(/var\((--[a-z0-9-]+)\)/gi, (_, name: string) => rootStyle.getPropertyValue(name).trim() || '#000');
  const style = `<style>text{font-family:system-ui,-apple-system,'Segoe UI',sans-serif;font-size:11px;fill:#8b8b94}</style>`;
  text = text.replace(/^<svg([^>]*)>/, `<svg$1>${style}<rect width="100%" height="100%" fill="#ffffff"/>`);
  return { text, width, height };
}

export function exportSvg(svg: SVGSVGElement, name: string) {
  const { text } = serializeSvg(svg);
  download(`${slug(name)}-${stamp()}.svg`, text, 'image/svg+xml');
}

export async function exportPng(svg: SVGSVGElement, name: string) {
  const { text, width, height } = serializeSvg(svg);
  const scale = 2;
  const img = new Image();
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('render failed'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
    if (blob) download(`${slug(name)}-${stamp()}.png`, blob);
  } finally {
    URL.revokeObjectURL(url);
  }
}
