// Single source of truth for the 50-question A/B/C/D LJK OMR geometry.
// Canonical warped answer-grid canvas dimensions: 1000 x 1250 px.

export const TOTAL_QUESTIONS = 50;
export const OPTIONS = ['A', 'B', 'C', 'D', 'E'];

export const LJK_CANONICAL = {
  width: 1000,
  height: 1250,
  markerSize: 38,
  markers: {
    tl: { x: 42, y: 42 },
    tr: { x: 958, y: 42 },
    br: { x: 958, y: 1208 },
    bl: { x: 42, y: 1208 },
  },
  bubbleRadius: 14,
  rowStep: 43,
  yStart: 138,
  headerY: 94,
  leftCol: {
    boxX: 74,
    boxW: 406,
    numX: 104,
    optionX: [166, 232, 298, 364, 430],
  },
  rightCol: {
    boxX: 520,
    boxW: 406,
    numX: 550,
    optionX: [612, 678, 744, 810, 876],
  },
};

/**
 * Returns canonical bubble coordinates for all 50 questions (1..50), each with A, B, C, D.
 */
export function getBubbleCoordinates() {
  const coords = [];
  for (let q = 1; q <= TOTAL_QUESTIONS; q++) {
    const isLeft = q <= 25;
    const rowIdx = isLeft ? q - 1 : q - 26;
    const col = isLeft ? LJK_CANONICAL.leftCol : LJK_CANONICAL.rightCol;
    const y = LJK_CANONICAL.yStart + rowIdx * LJK_CANONICAL.rowStep;
    const bubbles = OPTIONS.map((opt, optIdx) => ({
      option: opt,
      x: col.optionX[optIdx],
      y,
      r: LJK_CANONICAL.bubbleRadius,
    }));
    coords.push({
      question: q,
      numX: col.numX,
      y,
      bubbles,
    });
  }
  return coords;
}

/**
 * Renders a clean canonical LJK grid onto a 2D canvas (1000 x 1250).
 * Used both for downloading printable templates and generating realistic filled test sheets.
 */
export function renderCanonicalLjkToCanvas(canvas, filledAnswers = null, options = {}) {
  const { width, height, markerSize, markers, bubbleRadius, headerY } = LJK_CANONICAL;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // White background
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);

  // Outer light border guide
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 14, width - 28, height - 28);

  // 4 Solid Black Fiducial Markers
  const half = markerSize / 2;
  ctx.fillStyle = '#000000';
  Object.values(markers).forEach((m) => {
    ctx.fillRect(m.x - half, m.y - half, markerSize, markerSize);
  });

  // Title inside grid
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 20px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LEMBAR JAWABAN UAS (50 SOAL A-E)', width / 2, 42);

  if (options.studentLabel) {
    ctx.fillStyle = '#475569';
    ctx.font = '500 13px Inter, Arial, sans-serif';
    ctx.fillText(options.studentLabel, width / 2, 66);
  }

  // Column boxes and headers
  [LJK_CANONICAL.leftCol, LJK_CANONICAL.rightCol].forEach((col, colIdx) => {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(col.boxX, headerY - 22, col.boxW, 25 * LJK_CANONICAL.rowStep + 40);

    // Header band
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(col.boxX + 1, headerY - 21, col.boxW - 2, 36);

    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('NO', col.numX, headerY - 3);
    OPTIONS.forEach((opt, i) => {
      ctx.fillText(opt, col.optionX[i], headerY - 3);
    });
  });

  const coords = getBubbleCoordinates();
  coords.forEach((item) => {
    // Alternating subtle row tint for readability (very light so it won't trigger bubble detection)
    if (item.question % 2 === 0) {
      const col = item.question <= 25 ? LJK_CANONICAL.leftCol : LJK_CANONICAL.rightCol;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(col.boxX + 2, item.y - 19, col.boxW - 4, 38);
    }

    // Question number
    ctx.fillStyle = '#1e293b';
    ctx.font = 'bold 15px JetBrains Mono, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(item.question).padStart(2, '0'), item.numX, item.y);

    const marked = filledAnswers ? filledAnswers[item.question - 1] : null;
    item.bubbles.forEach((b) => {
      const isFilled = marked === b.option || (Array.isArray(marked) && marked.includes(b.option));
      ctx.beginPath();
      ctx.arc(b.x, b.y, bubbleRadius, 0, Math.PI * 2);
      if (isFilled) {
        ctx.fillStyle = '#111827';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = '600 12px Inter, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.option, b.x, b.y + 0.5);
      }
    });
  });
}

