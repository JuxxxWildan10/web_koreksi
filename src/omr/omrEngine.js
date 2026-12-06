import { LJK_CANONICAL, OPTIONS, getBubbleCoordinates } from './ljkSpec.js';

/**
 * Load an image File, Blob, or dataURL into an HTMLImageElement.
 */
export function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    if (src instanceof Blob || src instanceof File) {
      const url = URL.createObjectURL(src);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    } else {
      img.src = src;
    }
  });
}

/**
 * Compute grayscale Uint8Array from ImageData.
 */
function toGrayscale(imageData) {
  const { data, width, height } = imageData;
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) | 0;
  }
  return gray;
}

/**
 * Build integral image (Float64Array) for fast adaptive thresholding.
 */
function buildIntegralImage(gray, width, height) {
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;
  for (let y = 1; y <= height; y++) {
    let rowSum = 0;
    const gRow = (y - 1) * width;
    const iRow = y * stride;
    const prevRow = (y - 1) * stride;
    for (let x = 1; x <= width; x++) {
      rowSum += gray[gRow + x - 1];
      integral[iRow + x] = integral[prevRow + x] + rowSum;
    }
  }
  return integral;
}

/**
 * Adaptive binary mask: 1 = dark foreground, 0 = light background.
 */
function adaptiveThreshold(gray, width, height, radius, offset = 16) {
  const integral = buildIntegralImage(gray, width, height);
  const stride = width + 1;
  const bin = new Uint8Array(width * height);

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * stride + (x2 + 1)] -
        integral[y1 * stride + (x2 + 1)] -
        integral[(y2 + 1) * stride + x1] +
        integral[y1 * stride + x1];
      const mean = sum / count;
      bin[y * width + x] = gray[y * width + x] < mean - offset ? 1 : 0;
    }
  }
  return bin;
}

/**
 * Detect the 4 black square fiducial markers on the LJK sheet.
 * Returns { corners: { tl, tr, br, bl }, autoDetected: boolean, imageWidth, imageHeight }
 */
