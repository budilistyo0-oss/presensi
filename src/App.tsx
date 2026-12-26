import { useCallback, useEffect, useState } from 'react';
import { Lock, X } from 'lucide-react';
import {
  AdminDashboardPage,
  VALID_ADMIN_TABS,
  type AdminSubTab,
} from './components/AdminDashboardPage.tsx';
import { AdminLoginPage } from './components/AdminLoginPage.tsx';
import { ScannerPanel } from './components/ScannerPanel.tsx';
import type { SoundConfig } from './types.ts';
import { api, UnauthorizedError } from './utils/api.ts';
import { loadSoundConfig, saveSoundConfig } from './utils/audio.ts';

type MainView = 'scan' | 'admin';

interface AppRoute {
  view: MainView;
  adminTab: AdminSubTab;
}

const STORAGE_TOKEN_KEY = 'presensi_admin_token';
const STORAGE_TAB_KEY = 'presensi_admin_tab';

function readStorage(key: string): string {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
}

function writeStorage(key: string, value: string): void {
  try {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // ignore storage errors
  }
}

function readSavedAdminTab(): AdminSubTab {
  const saved = readStorage(STORAGE_TAB_KEY) as AdminSubTab;
  return VALID_ADMIN_TABS.includes(saved) ? saved : 'rekap';
}

function parseRouteFromPath(pathname: string): AppRoute {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  if (normalized === '/admin' || normalized.startsWith('/admin/')) {
    const segment = normalized.slice('/admin'.length).replace(/^\/+/, '').split('/')[0] as AdminSubTab;
    const adminTab = VALID_ADMIN_TABS.includes(segment) ? segment : readSavedAdminTab();
    return { view: 'admin', adminTab };
  }
  return { view: 'scan', adminTab: readSavedAdminTab() };
}

function routeToPath(route: AppRoute): string {
  return route.view === 'admin' ? `/admin/${route.adminTab}` : '/';
}

interface NavigatorWithKeyboardLock extends Navigator {
  keyboard?: {
    lock?: (keyCodes?: string[]) => Promise<void>;
    unlock?: () => void;
  };
}

function lockEscapeSafely(): void {
  try {
    const nav = navigator as NavigatorWithKeyboardLock;
    if (nav.keyboard?.lock) {
      void nav.keyboard.lock(['Escape']).catch(() => {});
    }
  } catch {
    // ignore unsupported browsers
  }
}

function unlockEscapeSafely(): void {
  try {
    const nav = navigator as NavigatorWithKeyboardLock;
    nav.keyboard?.unlock?.();
  } catch {
    // ignore unsupported browsers
  }
}

function enterFullscreenSafely(): void {
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      void document.documentElement
        .requestFullscreen()
        .then(() => {
          lockEscapeSafely();
        })
        .catch(() => {});
    } else if (document.fullscreenElement) {
      lockEscapeSafely();
    }
  } catch {
    // ignore fullscreen errors (e.g. iframe policy)
  }
}

function exitFullscreenSafely(): void {
  unlockEscapeSafely();
  try {
    if (document.fullscreenElement && document.exitFullscreen) {
      void document.exitFullscreen().catch(() => {});
    }
  } catch {
    // ignore fullscreen errors
  }
}

