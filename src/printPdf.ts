import { printPaper } from './printLayout';

const pixelsPerMillimeter = 96 / 25.4;
const pointsPerMillimeter = 72 / 25.4;

export function shouldOpenPrintPdf() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function drawConnectors(context: CanvasRenderingContext2D, sheet: HTMLElement) {
  const svg = sheet.querySelector<SVGSVGElement>('.print-connectors');
  if (!svg) return;

  const bounds = svg.getBoundingClientRect();
  const style = getComputedStyle(svg);
  context.save();
  context.translate(bounds.left, bounds.top);
  context.scale(bounds.width / svg.width.baseVal.value, bounds.height / svg.height.baseVal.value);
  context.strokeStyle = style.stroke;
  context.lineWidth = parseFloat(style.strokeWidth);
  for (const path of svg.querySelectorAll('path')) {
    const shape = path.getAttribute('d');
    if (shape) context.stroke(new Path2D(shape));
  }
  context.restore();
}

function drawRulesAndCards(context: CanvasRenderingContext2D, sheet: HTMLElement, scale: number) {
  for (const element of sheet.querySelectorAll<HTMLElement>('.print-heading, .print-column-title, .print-month h2, .print-person')) {
    const { left, top, width, height } = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (element.classList.contains('print-person')) {
      const borderWidth = parseFloat(style.borderTopWidth) * scale;
      const inset = borderWidth / 2;
      const radius = Math.max(0, parseFloat(style.borderTopLeftRadius) * scale - inset);
      context.beginPath();
      if (typeof context.roundRect === 'function') {
        context.roundRect(left + inset, top + inset, width - borderWidth, height - borderWidth, radius);
      } else {
        context.rect(left + inset, top + inset, width - borderWidth, height - borderWidth);
      }
      context.fillStyle = style.backgroundColor;
      context.fill();
      if (borderWidth > 0) {
        context.strokeStyle = style.borderTopColor;
        context.lineWidth = borderWidth;
        context.stroke();
      }
    } else {
      const thickness = parseFloat(style.borderBottomWidth) * scale;
      context.fillStyle = style.borderBottomColor;
      context.fillRect(left, top + height - thickness, width, thickness);
    }
  }
}

function drawText(context: CanvasRenderingContext2D, sheet: HTMLElement, scale: number) {
  const walker = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  context.textAlign = 'center';
  context.textBaseline = 'middle';

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const value = node.nodeValue ?? '';
    if (!value.trim() || !node.parentElement) continue;

    const style = getComputedStyle(node.parentElement);
    context.font = `${style.fontWeight} ${parseFloat(style.fontSize) * scale}px ${style.fontFamily}`;
    context.fillStyle = style.color;
    range.selectNodeContents(node);
    const lines = range.getClientRects();

    if (!style.writingMode.startsWith('vertical') && lines.length === 1) {
      const { left, top, width, height } = lines[0];
      context.fillText(value.trim(), left + width / 2, top + height / 2);
      continue;
    }

    // Each glyph in a vertical name already has a position in the laid-out sheet.
    let offset = 0;
    for (const character of value) {
      range.setStart(node, offset);
      offset += character.length;
      range.setEnd(node, offset);
      if (character.trim()) {
        const { left, top, width, height } = range.getBoundingClientRect();
        context.fillText(character, left + width / 2, top + height / 2);
      }
    }
  }
}

function landscapePdf(jpeg: Blob, pixelsWide: number, pixelsHigh: number) {
  const width = (printPaper.width * pointsPerMillimeter).toFixed(4);
  const height = (printPaper.height * pointsPerMillimeter).toFixed(4);
  const imagePlacement = `q\n${width} 0 0 ${height} 0 0 cm\n/Sheet Do\nQ\n`;
  const objects: (string | Blob)[][] = [
    ['<< /Type /Catalog /Pages 2 0 R >>'],
    ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>'],
    [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] /Resources << /XObject << /Sheet 4 0 R >> >> /Contents 5 0 R >>`],
    [`<< /Type /XObject /Subtype /Image /Width ${pixelsWide} /Height ${pixelsHigh} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.size} >>\nstream\n`,
      jpeg, '\nendstream'],
    [`<< /Length ${imagePlacement.length} >>\nstream\n${imagePlacement}endstream`],
  ];

  const header = '%PDF-1.4\n%';
  const binaryMarker = new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 0x0a]);
  const parts: BlobPart[] = [header, binaryMarker];
  const offsets: number[] = [];
  let length = header.length + binaryMarker.length;
  for (const [index, object] of objects.entries()) {
    offsets.push(length);
    for (const part of [`${index + 1} 0 obj\n`, ...object, '\nendobj\n']) {
      parts.push(part);
      length += typeof part === 'string' ? part.length : part.size;
    }
  }

  const entries = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  parts.push(`xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n${entries}trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${length}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

export function createPrintPdf(sheet: HTMLElement) {
  const content = sheet.querySelector<HTMLElement>('.print-sheet-content');
  if (!content || !content.offsetWidth) throw new Error('Print sheet is unavailable');

  const width = printPaper.width * pixelsPerMillimeter;
  const height = printPaper.height * pixelsPerMillimeter;
  const margin = printPaper.margin * pixelsPerMillimeter;
  const canvas = document.createElement('canvas');
  // Three pixels per CSS pixel keeps the small Japanese print labels sharp.
  canvas.width = Math.round(width * 3);
  canvas.height = Math.round(height * 3);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Print canvas is unavailable');

  context.scale(canvas.width / width, canvas.height / height);
  context.fillStyle = '#fff';
  context.fillRect(0, 0, width, height);
  const bounds = sheet.getBoundingClientRect();
  const scale = content.getBoundingClientRect().width / content.offsetWidth;
  context.translate(margin - bounds.left, margin - bounds.top);
  context.beginPath();
  context.rect(bounds.left, bounds.top, bounds.width, bounds.height);
  context.clip();
  drawConnectors(context, sheet);
  drawRulesAndCards(context, sheet, scale);
  drawText(context, sheet, scale);

  // Finish synchronously so tapping the print button can open the PDF in a new tab.
  const image = canvas.toDataURL('image/jpeg', 0.98);
  const prefix = 'data:image/jpeg;base64,';
  if (!image.startsWith(prefix)) throw new Error('Print image is unavailable');
  const pixelsWide = canvas.width;
  const pixelsHigh = canvas.height;
  canvas.width = 0;
  canvas.height = 0;
  const jpeg = Uint8Array.from(atob(image.slice(prefix.length)), (byte) => byte.charCodeAt(0));
  return landscapePdf(new Blob([jpeg], { type: 'image/jpeg' }), pixelsWide, pixelsHigh);
}
