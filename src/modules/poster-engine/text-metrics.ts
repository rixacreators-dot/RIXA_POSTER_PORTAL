/**
 * Heuristic text measurement used on the server, where no canvas is available.
 * The client renderer re-measures with real glyph metrics and shrinks further if needed,
 * so these estimates intentionally err on the generous (taller) side.
 */
export function estimateLines(text: string, fontSize: number, boxWidth: number, widthFactor: number, charSpacing = 0, uppercase = false) {
  const charW = fontSize * widthFactor * (uppercase ? 1.12 : 1) + (charSpacing / 1000) * fontSize;
  const perLine = Math.max(1, Math.floor(boxWidth / Math.max(1, charW)));
  let lines = 0;
  for (const paragraph of text.split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines += 1;
      continue;
    }
    let current = 0;
    let paraLines = 1;
    for (const w of words) {
      const len = w.length;
      if (current === 0) current = len;
      else if (current + 1 + len <= perLine) current += 1 + len;
      else {
        paraLines += 1;
        current = len;
      }
      // a single word longer than a line wraps by characters
      if (len > perLine) paraLines += Math.floor(len / perLine);
    }
    lines += paraLines;
  }
  return lines;
}

export function estimateHeight(text: string, fontSize: number, boxWidth: number, widthFactor: number, lineHeight = 1.16, charSpacing = 0, uppercase = false) {
  return estimateLines(text, fontSize, boxWidth, widthFactor, charSpacing, uppercase) * fontSize * lineHeight * 1.05;
}

/** Largest font size (≤ max) whose wrapped text fits in maxLines lines. */
export function fitFontSize(text: string, max: number, min: number, boxWidth: number, widthFactor: number, maxLines: number, charSpacing = 0, uppercase = false) {
  let size = max;
  while (size > min && estimateLines(text, size, boxWidth, widthFactor, charSpacing, uppercase) > maxLines) size *= 0.94;
  return Math.max(min, Math.round(size));
}