export default function App() {
  const [adminToken, setAdminToken] = useState<string>(() => readStorage(STORAGE_TOKEN_KEY));
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromPath(window.location.pathname));
  const [appClosed, setAppClosed] = useState(false);

  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);
  const [soundConfig, setSoundConfig] = useState<SoundConfig>(() => loadSoundConfig());

  const navigateTo = useCallback((next: AppRoute, replace = false) => {
    setRoute(next);
    if (next.view === 'admin') {
      writeStorage(STORAGE_TAB_KEY, next.adminTab);
    }
    const targetPath = routeToPath(next);
    if (window.location.pathname !== targetPath) {
      if (replace) {
        window.history.replaceState(null, '', targetPath);
      } else {
        window.history.pushState(null, '', targetPath);
      }
    }
  }, []);

  // Sinkronkan URL /admin ke /admin/<tab> serta tangani tombol Back/Forward browser
  useEffect(() => {
    if (window.location.pathname.replace(/\/+$/, '') === '/admin') {
      window.history.replaceState(null, '', `/admin/${route.adminTab}`);
    }

    const onPopState = () => {
      setRoute(parseRouteFromPath(window.location.pathname));
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [route.adminTab]);

  // Judul tab browser menyesuaikan halaman aktif
  useEffect(() => {
    document.title =
      route.view === 'admin'
        ? 'Dasbor Admin · SMP Negeri 1 Ngawen'
        : 'Presensi Siswa Online · SMP Negeri 1 Ngawen';
  }, [route.view]);

  useEffect(() => {
    api
      .getPublicLogo()
      .then((res) => {
        if (res.success) {
          setSchoolLogo(res.logoData ?? null);
        }
      })
      .catch(() => {
        // ignore logo fetch failure
      });
  }, []);

  useEffect(() => {
    writeStorage(STORAGE_TOKEN_KEY, adminToken);
  }, [adminToken]);

  // Pertahankan layar penuh saat tombol Esc ditekan (browser Chromium HTTPS)
  useEffect(() => {
    const onFullscreenChange = () => {
      if (document.fullscreenElement) {
        lockEscapeSafely();
      } else {
        unlockEscapeSafely();
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && document.fullscreenElement && !appClosed) {
        e.preventDefault();
      }
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [appClosed]);

  const handleUnauthorized = useCallback(() => {
    setAdminToken('');
    writeStorage(STORAGE_TOKEN_KEY, '');
  }, []);

  // Validasi token tersimpan saat aplikasi dimuat ulang
  useEffect(() => {
    const savedToken = readStorage(STORAGE_TOKEN_KEY);
    if (!savedToken) return;
    let cancelled = false;
    api.getAdminSettings(savedToken).catch((error) => {
      if (cancelled) return;
      if (error instanceof UnauthorizedError) {
        handleUnauthorized();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [handleUnauthorized]);

  const handleGoToScan = () => {
    navigateTo({ view: 'scan', adminTab: route.adminTab });
    enterFullscreenSafely();
  };

  const handleGoToAdmin = () => {
    navigateTo({ view: 'admin', adminTab: route.adminTab });
    enterFullscreenSafely();
  };

  const handleSelectAdminTab = (tab: AdminSubTab) => {
    navigateTo({ view: 'admin', adminTab: tab });
  };

  const handleAuthenticated = (token: string) => {
    setAdminToken(token);
    navigateTo({ view: 'admin', adminTab: route.adminTab }, true);
    enterFullscreenSafely();
  };

  const handleLogoutAdmin = () => {
    setAdminToken('');
    writeStorage(STORAGE_TOKEN_KEY, '');
    navigateTo({ view: 'admin', adminTab: 'rekap' }, true);
  };

  const handleCloseApp = () => {
    exitFullscreenSafely();
    setAppClosed(true);
    try {
      window.close();
    } catch {
      // ignore close restrictions on normal tabs
    }
  };

  const handleReopenApp = () => {
    setAppClosed(false);
    enterFullscreenSafely();
  };

  const handleUpdateSoundConfig = (next: SoundConfig) => {
    setSoundConfig(next);
    saveSoundConfig(next);
  };

  if (appClosed) {
    return (
      <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 text-center">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 max-w-md w-full space-y-4">
          <div className="w-12 h-12 mx-auto rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center">
            <X className="w-6 h-6 text-rose-400" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-100">Aplikasi Ditutup</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Mode layar penuh dan kamera telah dimatikan. Anda dapat menutup tab browser ini.
            </p>
          </div>
          <button
            type="button"
            onClick={handleReopenApp}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 text-white transition-colors cursor-pointer"
          >
            Buka Kembali Aplikasi
          </button>
        </div>
      </div>
    );
  }

  // Halaman Terpisah: Dasbor Admin (/admin)
  if (route.view === 'admin') {
    if (!adminToken) {
      return (
        <AdminLoginPage
          schoolLogo={schoolLogo}
          onAuthenticated={handleAuthenticated}
          onGoToScan={handleGoToScan}
          onCloseApp={handleCloseApp}
        />
      );
    }

    return (
      <AdminDashboardPage
        token={adminToken}
        activeTab={route.adminTab}
        schoolLogo={schoolLogo}
        soundConfig={soundConfig}
        onSelectTab={handleSelectAdminTab}
        onLogoChange={setSchoolLogo}
        onUpdateSoundConfig={handleUpdateSoundConfig}
        onGoToScan={handleGoToScan}
        onLogout={handleLogoutAdmin}
        onUnauthorized={handleUnauthorized}
        onCloseApp={handleCloseApp}
      />
    );
  }

  // Halaman Utama Terpisah: Dasbor Absen / Scanner (/)
  return (
    <div className="min-h-dvh print:min-h-0 w-full bg-slate-950 text-slate-100 flex flex-col overflow-x-hidden print:overflow-visible">
      <header className="bg-slate-900/95 backdrop-blur-md border-b border-slate-800 sticky top-0 z-40 pt-[env(safe-area-inset-top)] no-print">
        <div className="w-full max-w-none px-3 sm:px-4 md:px-6 py-2.5 md:py-3.5 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
            <div
              className={`w-8 h-8 rounded-lg flex items-center justify-center overflow-hidden shrink-0 ${
                schoolLogo ? 'bg-transparent' : 'bg-slate-800'
              }`}
            >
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
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-100 truncate">
              SMP Negeri 1 Ngawen
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                handleGoToAdmin();
              }}
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Dasbor Admin</span>
              <span className="sm:hidden">Admin</span>
            </a>
            <button
              type="button"
              onClick={handleCloseApp}
              title="Keluar layar penuh dan tutup aplikasi"
              className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl text-xs font-semibold bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border border-rose-800/70 flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Tutup</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-none px-0 sm:px-3 md:px-6 pt-3 sm:pt-4 md:pt-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col justify-start">
        <div className="space-y-3 sm:space-y-5 w-full flex-1 flex flex-col">
          <div className="w-full px-3 sm:px-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-100">
              Presensi Siswa Online
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              Pemindaian QR &amp; Barcode · Notifikasi WhatsApp Orang Tua · Penyimpanan Terpusat
            </p>
          </div>

          <ScannerPanel active={!appClosed} modalOpen={false} soundConfig={soundConfig} />
        </div>
      </main>
    </div>
  );
}
