import { useCallback, useEffect, useState } from 'react';
import {
  VALID_SIKADU_ADMIN_TABS,
  type SikaduAdminTab,
} from './components/sikadu/SikaduAdminPanel.tsx';
import { SikaduLoginPage } from './components/sikadu/SikaduLoginPage.tsx';
import { SikaduPortal } from './components/sikadu/SikaduPortal.tsx';
import type { SikaduUser } from './types.ts';
import { api } from './utils/api.ts';

function parseSikaduTab(pathname: string): SikaduAdminTab {
  const normalized = pathname.replace(/\.html$/i, '').replace(/\/+$/, '');
  if (normalized === '/sikadu' || !normalized.startsWith('/sikadu/')) {
    return 'akun';
  }
  const segment = normalized
    .slice('/sikadu'.length)
    .replace(/^\/+/, '')
    .split('/')[0] as SikaduAdminTab;
  return VALID_SIKADU_ADMIN_TABS.includes(segment) ? segment : 'akun';
}

function tabToSikaduPath(tab: SikaduAdminTab): string {
  return tab === 'akun' ? '/sikadu' : `/sikadu/${tab}`;
}

export default function SikaduApp() {
  const [sikaduToken, setSikaduToken] = useState<string>('');
  const [sikaduUser, setSikaduUser] = useState<SikaduUser | null>(null);
  const [adminTab, setAdminTab] = useState<SikaduAdminTab>(() =>
    parseSikaduTab(window.location.pathname),
  );
  const [schoolLogo, setSchoolLogo] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'SIKADU · SMP Negeri 1 Ngawen';

    const onPopState = () => {
      setAdminTab(parseSikaduTab(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  const handleSelectAdminTab = useCallback((tab: SikaduAdminTab) => {
    setAdminTab(tab);
    const targetPath = tabToSikaduPath(tab);
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const handleAuthenticated = useCallback(
    (token: string, user: SikaduUser) => {
      setSikaduToken(token);
      setSikaduUser(user);
      const targetPath = user.role === 'Admin' ? tabToSikaduPath(adminTab) : '/sikadu';
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, '', targetPath);
      }
    },
    [adminTab],
  );

  const handleLogout = useCallback(() => {
    setSikaduToken('');
    setSikaduUser(null);
    setAdminTab('akun');
    if (window.location.pathname !== '/sikadu') {
      window.history.replaceState(null, '', '/sikadu');
    }
  }, []);

  if (!sikaduToken || !sikaduUser) {
    return (
      <SikaduLoginPage
        schoolLogo={schoolLogo}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <SikaduPortal
      token={sikaduToken}
      user={sikaduUser}
      adminTab={adminTab}
      schoolLogo={schoolLogo}
      onLogoChange={setSchoolLogo}
      onSelectAdminTab={handleSelectAdminTab}
      onLogout={handleLogout}
    />
  );
}
