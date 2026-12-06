import { TOTAL_QUESTIONS, OPTIONS, renderCanonicalLjkToCanvas } from '../omr/ljkSpec.js';

/**
 * Parse teacher's answer key from arbitrary text, CSV, or JSON string.
 * Supports:
 * - "ABCDEABCDE..." (50 letters)
 * - "1.A 2.B 3.C ..." or "1: A\n2: B"
 * - CSV rows: "1,A\n2,B" or "no,kunci\n1,A"
 * - JSON array: ["A","B",...] or object {"1":"A",...}
 */
export function parseAnswerKeyText(rawText) {
  const result = Array(TOTAL_QUESTIONS).fill(null);
  const text = (rawText || '').trim();
  if (!text) return { key: result, count: 0 };

  // Try JSON first
  if (text.startsWith('[') || text.startsWith('{')) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        for (let i = 0; i < Math.min(TOTAL_QUESTIONS, parsed.length); i++) {
          const val = String(parsed[i] || '').trim().toUpperCase();
          if (OPTIONS.includes(val)) result[i] = val;
        }
        return { key: result, count: result.filter(Boolean).length };
      } else if (parsed && typeof parsed === 'object') {
        for (let q = 1; q <= TOTAL_QUESTIONS; q++) {
          const val = String(parsed[q] || parsed[String(q)] || '').trim().toUpperCase();
          if (OPTIONS.includes(val)) result[q - 1] = val;
        }
        return { key: result, count: result.filter(Boolean).length };
      }
    } catch {
      // Fallback to text parsing
    }
  }

  // Try numbered pairs like "1.A", "1,B", "1: C", "01 - D", "1) E"
  const numberedRegex = /(?:^|[\s,;|])0?(\d{1,2})\s*[.:,\-)\t ]+\s*([A-Ea-e])(?=$|[\s,;|])/gm;
  let match;
  let numberedHits = 0;
  while ((match = numberedRegex.exec(text)) !== null) {
    const num = parseInt(match[1], 10);
    const ans = match[2].toUpperCase();
    if (num >= 1 && num <= TOTAL_QUESTIONS && OPTIONS.includes(ans)) {
      result[num - 1] = ans;
      numberedHits++;
    }
  }

  if (numberedHits >= 3) {
    return { key: result, count: result.filter(Boolean).length };
  }

  // Fallback: extract sequential A/B/C/D/E tokens (e.g. "ABCDEABCDE..." or "A B C D E ...")
  // Remove header lines containing words like no/nomor/soal/kunci/jawaban/answer/key first
  const cleaned = text
    .split(/\r?\n/)
    .filter((line) => !/^\s*(no|nomor|soal|kunci|jawaban|answer|key)\b/i.test(line))
    .join('\n')
    .toUpperCase();
  const letters = cleaned.match(/[ABCDE]/g) || [];
  for (let i = 0; i < Math.min(TOTAL_QUESTIONS, letters.length); i++) {
    result[i] = letters[i];
  }

  return { key: result, count: result.filter(Boolean).length };
}

/**
 * Generate a realistic sample student LJK PNG/dataURL (optionally tilted/noisy to simulate camera scan).
 */
export function generateSampleStudentSheetDataUrl(answerKey, targetAccuracy = 0.84, simulateCamera = true) {
  const answers = Array.from({ length: TOTAL_QUESTIONS }, (_, i) => {
    const correct = answerKey[i] || OPTIONS[i % OPTIONS.length];
    const r = Math.random();
    if (r < targetAccuracy) return correct;
    if (r < 0.96) {
      const wrongOpts = OPTIONS.filter((o) => o !== correct);
      return wrongOpts[Math.floor(Math.random() * wrongOpts.length)];
    }
    return null; // Simulate 4% blank answers
  });

  const baseCanvas = document.createElement('canvas');
  renderCanonicalLjkToCanvas(baseCanvas, answers, {
    studentLabel: 'SAMPEL SIMULASI SISWA',
  });

  if (!simulateCamera) {
    return {
      dataUrl: baseCanvas.toDataURL('image/png'),
      expectedAnswers: answers,
    };
  }

  // Add slight rotation (~2.2 deg), padding, and paper tone to simulate real scan/photo
  const outCanvas = document.createElement('canvas');
  outCanvas.width = 1140;
  outCanvas.height = 1400;
  const ctx = outCanvas.getContext('2d');
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 0, outCanvas.width, outCanvas.height);

  ctx.save();
  ctx.translate(outCanvas.width / 2, outCanvas.height / 2);
  ctx.rotate((2.1 * Math.PI) / 180);
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 18;
  ctx.drawImage(baseCanvas, -500, -625);
  ctx.restore();

  return {
    dataUrl: outCanvas.toDataURL('image/jpeg', 0.92),
    expectedAnswers: answers,
  };
}

/**
 * Export class grading results to Excel-friendly CSV.
 */
export function exportResultsToCsv(records, examMeta) {
  const headerCols = [
    'No',
    'Nama Siswa',
    'Kelas',
    'Waktu Scan',
    'Benar',
    'Salah',
    'Kosong',
    'Ganda',
    'Nilai (0-100)',
    ...Array.from({ length: TOTAL_QUESTIONS }, (_, i) => `S${i + 1}`),
  ];

  const escapeCsv = (v) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = records.map((rec, idx) => [
    idx + 1,
    rec.studentName,
    rec.studentClass || '-',
    new Date(rec.timestamp).toLocaleString('id-ID'),
    rec.grading.benar,
    rec.grading.salah,
    rec.grading.kosong,
    rec.grading.ganda,
    rec.grading.nilai,
    ...rec.grading.details.map((d) => d.jawaban),
  ]);

  const titleLine = `# Rekap Nilai: ${examMeta.title || 'UAS'} | Mapel: ${examMeta.subject || '-'}`;
  const csvContent =
    '\uFEFF' +
    [titleLine, headerCols.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join(
      '\r\n'
    );

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `rekap-nilai-${(examMeta.subject || 'uas').toLowerCase().replace(/\s+/g, '-')}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

