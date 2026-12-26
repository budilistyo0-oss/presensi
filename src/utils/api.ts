import type {
  AdminAuthStatus,
  AdminSettingsResponse,
  AttendanceMonitoringResponse,
  AttendanceTotalsResponse,
  ImportStudentsResult,
  MasterAdminOverview,
  ScanAttendanceResponse,
  ScheduleDay,
  Student,
} from '../types.ts';

export class UnauthorizedError extends Error {
  constructor(message = 'Sesi admin berakhir.') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

async function requestJson<T>(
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
    throw new UnauthorizedError(data.message || 'Sesi admin kedaluwarsa.');
  }

  return data;
}

export const api = {
  getPublicLogo: () =>
    requestJson<{ success: boolean; logoData: string | null }>('/api/public/logo'),

  scanAttendance: (studentId: string, method: string) =>
    requestJson<ScanAttendanceResponse>('/api/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({ studentId, method }),
    }),

  getAuthStatus: () => requestJson<AdminAuthStatus>('/api/admin/auth-status'),

  setupAdminPin: (pin: string) =>
    requestJson<{ success: boolean; token?: string; message?: string }>('/api/admin/setup-pin', {
      method: 'POST',
      body: JSON.stringify({ pin }),
    }),

  loginAdmin: (pin: string) =>
    requestJson<{ success: boolean; token?: string; needsSetup?: boolean; message?: string }>(
      '/api/admin/login',
      {
        method: 'POST',
        body: JSON.stringify({ pin }),
      },
    ),

  getAdminSettings: (token: string) =>
    requestJson<AdminSettingsResponse>('/api/admin/settings', {}, token),

  updateAdminSettings: (token: string, schedule: ScheduleDay[], newPin: string) =>
    requestJson<{ success: boolean; message: string }>(
      '/api/admin/settings',
      {
        method: 'PUT',
        body: JSON.stringify({ schedule, newPin }),
      },
      token,
    ),

  saveFonnteToken: (token: string, fonnteToken: string) =>
    requestJson<{
      success: boolean;
      hasSavedToken?: boolean;
      maskedToken?: string;
      message: string;
    }>(
      '/api/admin/fonnte',
      {
        method: 'PUT',
        body: JSON.stringify({ token: fonnteToken }),
      },
      token,
    ),

  savePrincipalInfo: (token: string, payload: { name: string; nip: string }) =>
    requestJson<{
      success: boolean;
      principalName?: string;
      principalNip?: string;
      message: string;
    }>(
      '/api/admin/principal',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  saveSchoolLogo: (token: string, logoDataUrl: string | null) =>
    requestJson<{ success: boolean; logoData?: string | null; message: string }>(
      '/api/admin/logo',
      {
        method: 'PUT',
        body: JSON.stringify({ logoDataUrl }),
      },
      token,
    ),

  getStudents: (token: string) =>
    requestJson<{ success: boolean; students: Student[]; message?: string }>(
      '/api/admin/students',
      {},
      token,
    ),

  createStudent: (
    token: string,
    payload: { nisn: string; name: string; className: string; phone: string; barcode: string },
  ) =>
    requestJson<{ success: boolean; message: string; student?: Student }>(
      '/api/admin/students',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  updateStudent: (
    token: string,
    id: number,
    payload: { nisn: string; name: string; className: string; phone: string; barcode: string },
  ) =>
    requestJson<{ success: boolean; message: string }>(
      `/api/admin/students/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  deleteStudent: (token: string, id: number) =>
    requestJson<{ success: boolean; message: string }>(
      `/api/admin/students/${id}`,
      {
        method: 'DELETE',
      },
      token,
    ),

  importStudentsBatch: (
    token: string,
    students: Array<{ nisn: string; name: string; className: string; phone: string; barcode: string }>,
  ) =>
    requestJson<ImportStudentsResult>(
      '/api/admin/students/import',
      {
        method: 'POST',
        body: JSON.stringify({ students }),
      },
      token,
    ),

  getAttendanceMonitoring: (token: string, isoDate: string) =>
    requestJson<AttendanceMonitoringResponse>(
      `/api/admin/monitoring?date=${encodeURIComponent(isoDate)}`,
      {},
      token,
    ),

  getAttendanceTotals: (token: string, startDate?: string, endDate?: string) => {
    const params = new URLSearchParams();
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);
    const qs = params.toString();
    return requestJson<AttendanceTotalsResponse>(
      `/api/admin/monitoring/totals${qs ? `?${qs}` : ''}`,
      {},
      token,
    );
  },

  editAttendanceManual: (
    token: string,
    payload: { date: string; nisn: string; statusMode: string; keterangan: string },
  ) =>
    requestJson<{ success: boolean; message: string }>(
      '/api/admin/monitoring/edit',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      token,
    ),

  getMasterAdminOverview: (token: string) =>
    requestJson<{ success: boolean; message?: string } & MasterAdminOverview>(
      '/api/admin/master-overview',
      {},
      token,
    ),

  resetPresensiAdminPin: (token: string, newPin: string) =>
    requestJson<{ success: boolean; message: string }>(
      '/api/admin/master/presensi-pin',
      {
        method: 'PUT',
        body: JSON.stringify({ newPin }),
      },
      token,
    ),

  resetSikaduAdminPassword: (
    token: string,
    payload: { username: string; nama?: string; newPassword: string },
  ) =>
    requestJson<{ success: boolean; message: string }>(
      '/api/admin/master/sikadu-admin',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      },
      token,
    ),

  getMasterSikaduSession: (token: string) =>
    requestJson<{ success: boolean; token?: string; message?: string }>(
      '/api/admin/master/sikadu-session',
      {
        method: 'POST',
      },
      token,
    ),
};