export function detectFourMarkers(sourceCanvas) {
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;

  // Downscale for fast connected-component analysis
  const maxDim = 820;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(120, Math.round(srcW * scale));
  const h = Math.max(120, Math.round(srcH * scale));

  const workCanvas = document.createElement('canvas');
  workCanvas.width = w;
  workCanvas.height = h;
  const wCtx = workCanvas.getContext('2d');
  wCtx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = wCtx.getImageData(0, 0, w, h);
  const gray = toGrayscale(imgData);
  const radius = Math.max(14, Math.round(Math.min(w, h) / 22));
  const bin = adaptiveThreshold(gray, w, h, radius, 18);

  const visited = new Uint8Array(w * h);
  const totalPixels = w * h;
  const minArea = Math.max(25, totalPixels * 0.00022);
  const maxArea = totalPixels * 0.025;

  const candidates = [];
  const queue = new Int32Array(w * h);

  for (let idx = 0; idx < totalPixels; idx++) {
    if (bin[idx] !== 1 || visited[idx]) continue;

    let head = 0;
    let tail = 0;
    queue[tail++] = idx;
    visited[idx] = 1;

    let area = 0;
    let sumX = 0;
    let sumY = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    while (head < tail) {
      const curr = queue[head++];
      const cx = curr % w;
      const cy = (curr / w) | 0;
      area++;
      sumX += cx;
      sumY += cy;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      // 4-neighbors
      if (cx > 0 && bin[curr - 1] === 1 && !visited[curr - 1]) {
        visited[curr - 1] = 1;
        queue[tail++] = curr - 1;
      }
      if (cx < w - 1 && bin[curr + 1] === 1 && !visited[curr + 1]) {
        visited[curr + 1] = 1;
        queue[tail++] = curr + 1;
      }
      if (cy > 0 && bin[curr - w] === 1 && !visited[curr - w]) {
        visited[curr - w] = 1;
        queue[tail++] = curr - w;
      }
      if (cy < h - 1 && bin[curr + w] === 1 && !visited[curr + w]) {
        visited[curr + w] = 1;
        queue[tail++] = curr + w;
      }
    }

    if (area < minArea || area > maxArea) continue;

    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    const aspect = bw / bh;
    if (aspect < 0.58 || aspect > 1.72) continue;

    const fillRatio = area / (bw * bh);
    if (fillRatio < 0.62) continue;

    // Verify surrounding ring is lighter than the dark square interior
    const pad = Math.max(3, Math.round(Math.max(bw, bh) * 0.35));
    let innerSum = 0;
    let innerCount = 0;
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        innerSum += gray[y * w + x];
        innerCount++;
      }
    }
    const innerMean = innerSum / Math.max(1, innerCount);

    let outerSum = 0;
    let outerCount = 0;
    const oy1 = Math.max(0, minY - pad);
    const oy2 = Math.min(h - 1, maxY + pad);
    const ox1 = Math.max(0, minX - pad);
    const ox2 = Math.min(w - 1, maxX + pad);
    for (let y = oy1; y <= oy2; y++) {
      for (let x = ox1; x <= ox2; x++) {
        if (x >= minX - 1 && x <= maxX + 1 && y >= minY - 1 && y <= maxY + 1) continue;
        outerSum += gray[y * w + x];
        outerCount++;
      }
    }
    const outerMean = outerCount > 0 ? outerSum / outerCount : 255;
    const contrast = outerMean - innerMean;
    if (contrast < 35) continue;

    const cx = sumX / area;
    const cy = sumY / area;
    const squareScore = fillRatio * (1 - Math.abs(1 - aspect) * 0.5) * Math.min(1, contrast / 90);

    candidates.push({
      x: cx,
      y: cy,
      area,
      bw,
      bh,
      fillRatio,
      squareScore,
    });
  }

  // Pick best candidate in each quadrant, favoring larger solid square markers over smaller circular bubbles
  const maxCandidateArea = candidates.reduce((m, c) => Math.max(m, c.area), 1);
  const pickCorner = (targetX, targetY, filterFn) => {
    const pool = candidates.filter(filterFn);
    if (pool.length === 0) return null;
    let best = null;
    let bestRank = Infinity;
    for (const c of pool) {
      const dist = Math.hypot(c.x - targetX, c.y - targetY);
      const areaBonus = (c.area / maxCandidateArea) * Math.min(w, h) * 0.12;
      const rank = dist - c.squareScore * Math.min(w, h) * 0.14 - areaBonus;
      if (rank < bestRank) {
        bestRank = rank;
        best = c;
      }
    }
    return best;
  };

  const tl = pickCorner(0, 0, (c) => c.x < w * 0.48 && c.y < h * 0.48);
  const tr = pickCorner(w, 0, (c) => c.x > w * 0.52 && c.y < h * 0.48);
  const br = pickCorner(w, h, (c) => c.x > w * 0.52 && c.y > h * 0.52);
  const bl = pickCorner(0, h, (c) => c.x < w * 0.48 && c.y > h * 0.52);

  if (tl && tr && br && bl) {
    // Check area consistency & geometry sanity
    const areas = [tl.area, tr.area, br.area, bl.area];
    const minA = Math.min(...areas);
    const maxA = Math.max(...areas);
    const quadWidthTop = tr.x - tl.x;
    const quadWidthBot = br.x - bl.x;
    const quadHeightLeft = bl.y - tl.y;
    const quadHeightRight = br.y - tr.y;

    const validQuad =
      maxA / Math.max(1, minA) < 4.5 &&
      quadWidthTop > w * 0.25 &&
      quadWidthBot > w * 0.25 &&
      quadHeightLeft > h * 0.25 &&
      quadHeightRight > h * 0.25;

    if (validQuad) {
      return {
        autoDetected: true,
        imageWidth: srcW,
        imageHeight: srcH,
        corners: {
          tl: { x: tl.x / scale, y: tl.y / scale },
          tr: { x: tr.x / scale, y: tr.y / scale },
          br: { x: br.x / scale, y: br.y / scale },
          bl: { x: bl.x / scale, y: bl.y / scale },
        },
      };
    }
  }

  // Fallback corners matching canonical marker proportions if auto-detection fails
  return {
    autoDetected: false,
    imageWidth: srcW,
    imageHeight: srcH,
    corners: {
      tl: { x: srcW * 0.042, y: srcH * 0.034 },
      tr: { x: srcW * 0.958, y: srcH * 0.034 },
      br: { x: srcW * 0.958, y: srcH * 0.966 },
      bl: { x: srcW * 0.042, y: srcH * 0.966 },
    },
  };
}

/**
 * Solve an 8x8 linear system Ax = b via Gaussian elimination with partial pivoting.
 */
