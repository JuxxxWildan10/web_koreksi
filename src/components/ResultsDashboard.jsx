import React, { useState } from 'react';
import { Download, Trash2, Users, Trophy, TrendingUp, Eye, X } from 'lucide-react';
import { TOTAL_QUESTIONS } from '../omr/ljkSpec';
import { exportResultsToCsv } from '../utils/answerKeyParser';

export default function ResultsDashboard({ records, onDeleteRecord, onClearAll, examMeta }) {
  const [previewRecord, setPreviewRecord] = useState(null);

  if (records.length === 0) {
    return (
      <div className="card empty-state">
        <Users size={40} className="empty-icon" />
        <h3>Belum Ada Data Nilai Siswa</h3>
        <p className="muted-sm">
          Silakan buka tab <strong>Scan Lembar Siswa</strong>, koreksi jawaban siswa, lalu klik{' '}
          <strong>Simpan Nilai Siswa ke Rekap Kelas</strong>.
        </p>
      </div>
    );
  }

  const scores = records.map((r) => r.grading.nilai);
  const avgScore = Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10;
  const maxScore = Math.max(...scores);
  const minScore = Math.min(...scores);

  // Per-question accuracy across all students
  const itemStats = Array.from({ length: TOTAL_QUESTIONS }, (_, qIdx) => {
    let correctCount = 0;
    records.forEach((r) => {
      if (r.grading.details[qIdx]?.status === 'BENAR') correctCount++;
    });
    const pct = Math.round((correctCount / records.length) * 100);
    return { no: qIdx + 1, correctCount, pct };
  });

  return (
    <div className="stack-col">
      {/* KPI Cards */}
      <div className="kpi-grid">
        <div className="card kpi-card">
          <div className="kpi-icon kpi-blue">
            <Users size={20} />
          </div>
          <div>
            <span className="kpi-label">Total Siswa Dikoreksi</span>
            <strong className="kpi-value">{records.length} Siswa</strong>
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-icon kpi-green">
            <TrendingUp size={20} />
          </div>
          <div>
            <span className="kpi-label">Rata-rata Nilai Kelas</span>
            <strong className="kpi-value">{avgScore}</strong>
          </div>
        </div>
        <div className="card kpi-card">
          <div className="kpi-icon kpi-amber">
            <Trophy size={20} />
          </div>
          <div>
            <span className="kpi-label">Nilai Tertinggi / Terendah</span>
            <strong className="kpi-value">
              {maxScore} / {minScore}
            </strong>
          </div>
        </div>
      </div>

      {/* Student Records Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h2>Rekapitulasi Nilai Siswa</h2>
            <p className="muted-sm">
              {examMeta.title || 'UAS'} — {examMeta.subject || 'Semua Mata Pelajaran'}
            </p>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => exportResultsToCsv(records, examMeta)}
            >
              <Download size={16} />
              Unduh Rekap Excel (.CSV)
            </button>
            <button type="button" className="btn btn-ghost btn-danger-text" onClick={onClearAll}>
              <Trash2 size={16} />
              Hapus Semua
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Nama Siswa</th>
                <th>Kelas</th>
                <th>Benar</th>
                <th>Salah</th>
                <th>Kosong / Ganda</th>
                <th>Nilai (0–100)</th>
                <th>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {records.map((rec, idx) => (
                <tr key={rec.id}>
                  <td className="mono">{idx + 1}</td>
                  <td>
                    <strong>{rec.studentName}</strong>
                  </td>
                  <td>{rec.studentClass}</td>
                  <td>
                    <span className="badge badge-success">{rec.grading.benar} / 50</span>
                  </td>
                  <td>
                    <span className="badge badge-danger">{rec.grading.salah}</span>
                  </td>
                  <td>{rec.grading.kosong + rec.grading.ganda}</td>
                  <td>
                    <strong className="nilai-text">{rec.grading.nilai}</strong>
                  </td>
                  <td>
                    <div className="btn-row">
                      {rec.previewUrl && (
                        <button
                          type="button"
                          className="icon-btn"
                          title="Lihat Lembar Terkoreksi"
                          onClick={() => setPreviewRecord(rec)}
                        >
                          <Eye size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="icon-btn icon-btn-danger"
                        title="Hapus data siswa"
                        onClick={() => onDeleteRecord(rec.id)}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Item Analysis 1-50 */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Analisis Butir Soal (No 1 – 50)</h3>
            <p className="muted-sm">
              Persentase siswa yang menjawab benar untuk setiap nomor soal. Merah (&lt;50%) menandakan
              soal sulit / perlu evaluasi.
            </p>
          </div>
        </div>
        <div className="item-analysis-grid">
          {itemStats.map((st) => (
            <div
              key={st.no}
              className={`item-stat-cell ${
                st.pct >= 75 ? 'high' : st.pct >= 50 ? 'mid' : 'low'
              }`}
              title={`Soal ${st.no}: ${st.correctCount}/${records.length} siswa benar (${st.pct}%)`}
            >
              <span className="item-no">S{st.no}</span>
              <strong className="item-pct">{st.pct}%</strong>
            </div>
          ))}
        </div>
      </div>

      {/* Preview Modal */}
      {previewRecord && (
        <div className="modal-backdrop" onClick={() => setPreviewRecord(null)}>
          <div className="modal-card modal-md" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h3>{previewRecord.studentName}</h3>
                <p className="muted-sm">
                  Benar: {previewRecord.grading.benar}/50 • Nilai: {previewRecord.grading.nilai}
                </p>
              </div>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setPreviewRecord(null)}
              >
                <X size={20} />
              </button>
            </div>
            <div className="modal-body center-img-body">
              <img
                src={previewRecord.previewUrl}
                alt={previewRecord.studentName}
                className="warped-preview-img"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

