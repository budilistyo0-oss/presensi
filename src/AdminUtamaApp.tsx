import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  CalendarCheck,
  ClipboardList,
  Clock,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  GraduationCap,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Menu,
  NotebookPen,
  Printer,
  QrCode,
  School,
  ShieldCheck,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { AdminAttendanceTab } from './components/AdminAttendanceTab.tsx';
import { AdminCardsTab } from './components/AdminCardsTab.tsx';
import { AdminLogoTab, AdminSoundTab } from './components/AdminLogoAndSoundTabs.tsx';
import { AdminMasterTab } from './components/AdminMasterTab.tsx';
import { AdminSettingsTab } from './components/AdminSettingsTab.tsx';
import { AdminStudentsTab } from './components/AdminStudentsTab.tsx';
import {
  SikaduAdminPanel,
  type SikaduAdminTab,
} from './components/sikadu/SikaduAdminPanel.tsx';
import { SikaduKepsekPanel } from './components/sikadu/SikaduKepsekPanel.tsx';
import type { SoundConfig } from './types.ts';
import { api, UnauthorizedError } from './utils/api.ts';
import { loadSoundConfig, saveSoundConfig } from './utils/audio.ts';

type MasterSection =
  | 'ringkasan'
  | 'presensi-rekap'
  | 'presensi-siswa'
  | 'presensi-setting'
  | 'presensi-logo'
  | 'presensi-suara'
  | 'presensi-kartu'
  | 'sikadu-akun'
  | 'sikadu-catatan'
  | 'sikadu-kehadiran'
  | 'sikadu-walikelas'
  | 'sikadu-cetak'
  | 'sikadu-rekap'
  | 'sikadu-logo';

const VALID_SECTIONS: MasterSection[] = [
  'ringkasan',
  'presensi-rekap',
  'presensi-siswa',
  'presensi-setting',
  'presensi-logo',
  'presensi-suara',
  'presensi-kartu',
  'sikadu-akun',
  'sikadu-catatan',
  'sikadu-kehadiran',
  'sikadu-walikelas',
  'sikadu-cetak',
  'sikadu-rekap',
  'sikadu-logo',
];

function parseSectionFromPath(pathname: string): MasterSection {
  const normalized = pathname.replace(/\.html$/i, '').replace(/\/+$/, '');
  if (!normalized.startsWith('/admin-utama/')) return 'ringkasan';
  const segment = normalized
    .slice('/admin-utama/'.length)
    .split('/')[0] as MasterSection;
  return VALID_SECTIONS.includes(segment) ? segment : 'ringkasan';
}

function sectionToPath(section: MasterSection): string {
  return section === 'ringkasan' ? '/admin-utama' : `/admin-utama/${section}`;
}

const SECTION_GROUPS: Array<{
  title: string;
  items: Array<{ key: MasterSection; label: string; icon: typeof ShieldCheck }>;
}> = [
  {
    title: 'Utama',
    items: [{ key: 'ringkasan', label: 'Ringkasan & Akun', icon: ShieldCheck }],
  },
  {
    title: 'Presensi',
    items: [
      { key: 'presensi-rekap', label: 'Rekap Absen', icon: ClipboardList },
      { key: 'presensi-siswa', label: 'Data Siswa', icon: Users },
      { key: 'presensi-setting', label: 'Atur Jam & WA', icon: Clock },
      { key: 'presensi-logo', label: 'Kelola Logo', icon: ImageIcon },
      { key: 'presensi-suara', label: 'Atur Suara', icon: Volume2 },
      { key: 'presensi-kartu', label: 'Cetak Kartu', icon: CreditCard },
    ],
  },
  {
    title: 'SIKADU',
    items: [
      { key: 'sikadu-akun', label: 'Pengolahan Akun', icon: Users },
      { key: 'sikadu-catatan', label: 'Catatan Guru', icon: NotebookPen },
      { key: 'sikadu-kehadiran', label: 'Daftar Hadir', icon: CalendarCheck },
      { key: 'sikadu-walikelas', label: 'Wali Kelas', icon: School },
      { key: 'sikadu-rekap', label: 'Rekap Global', icon: BarChart3 },
      { key: 'sikadu-cetak', label: 'Cetak Laporan', icon: Printer },
      { key: 'sikadu-logo', label: 'Logo SIKADU', icon: ImageIcon },
    ],
  },
];

const SIKADU_TAB_MAP: Partial<Record<MasterSection, SikaduAdminTab>> = {
  'sikadu-akun': 'akun',
  'sikadu-catatan': 'catatan',
  'sikadu-kehadiran': 'kehadiran',
  'sikadu-walikelas': 'walikelas',
  'sikadu-cetak': 'cetak',
  'sikadu-logo': 'logo',
};

