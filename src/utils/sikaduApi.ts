import type {
  SikaduAccountItem,
  SikaduAttendanceItem,
  SikaduAuthStatus,
  SikaduBatchStudentReport,
  SikaduClassRecapRow,
  SikaduClassStudentAttendanceState,
  SikaduGlobalRecapRow,
  SikaduNoteItem,
  SikaduRole,
  SikaduStudentOption,
  SikaduStudentPortalData,
  SikaduSyncSummary,
  SikaduUser,
  SikaduWaliAssignment,
} from '../types.ts';

export class SikaduUnauthorizedError extends Error {
  constructor(message = 'Sesi SIKADU berakhir.') {
    super(message);
    this.name = 'SikaduUnauthorizedError';
  }
}

async function sikaduRequest<T>(
  url: string,
  options: RequestInit = {},
  token?: string,
): Promise<T> {
  const headers = new Headers(options.headers);
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (typeof options.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };

  if (res.status === 401 && token) {
    throw new SikaduUnauthorizedError(data.message || 'Sesi SIKADU kedaluwarsa.');
  }

  return data;
}

export const sikaduApi = {
  getAuthStatus: () => sikaduRequest<SikaduAuthStatus>('/api/sikadu/auth-status'),

  setupAdmin: (payload: { username: string; nama: string; password: string }) =>
    sikaduRequest<{
      success: boolean;
      token?: string;
      user?: SikaduUser;
      message?: string;
    }>('/api/sikadu/setup-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  login: (username: string, password: string) =>
    sikaduRequest<{
      success: boolean;
      token?: string;
      user?: SikaduUser;
      message?: string;
    }>('/api/sikadu/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  getClasses: (token: string) =>
    sikaduRequest<{ success: boolean; classes: string[]; message?: string }>(
      '/api/sikadu/classes',
      {},
      token,
    ),

  getStudents: (token: string, kelas?: string) => {
    const qs = kelas ? `?kelas=${encodeURIComponent(kelas)}` : '';
    return sikaduRequest<{
      success: boolean;
      students: SikaduStudentOption[];
      message?: string;
    }>(`/api/sikadu/students${qs}`, {}, token);
  },

  // Siswa
  getSiswaData: (token: string) =>
    sikaduRequest<{ success: boolean; message?: string } & SikaduStudentPortalData>(
      '/api/sikadu/siswa/data',
      {},
      token,
    ),

  // Guru
  saveGuruNote: (
    token: string,
    payload: { tanggal: string; kelas: string; nisn: string; catatan: string },
  ) =>
    sikaduRequest<{ success: boolean; message: string }>(
      '/api/sikadu/guru/notes',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  saveGuruNotesBatch: (
    token: string,
    payload: {
      tanggal: string;
      entries: Array<{ nisn: string; kelas: string; catatan: string }>;
    },
  ) =>
    sikaduRequest<{ success: boolean; count: number; message: string }>(
      '/api/sikadu/guru/notes/batch',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  // Wali
  getWaliAttendanceState: (token: string, isoDate: string) =>
    sikaduRequest<{
      success: boolean;
      isoDate: string;
      date: string;
      students: SikaduClassStudentAttendanceState[];
      message?: string;
    }>(`/api/sikadu/wali/attendance-state?date=${encodeURIComponent(isoDate)}`, {}, token),

  saveWaliAttendance: (
    token: string,
    payload: {
      tanggal: string;
      entries: Array<{ nisn: string; status: string; keterangan: string }>;
    },
  ) =>
    sikaduRequest<{
      success: boolean;
      savedCount: number;
      preservedScanCount: number;
      message: string;
    }>(
      '/api/sikadu/wali/attendance',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  getWaliReport: (token: string) =>
    sikaduRequest<{
      success: boolean;
      kelas: string;
      rekap: SikaduClassRecapRow[];
      message?: string;
    }>('/api/sikadu/wali/report', {}, token),

  // Kepsek & Admin Reports
  getGlobalReport: (token: string) =>
    sikaduRequest<{
      success: boolean;
      globalData: SikaduGlobalRecapRow[];
      message?: string;
    }>('/api/sikadu/reports/global', {}, token),

  getClassReport: (token: string, kelas: string) =>
    sikaduRequest<{
      success: boolean;
      kelas: string;
      rekap: SikaduClassRecapRow[];
      message?: string;
    }>(`/api/sikadu/reports/class?kelas=${encodeURIComponent(kelas)}`, {}, token),

  getAdminBatchStudentReports: (token: string, kelas: string) =>
    sikaduRequest<{
      success: boolean;
      kelas: string;
      reports: SikaduBatchStudentReport[];
      message?: string;
    }>(`/api/sikadu/admin/reports/students?kelas=${encodeURIComponent(kelas)}`, {}, token),

  // Admin
  getSyncSummary: (token: string) =>
    sikaduRequest<{ success: boolean; summary: SikaduSyncSummary; message?: string }>(
      '/api/sikadu/admin/sync-summary',
      {},
      token,
    ),

  getAccounts: (token: string, role: SikaduRole) =>
    sikaduRequest<{
      success: boolean;
      accounts: SikaduAccountItem[];
      message?: string;
    }>(`/api/sikadu/admin/accounts?role=${encodeURIComponent(role)}`, {}, token),

  createAccount: (
    token: string,
    payload: {
      role: SikaduRole;
      username: string;
      password: string;
      nama: string;
      kelas?: string;
      mapel?: string;
      phone?: string;
    },
  ) =>
    sikaduRequest<{ success: boolean; message: string }>(
      '/api/sikadu/admin/accounts',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  updateAccount: (
    token: string,
    payload: {
      role: SikaduRole;
      usernameLama: string;
      usernameBaru?: string;
      password?: string;
      nama: string;
      kelas?: string;
      mapel?: string;
      phone?: string;
    },
  ) =>
    sikaduRequest<{ success: boolean; message: string }>(
      '/api/sikadu/admin/accounts',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  deleteAccount: (token: string, role: SikaduRole, username: string) =>
    sikaduRequest<{ success: boolean; message: string }>(
      `/api/sikadu/admin/accounts?role=${encodeURIComponent(role)}&username=${encodeURIComponent(username)}`,
      {
        method: 'DELETE',
      },
      token,
    ),

  importAccounts: (
    token: string,
    role: SikaduRole,
    rows: Array<{
      username: string;
      password: string;
      nama: string;
      extra?: string;
      phone?: string;
    }>,
  ) =>
    sikaduRequest<{
      success: boolean;
      addedCount: number;
      updatedCount: number;
      skippedCount: number;
      message: string;
    }>(
      '/api/sikadu/admin/accounts/import',
      {
        method: 'POST',
        body: JSON.stringify({ role, rows }),
      },
      token,
    ),

  getAdminNotes: (token: string) =>
    sikaduRequest<{ success: boolean; notes: SikaduNoteItem[]; message?: string }>(
      '/api/sikadu/admin/notes',
      {},
      token,
    ),

  updateAdminNote: (token: string, id: number, catatan: string) =>
    sikaduRequest<{ success: boolean; message: string }>(
      `/api/sikadu/admin/notes/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ catatan }),
      },
      token,
    ),

  deleteAdminNote: (token: string, id: number) =>
    sikaduRequest<{ success: boolean; message: string }>(
      `/api/sikadu/admin/notes/${id}`,
      {
        method: 'DELETE',
      },
      token,
    ),

  getAdminAttendance: (token: string) =>
    sikaduRequest<{
      success: boolean;
      records: SikaduAttendanceItem[];
      message?: string;
    }>('/api/sikadu/admin/attendance', {}, token),

  updateAdminAttendance: (
    token: string,
    id: number,
    payload: { status: string; keterangan: string },
  ) =>
    sikaduRequest<{ success: boolean; message: string }>(
      `/api/sikadu/admin/attendance/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  deleteAdminAttendance: (token: string, id: number) =>
    sikaduRequest<{ success: boolean; message: string }>(
      `/api/sikadu/admin/attendance/${id}`,
      {
        method: 'DELETE',
      },
      token,
    ),

  getWaliList: (token: string) =>
    sikaduRequest<{
      success: boolean;
      waliList: SikaduWaliAssignment[];
      message?: string;
    }>('/api/sikadu/admin/wali', {}, token),

  saveWali: (
    token: string,
    payload: { nip: string; nama?: string; kelas: string; password?: string },
  ) =>
    sikaduRequest<{ success: boolean; message: string }>(
      '/api/sikadu/admin/wali',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  saveSchoolLogo: (token: string, logoDataUrl: string | null) =>
    sikaduRequest<{ success: boolean; logoData?: string | null; message: string }>(
      '/api/sikadu/admin/logo',
      {
        method: 'PUT',
        body: JSON.stringify({ logoDataUrl }),
      },
      token,
    ),
};
