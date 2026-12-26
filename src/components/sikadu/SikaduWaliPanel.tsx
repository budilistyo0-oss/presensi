import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Loader2,
  Printer,
  RefreshCw,
} from 'lucide-react';
import type {
  SikaduAttendanceCode,
  SikaduClassRecapRow,
  SikaduClassStudentAttendanceState,
  SikaduUser,
} from '../../types.ts';
import { sikaduApi, SikaduUnauthorizedError } from '../../utils/sikaduApi.ts';
import { getTodayIsoJakarta, SikaduLogo } from './SikaduShared.tsx';

interface SikaduWaliPanelProps {
  token: string;
  user: SikaduUser;
  schoolLogo: string | null;
  onUnauthorized: () => void;
}

export function SikaduWaliPanel({
  token,
  user,
  schoolLogo,
  onUnauthorized,
}: SikaduWaliPanelProps) {
  const [tanggal, setTanggal] = useState(() => getTodayIsoJakarta());
  const [rows, setRows] = useState<SikaduClassStudentAttendanceState[]>([]);
  const [statusMap, setStatusMap] = useState<Record<string, SikaduAttendanceCode>>({});
  const [ketMap, setKetMap] = useState<Record<string, string>>({});
  const [loadingInput, setLoadingInput] = useState(true);
  const [saving, setSaving] = useState(false);

  const [rekap, setRekap] = useState<SikaduClassRecapRow[]>([]);
  const [loadingRekap, setLoadingRekap] = useState(true);
  const [feedback, setFeedback] = useState<{ text: string; isError: boolean } | null>(null);

  const loadAttendanceState = useCallback(async () => {
    setLoadingInput(true);
    try {
      const res = await sikaduApi.getWaliAttendanceState(token, tanggal);
      if (res.success) {
        const list = res.students || [];
        setRows(list);
        const nextStatus: Record<string, SikaduAttendanceCode> = {};
        const nextKet: Record<string, string> = {};
        for (const s of list) {
          nextStatus[s.nisn] = s.status;
          nextKet[s.nisn] = s.keterangan || '';
        }
        setStatusMap(nextStatus);
        setKetMap(nextKet);
      } else {
        setFeedback({ text: res.message || 'Gagal memuat status presensi kelas.', isError: true });
      }
    } catch (err) {
      if (err instanceof SikaduUnauthorizedError) onUnauthorized();
    } finally {
      setLoadingInput(false);
    }
  }, [token, tanggal, onUnauthorized]);

  const loadReport = useCallback(async () => {
    setLoadingRekap(true);
    try {
      const res = await sikaduApi.getWaliReport(token);
      if (res.success) {
        setRekap(res.rekap || []);
      }
    } catch (err) {
      if (err instanceof SikaduUnauthorizedError) onUnauthorized();
    } finally {
      setLoadingRekap(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadAttendanceState();
  }, [loadAttendanceState]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const handleSetAllHadir = () => {
    const next: Record<string, SikaduAttendanceCode> = {};
    for (const s of rows) next[s.nisn] = 'H';
    setStatusMap(next);
  };

  const handleSave = async () => {
    setFeedback(null);
    if (!tanggal || rows.length === 0) {
      setFeedback({ text: 'Tidak ada data siswa untuk disimpan.', isError: true });
      return;
    }

    setSaving(true);
    try {
      const entries = rows.map((s) => ({
        nisn: s.nisn,
        status: statusMap[s.nisn] || 'H',
        keterangan: (ketMap[s.nisn] || '').trim(),
      }));
      const res = await sikaduApi.saveWaliAttendance(token, { tanggal, entries });
      if (res.success) {
        setFeedback({ text: res.message, isError: false });
        await Promise.all([loadAttendanceState(), loadReport()]);
      } else {
        setFeedback({ text: res.message || 'Gagal menyimpan presensi.', isError: true });
      }
    } catch (err) {
      if (err instanceof SikaduUnauthorizedError) {
        onUnauthorized();
        return;
      }
      setFeedback({ text: 'Gagal menghubungi server.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Input & Sinkronisasi Kehadiran */}
      <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-blue-700 flex items-center gap-2">
              <ClipboardCheck className="w-5 h-5" />
              <span>Input &amp; Sinkronisasi Kehadiran Kelas {user.kelas || '-'}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Status otomatis terisi dari hasil scan QR Presensi. Jam scan QR tetap terjaga saat disinkronkan.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleSetAllHadir}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Set Semua Hadir (H)
            </button>
            <button
              type="button"
              onClick={() => void loadAttendanceState()}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
              title="Refresh data dari Presensi"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Tanggal Presensi
            </label>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-blue-600"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`px-4 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2 ${
              feedback.isError
                ? 'bg-rose-50 border border-rose-200 text-rose-700'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-700'
            }`}
          >
            {!feedback.isError && <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-3 w-12 text-center">No</th>
                <th className="py-2.5 px-3">Nama Siswa &amp; Info Presensi</th>
                <th className="py-2.5 px-3 text-center">Status Kehadiran</th>
                <th className="py-2.5 px-3">Keterangan Tambahan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingInput ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin inline mr-2 text-blue-600" />
                    Memuat data siswa dan presensi...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    Tidak ada siswa terdaftar di kelas {user.kelas || '-'}.
                  </td>
                </tr>
              ) : (
                rows.map((s, idx) => (
                  <tr key={s.nisn} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 text-center text-slate-500">{idx + 1}</td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{s.nama}</div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px]">
                        <span className="font-mono text-slate-400">NISN: {s.nisn}</span>
                        {s.hasRecord ? (
                          <span
                            className={`px-1.5 py-0.5 rounded font-medium ${
                              s.statusPresensi === 'TERLAMBAT MASUK'
                                ? 'bg-amber-100 text-amber-800'
                                : s.status === 'H'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {s.jamMasuk !== '-' ? `Scan ${s.jamMasuk}` : s.statusPresensi}
                          </span>
                        ) : (
                          <span className="text-slate-400">Belum ada record</span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-center gap-3">
                        {(['H', 'I', 'S', 'A'] as SikaduAttendanceCode[]).map((code) => {
                          const colorMap: Record<SikaduAttendanceCode, string> = {
                            H: 'text-emerald-700',
                            I: 'text-blue-700',
                            S: 'text-amber-700',
                            A: 'text-rose-700',
                          };
                          return (
                            <label
                              key={code}
                              className={`inline-flex items-center gap-1 font-bold cursor-pointer ${colorMap[code]}`}
                            >
                              <input
                                type="radio"
                                name={`st_${s.nisn}`}
                                value={code}
                                checked={(statusMap[s.nisn] || 'H') === code}
                                onChange={() =>
                                  setStatusMap((prev) => ({ ...prev, [s.nisn]: code }))
                                }
                                className="accent-blue-600 cursor-pointer"
                              />
                              <span>{code}</span>
                            </label>
                          );
                        })}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        type="text"
                        value={ketMap[s.nisn] || ''}
                        onChange={(e) =>
                          setKetMap((prev) => ({ ...prev, [s.nisn]: e.target.value }))
                        }
                        placeholder="Keterangan"
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs focus:outline-none focus:border-blue-600"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || rows.length === 0}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
        >
          {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          <span>Simpan &amp; Sinkronkan Presensi Kelas</span>
        </button>
      </section>

      {/* Area Cetak Rekap Wali */}
      <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <SikaduLogo schoolLogo={schoolLogo} size="md" />
            <div>
              <h4 className="text-base font-extrabold text-slate-900">SMP NEGERI 1 NGAWEN</h4>
              <p className="text-xs text-slate-500">
                Rekapitulasi Presensi &amp; Catatan Siswa Kelas {user.kelas || '-'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="no-print px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Cetak Laporan</span>
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-800 text-white">
              <tr>
                <th className="py-2.5 px-3">NISN</th>
                <th className="py-2.5 px-3">Nama Siswa</th>
                <th className="py-2.5 px-2 text-center w-12">H</th>
                <th className="py-2.5 px-2 text-center w-12">I</th>
                <th className="py-2.5 px-2 text-center w-12">S</th>
                <th className="py-2.5 px-2 text-center w-12">A</th>
                <th className="py-2.5 px-3 w-1/3">Catatan Guru Mapel</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loadingRekap ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Memuat rekap kelas...
                  </td>
                </tr>
              ) : rekap.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-500">
                    Belum ada rekap data siswa.
                  </td>
                </tr>
              ) : (
                rekap.map((r) => (
                  <tr key={r.nisn}>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{r.nisn}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{r.nama}</td>
                    <td className="py-2.5 px-2 text-center font-bold text-emerald-700">{r.h}</td>
                    <td className="py-2.5 px-2 text-center font-bold text-blue-700">{r.i}</td>
                    <td className="py-2.5 px-2 text-center font-bold text-amber-700">{r.s}</td>
                    <td className="py-2.5 px-2 text-center font-bold text-rose-700">{r.a}</td>
                    <td className="py-2.5 px-3 text-slate-600">{r.catatanGuru}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
