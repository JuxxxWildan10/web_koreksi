import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Camera,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Sparkles,
  SlidersHorizontal,
  Save,
  VideoOff,
  FileCheck2,
  Printer,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { OPTIONS } from '../omr/ljkSpec';
import {
  loadImageElement,
  processLjkImage,
  reclassifyQuestions,
  renderGradedOverlayDataUrl,
  gradeAnswers,
} from '../omr/omrEngine';
import { generateSampleStudentSheetDataUrl } from '../utils/answerKeyParser';
import CornerAdjuster from './CornerAdjuster';

export default function ScannerPanel({
  answerKey,
  onSaveRecord,
  pendingSample,
  clearPendingSample,
  onOpenTemplateModal,
}) {
  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanError, setScanError] = useState(null);

  // Active scanned state
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState(null);
  const [omrResult, setOmrResult] = useState(null);
  const [gradedOverlayUrl, setGradedOverlayUrl] = useState(null);
  const [showCornerAdjuster, setShowCornerAdjuster] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [batchSummary, setBatchSummary] = useState(null);

  // Camera state
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState('environment');
  const [sensitivity, setSensitivity] = useState('normal');
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const filledKeyCount = answerKey.filter(Boolean).length;

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play?.().catch(() => {});
    }
  }, [cameraActive]);

  const runScanOnDataUrlOrFile = async (src, suggestedName = '', customCorners = null) => {
    setIsProcessing(true);
    setScanError(null);
    setSavedNotice(false);
    setBatchSummary(null);

    try {
      const img = await loadImageElement(src);
      const omr = processLjkImage(img, customCorners, sensitivity);
      const overlayUrl = await renderGradedOverlayDataUrl(
        omr.warpedDataUrl,
        omr.questions,
        answerKey
      );

      setSourcePreviewUrl(omr.sourceDataUrl);
      setOmrResult(omr);
      setGradedOverlayUrl(overlayUrl);
      setShowCornerAdjuster(!omr.autoDetected && !customCorners);
      if (suggestedName) {
        setStudentName(suggestedName);
      }
    } catch {
      setScanError('Gagal membaca gambar lembar jawaban. Pastikan format gambar valid (JPG/PNG).');
    } finally {
      setIsProcessing(false);
    }
  };

  // Handle sample injected from Template Modal
  useEffect(() => {
    if (pendingSample) {
      runScanOnDataUrlOrFile(pendingSample.dataUrl, pendingSample.name);
      clearPendingSample();
    }
  }, [pendingSample]);

  // Re-render overlay if answerKey changes
  useEffect(() => {
    if (!omrResult) return;
    let active = true;
    renderGradedOverlayDataUrl(omrResult.warpedDataUrl, omrResult.questions, answerKey).then(
      (url) => {
        if (active) setGradedOverlayUrl(url);
      }
    );
    return () => {
      active = false;
    };
  }, [answerKey, omrResult]);

  const handleFilesSelected = async (files) => {
    const fileList = Array.from(files || []).filter((f) => f.type.startsWith('image/'));
    if (fileList.length === 0) return;

    if (fileList.length === 1) {
      const baseName = fileList[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
      await runScanOnDataUrlOrFile(fileList[0], studentName || baseName);
      return;
    }

    // Batch mode for multiple student sheets at once
    setIsProcessing(true);
    setScanError(null);
    let processedCount = 0;
    let lastScan = null;

    for (const file of fileList) {
      try {
        const img = await loadImageElement(file);
        const omr = processLjkImage(img);
        const grading = gradeAnswers(omr.questions, answerKey);
        const nameGuess = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
        const overlayUrl = await renderGradedOverlayDataUrl(
          omr.warpedDataUrl,
          omr.questions,
          answerKey
        );

        onSaveRecord({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          studentName: nameGuess,
          studentClass: studentClass || '-',
          timestamp: Date.now(),
          grading,
          autoDetected: omr.autoDetected,
          previewUrl: overlayUrl,
        });

        processedCount++;
        lastScan = { omr, overlayUrl, nameGuess };
      } catch {
        // skip unreadable file
      }
    }

    if (lastScan) {
      setOmrResult(lastScan.omr);
      setGradedOverlayUrl(lastScan.overlayUrl);
      setStudentName(lastScan.nameGuess);
      setBatchSummary(
        `Batch selesai: ${processedCount} dari ${fileList.length} lembar siswa otomatis dikoreksi dan disimpan ke Rekap Kelas.`
      );
      setSavedNotice(true);
    }
    setIsProcessing(false);
  };

  const handleStartCamera = async (targetFacing = facingMode) => {
    setScanError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError('Browser atau koneksi non-HTTPS tidak mendukung akses kamera langsung. Gunakan Upload Foto LJK.');
      return;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: targetFacing }, width: { ideal: 1280 }, height: { ideal: 1600 } },
      });
      streamRef.current = stream;
      setFacingMode(targetFacing);
      setCameraActive(true);
    } catch {
      setScanError(
        'Tidak dapat mengakses kamera. Pastikan izin kamera aktif atau gunakan Upload Foto LJK.'
      );
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    handleStartCamera(next);
  };

  const handleSensitivityChange = (nextSens) => {
    setSensitivity(nextSens);
    if (omrResult) {
      setOmrResult({
        ...omrResult,
        questions: reclassifyQuestions(omrResult.questions, nextSens),
      });
      setSavedNotice(false);
    }
  };

  const handleResetNextStudent = () => {
    setStudentName('');
    setOmrResult(null);
    setSourcePreviewUrl(null);
    setGradedOverlayUrl(null);
    setSavedNotice(false);
    setBatchSummary(null);
    setScanError(null);
  };

  const handleCaptureFromCamera = async () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 960;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    stopCamera();
    await runScanOnDataUrlOrFile(dataUrl, studentName || `Siswa ${new Date().toLocaleTimeString('id-ID')}`);
  };

  const handleQuickDemoScan = async () => {
    const acc = 0.72 + Math.random() * 0.24;
    const { dataUrl } = generateSampleStudentSheetDataUrl(answerKey, acc, true);
    await runScanOnDataUrlOrFile(dataUrl, `Siswa Uji ${Math.floor(100 + Math.random() * 900)}`);
  };

  const handleOverrideQuestion = (qIndex, newOption) => {
    if (!omrResult) return;
    const updatedQuestions = omrResult.questions.map((q, idx) =>
      idx === qIndex ? { ...q, detected: newOption, confidence: 100 } : q
    );
    setOmrResult({ ...omrResult, questions: updatedQuestions });
    setSavedNotice(false);
  };

  const handleSaveCurrent = () => {
    if (!omrResult) return;
    const grading = gradeAnswers(omrResult.questions, answerKey);
    onSaveRecord({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      studentName: studentName.trim() || 'Tanpa Nama',
      studentClass: studentClass.trim() || '-',
      timestamp: Date.now(),
      grading,
      autoDetected: omrResult.autoDetected,
      previewUrl: gradedOverlayUrl,
    });
    setSavedNotice(true);
  };

  const currentGrading = omrResult ? gradeAnswers(omrResult.questions, answerKey) : null;

  return (
    <div className="scanner-layout">
      {/* Top Action & Upload Bar */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Scan & Koreksi Lembar Jawab Siswa</h2>
            <p className="muted-sm">
              Kunci aktif: <strong>{filledKeyCount} / 50 soal</strong>. Upload foto/scan LJK siswa
              atau gunakan kamera langsung.
            </p>
          </div>
          <div className="btn-row">
            <button type="button" className="btn btn-secondary" onClick={onOpenTemplateModal}>
              <Printer size={16} />
              Template & Sampel LJK
            </button>
            <button type="button" className="btn btn-accent" onClick={handleQuickDemoScan}>
              <Sparkles size={16} />
              Simulasi Scan 1 Klik
            </button>
          </div>
        </div>

        <div className="scanner-input-grid">
          <div className="student-meta-box">
            <label className="field">
              <span>Nama Siswa</span>
              <input
                type="text"
                value={studentName}
                onChange={(e) => {
                  setStudentName(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="Contoh: Budi Santoso"
              />
            </label>
            <label className="field">
              <span>Kelas / Ruang</span>
              <input
                type="text"
                value={studentClass}
                onChange={(e) => {
                  setStudentClass(e.target.value);
                  setSavedNotice(false);
                }}
                placeholder="Contoh: XII IPA 1"
              />
            </label>
          </div>

          <div
            className="dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFilesSelected(e.dataTransfer.files);
            }}
          >
            <div className="dropzone-content">
              <Upload size={26} className="dropzone-icon" />
              <div>
                <strong>Tarik & lepas foto LJK di sini</strong>
                <p className="muted-sm">
                  Bisa pilih 1 foto atau sekaligus banyak foto (batch) untuk otomatis masuk Rekap Nilai
                </p>
              </div>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} />
                  {isProcessing ? 'Memproses OMR...' : 'Upload Foto LJK'}
                </button>
                {!cameraActive ? (
                  <button type="button" className="btn btn-secondary" onClick={() => handleStartCamera(facingMode)}>
                    <Camera size={16} />
                    Buka Kamera
                  </button>
                ) : (
                  <button type="button" className="btn btn-danger" onClick={stopCamera}>
                    <VideoOff size={16} />
                    Tutup Kamera
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
        </div>

        {cameraActive && (
          <div className="camera-box">
            <div className="camera-frame-wrap">
              <video ref={videoRef} autoPlay playsInline muted className="camera-video" />
              <div className="camera-guide-overlay">
                <div className="guide-corner tl" />
                <div className="guide-corner tr" />
                <div className="guide-corner bl" />
                <div className="guide-corner br" />
                <span className="guide-hint">Paskan 4 kotak sudut LJK di dalam bingkai</span>
              </div>
            </div>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleSwitchCamera}
              >
                <RefreshCw size={16} />
                Ganti Kamera ({facingMode === 'environment' ? 'Belakang' : 'Depan'})
              </button>
              <button
                type="button"
                className="btn btn-primary btn-lg"
                onClick={handleCaptureFromCamera}
              >
                <Camera size={18} />
                Ambil Foto & Koreksi Sekarang
              </button>
            </div>
          </div>
        )}

        {scanError && (
          <div className="alert alert-error">
            <AlertTriangle size={18} />
            <span>{scanError}</span>
          </div>
        )}

        {batchSummary && (
          <div className="alert alert-success">
            <FileCheck2 size={18} />
            <span>{batchSummary}</span>
          </div>
        )}
      </div>

      {/* Results View */}
      {omrResult && currentGrading && (
        <div className="scan-result-grid">
          {/* Left: Visual Overlay or Corner Calibration */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3>Visualisasi Lembar Terbaca</h3>
                <p className="muted-sm">
                  <span className="dot dot-green" /> Benar &nbsp;
                  <span className="dot dot-red" /> Salah &nbsp;
                  <span className="dot dot-blue" /> Kunci Seharusnya
                </p>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setShowCornerAdjuster((v) => !v)}
              >
                <SlidersHorizontal size={15} />
                {showCornerAdjuster ? 'Lihat Hasil Overlay' : 'Kalibrasi 4 Sudut'}
              </button>
            </div>

            {!omrResult.autoDetected && !showCornerAdjuster && (
              <div className="alert alert-warning">
                <AlertTriangle size={16} />
                <span>
                  4 penanda sudut tidak terdeteksi otomatis. Klik &ldquo;Kalibrasi 4 Sudut&rdquo; jika
                  hasil baca meleset.
                </span>
              </div>
            )}

            {showCornerAdjuster && sourcePreviewUrl ? (
              <CornerAdjuster
                imageSrc={sourcePreviewUrl}
                imageWidth={omrResult.imageWidth}
                imageHeight={omrResult.imageHeight}
                initialCorners={omrResult.corners}
                onCancel={() => setShowCornerAdjuster(false)}
                onApplyCorners={(newCorners) =>
                  runScanOnDataUrlOrFile(sourcePreviewUrl, studentName, newCorners)
                }
              />
            ) : (
              <div className="warped-preview-wrap">
                {gradedOverlayUrl && (
                  <img
                    src={gradedOverlayUrl}
                    alt="Hasil Scan LJK Siswa"
                    className="warped-preview-img"
                  />
                )}
              </div>
            )}
          </div>

          {/* Right: Big Score Summary + 50 Question Breakdown */}
          <div className="stack-col">
            <div className="card score-hero-card">
              <div className="score-hero-top">
                <div>
                  <span className="score-label">HASIL KOREKSI JAWABAN SISWA</span>
                  <div className="score-main">
                    <strong>{currentGrading.benar}</strong>
                    <span>/ {currentGrading.totalKunci || 50} Benar</span>
                  </div>
                </div>
                <div className="grade-pill">
                  <span>Nilai</span>
                  <strong>{currentGrading.nilai}</strong>
                </div>
              </div>

              <div className="score-stats-row">
                <div className="stat-chip stat-green">
                  <CheckCircle2 size={16} />
                  <span>Benar: {currentGrading.benar}</span>
                </div>
                <div className="stat-chip stat-red">
                  <XCircle size={16} />
                  <span>Salah: {currentGrading.salah}</span>
                </div>
                <div className="stat-chip stat-amber">
                  <AlertTriangle size={16} />
                  <span>Kosong: {currentGrading.kosong}</span>
                </div>
                {currentGrading.ganda > 0 && (
                  <div className="stat-chip stat-purple">
                    <span>Ganda: {currentGrading.ganda}</span>
                  </div>
                )}
              </div>

              <div className="save-bar btn-row">
                <button
                  type="button"
                  className={`btn ${savedNotice ? 'btn-secondary' : 'btn-primary'} btn-grow`}
                  onClick={handleSaveCurrent}
                >
                  <Save size={16} />
                  {savedNotice
                    ? 'Tersimpan di Rekap Kelas'
                    : 'Simpan Nilai ke Rekap Kelas'}
                </button>
                {savedNotice && (
                  <button
                    type="button"
                    className="btn btn-accent"
                    onClick={handleResetNextStudent}
                  >
                    <RotateCcw size={16} />
                    Scan Siswa Berikutnya
                  </button>
                )}
              </div>

              <div className="sensitivity-bar">
                <span className="muted-sm">Sensitivitas Arsiran:</span>
                <div className="seg-group">
                  {[
                    { id: 'sensitive', label: 'Pensil Tipis' },
                    { id: 'normal', label: 'Normal' },
                    { id: 'strict', label: 'Tinta Tebal' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`seg-btn ${sensitivity === s.id ? 'active' : ''}`}
                      onClick={() => handleSensitivityChange(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="card">
              <div className="card-header">
                <div>
                  <h3>Rincian 50 Nomor Soal</h3>
                  <p className="muted-sm">
                    Klik huruf A/B/C/D/E pada baris soal jika perlu koreksi manual dari bacaan kamera.
                  </p>
                </div>
              </div>

              <div className="detail-table-scroll">
                <table className="detail-table">
                  <thead>
                    <tr>
                      <th>No</th>
                      <th>Terbaca (Klik u/ Ubah)</th>
                      <th>Kunci Guru</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentGrading.details.map((row, idx) => (
                      <tr key={row.no} className={`row-${row.status.toLowerCase()}`}>
                        <td className="mono">{String(row.no).padStart(2, '0')}</td>
                        <td>
                          <div className="inline-opts">
                            {OPTIONS.map((opt) => (
                              <button
                                key={opt}
                                type="button"
                                className={`mini-opt ${row.jawaban === opt ? 'picked' : ''}`}
                                onClick={() => handleOverrideQuestion(idx, opt)}
                              >
                                {opt}
                              </button>
                            ))}
                            <button
                              type="button"
                              className={`mini-opt mini-blank ${
                                row.jawaban === 'KOSONG' ? 'picked-blank' : ''
                              }`}
                              onClick={() => handleOverrideQuestion(idx, 'KOSONG')}
                              title="Tandai kosong"
                            >
                              -
                            </button>
                          </div>
                        </td>
                        <td className="mono bold">{row.kunci || '-'}</td>
                        <td>
                          <span className={`status-pill status-${row.status.toLowerCase()}`}>
                            {row.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