const SIKADU_SECTION_FROM_TAB: Record<SikaduAdminTab, MasterSection> = {
  akun: 'sikadu-akun',
  catatan: 'sikadu-catatan',
  kehadiran: 'sikadu-kehadiran',
  walikelas: 'sikadu-walikelas',
  cetak: 'sikadu-cetak',
  logo: 'sikadu-logo',
};

export default function AdminUtamaApp() {
  // Kedua token hanya disimpan di memori React untuk keamanan sesi
  const [adminToken, setAdminToken] = useState<string>('');
  const [sikaduToken, setSikaduToken] = useState<string>('');
  const [sikaduSessionError, setSikaduSessionError] = useState<string>('');
  const [loadingSikaduSession, setLoadingSikaduSession] = useState(false);

  const [section, setSection] = useState<MasterSection>(() =>
    parseSectionFromPath(window.location.pathname),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);
  const [soundConfig, setSoundConfig] = useState<SoundConfig>(() => loadSoundConfig());

  // State halaman login / setup PIN Admin Utama
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [showConfirmPin, setShowConfirmPin] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    document.title = 'Admin Utama · SMP Negeri 1 Ngawen';

    const onPopState = () => {
      setSection(parseSectionFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    api
      .getPublicLogo()
      .then((res) => {
        if (res.success) setSchoolLogo(res.logoData ?? null);
      })
      .catch(() => {
        // ignore logo fetch failure
      });

    api
      .getAuthStatus()
      .then((res) => {
        setNeedsSetup(Boolean(res.needsSetup));
      })
      .catch(() => {
        setLoginError('Gagal memeriksa status autentikasi server.');
      })
      .finally(() => {
        setCheckingStatus(false);
      });
  }, []);

  const fetchSikaduBridgeSession = useCallback(async (presensiToken: string) => {
    setLoadingSikaduSession(true);
    setSikaduSessionError('');
    try {
      const res = await api.getMasterSikaduSession(presensiToken);
      if (res.success && res.token) {
        setSikaduToken(res.token);
      } else {
        setSikaduToken('');
        setSikaduSessionError(
          res.message || 'Belum ada akun Admin SIKADU aktif.',
        );
      }
    } catch (err) {
      if (err instanceof UnauthorizedError) {
        setAdminToken('');
        setSikaduToken('');
        return;
      }
      setSikaduSessionError('Gagal membuka sesi SIKADU terpadu.');
    } finally {
      setLoadingSikaduSession(false);
    }
  }, []);

  const handleSelectSection = useCallback((next: MasterSection) => {
    setSection(next);
    setMobileMenuOpen(false);
    const targetPath = sectionToPath(next);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const handleLogout = useCallback(() => {
    setAdminToken('');
    setSikaduToken('');
    setSikaduSessionError('');
    setPin('');
    setConfirmPin('');
    setSection('ringkasan');
    if (window.location.pathname !== '/admin-utama') {
      window.history.replaceState(null, '', '/admin-utama');
    }
  }, []);

  const handleUpdateSoundConfig = useCallback((next: SoundConfig) => {
    setSoundConfig(next);
    saveSoundConfig(next);
  }, []);

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    const cleanPin = pin.trim();
    if (!cleanPin) {
      setLoginError('Silakan masukkan PIN Admin.');
      return;
    }
    if (needsSetup) {
      if (cleanPin.length < 4) {
        setLoginError('PIN Admin minimal 4 karakter.');
        return;
      }
      if (cleanPin !== confirmPin.trim()) {
        setLoginError('Konfirmasi PIN tidak cocok.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = needsSetup
        ? await api.setupAdminPin(cleanPin)
        : await api.loginAdmin(cleanPin);
      if (res.success && res.token) {
        setAdminToken(res.token);
        setNeedsSetup(false);
        await fetchSikaduBridgeSession(res.token);
        return;
      }
      if ('needsSetup' in res && res.needsSetup) {
        setNeedsSetup(true);
      }
      setLoginError(res.message || 'PIN Admin tidak valid.');
    } catch {
      setLoginError('Gagal terhubung ke server.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!adminToken) {
    return (
      <div className="min-h-dvh w-full bg-slate-950 text-slate-100 flex flex-col">
        <header className="bg-slate-900/95 border-b border-slate-800 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg flex items-center justify-center overflow-hidden shrink-0">
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-xs font-extrabold text-amber-400">SPN1</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm sm:text-base font-bold text-slate-100 truncate">
                Dasbor Admin Utama
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                SMP Negeri 1 Ngawen · Presensi &amp; SIKADU Terpadu
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-8 w-full max-w-md shadow-2xl space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center">
                {needsSetup ? (
                  <KeyRound className="w-6 h-6 text-amber-400" />
                ) : (
                  <ShieldCheck className="w-6 h-6 text-amber-400" />
                )}
              </div>
              <h1 className="text-lg font-bold text-slate-100">
                {needsSetup ? 'Buat PIN Admin Utama' : 'Login Admin Utama'}
              </h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                {needsSetup
                  ? 'Tetapkan PIN awal untuk mengamankan seluruh pengelolaan Presensi dan SIKADU.'
                  : 'Masukkan PIN Admin untuk mengelola seluruh fitur Presensi Siswa dan SIKADU dalam satu dasbor terpadu.'}
              </p>
            </div>

            {checkingStatus ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                <span>Memeriksa status sistem...</span>
              </div>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-medium text-slate-300 block mb-1.5">
                    {needsSetup ? 'PIN Admin Baru (min. 4 karakter)' : 'PIN Admin'}
                  </label>
                  <div className="relative">
                    <input
                      type={showPin ? 'text' : 'password'}
                      autoFocus
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="Masukkan PIN"
                      className="bg-slate-950 border border-slate-700 rounded-xl px-10 py-2.5 text-center text-base tracking-widest w-full text-white focus:outline-none focus:border-amber-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPin((p) => !p)}
                      aria-label={showPin ? 'Sembunyikan PIN' : 'Lihat PIN'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                    >
                      {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {needsSetup && (
                  <div>
                    <label className="text-xs font-medium text-slate-300 block mb-1.5">
                      Ulangi PIN Admin Baru
                    </label>
                    <div className="relative">
                      <input
                        type={showConfirmPin ? 'text' : 'password'}
                        value={confirmPin}
                        onChange={(e) => setConfirmPin(e.target.value)}
                        placeholder="Ulangi PIN"
                        className="bg-slate-950 border border-slate-700 rounded-xl px-10 py-2.5 text-center text-base tracking-widest w-full text-white focus:outline-none focus:border-amber-500"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPin((p) => !p)}
                        aria-label={showConfirmPin ? 'Sembunyikan konfirmasi PIN' : 'Lihat konfirmasi PIN'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
                      >
                        {showConfirmPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {loginError && (
                  <p className="text-xs font-medium text-rose-400 text-center">{loginError}</p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-60 text-white flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{needsSetup ? 'Simpan PIN & Masuk' : 'Masuk Admin Utama'}</span>
                </button>
              </form>
            )}
          </div>
        </main>
      </div>
    );
  }

  const isSikaduSection = section.startsWith('sikadu-');
  const activeSikaduTab = SIKADU_TAB_MAP[section] ?? 'akun';

  return (
    <div className="min-h-dvh print:min-h-0 w-full bg-slate-950 text-slate-100 flex flex-col overflow-x-hidden print:overflow-visible">
      <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40 pt-[env(safe-area-inset-top)] no-print">
        <div className="w-full px-3 sm:px-5 py-2.5 md:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle Menu Admin Utama"
              className="lg:hidden p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div className="w-8 h-8 flex items-center justify-center overflow-hidden shrink-0">
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="Logo Sekolah"
                  referrerPolicy="no-referrer"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <span className="text-[10px] font-extrabold text-amber-400">SPN1</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-bold tracking-tight text-slate-100 truncate">
                  Admin Utama
                </span>
                <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-amber-400 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Terpadu
                </span>
              </div>
              <span className="hidden sm:block text-[11px] text-slate-400 truncate">
                SMP Negeri 1 Ngawen · Presensi &amp; SIKADU
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 items-center gap-1.5 whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-amber-400" />
              <span>Scanner</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>
            <a
              href="/admin"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 items-center gap-1.5 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span>Admin Presensi</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>
            <a
              href="/sikadu"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex px-3 py-1.5 rounded-xl text-xs font-semibold bg-blue-600/20 hover:bg-blue-600/35 text-blue-200 border border-blue-500/40 items-center gap-1.5 whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5 text-blue-300" />
              <span>SIKADU</span>
              <ExternalLink className="w-3 h-3 opacity-75" />
            </a>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 sm:px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-800/70 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 w-full flex flex-col lg:flex-row print:block relative">
        <aside
          className={`${
            mobileMenuOpen ? 'block' : 'hidden'
          } lg:block lg:w-64 lg:shrink-0 bg-slate-900/70 border-b lg:border-b-0 lg:border-r border-slate-800 p-3 lg:p-4 no-print`}
        >
          <nav aria-label="Menu Admin Utama" className="space-y-5">
            {SECTION_GROUPS.map((group) => (
              <div key={group.title} className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  {group.title}
                </div>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = section === item.key;
                  const isSikadu = group.title === 'SIKADU';
                  return (
                    <a
                      key={item.key}
                      href={sectionToPath(item.key)}
                      onClick={(e) => {
                        e.preventDefault();
                        handleSelectSection(item.key);
                      }}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors whitespace-nowrap ${
                        active
                          ? isSikadu
                            ? 'bg-blue-600 text-white'
                            : 'bg-amber-600 text-white'
                          : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </a>
                  );
                })}
              </div>
            ))}
          </nav>
        </aside>

        <main className="flex-1 min-w-0 p-3 sm:p-5 md:p-6 pb-[max(1rem,env(safe-area-inset-bottom))] print:p-0 space-y-4">
          {section === 'ringkasan' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 no-print">
                <a
                  href="/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center shrink-0">
                      <QrCode className="w-5 h-5 text-amber-400" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-100">Scanner Presensi</div>
                      <div className="text-[11px] text-slate-400">Buka halaman scan (/)</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
                </a>

                <a
                  href="/admin"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
                      <Lock className="w-5 h-5 text-emerald-400" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-100">Dasbor Presensi</div>
                      <div className="text-[11px] text-slate-400">Buka terpisah (/admin)</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
                </a>

                <a
                  href="/sikadu"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="bg-slate-900 hover:bg-slate-800/80 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
                      <GraduationCap className="w-5 h-5 text-blue-400" />
                    </div>
                    <div>
                      <div className="text-sm font-bold text-slate-100">Portal SIKADU</div>
                      <div className="text-[11px] text-slate-400">Buka terpisah (/sikadu)</div>
                    </div>
                  </div>
                  <ExternalLink className="w-4 h-4 text-slate-500 shrink-0" />
                </a>
              </div>

              <AdminMasterTab
                token={adminToken}
                onUnauthorized={handleLogout}
                onSikaduAdminUpdated={() => void fetchSikaduBridgeSession(adminToken)}
              />
            </>
          )}

          {section === 'presensi-rekap' && (
            <AdminAttendanceTab
              token={adminToken}
              logoUrl={schoolLogo}
              onUnauthorized={handleLogout}
            />
          )}
          {section === 'presensi-siswa' && (
            <AdminStudentsTab token={adminToken} onUnauthorized={handleLogout} />
          )}
          {section === 'presensi-setting' && (
            <AdminSettingsTab token={adminToken} onUnauthorized={handleLogout} />
          )}
          {section === 'presensi-logo' && (
            <AdminLogoTab
              token={adminToken}
              logoUrl={schoolLogo}
              onLogoChange={setSchoolLogo}
              onUnauthorized={handleLogout}
            />
          )}
          {section === 'presensi-suara' && (
            <AdminSoundTab
              soundConfig={soundConfig}
              onUpdateSoundConfig={handleUpdateSoundConfig}
            />
          )}
          {section === 'presensi-kartu' && (
            <AdminCardsTab
              token={adminToken}
              logoUrl={schoolLogo}
              onUnauthorized={handleLogout}
            />
          )}

          {isSikaduSection && (
            <div className="bg-slate-100 text-slate-900 rounded-2xl p-3 sm:p-5 print:bg-white print:p-0">
              {loadingSikaduSession ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-600">
                  <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                  <span>Menghubungkan sesi SIKADU...</span>
                </div>
              ) : !sikaduToken ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3 max-w-lg mx-auto">
                  <GraduationCap className="w-8 h-8 text-blue-600 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-900">
                    Sesi Admin SIKADU Belum Aktif
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {sikaduSessionError ||
                      'Silakan buat akun Admin SIKADU terlebih dahulu melalui tab Ringkasan & Akun, lalu klik Coba Hubungkan Kembali.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSelectSection('ringkasan')}
                      className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold cursor-pointer"
                    >
                      Buka Ringkasan &amp; Akun
                    </button>
                    <button
                      type="button"
                      onClick={() => void fetchSikaduBridgeSession(adminToken)}
                      className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                    >
                      Coba Hubungkan Kembali
                    </button>
                  </div>
                </div>
              ) : section === 'sikadu-rekap' ? (
                <SikaduKepsekPanel
                  token={sikaduToken}
                  onUnauthorized={() => void fetchSikaduBridgeSession(adminToken)}
                />
              ) : (
                <SikaduAdminPanel
                  token={sikaduToken}
                  activeTab={activeSikaduTab}
                  schoolLogo={schoolLogo}
                  onLogoChange={setSchoolLogo}
                  onSelectTab={(tab) => handleSelectSection(SIKADU_SECTION_FROM_TAB[tab])}
                  onUnauthorized={() => void fetchSikaduBridgeSession(adminToken)}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