function solveLinearSystem(A, b) {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivotRow][col])) {
        pivotRow = row;
      }
    }
    [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) continue;

    for (let j = col; j <= n; j++) M[col][j] /= pivot;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Compute 3x3 homography mapping dstPoints -> srcPoints.
 */
function computeHomography(dstPoints, srcPoints) {
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const dx = dstPoints[i].x;
    const dy = dstPoints[i].y;
    const sx = srcPoints[i].x;
    const sy = srcPoints[i].y;

    A.push([dx, dy, 1, 0, 0, 0, -sx * dx, -sx * dy]);
    b.push(sx);
    A.push([0, 0, 0, dx, dy, 1, -sy * dx, -sy * dy]);
    b.push(sy);
  }
  const h = solveLinearSystem(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

/**
 * Perspective-warp sourceCanvas into canonical 1000 x 1250 canvas using bilinear sampling.
 */
export function warpToCanonical(sourceCanvas, detectedCorners) {
  const { width: dstW, height: dstH, markers } = LJK_CANONICAL;
  const dstPts = [markers.tl, markers.tr, markers.br, markers.bl];
  const srcPts = [
    detectedCorners.tl,
    detectedCorners.tr,
    detectedCorners.br,
    detectedCorners.bl,
  ];

  const H = computeHomography(dstPts, srcPts);

  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const srcCtx = sourceCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, srcW, srcH).data;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = dstW;
  outCanvas.height = dstH;
  const outCtx = outCanvas.getContext('2d');
  const outImg = outCtx.createImageData(dstW, dstH);
  const outData = outImg.data;

  const [h0, h1, h2, h3, h4, h5, h6, h7, h8] = H;

  for (let y = 0; y < dstH; y++) {
    const h1y_h2 = h1 * y + h2;
    const h4y_h5 = h4 * y + h5;
    const h7y_h8 = h7 * y + h8;
    const rowOffset = y * dstW * 4;

    for (let x = 0; x < dstW; x++) {
      const denom = h6 * x + h7y_h8;
      const sx = (h0 * x + h1y_h2) / denom;
      const sy = (h3 * x + h4y_h5) / denom;
      const outIdx = rowOffset + x * 4;

      if (sx >= 0 && sx < srcW - 1 && sy >= 0 && sy < srcH - 1) {
        const x0 = sx | 0;
        const y0 = sy | 0;
        const fx = sx - x0;
        const fy = sy - y0;
        const w00 = (1 - fx) * (1 - fy);
        const w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy;
        const w11 = fx * fy;

        const i00 = (y0 * srcW + x0) * 4;
        const i10 = i00 + 4;
        const i01 = i00 + srcW * 4;
        const i11 = i01 + 4;

        outData[outIdx] =
          (srcData[i00] * w00 + srcData[i10] * w10 + srcData[i01] * w01 + srcData[i11] * w11) | 0;
        outData[outIdx + 1] =
          (srcData[i00 + 1] * w00 +
            srcData[i10 + 1] * w10 +
            srcData[i01 + 1] * w01 +
            srcData[i11 + 1] * w11) |
          0;
        outData[outIdx + 2] =
          (srcData[i00 + 2] * w00 +
            srcData[i10 + 2] * w10 +
            srcData[i01 + 2] * w01 +
            srcData[i11 + 2] * w11) |
          0;
        outData[outIdx + 3] = 255;
      } else {
        outData[outIdx] = 245;
        outData[outIdx + 1] = 245;
        outData[outIdx + 2] = 245;
        outData[outIdx + 3] = 255;
      }
    }
  }

  outCtx.putImageData(outImg, 0, 0);
  return outCanvas;
}

export const SENSITIVITY_PRESETS = {
  sensitive: { minBest: 0.18, minDelta: 0.09, doubleMin: 0.25 },
  normal: { minBest: 0.25, minDelta: 0.13, doubleMin: 0.32 },
  strict: { minBest: 0.32, minDelta: 0.17, doubleMin: 0.38 },
};

/**
 * Classify detected option from pre-computed per-option darkness scores using sensitivity preset.
 */
