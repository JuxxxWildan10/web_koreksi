import React, { useRef, useState } from 'react';
import {
  Upload,
  FileText,
  Camera,
  CheckCircle2,
  AlertCircle,
  Download,
  Sparkles,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { TOTAL_QUESTIONS, OPTIONS } from '../omr/ljkSpec';
import { parseAnswerKeyText } from '../utils/answerKeyParser';
import { loadImageElement, processLjkImage } from '../omr/omrEngine';

export default function AnswerKeySetup({
  answerKey,
  setAnswerKey,
  examMeta,
  setExamMeta,
  onProceedToScan,
}) {
  const [pasteText, setPasteText] = useState('');
  const [statusMsg, setStatusMsg] = useState(null);
  const [isScanningKey, setIsScanningKey] = useState(false);

  const fileInputRef = useRef(null);
  const scanKeyInputRef = useRef(null);

  const filledCount = answerKey.filter(Boolean).length;

  const handleToggleOption = (idx, opt) => {
    const next = [...answerKey];
    next[idx] = next[idx] === opt ? null : opt;
    setAnswerKey(next);
  };

  const handleApplyPaste = () => {
    const { key, count } = parseAnswerKeyText(pasteText);
    if (count === 0) {
      setStatusMsg({
        type: 'error',
        text: 'Tidak ditemukan pola jawaban A/B/C/D yang valid dari teks yang ditempel.',
      });
      return;
    }
    setAnswerKey(key);
    setStatusMsg({
      type: 'success',
      text: `Berhasil memuat ${count} dari ${TOTAL_QUESTIONS} kunci jawaban dari teks.`,
    });
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { key, count } = parseAnswerKeyText(text);
      if (count === 0) {
        setStatusMsg({
          type: 'error',
          text: `File "${file.name}" tidak berisi format kunci A/B/C/D/E yang dikenali.`,
        });
      } else {
        setAnswerKey(key);
        setStatusMsg({
          type: 'success',
          text: `Berhasil mengupload ${count} kunci jawaban dari "${file.name}".`,
        });
      }
    } catch {
      setStatusMsg({ type: 'error', text: 'Gagal membaca file kunci jawaban.' });
    }
    e.target.value = '';
  };

  const handleScanMasterKeyImage = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsScanningKey(true);
    setStatusMsg(null);
    try {
      const img = await loadImageElement(file);
      const omr = processLjkImage(img);
      const extracted = omr.questions.map((q) =>
        OPTIONS.includes(q.detected) ? q.detected : null
      );
      const validCount = extracted.filter(Boolean).length;
      setAnswerKey(extracted);
      setStatusMsg({
        type: validCount >= 40 ? 'success' : 'warning',
        text: `Scan LJK kunci selesai: ${validCount}/50 jawaban terdeteksi${
          omr.autoDetected ? ' (4 sudut otomatis ditemukan)' : ' (periksa kembali hasil grid)'
        }.`,
      });
    } catch {
      setStatusMsg({ type: 'error', text: 'Gagal memproses gambar lembar kunci jawaban.' });
    } finally {
      setIsScanningKey(false);
      e.target.value = '';
    }
  };

  const handleDownloadSampleCsv = () => {
    const sampleRows = ['no,kunci'];
    for (let i = 1; i <= TOTAL_QUESTIONS; i++) {
      const ans = answerKey[i - 1] || OPTIONS[(i * 3 + 1) % OPTIONS.length];
      sampleRows.push(`${i},${ans}`);
    }
    const blob = new Blob([sampleRows.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contoh-kunci-50-soal.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFillDemoKey = () => {
    const demo = Array.from({ length: TOTAL_QUESTIONS }, (_, i) => OPTIONS[(i * 7 + 3) % OPTIONS.length]);
    setAnswerKey(demo);
    setStatusMsg({
      type: 'success',
      text: '50 kunci jawaban demo berhasil diisi! Anda siap mencoba scan lembar siswa.',
    });
  };

  const handleClearKey = () => {
    setAnswerKey(Array(TOTAL_QUESTIONS).fill(null));
    setStatusMsg(null);
  };

  return (
    <div className="panel-grid">
      {/* Left Column: Exam Info & Upload Methods */}
      <div className="stack-col">
        <div className="card">
          <div className="card-header">
            <h2>1. Informasi Ujian</h2>
            <span className="badge badge-neutral">Opsional</span>
          </div>
          <div className="form-row-2">
            <label className="field">
              <span>Nama Ujian</span>
              <input
                type="text"
                value={examMeta.title}
                onChange={(e) => setExamMeta({ ...examMeta, title: e.target.value })}
                placeholder="Contoh: UAS Semester Ganjil 2026"
              />
            </label>
            <label className="field">
              <span>Mata Pelajaran</span>
              <input
                type="text"
                value={examMeta.subject}
                onChange={(e) => setExamMeta({ ...examMeta, subject: e.target.value })}
                placeholder="Contoh: Matematika / IPA"
              />
            </label>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h2>2. Upload Kunci Jawaban Guru (50 Soal)</h2>
          </div>

          <div className="upload-methods">
            <div className="method-box">
              <div className="method-title">
                <Upload size={18} />
                <span>Upload File Kunci (.csv / .txt / .json)</span>
              </div>
              <p className="muted-sm">
                Format CSV (<code>1,A</code>) atau teks daftar nomor. Unduh contoh jika belum ada.
              </p>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={16} />
                  Pilih File Kunci
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleDownloadSampleCsv}
                >
                  <Download size={16} />
                  Contoh CSV
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.txt,.json"
                  hidden
                  onChange={handleFileUpload}
                />
              </div>
            </div>

            <div className="method-box">
              <div className="method-title">
                <Camera size={18} />
                <span>Atau Scan Foto LJK Kunci Guru</span>
              </div>
              <p className="muted-sm">
                Sudah menghitamkan LJK template sebagai kunci? Upload fotonya untuk dibaca otomatis.
              </p>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isScanningKey}
                onClick={() => scanKeyInputRef.current?.click()}
              >
                <Camera size={16} />
                {isScanningKey ? 'Memindai LJK Kunci...' : 'Upload Foto LJK Kunci'}
              </button>
              <input
                ref={scanKeyInputRef}
                type="file"
                accept="image/*"
                hidden
                onChange={handleScanMasterKeyImage}
              />
            </div>

            <div className="method-box">
              <div className="method-title">
                <FileText size={18} />
                <span>Atau Tempel Teks Cepat (50 Huruf / Bernomor)</span>
              </div>
              <textarea
                rows={3}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Contoh: ABCDEABCDE... (50 huruf) atau 1.A 2.B 3.C 4.D 5.E ..."
              />
              <div className="btn-row">
                <button type="button" className="btn btn-secondary" onClick={handleApplyPaste}>
                  Terapkan Teks ke Kunci
                </button>
                <button type="button" className="btn btn-ghost" onClick={handleFillDemoKey}>
                  <Sparkles size={15} />
                  Isi 50 Kunci Demo
                </button>
              </div>
            </div>
          </div>

          {statusMsg && (
            <div className={`alert alert-${statusMsg.type}`}>
              {statusMsg.type === 'success' ? (
                <CheckCircle2 size={18} />
              ) : (
                <AlertCircle size={18} />
              )}
              <span>{statusMsg.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Interactive 50-Question Key Grid */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Grid Kunci Jawaban (1 – 50)</h2>
            <p className="muted-sm">Klik huruf A/B/C/D/E untuk mengisi atau mengubah kunci.</p>
          </div>
          <div className="key-header-actions">
            <span className={`badge ${filledCount === 50 ? 'badge-success' : 'badge-warning'}`}>
              {filledCount} / {TOTAL_QUESTIONS} Terisi
            </span>
            {filledCount > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={handleClearKey}
                title="Kosongkan semua kunci"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="key-columns-2">
          {[0, 25].map((startIdx) => (
            <div key={startIdx} className="key-table-block">
              <div className="key-row key-row-head">
                <span>No</span>
                <span>A</span>
                <span>B</span>
                <span>C</span>
                <span>D</span>
                <span>E</span>
              </div>
              {Array.from({ length: 25 }, (_, offset) => {
                const idx = startIdx + offset;
                const current = answerKey[idx];
                return (
                  <div key={idx} className={`key-row ${current ? '' : 'key-row-empty'}`}>
                    <span className="q-num">{String(idx + 1).padStart(2, '0')}</span>
                    {OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`bubble-btn ${current === opt ? 'active' : ''}`}
                        onClick={() => handleToggleOption(idx, opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>

        <div className="card-footer">
          <div className="muted-sm">
            {filledCount === 50
              ? 'Semua 50 kunci soal siap digunakan untuk mengoreksi lembar siswa.'
              : `Masih ada ${50 - filledCount} soal yang belum memiliki kunci.`}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-lg"
            disabled={filledCount === 0}
            onClick={onProceedToScan}
          >
            Lanjut ke Scan Lembar Siswa
            <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

