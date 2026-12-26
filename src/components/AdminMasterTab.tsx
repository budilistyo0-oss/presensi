import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { MasterAdminOverview } from '../types.ts';
import { api, UnauthorizedError } from '../utils/api.ts';

interface AdminMasterTabProps {
  token: string;
  onUnauthorized: () => void;
  onSikaduAdminUpdated?: () => void;
  showStandaloneLink?: boolean;
}

export function AdminMasterTab({
  token,
  onUnauthorized,
  onSikaduAdminUpdated,
  showStandaloneLink = false,
}: AdminMasterTabProps) {
  const [overview, setOverview] = useState<MasterAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Reset PIN Admin Presensi
  const [newPresensiPin, setNewPresensiPin] = useState('');
  const [showPresensiPin, setShowPresensiPin] = useState(false);
  const [savingPresensi, setSavingPresensi] = useState(false);
  const [presensiStatus, setPresensiStatus] = useState<{ text: string; isError: boolean } | null>(null);

  // Reset / Buat Admin SIKADU
  const [sikaduUsername, setSikaduUsername] = useState('');
  const [sikaduNama, setSikaduNama] = useState('');
  const [newSikaduPassword, setNewSikaduPassword] = useState('');
  const [showSikaduPassword, setShowSikaduPassword] = useState(false);
  const [savingSikadu, setSavingSikadu] = useState(false);
  const [sikaduStatus, setSikaduStatus] = useState<{ text: string; isError: boolean } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await api.getMasterAdminOverview(token);
      if (res.success) {
        setOverview({ presensi: res.presensi, sikadu: res.sikadu });
        if (res.sikadu.admins.length > 0) {
          setSikaduUsername((prev) => prev || res.sikadu.admins[0].username);
          setSikaduNama((prev) => prev || res.sikadu.admins[0].nama);
        }
      } else {
        setErrorMsg(res.message || 'Gagal memuat informasi Admin Utama.');
      }
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setErrorMsg('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  }, [token, onUnauthorized]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleResetPresensiPin = async (e: FormEvent) => {
    e.preventDefault();
    setPresensiStatus(null);
    const clean = newPresensiPin.trim();
    if (clean.length < 4) {
      setPresensiStatus({ text: 'PIN Admin Presensi baru minimal 4 karakter.', isError: true });
      return;
    }
    setSavingPresensi(true);
    try {
      const res = await api.resetPresensiAdminPin(token, clean);
      if (res.success) {
        setNewPresensiPin('');
        setPresensiStatus({ text: res.message, isError: false });
        await loadOverview();
      } else {
        setPresensiStatus({ text: res.message || 'Gagal memperbarui PIN.', isError: true });
      }
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setPresensiStatus({ text: 'Gagal menghubungi server.', isError: true });
    } finally {
      setSavingPresensi(false);
    }
  };

  const handleResetSikaduAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setSikaduStatus(null);
    const cleanUser = sikaduUsername.trim();
    const cleanPass = newSikaduPassword.trim();
    if (cleanUser.length < 3) {
      setSikaduStatus({ text: 'Username Admin SIKADU minimal 3 karakter.', isError: true });
      return;
    }
    if (cleanPass.length < 6) {
      setSikaduStatus({ text: 'Password Admin SIKADU baru minimal 6 karakter.', isError: true });
      return;
    }
    setSavingSikadu(true);
    try {
      const res = await api.resetSikaduAdminPassword(token, {
        username: cleanUser,
        nama: sikaduNama.trim() || undefined,
        newPassword: cleanPass,
      });
      if (res.success) {
        setNewSikaduPassword('');
        setSikaduStatus({ text: res.message, isError: false });
        await loadOverview();
        onSikaduAdminUpdated?.();
      } else {
        setSikaduStatus({ text: res.message || 'Gagal memperbarui password Admin SIKADU.', isError: true });
      }
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        onUnauthorized();
        return;
      }
      setSikaduStatus({ text: 'Gagal menghubungi server.', isError: true });
    } finally {
      setSavingSikadu(false);
    }
  };

  return (
    <div className="space-y-5 no-print">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-4">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-400 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-base font-bold text-slate-100">Admin Utama</h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Pantau status akun dan reset kredensial Admin Presensi maupun Admin SIKADU dari satu tempat.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {showStandaloneLink && (
              <a
                href="/admin-utama"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <span>Buka Dasbor Admin Utama</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={() => void loadOverview()}
              disabled={loading}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            Demi keamanan, <strong>PIN dan password lama yang sudah tersimpan tidak bisa ditampilkan kembali</strong> karena dienkripsi satu arah di server. Anda dapat melihat status keaktifannya di bawah ini, menampilkan password baru yang sedang diketik dengan ikon mata, dan meresetnya kapan saja.
          </p>
        </div>

        {errorMsg && (
          <div className="bg-rose-950/60 border border-rose-800 text-rose-200 text-xs px-4 py-2.5 rounded-xl">
            {errorMsg}
          </div>
        )}

        {loading && !overview ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
            <span>Memuat status Admin Utama...</span>
          </div>
        ) : overview ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Card: Admin Presensi */}
            <section className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-400" />
                  <h4 className="text-sm font-bold text-slate-100">Admin Presensi</h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    overview.presensi.hasPin
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {overview.presensi.hasPin ? 'PIN Aktif' : 'Belum Diatur'}
                </span>
              </div>

              <div className="text-xs text-slate-400 space-y-1 bg-slate-900 border border-slate-800 rounded-lg p-3">
                <div className="flex justify-between gap-2">
                  <span>Sumber Pengelolaan:</span>
                  <span className="font-semibold text-slate-200">
                    {overview.presensi.envManaged ? 'Variabel Server (ADMIN_PIN)' : 'Database / Lokal'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>PIN Tersimpan:</span>
                  <span className="font-mono text-slate-400">•••••••• (terenkripsi)</span>
                </div>
              </div>

              <form onSubmit={handleResetPresensiPin} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    PIN Admin Presensi Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showPresensiPin ? 'text' : 'password'}
                      disabled={overview.presensi.envManaged}
                      value={newPresensiPin}
                      onChange={(e) => setNewPresensiPin(e.target.value)}
                      placeholder={
                        overview.presensi.envManaged
                          ? 'Dikelola via environment server'
                          : 'Minimal 4 karakter'
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={overview.presensi.envManaged}
                      onClick={() => setShowPresensiPin((p) => !p)}
                      aria-label={showPresensiPin ? 'Sembunyikan PIN baru' : 'Lihat PIN baru'}
                      title={showPresensiPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer disabled:opacity-40"
                    >
                      {showPresensiPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {presensiStatus && (
                  <div
                    className={`text-xs flex items-center gap-1.5 ${
                      presensiStatus.isError ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {!presensiStatus.isError && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{presensiStatus.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingPresensi || overview.presensi.envManaged}
                  className="w-full py-2.5 px-4 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {savingPresensi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>Reset / Simpan PIN Presensi</span>
                </button>
              </form>
            </section>

            {/* Card: Admin SIKADU */}
            <section className="bg-slate-950 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-blue-400" />
                  <h4 className="text-sm font-bold text-slate-100">Admin SIKADU</h4>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    overview.sikadu.envManaged || overview.sikadu.admins.length > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {overview.sikadu.envManaged
                    ? 'Environment Server'
                    : `${overview.sikadu.admins.length} Akun`}
                </span>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-lg divide-y divide-slate-800 text-xs">
                {overview.sikadu.envManaged ? (
                  <div className="p-3 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono font-bold text-slate-100">
                        {overview.sikadu.envUsername}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Dikelola via SIKADU_ADMIN_USERNAME / PASSWORD
                      </div>
                    </div>
                    <span className="font-mono text-slate-400">••••••••</span>
                  </div>
                ) : overview.sikadu.admins.length === 0 ? (
                  <div className="p-3 text-slate-400">
                    Belum ada akun Admin SIKADU. Gunakan formulir di bawah untuk membuatnya.
                  </div>
                ) : (
                  overview.sikadu.admins.map((adm) => (
                    <div key={adm.username} className="p-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono font-bold text-slate-100 truncate">
                          {adm.username}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">{adm.nama}</div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-mono text-slate-500">
                          {adm.hasPassword ? '••••••••' : 'Kosong'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSikaduUsername(adm.username);
                            setSikaduNama(adm.nama);
                            setSikaduStatus(null);
                          }}
                          className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-blue-300 border border-slate-700 cursor-pointer"
                        >
                          Pilih
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleResetSikaduAdmin} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Username Admin SIKADU
                    </label>
                    <input
                      type="text"
                      disabled={overview.sikadu.envManaged}
                      value={sikaduUsername}
                      onChange={(e) => setSikaduUsername(e.target.value)}
                      placeholder="Contoh: admin"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Nama Lengkap (opsional)
                    </label>
                    <input
                      type="text"
                      disabled={overview.sikadu.envManaged}
                      value={sikaduNama}
                      onChange={(e) => setSikaduNama(e.target.value)}
                      placeholder="Administrator SIKADU"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    Password Admin SIKADU Baru
                  </label>
                  <div className="relative">
                    <input
                      type={showSikaduPassword ? 'text' : 'password'}
                      disabled={overview.sikadu.envManaged}
                      value={newSikaduPassword}
                      onChange={(e) => setNewSikaduPassword(e.target.value)}
                      placeholder={
                        overview.sikadu.envManaged
                          ? 'Dikelola via environment server'
                          : 'Minimal 6 karakter'
                      }
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl pl-3.5 pr-10 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60"
                    />
                    <button
                      type="button"
                      disabled={overview.sikadu.envManaged}
                      onClick={() => setShowSikaduPassword((p) => !p)}
                      aria-label={showSikaduPassword ? 'Sembunyikan password baru' : 'Lihat password baru'}
                      title={showSikaduPassword ? 'Sembunyikan password' : 'Lihat password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-200 cursor-pointer disabled:opacity-40"
                    >
                      {showSikaduPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {sikaduStatus && (
                  <div
                    className={`text-xs flex items-center gap-1.5 ${
                      sikaduStatus.isError ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {!sikaduStatus.isError && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                    <span>{sikaduStatus.text}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingSikadu || overview.sikadu.envManaged}
                  className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {savingSikadu ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5" />}
                  <span>Buat / Reset Password Admin SIKADU</span>
                </button>
              </form>
            </section>
          </div>
        ) : null}
      </div>
    </div>
  );
}