export function classifyOptionFromScores(scoresMap, sensitivity = 'normal') {
  const preset = SENSITIVITY_PRESETS[sensitivity] || SENSITIVITY_PRESETS.normal;
  const entries = OPTIONS.map((opt) => ({ option: opt, score: scoresMap[opt] ?? 0 })).sort(
    (a, b) => b.score - a.score
  );
  const best = entries[0];
  const second = entries[1];
  const rest = entries.slice(2);
  const baseline = rest.reduce((sum, e) => sum + e.score, 0) / Math.max(1, rest.length);

  if (best.score < preset.minBest || best.score - baseline < preset.minDelta) {
    return {
      detected: 'KOSONG',
      confidence: Math.round(Math.min(99, Math.max(50, (preset.minBest + 0.03 - best.score) * 280))),
    };
  }
  if (
    second.score >= preset.doubleMin &&
    best.score - second.score < 0.12 &&
    second.score - baseline > 0.16
  ) {
    return { detected: 'GANDA', confidence: 65 };
  }
  const margin = best.score - second.score;
  return {
    detected: best.option,
    confidence: Math.round(Math.min(99, Math.max(55, margin * 220 + best.score * 45))),
  };
}

/**
 * Re-classify already scanned questions with a different sensitivity preset (instant, no re-warp).
 */
export function reclassifyQuestions(questions, sensitivity = 'normal') {
  return questions.map((q) => {
    const { detected, confidence } = classifyOptionFromScores(q.scores, sensitivity);
    return { ...q, detected, confidence };
  });
}

/**
 * Evaluate darkness score for each bubble in canonical 1000 x 1250 warped canvas.
 */
export function readBubblesFromWarped(warpedCanvas, sensitivity = 'normal') {
  const w = warpedCanvas.width;
  const h = warpedCanvas.height;
  const ctx = warpedCanvas.getContext('2d');
  const imgData = ctx.getImageData(0, 0, w, h);
  const gray = toGrayscale(imgData);

  const coords = getBubbleCoordinates();
  const results = [];

  for (const qItem of coords) {
    const scores = [];

    for (const b of qItem.bubbles) {
      const cx = Math.round(b.x);
      const cy = Math.round(b.y);
      const r = b.r;
      const innerR = r * 0.78;
      const innerR2 = innerR * innerR;
      const ringMinR2 = (r * 1.35) ** 2;
      const ringMaxR2 = (r * 1.9) ** 2;

      // Sample local paper brightness from outer ring around the bubble
      const ringSamples = [];
      const maxOff = Math.ceil(r * 1.9);
      for (let dy = -maxOff; dy <= maxOff; dy++) {
        const py = cy + dy;
        if (py < 0 || py >= h) continue;
        for (let dx = -maxOff; dx <= maxOff; dx++) {
          const px = cx + dx;
          if (px < 0 || px >= w) continue;
          const d2 = dx * dx + dy * dy;
          if (d2 >= ringMinR2 && d2 <= ringMaxR2) {
            ringSamples.push(gray[py * w + px]);
          }
        }
      }

      ringSamples.sort((a, bVal) => a - bVal);
      const bgBrightness =
        ringSamples.length > 0 ? ringSamples[Math.floor(ringSamples.length * 0.7)] : 240;

      // Measure fill ratio & normalized darkness inside bubble core
      let sumDarkness = 0;
      let darkCount = 0;
      let totalInner = 0;
      const innerOff = Math.ceil(innerR);
      const darkThreshold = bgBrightness * 0.72;

      for (let dy = -innerOff; dy <= innerOff; dy++) {
        const py = cy + dy;
        if (py < 0 || py >= h) continue;
        for (let dx = -innerOff; dx <= innerOff; dx++) {
          const px = cx + dx;
          if (px < 0 || px >= w) continue;
          if (dx * dx + dy * dy <= innerR2) {
            const val = gray[py * w + px];
            const normDark = Math.max(0, (bgBrightness - val) / Math.max(45, bgBrightness));
            sumDarkness += normDark;
            if (val < darkThreshold) darkCount++;
            totalInner++;
          }
        }
      }

      const meanDark = sumDarkness / Math.max(1, totalInner);
      const darkFrac = darkCount / Math.max(1, totalInner);
      const combinedScore = meanDark * 0.55 + darkFrac * 0.45;

      scores.push({
        option: b.option,
        score: combinedScore,
      });
    }

    const scoresMap = Object.fromEntries(scores.map((s) => [s.option, Number(s.score.toFixed(3))]));
    const { detected, confidence } = classifyOptionFromScores(scoresMap, sensitivity);

    results.push({
      question: qItem.question,
      detected,
      confidence,
      scores: scoresMap,
      bubbles: qItem.bubbles,
    });
  }

  return results;
}

