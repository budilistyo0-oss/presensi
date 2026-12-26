import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';

dotenv.config();
if (fs.existsSync(path.resolve(process.cwd(), '.env.local'))) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env.local'), override: true });
}
import {
  hashPin,
  requireAdminAuth,
  signSessionToken,
  signSikaduToken,
  verifyPinAgainstHash,
  verifyPlaintextPinConstantTime,
} from './src/server/auth.ts';
import {
  createStudent,
  deleteStudent,
  getAdminPinHash,
  getAttendanceMonitoring,
  getAttendanceTotals,
  getEffectiveFonnteToken,
  getPrincipalInfo,
  getSchedules,
  getSchoolLogo,
  importStudentsBatch,
  listStudents,
  recordAttendanceScan,
  saveAttendanceManualEdit,
  saveFonnteToken,
  savePrincipalInfo,
  saveSchoolLogo,
  setAdminPinHash,
  updateSchedules,
  updateStudent,
} from './src/server/repository.ts';
import { isValidLogoDataUrl, maskSecret } from './src/server/sanitize.ts';
import {
  getSikaduAdminOverview,
  resetOrCreateSikaduAdmin,
} from './src/server/sikaduRepository.ts';
import { sikaduRouter } from './src/server/sikaduRoutes.ts';
import type { ScheduleDay } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public Logo Endpoint
  app.get('/api/public/logo', async (_req, res) => {
    try {
      const logoData = await getSchoolLogo();
      res.json({ success: true, logoData });
    } catch (error) {
      console.error('Failed to fetch school logo:', error);
      res.status(500).json({ success: false, logoData: null, message: 'Gagal memuat logo.' });
    }
  });

  // Public Attendance Scan Endpoint
  app.post('/api/attendance/scan', async (req, res) => {
    try {
      const body = req.body as { studentId?: string; method?: string };
      const studentId = typeof body?.studentId === 'string' ? body.studentId : '';
      const method = typeof body?.method === 'string' && body.method.trim() ? body.method.trim() : 'Scanner';
      const result = await recordAttendanceScan(studentId, method);
      res.json(result);
    } catch (error) {
      console.error('Failed to record attendance:', error);
      res.status(500).json({ success: false, message: 'Gagal mencatat presensi ke database.' });
    }
  });

  // Admin Auth Status (cek apakah perlu setup PIN pertama kali)
  app.get('/api/admin/auth-status', async (_req, res) => {
    try {
      const envPin = process.env.ADMIN_PIN?.trim() || '';
      if (envPin) {
        res.json({ needsSetup: false, envManaged: true });
        return;
      }
      const savedHash = await getAdminPinHash();
      res.json({ needsSetup: !savedHash, envManaged: false });
    } catch (error) {
      console.error('Failed to check admin auth status:', error);
      res.status(500).json({ needsSetup: false, envManaged: false, message: 'Gagal memeriksa status admin.' });
    }
  });

  // One-time Admin PIN Setup (terkunci otomatis setelah diklaim atau jika ADMIN_PIN env aktif)
  app.post('/api/admin/setup-pin', async (req, res) => {
    try {
      const envPin = process.env.ADMIN_PIN?.trim() || '';
      if (envPin) {
        res.status(403).json({ success: false, message: 'PIN Admin dikelola oleh environment server.' });
        return;
      }

      const existingHash = await getAdminPinHash();
      if (existingHash) {
        res.status(409).json({ success: false, message: 'PIN Admin sudah pernah dibuat. Silakan login.' });
        return;
      }

      const body = req.body as { pin?: string };
      const pin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      if (pin.length < 4 || pin.length > 32) {
        res.status(400).json({ success: false, message: 'PIN Admin minimal 4 karakter.' });
        return;
      }

      await setAdminPinHash(hashPin(pin));
      const token = signSessionToken();
      res.json({ success: true, token, message: 'PIN Admin berhasil dibuat.' });
    } catch (error) {
      console.error('Failed to setup admin PIN:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan PIN Admin.' });
    }
  });

  // Admin Login
  app.post('/api/admin/login', async (req, res) => {
    try {
      const body = req.body as { pin?: string };
      const inputPin = typeof body?.pin === 'string' ? body.pin.trim() : '';
      if (!inputPin) {
        res.status(400).json({ success: false, message: 'Silakan masukkan PIN!' });
        return;
      }

      const envPin = process.env.ADMIN_PIN?.trim() || '';
      if (envPin) {
        if (!verifyPlaintextPinConstantTime(inputPin, envPin)) {
          res.status(401).json({ success: false, message: 'PIN Admin Salah!' });
          return;
        }
        const token = signSessionToken();
        res.json({ success: true, token });
        return;
      }

      const savedHash = await getAdminPinHash();
      if (!savedHash) {
        res.status(409).json({
          success: false,
          needsSetup: true,
          message: 'PIN Admin belum dibuat. Silakan buat PIN Admin terlebih dahulu.',
        });
        return;
      }

      if (!verifyPinAgainstHash(inputPin, savedHash)) {
        res.status(401).json({ success: false, message: 'PIN Admin Salah!' });
        return;
      }

      const token = signSessionToken();
      res.json({ success: true, token });
    } catch (error) {
      console.error('Admin login failed:', error);
      res.status(500).json({ success: false, message: 'Gagal memverifikasi PIN Admin.' });
    }
  });

  // Protected Admin Routes
  app.get('/api/admin/settings', requireAdminAuth, async (_req, res) => {
    try {
      const [schedule, fonnte, principal] = await Promise.all([
        getSchedules(),
        getEffectiveFonnteToken(),
        getPrincipalInfo(),
      ]);
      const envPinManaged = Boolean(process.env.ADMIN_PIN?.trim());
      res.json({
        success: true,
        schedule,
        hasSavedToken: fonnte.hasSavedToken,
        maskedToken: fonnte.token ? maskSecret(fonnte.token) : '',
        envFonnteManaged: fonnte.envManaged,
        envPinManaged,
        principalName: principal.name,
        principalNip: principal.nip,
      });
    } catch (error) {
      console.error('Failed to get admin settings:', error);
      res.status(500).json({ success: false, message: 'Gagal memuat pengaturan admin.' });
    }
  });

  app.put('/api/admin/settings', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as { schedule?: ScheduleDay[]; newPin?: string };
      if (Array.isArray(body?.schedule)) {
        await updateSchedules(body.schedule);
      }

      const newPin = typeof body?.newPin === 'string' ? body.newPin.trim() : '';
      if (newPin) {
        if (process.env.ADMIN_PIN?.trim()) {
          res.status(400).json({
            success: false,
            message: 'Jadwal tersimpan, namun PIN Admin dikelola via environment server.',
          });
          return;
        }
        if (newPin.length < 4 || newPin.length > 32) {
          res.status(400).json({ success: false, message: 'PIN baru minimal 4 karakter.' });
          return;
        }
        await setAdminPinHash(hashPin(newPin));
      }

      res.json({ success: true, message: 'Pengaturan jadwal jam berhasil disimpan!' });
    } catch (error) {
      console.error('Failed to update settings:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan pengaturan jadwal.' });
    }
  });

  app.put('/api/admin/fonnte', requireAdminAuth, async (req, res) => {
    try {
      if (process.env.FONNTE_TOKEN?.trim()) {
        res.status(400).json({
          success: false,
          message: 'Token Fonnte sedang dikelola oleh environment server.',
        });
        return;
      }
      const body = req.body as { token?: string };
      const cleanToken = typeof body?.token === 'string' ? body.token.trim() : '';
      await saveFonnteToken(cleanToken);
      res.json({
        success: true,
        hasSavedToken: Boolean(cleanToken),
        maskedToken: cleanToken ? maskSecret(cleanToken) : '',
        message: cleanToken
          ? 'Token Fonnte berhasil disimpan ke database!'
          : 'Token Fonnte berhasil dikosongkan!',
      });
    } catch (error) {
      console.error('Failed to save Fonnte token:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan token Fonnte.' });
    }
  });

  app.put('/api/admin/principal', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as { name?: string; nip?: string };
      const name = typeof body?.name === 'string' ? body.name : '';
      const nip = typeof body?.nip === 'string' ? body.nip : '';
      const saved = await savePrincipalInfo({ name, nip });
      res.json({
        success: true,
        principalName: saved.name,
        principalNip: saved.nip,
        message: saved.name
          ? 'Nama Kepala Sekolah berhasil disimpan!'
          : 'Data Kepala Sekolah berhasil dikosongkan!',
      });
    } catch (error) {
      console.error('Failed to save principal info:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan nama Kepala Sekolah.' });
    }
  });

  app.put('/api/admin/logo', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as { logoDataUrl?: string | null };
      const logoDataUrl = typeof body?.logoDataUrl === 'string' ? body.logoDataUrl.trim() : '';

      if (logoDataUrl && !isValidLogoDataUrl(logoDataUrl)) {
        res.status(400).json({
          success: false,
          message: 'Format atau ukuran logo tidak valid. Gunakan PNG/JPG/WEBP di bawah 350 KB.',
        });
        return;
      }

      await saveSchoolLogo(logoDataUrl || null);
      res.json({
        success: true,
        logoData: logoDataUrl || null,
        message: logoDataUrl
          ? 'Logo baru berhasil disimpan secara permanen!'
          : "Logo dikembalikan ke default 'LOGO' secara permanen!",
      });
    } catch (error) {
      console.error('Failed to save school logo:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan logo sekolah.' });
    }
  });

  // Master Admin Overview & Safe Password/PIN Reset (tidak pernah mengembalikan hash/plaintext password)
  app.get('/api/admin/master-overview', requireAdminAuth, async (_req, res) => {
    try {
      const envPinManaged = Boolean(process.env.ADMIN_PIN?.trim());
      const savedPinHash = await getAdminPinHash();
      const sikadu = await getSikaduAdminOverview();
      res.json({
        success: true,
        presensi: {
          hasPin: envPinManaged || Boolean(savedPinHash),
          envManaged: envPinManaged,
        },
        sikadu,
      });
    } catch (error) {
      console.error('Failed to load master admin overview:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal memuat status akun Admin Utama.',
      });
    }
  });

  app.put('/api/admin/master/presensi-pin', requireAdminAuth, async (req, res) => {
    try {
      if (process.env.ADMIN_PIN?.trim()) {
        res.status(400).json({
          success: false,
          message: 'PIN Admin Presensi dikelola melalui environment server (ADMIN_PIN).',
        });
        return;
      }
      const body = req.body as { newPin?: string };
      const newPin = typeof body?.newPin === 'string' ? body.newPin.trim() : '';
      if (newPin.length < 4 || newPin.length > 32) {
        res.status(400).json({
          success: false,
          message: 'PIN Admin Presensi baru minimal 4 karakter.',
        });
        return;
      }
      await setAdminPinHash(hashPin(newPin));
      res.json({
        success: true,
        message: 'PIN Admin Presensi berhasil diperbarui!',
      });
    } catch (error) {
      console.error('Failed to reset Presensi admin PIN:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal memperbarui PIN Admin Presensi.',
      });
    }
  });

  app.put('/api/admin/master/sikadu-admin', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as {
        username?: string;
        nama?: string;
        newPassword?: string;
      };
      const result = await resetOrCreateSikaduAdmin({
        username: typeof body?.username === 'string' ? body.username : '',
        nama: typeof body?.nama === 'string' ? body.nama : '',
        newPassword: typeof body?.newPassword === 'string' ? body.newPassword : '',
      });
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to reset SIKADU admin password:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal memperbarui password Admin SIKADU.',
      });
    }
  });

  app.post('/api/admin/master/sikadu-session', requireAdminAuth, async (_req, res) => {
    try {
      const overview = await getSikaduAdminOverview();
      if (overview.envManaged && overview.envUsername) {
        const token = signSikaduToken({
          role: 'Admin',
          username: overview.envUsername,
          nama: 'Administrator SIKADU',
        });
        res.json({ success: true, token });
        return;
      }

      const activeAdmin = overview.admins.find((a) => a.hasPassword) ?? overview.admins[0];
      if (!activeAdmin) {
        res.status(400).json({
          success: false,
          message: 'Belum ada akun Admin SIKADU. Silakan buat akun Admin SIKADU di tab Ringkasan & Akun terlebih dahulu.',
        });
        return;
      }

      const token = signSikaduToken({
        role: 'Admin',
        username: activeAdmin.username,
        nama: activeAdmin.nama || 'Administrator SIKADU',
      });
      res.json({ success: true, token });
    } catch (error) {
      console.error('Failed to mint SIKADU bridge session:', error);
      res.status(500).json({
        success: false,
        message: 'Gagal membuka sesi terpadu Admin SIKADU.',
      });
    }
  });

  app.get('/api/admin/students', requireAdminAuth, async (_req, res) => {
    try {
      const students = await listStudents();
      res.json({ success: true, students });
    } catch (error) {
      console.error('Failed to list students:', error);
      res.status(500).json({ success: false, students: [], message: 'Gagal memuat data siswa.' });
    }
  });

  app.post('/api/admin/students', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as {
        nisn?: string;
        name?: string;
        className?: string;
        phone?: string;
        barcode?: string;
      };
      const result = await createStudent({
        nisn: body?.nisn ?? '',
        name: body?.name ?? '',
        className: body?.className ?? '',
        phone: body?.phone ?? '',
        barcode: body?.barcode ?? '',
      });
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to create student:', error);
      res.status(500).json({ success: false, message: 'Gagal menambahkan data siswa.' });
    }
  });

  app.put('/api/admin/students/:id', requireAdminAuth, async (req, res) => {
    try {
      const studentId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(studentId) || studentId <= 0) {
        res.status(400).json({ success: false, message: 'ID siswa tidak valid!' });
        return;
      }
      const body = req.body as {
        nisn?: string;
        name?: string;
        className?: string;
        phone?: string;
        barcode?: string;
      };
      const result = await updateStudent(studentId, {
        nisn: body?.nisn ?? '',
        name: body?.name ?? '',
        className: body?.className ?? '',
        phone: body?.phone ?? '',
        barcode: body?.barcode ?? '',
      });
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to update student:', error);
      res.status(500).json({ success: false, message: 'Gagal memperbarui data siswa.' });
    }
  });

  app.delete('/api/admin/students/:id', requireAdminAuth, async (req, res) => {
    try {
      const studentId = Number.parseInt(req.params.id, 10);
      if (!Number.isFinite(studentId) || studentId <= 0) {
        res.status(400).json({ success: false, message: 'ID siswa tidak valid!' });
        return;
      }
      const result = await deleteStudent(studentId);
      if (!result.success) {
        res.status(404).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to delete student:', error);
      res.status(500).json({ success: false, message: 'Gagal menghapus data siswa.' });
    }
  });

  app.post('/api/admin/students/import', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as { students?: Array<Record<string, string>> };
      const result = await importStudentsBatch(body?.students ?? []);
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to import students:', error);
      res.status(500).json({
        success: false,
        addedCount: 0,
        duplicateCount: 0,
        invalidCount: 0,
        message: 'Gagal mengimpor data siswa ke database.',
      });
    }
  });

  app.get('/api/admin/monitoring', requireAdminAuth, async (req, res) => {
    try {
      const dateParam = typeof req.query.date === 'string' ? req.query.date : undefined;
      const result = await getAttendanceMonitoring(dateParam);
      res.json(result);
    } catch (error) {
      console.error('Failed to load monitoring:', error);
      res.status(500).json({ success: false, message: 'Gagal memuat rekap kehadiran.' });
    }
  });

  app.get('/api/admin/monitoring/totals', requireAdminAuth, async (req, res) => {
    try {
      const startDate = typeof req.query.startDate === 'string' ? req.query.startDate : undefined;
      const endDate = typeof req.query.endDate === 'string' ? req.query.endDate : undefined;
      const result = await getAttendanceTotals({ startDate, endDate });
      res.json(result);
    } catch (error) {
      console.error('Failed to load attendance totals:', error);
      res
        .status(500)
        .json({ success: false, message: 'Gagal memuat rekap total keseluruhan.' });
    }
  });

  app.post('/api/admin/monitoring/edit', requireAdminAuth, async (req, res) => {
    try {
      const body = req.body as {
        date?: string;
        nisn?: string;
        statusMode?: string;
        keterangan?: string;
      };
      const result = await saveAttendanceManualEdit({
        date: body?.date,
        nisn: body?.nisn ?? '',
        statusMode: body?.statusMode ?? 'SAKIT',
        keterangan: body?.keterangan ?? '',
      });
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (error) {
      console.error('Failed to edit attendance:', error);
      res.status(500).json({ success: false, message: 'Gagal menyimpan perubahan kehadiran.' });
    }
  });

  // SIKADU API Routes (terpisah dari endpoint Admin Presensi, namun terhubung ke DB yang sama)
  app.use('/api/sikadu', sikaduRouter);

  const isSikaduPageRoute = (pathname: string): boolean =>
    pathname === '/sikadu' ||
    pathname === '/sikadu.html' ||
    pathname.startsWith('/sikadu/');

  const isAdminUtamaPageRoute = (pathname: string): boolean =>
    pathname === '/admin-utama' ||
    pathname === '/admin-utama.html' ||
    pathname.startsWith('/admin-utama/');

  const resolveHtmlEntry = (pathname: string): string => {
    if (isAdminUtamaPageRoute(pathname)) return 'admin-utama.html';
    if (isSikaduPageRoute(pathname)) return 'sikadu.html';
    return 'index.html';
  };

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);

    app.get('*', async (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      try {
        const htmlFile = resolveHtmlEntry(req.path);
        const templatePath = path.resolve(process.cwd(), htmlFile);
        const rawTemplate = fs.readFileSync(templatePath, 'utf8');
        const html = await vite.transformIndexHtml(req.originalUrl, rawTemplate);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).end(html);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distDir, resolveHtmlEntry(req.path)));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server berjalan di http://localhost:${PORT} (0.0.0.0:${PORT})`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});
