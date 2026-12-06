import React, { useEffect, useState } from 'react';
import { KeyRound, ScanLine, BarChart3, Printer, CheckCircle2 } from 'lucide-react';
import { TOTAL_QUESTIONS } from './omr/ljkSpec';
import AnswerKeySetup from './components/AnswerKeySetup';
import ScannerPanel from './components/ScannerPanel';
import ResultsDashboard from './components/ResultsDashboard';
import LjkTemplateModal from './components/LjkTemplateModal';

const STORAGE_KEY_ANSWERS = 'koreksiuas_answer_key_v1';
const STORAGE_KEY_META = 'koreksiuas_exam_meta_v1';
const STORAGE_KEY_RECORDS = 'koreksiuas_student_records_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState('key');
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [pendingSample, setPendingSample] = useState(null);

  const [answerKey, setAnswerKey] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_ANSWERS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length === TOTAL_QUESTIONS) return parsed;
      }
    } catch {
      // ignore
    }
    return Array(TOTAL_QUESTIONS).fill(null);
  });

  const [examMeta, setExamMeta] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_META);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return { title: 'Ujian Akhir Semester (UAS)', subject: '' };
  });

  const [records, setRecords] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_RECORDS);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_ANSWERS, JSON.stringify(answerKey));
    } catch {
      // ignore
    }
  }, [answerKey]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_META, JSON.stringify(examMeta));
    } catch {
      // ignore
    }
  }, [examMeta]);

  useEffect(() => {
    try {
      // Store without heavy base64 previewUrl if localStorage quota is tight
      const compact = records.map((r) => ({ ...r, previewUrl: undefined }));
      localStorage.setItem(STORAGE_KEY_RECORDS, JSON.stringify(compact));
    } catch {
      // ignore
    }
  }, [records]);

  const filledKeyCount = answerKey.filter(Boolean).length;

  const handleSaveRecord = (rec) => {
    setRecords((prev) => [rec, ...prev]);
  };

  const handleDeleteRecord = (id) => {
    setRecords((prev) => prev.filter((r) => r.id !== id));
  };

  const handleClearAllRecords = () => {
    if (window.confirm('Hapus seluruh riwayat nilai siswa yang sudah discan?')) {
      setRecords([]);
    }
  };

  const handleLoadSampleToScanner = (dataUrl, name) => {
    setPendingSample({ dataUrl, name });
    setActiveTab('scan');
  };

  return (
    <div className="app-shell">
      <header className="topbar no-print">
        <div className="topbar-inner">
          <div className="brand">
            <div className="brand-logo">OMR</div>
            <div>
              <h1>KoreksiUAS 50 Soal</h1>
              <p>Upload Kunci Guru • Scan LJK Siswa • Hitung Jawaban Benar Otomatis</p>
            </div>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setTemplateModalOpen(true)}
            >
              <Printer size={16} />
              Template LJK A4
            </button>
          </div>
        </div>

        <nav className="stepper-bar">
          <button
            type="button"
            className={`step-tab ${activeTab === 'key' ? 'active' : ''}`}
            onClick={() => setActiveTab('key')}
          >
            <span className="step-num">1</span>
            <KeyRound size={17} />
            <span>Upload Kunci Guru</span>
            <span className={`step-badge ${filledKeyCount === 50 ? 'done' : ''}`}>
              {filledKeyCount === 50 ? <CheckCircle2 size={13} /> : null}
              {filledKeyCount}/50
            </span>
          </button>

          <button
            type="button"
            className={`step-tab ${activeTab === 'scan' ? 'active' : ''}`}
            onClick={() => setActiveTab('scan')}
          >
            <span className="step-num">2</span>
            <ScanLine size={17} />
            <span>Scan Lembar Siswa</span>
          </button>

          <button
            type="button"
            className={`step-tab ${activeTab === 'results' ? 'active' : ''}`}
            onClick={() => setActiveTab('results')}
          >
            <span className="step-num">3</span>
            <BarChart3 size={17} />
            <span>Rekap Nilai</span>
            {records.length > 0 && <span className="step-badge">{records.length}</span>}
          </button>
        </nav>
      </header>

      <main className="main-container no-print">
        {activeTab === 'key' && (
          <AnswerKeySetup
            answerKey={answerKey}
            setAnswerKey={setAnswerKey}
            examMeta={examMeta}
            setExamMeta={setExamMeta}
            onProceedToScan={() => setActiveTab('scan')}
          />
        )}

        {activeTab === 'scan' && (
          <ScannerPanel
            answerKey={answerKey}
            onSaveRecord={handleSaveRecord}
            pendingSample={pendingSample}
            clearPendingSample={() => setPendingSample(null)}
            onOpenTemplateModal={() => setTemplateModalOpen(true)}
          />
        )}

        {activeTab === 'results' && (
          <ResultsDashboard
            records={records}
            onDeleteRecord={handleDeleteRecord}
            onClearAll={handleClearAllRecords}
            examMeta={examMeta}
          />
        )}
      </main>

      <LjkTemplateModal
        isOpen={templateModalOpen}
        onClose={() => setTemplateModalOpen(false)}
        examMeta={examMeta}
        answerKey={answerKey}
        onLoadSampleToScanner={handleLoadSampleToScanner}
      />
    </div>
  );
}