/**
 * Full OMR pipeline from an HTMLImageElement or HTMLCanvasElement.
 * Downscales very large phone photos (>1800px) for fast mobile performance.
 * Optional customCorners overrides automatic fiducial detection.
 */
export function processLjkImage(imageOrCanvas, customCorners = null, sensitivity = 'normal') {
  const rawW = imageOrCanvas.naturalWidth || imageOrCanvas.width;
  const rawH = imageOrCanvas.naturalHeight || imageOrCanvas.height;
  const maxAllowed = 1800;
  const downScale = customCorners ? 1 : Math.min(1, maxAllowed / Math.max(rawW, rawH));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = Math.max(100, Math.round(rawW * downScale));
  srcCanvas.height = Math.max(100, Math.round(rawH * downScale));
  const ctx = srcCanvas.getContext('2d');
  ctx.drawImage(imageOrCanvas, 0, 0, srcCanvas.width, srcCanvas.height);

  const detection = customCorners
    ? {
        autoDetected: true,
        imageWidth: srcCanvas.width,
        imageHeight: srcCanvas.height,
        corners: customCorners,
      }
    : detectFourMarkers(srcCanvas);

  const warpedCanvas = warpToCanonical(srcCanvas, detection.corners);
  const questions = readBubblesFromWarped(warpedCanvas, sensitivity);

  return {
    autoDetected: detection.autoDetected,
    corners: detection.corners,
    imageWidth: detection.imageWidth,
    imageHeight: detection.imageHeight,
    sourceDataUrl: srcCanvas.toDataURL('image/jpeg', 0.9),
    warpedDataUrl: warpedCanvas.toDataURL('image/jpeg', 0.9),
    questions,
  };
}

/**
 * Draw color-coded grading overlay onto a copy of the warped canonical image.
 */
export function renderGradedOverlayDataUrl(warpedDataUrl, scannedQuestions, answerKey) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = LJK_CANONICAL.width;
      canvas.height = LJK_CANONICAL.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);

      scannedQuestions.forEach((qItem, idx) => {
        const keyAns = answerKey[idx];
        const studentAns = qItem.detected;
        const isCorrect = keyAns && studentAns === keyAns;

        qItem.bubbles.forEach((b) => {
          const isStudentPick = studentAns === b.option;
          const isKeyPick = keyAns === b.option;

          if (isStudentPick && isCorrect) {
            ctx.strokeStyle = '#16a34a';
            ctx.lineWidth = 4;
            ctx.fillStyle = 'rgba(22, 163, 74, 0.22)';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (isStudentPick && !isCorrect) {
            ctx.strokeStyle = '#dc2626';
            ctx.lineWidth = 4;
            ctx.fillStyle = 'rgba(220, 38, 38, 0.22)';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (isKeyPick && !isCorrect && keyAns) {
            ctx.save();
            ctx.setLineDash([5, 3]);
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r + 5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        });
      });

      resolve(canvas.toDataURL('image/jpeg', 0.92));
    };
    img.src = warpedDataUrl;
  });
}

/**
 * Grade scanned answers against teacher's 50-question answer key.
 */
export function gradeAnswers(scannedQuestions, answerKey) {
  let benar = 0;
  let salah = 0;
  let kosong = 0;
  let ganda = 0;

  const details = scannedQuestions.map((qItem, idx) => {
    const kunci = answerKey[idx] || null;
    const jawaban = qItem.detected;
    let status = 'BELUM_DISET';

    if (!kunci) {
      status = 'KUNCI_KOSONG';
    } else if (jawaban === 'KOSONG') {
      kosong++;
      status = 'KOSONG';
    } else if (jawaban === 'GANDA') {
      ganda++;
      status = 'GANDA';
    } else if (jawaban === kunci) {
      benar++;
      status = 'BENAR';
    } else {
      salah++;
      status = 'SALAH';
    }

    return {
      no: qItem.question,
      jawaban,
      kunci,
      status,
      confidence: qItem.confidence,
      scores: qItem.scores,
    };
  });

  const totalKunci = answerKey.filter(Boolean).length;
  const nilai = totalKunci > 0 ? Math.round((benar / totalKunci) * 1000) / 10 : 0;

  return {
    benar,
    salah,
    kosong,
    ganda,
    totalKunci,
    nilai,
    details,
  };
}

