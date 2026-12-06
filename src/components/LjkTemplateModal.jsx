import React, { useEffect, useRef, useState } from 'react';
import { Printer, Download, X, Sparkles } from 'lucide-react';
import { renderCanonicalLjkToCanvas } from '../omr/ljkSpec';
import { generateSampleStudentSheetDataUrl } from '../utils/answerKeyParser';

export default function LjkTemplateModal({ isOpen, onClose, examMeta, answerKey, onLoadSampleToScanner }) {
  const previewCanvasRef = useRef(null);
  const [sampleAccuracy, setSampleAccuracy] = useState(84);

  useEffect(() => {
    if (!isOpen || !previewCanvasRef.current) return;
    renderCanonicalLjkToCanvas(previewCanvasRef.current, null);
  }, [isOpen]);

  if (!isOpen) return null;

  const handleDownloadBlankPng = () => {
    const canvas = document.createElement('canvas');
    renderCanonicalLjkToCanvas(canvas, null);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'template-ljk-50-soal-abcd.png';
    a.click();
  };

  const handlePrintA4 = () => {
    window.print();
  };

  const handleDownloadSampleFilled = () => {
    const { dataUrl } = generateSampleStudentSheetDataUrl(answerKey, sampleAccuracy / 100, true);
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `sampel-ljk-siswa-${sampleAccuracy}persen.jpg`;
    a.click();
  };

  const handleTestInScanner = () => {
    const { dataUrl } = generateSampleStudentSheetDataUrl(answerKey, sampleAccuracy / 100, true);
    onLoadSampleToScanner(dataUrl, `Siswa Simulasi (${sampleAccuracy}%)`);
    onClose();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-card modal-lg no-print">
        <div className="modal-header">
          <div>
            <h2>Template Lembar Jawaban UAS (50 Soal ABCD)</h2>
            <p className="muted-sm">
              Cetak langsung ukuran A4 atau unduh PNG. 4 kotak hitam di sudut berfungsi sebagai penanda
              kalibrasi otomatis kamera.
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Tutup">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body template-modal-body">
          <div className="template-preview-wrap">
            <div className="a4-sheet-preview">
              <div className="a4-header-box">
                <div className="a4-title-row">
                  <strong>{examMeta.title || 'UJIAN AKHIR SEMESTER (UAS)'}</strong>
                  <span>{examMeta.subject || 'Mata Pelajaran: ...........................'}</span>
                </div>
                <div className="a4-student-fields">
                  <div>Nama Siswa: ____________________________________</div>
                  <div>Kelas / No. Absen: _______________________________</div>
                </div>
              </div>
              <canvas ref={previewCanvasRef} className="ljk-canvas-preview" />
            </div>
          </div>

          <div className="template-sidebar">
            <div className="method-box">
              <h3>Cetak / Unduh Template</h3>
              <p className="muted-sm">
                Gunakan pulpen hitam/pensil 2B dan hitamkan bulatan penuh untuk akurasi scan optimal.
              </p>
              <div className="stack-btns">
                <button type="button" className="btn btn-primary" onClick={handlePrintA4}>
                  <Printer size={16} />
                  Cetak LJK (Ukuran A4)
                </button>
                <button type="button" className="btn btn-secondary" onClick={handleDownloadBlankPng}>
                  <Download size={16} />
                  Unduh PNG Kosong
                </button>
              </div>
            </div>

            <div className="method-box">
              <h3>Simulasi LJK Siswa (Uji Coba Instan)</h3>
              <p className="muted-sm">
                Belum sempat cetak? Buat gambar LJK terisi miring seolah difoto kamera lalu langsung uji ke
                pemindai.
              </p>
              <label className="field">
                <span>Target Akurasi Jawaban: {sampleAccuracy}%</span>
                <input
                  type="range"
                  min={20}
                  max={100}
                  step={2}
                  value={sampleAccuracy}
                  onChange={(e) => setSampleAccuracy(Number(e.target.value))}
                />
              </label>
              <div className="stack-btns">
                <button type="button" className="btn btn-accent" onClick={handleTestInScanner}>
                  <Sparkles size={16} />
                  Uji Langsung di Scanner
                </button>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={handleDownloadSampleFilled}
                >
                  <Download size={16} />
                  Unduh Gambar Sampel
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hidden Print-Only A4 Layout */}
      <div className="print-only-sheet">
        <div className="a4-header-box">
          <div className="a4-title-row">
            <strong>{examMeta.title || 'UJIAN AKHIR SEMESTER (UAS)'}</strong>
            <span>{examMeta.subject || 'Mata Pelajaran: ...........................'}</span>
          </div>
          <div className="a4-student-fields">
            <div>Nama Siswa: ____________________________________</div>
            <div>Kelas / No. Absen: _______________________________</div>
          </div>
        </div>
        <PrintCanvasMirror />
      </div>
    </div>
  );
}

function PrintCanvasMirror() {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) {
      renderCanonicalLjkToCanvas(ref.current, null);
    }
  }, []);
  return <canvas ref={ref} className="print-ljk-canvas" />;
}

