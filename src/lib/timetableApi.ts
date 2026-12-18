import { Course, DayOfWeek, TimetableSlot, UserProfile } from '../types';

const STORAGE_KEY = 'smartattend_timetable_api_url';
const DEFAULT_LOCAL_API_URL = 'http://127.0.0.1:5001/api/timetable';

export function normalizeTimetableApiUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  if (trimmed.endsWith('/api/timetable')) return trimmed;
  if (trimmed.endsWith('/api')) return `${trimmed}/timetable`;
  return `${trimmed}/api/timetable`;
}

export function getTimetableApiBaseUrl(): string {
  if (typeof window !== 'undefined') {
    try {
      const params = new URLSearchParams(window.location.search);
      const paramUrl = params.get('timetableApi');
      if (paramUrl) {
        const normalized = normalizeTimetableApiUrl(paramUrl);
        if (normalized) {
          window.localStorage.setItem(STORAGE_KEY, normalized);
          return normalized;
        }
      }
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const normalized = normalizeTimetableApiUrl(stored);
        if (normalized) return normalized;
      }
    } catch {
      // ignore storage/URL errors
    }
  }
  const envUrl = (import.meta as any).env?.VITE_TIMETABLE_API_URL;
  if (envUrl) {
    return normalizeTimetableApiUrl(String(envUrl)) || DEFAULT_LOCAL_API_URL;
  }
  return DEFAULT_LOCAL_API_URL;
}

export function setTimetableApiBaseUrl(raw: string): string {
  if (typeof window === 'undefined') return DEFAULT_LOCAL_API_URL;
  const normalized = normalizeTimetableApiUrl(raw);
  if (!normalized) {
    window.localStorage.removeItem(STORAGE_KEY);
    return getTimetableApiBaseUrl();
  }
  window.localStorage.setItem(STORAGE_KEY, normalized);
  return normalized;
}

export type GenerationMode = 'YEAR_WISE' | 'DEPARTMENT_WIDE';
export type VersionStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PUBLISHED' | 'ARCHIVED';
export type LockState = 'LOCKED' | 'FLEXIBLE' | 'PREFERRED';

export interface EngineTimeSlot {
  slotIndex: number;
  label: string;
  startTime: string;
  endTime: string;
  isBreak: boolean;
  isLunchBreak: boolean;
  isNonTeaching: boolean;
}

export interface EngineRoom {
  id?: string;
  _id?: string;
  departmentId: string;
  name: string;
  code?: string;
  roomType: 'CLASSROOM' | 'LABORATORY' | 'SEMINAR_HALL';
  capacity: number;
  designatedForDivisionIds?: string[];
}

export interface EngineBatch {
  id?: string;
  _id?: string;
  departmentId: string;
  divisionId: string;
  name: string;
  studentCount: number;
  designatedLabId?: string;
}

export interface EngineFaculty {
  id?: string;
  _id?: string;
  departmentId: string;
  name: string;
  email?: string;
  facultyCode?: string;
  eligibleSubjectIds: string[];
  minWeeklyPeriods: number;
  maxWeeklyPeriods: number;
  maxConsecutivePeriods: number;
}

export interface EngineSubjectRequirement {
  id?: string;
  _id?: string;
  departmentId: string;
  subjectId: string;
  subjectCode?: string;
  subjectName?: string;
  semesterId: string;
  divisionId: string;
  academicYearCode?: string;
  theorySessionsPerWeek: number;
  theoryDurationSlots: number;
  practicalSessionsPerWeek: number;
  practicalDurationSlots: number;
  practicalBatchIds: string[];
  requiredRoomType: 'CLASSROOM' | 'LABORATORY' | 'SEMINAR_HALL';
  requiredLabType?: 'CLASSROOM' | 'LABORATORY' | 'SEMINAR_HALL';
  eligibleFacultyIds: string[];
  preassignedTheoryFacultyId?: string | null;
  preassignedBatchFacultyMap?: Record<string, string>;
}

export interface SoftWeightsConfig {
  minimizeStudentGaps: number;
  minimizeFacultyGaps: number;
  balanceFacultyWorkload: number;
  spreadSubjectAcrossDays: number;
  spreadPracticalsAcrossWeek: number;
  respectFacultyPreferences: number;
  avoidExcessiveConsecutiveLectures: number;
  preferDesignatedRooms: number;
  preservePreferredAssignments: number;
}

export interface SolverSettingsConfig {
  timeLimitSeconds: number;
  numWorkers: number;
  autoAllocateFaculty: boolean;
  maxConsecutiveTheoryPerDayPerDivision: number;
}

export interface TimetableEntryRecord {
  _id?: string;
  id?: string;
  sessionId?: string;
  timetableVersionId?: string;
  subjectId: string;
  subjectCode?: string;
  subjectName?: string;
  divisionId: string;
  divisionName?: string;
  academicYearCode?: string;
  batchId?: string | null;
  batchName?: string | null;
  facultyId: string;
  facultyName?: string;
  roomId: string;
  roomName?: string;
  day: DayOfWeek;
  startSlot: number;
  durationSlots: number;
  sessionType: 'THEORY' | 'PRACTICAL';
  lockState: LockState;
}

export interface ValidationReportData {
  valid: boolean;
  hardConflicts: number;
  warnings: Array<{ code: string; severity: string; message: string }>;
  issues: Array<{ code: string; severity: string; message: string; details?: any }>;
  validationSummary: {
    facultyConflicts: number;
    divisionConflicts: number;
    batchConflicts: number;
    theoryPracticalGroupConflicts: number;
    roomConflicts: number;
    durationViolations: number;
    breakViolations: number;
    eligibilityViolations: number;
    roomSuitabilityViolations: number;
    unavailabilityViolations: number;
    requirementViolations: number;
    workloadViolations: number;
  };
}

export interface TimetableVersionRecord {
  _id: string;
  academicYearId: string;
  semesterId: string;
  departmentId: string;
  generationMode: GenerationMode;
  selectedYear?: string | null;
  versionNumber: number;
  revision: number;
  status: VersionStatus;
  solverStatus?: string;
  objectiveScore?: number | null;
  bestBound?: number | null;
  solverMetrics?: {
    solverStatus: string;
    executionTimeMs: number;
    objectiveScore?: number;
    bestBound?: number;
    totalVariables: number;
    totalSessionsExpanded: number;
    scheduledSessions: number;
    unscheduledSessions: number;
    softPenaltyBreakdown?: Record<string, number>;
  };
  validationReport?: ValidationReportData;
  diagnostics?: string[];
  generatedAt?: string;
  generatedBy?: string;
  approvedBy?: string;
  approvedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
}

export interface TimetableJobRecord {
  _id: string;
  status:
    | 'QUEUED'
    | 'VALIDATING'
    | 'GENERATING'
    | 'OPTIMIZING'
    | 'VALIDATING_RESULT'
    | 'COMPLETED'
    | 'INFEASIBLE'
    | 'FAILED';
  progress: number;
  resultVersionId?: string;
  errorDetails?: any;
  solverMetrics?: any;
}

function authHeaders(user: UserProfile | null): Record<string, string> {
  return {
    'Content-Type': 'application/json',
    'x-erp-user-id': user?.uid || 'anonymous',
    'x-erp-user-role': user?.role || 'student',
    'x-erp-user-name': user?.fullName || 'ERP User',
    'x-erp-department-id': user?.departmentId || '',
    'x-erp-is-hod': String(Boolean(user?.isHOD || user?.role === 'dept_admin')),
  };
}

async function apiRequest<T>(path: string, user: UserProfile | null, options: RequestInit = {}): Promise<T> {
  const baseUrl = getTimetableApiBaseUrl();
  const resp = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      ...authHeaders(user),
      ...(options.headers || {}),
    },
  });
  const body = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error(body?.error || `Request failed (${resp.status})`) as Error & {
      status?: number;
      validationReport?: ValidationReportData;
    };
    err.status = resp.status;
    err.validationReport = body?.validationReport;
    throw err;
  }
  return body as T;
}

export const DEFAULT_COLLEGE_TIME_SLOTS: EngineTimeSlot[] = [
  { slotIndex: 0, label: '09:00-10:00', startTime: '09:00', endTime: '10:00', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 1, label: '10:00-11:00', startTime: '10:00', endTime: '11:00', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 2, label: '11:00-11:15 (Recess)', startTime: '11:00', endTime: '11:15', isBreak: true, isLunchBreak: false, isNonTeaching: true },
  { slotIndex: 3, label: '11:15-12:15', startTime: '11:15', endTime: '12:15', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 4, label: '12:15-13:15', startTime: '12:15', endTime: '13:15', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 5, label: '13:15-14:00 (Lunch)', startTime: '13:15', endTime: '14:00', isBreak: true, isLunchBreak: true, isNonTeaching: true },
  { slotIndex: 6, label: '14:00-15:00', startTime: '14:00', endTime: '15:00', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 7, label: '15:00-16:00', startTime: '15:00', endTime: '16:00', isBreak: false, isLunchBreak: false, isNonTeaching: false },
  { slotIndex: 8, label: '16:00-17:00', startTime: '16:00', endTime: '17:00', isBreak: false, isLunchBreak: false, isNonTeaching: false },
];

export const timetableApi = {
  checkEngineHealth: (user: UserProfile | null) =>
    apiRequest<{ healthy: boolean; solver?: string; error?: string }>('/engine-health', user),

  syncErp: (user: UserProfile | null, payload: any) =>
    apiRequest<{ synced: boolean }>('/sync-erp', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  fetchAllConfig: async (user: UserProfile | null, departmentId: string, semesterId: string) => {
    const q = `departmentId=${encodeURIComponent(departmentId)}&semesterId=${encodeURIComponent(semesterId)}`;
    const [subjRes, facRes, divRes, batchRes, roomRes, slotRes, availRes] = await Promise.all([
      apiRequest<{ subjects: any[]; requirements: EngineSubjectRequirement[] }>(`/subjects?${q}`, user),
      apiRequest<{ faculty: EngineFaculty[]; mappings: any[] }>(`/faculty?departmentId=${encodeURIComponent(departmentId)}`, user),
      apiRequest<{ divisions: any[] }>(`/divisions?departmentId=${encodeURIComponent(departmentId)}`, user),
      apiRequest<{ batches: EngineBatch[] }>(`/batches?departmentId=${encodeURIComponent(departmentId)}`, user),
      apiRequest<{ rooms: EngineRoom[] }>(`/rooms?departmentId=${encodeURIComponent(departmentId)}`, user),
      apiRequest<{ timeSlots: EngineTimeSlot[] }>(`/time-slots?${q}`, user),
      apiRequest<{ facultyAvailability: any[]; roomAvailability: any[]; constraints: any }>(`/availability?${q}`, user),
    ]);
    return {
      subjects: subjRes.subjects,
      requirements: subjRes.requirements,
      faculty: facRes.faculty,
      divisions: divRes.divisions,
      batches: batchRes.batches,
      rooms: roomRes.rooms,
      timeSlots: slotRes.timeSlots,
      facultyAvailability: availRes.facultyAvailability,
      roomAvailability: availRes.roomAvailability,
      constraints: availRes.constraints,
    };
  },

  saveRequirement: (user: UserProfile | null, req: EngineSubjectRequirement) =>
    apiRequest<EngineSubjectRequirement>('/subjects/requirements', user, {
      method: 'POST',
      body: JSON.stringify(req),
    }),

  saveFacultyConfig: (user: UserProfile | null, fac: EngineFaculty) =>
    apiRequest<EngineFaculty>('/faculty/config', user, {
      method: 'POST',
      body: JSON.stringify(fac),
    }),

  saveFacultyAvailability: (
    user: UserProfile | null,
    payload: {
      departmentId: string;
      semesterId: string;
      facultyId: string;
      updates: Array<{ day: string; slotIndex: number; available: boolean; preferred: boolean }>;
    }
  ) =>
    apiRequest<{ facultyAvailability: any[] }>('/availability/faculty', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveBatch: (user: UserProfile | null, batch: EngineBatch) =>
    apiRequest<EngineBatch>('/batches', user, {
      method: 'POST',
      body: JSON.stringify(batch),
    }),

  saveRoom: (user: UserProfile | null, room: EngineRoom) =>
    apiRequest<EngineRoom>('/rooms', user, {
      method: 'POST',
      body: JSON.stringify(room),
    }),

  saveTimeSlots: (
    user: UserProfile | null,
    payload: { departmentId: string; semesterId: string; timeSlots: EngineTimeSlot[] }
  ) =>
    apiRequest<{ timeSlots: EngineTimeSlot[] }>('/time-slots', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  saveConstraints: (
    user: UserProfile | null,
    payload: {
      departmentId: string;
      semesterId: string;
      softWeights: SoftWeightsConfig;
      solverSettings: SolverSettingsConfig;
    }
  ) =>
    apiRequest<any>('/constraints', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  validateInputs: (user: UserProfile | null, payload: any) =>
    apiRequest<ValidationReportData>('/validate-inputs', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  startGeneration: (user: UserProfile | null, payload: any) =>
    apiRequest<{ jobId: string; status: string; progress: number }>('/generate', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getJobStatus: (user: UserProfile | null, jobId: string) =>
    apiRequest<TimetableJobRecord>(`/jobs/${jobId}`, user),

  getJobResult: (user: UserProfile | null, jobId: string) =>
    apiRequest<{ job: TimetableJobRecord; version: TimetableVersionRecord | null; entries: TimetableEntryRecord[] }>(
      `/jobs/${jobId}/result`,
      user
    ),

  regenerateVersion: (user: UserProfile | null, versionId: string, payload: any) =>
    apiRequest<{ jobId: string; status: string }>(`/${versionId}/regenerate`, user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  optimizeVersion: (user: UserProfile | null, versionId: string, payload: any) =>
    apiRequest<{ jobId: string; status: string }>(`/${versionId}/optimize`, user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getVersions: (user: UserProfile | null, departmentId?: string, semesterId?: string) => {
    const params = new URLSearchParams();
    if (departmentId) params.set('departmentId', departmentId);
    if (semesterId) params.set('semesterId', semesterId);
    const qs = params.toString() ? `?${params.toString()}` : '';
    return apiRequest<{ versions: TimetableVersionRecord[] }>(`/versions${qs}`, user);
  },

  getVersionDetails: (user: UserProfile | null, versionId: string) =>
    apiRequest<{
      version: TimetableVersionRecord;
      entries: TimetableEntryRecord[];
      approvals: any[];
      changeLogs: any[];
    }>(`/${versionId}`, user),

  updateEntryLock: (user: UserProfile | null, versionId: string, entryId: string, lockState: LockState) =>
    apiRequest<TimetableEntryRecord>(`/${versionId}/entries/${entryId}/lock`, user, {
      method: 'PATCH',
      body: JSON.stringify({ lockState }),
    }),

  approveVersion: (user: UserProfile | null, versionId: string, expectedRevision: number, notes?: string) =>
    apiRequest<{ version: TimetableVersionRecord }>(`/${versionId}/approve`, user, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision, notes }),
    }),

  publishVersion: (user: UserProfile | null, versionId: string, expectedRevision: number, notes?: string) =>
    apiRequest<{
      version: TimetableVersionRecord;
      entries: TimetableEntryRecord[];
      validationReport: ValidationReportData;
    }>(`/${versionId}/publish`, user, {
      method: 'POST',
      body: JSON.stringify({ expectedRevision, notes }),
    }),

  rollbackVersion: (user: UserProfile | null, versionId: string, notes?: string) =>
    apiRequest<{ version: TimetableVersionRecord; entries: TimetableEntryRecord[] }>(
      `/${versionId}/rollback`,
      user,
      {
        method: 'POST',
        body: JSON.stringify({ notes }),
      }
    ),

  parseAiConstraint: (user: UserProfile | null, payload: { prompt: string; departmentId: string; semesterId: string }) =>
    apiRequest<{
      engine: string;
      clarificationNeeded: boolean;
      clarificationQuestion: string | null;
      constraints: any[];
    }>('/ai/parse-constraint', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  askAiExplain: (
    user: UserProfile | null,
    payload: { question: string; versionId?: string; departmentId: string; semesterId: string }
  ) =>
    apiRequest<{ answer: string; referencedEntries: TimetableEntryRecord[] }>('/ai/explain', user, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

/**
 * Converts published MongoDB/CP-SAT TimetableEntry rows into ERP TimetableSlot objects
 * so Live Attendance QR, Teacher Agenda, Student Schedule, and GFM Free-Slot Finder stay synced.
 */
export function mapEntriesToErpSlots(params: {
  entries: TimetableEntryRecord[];
  timeSlots: EngineTimeSlot[];
  courses: Course[];
  organizationId?: string;
  organizationCode?: string;
  departmentName?: string;
}): TimetableSlot[] {
  const { entries, timeSlots, courses, organizationId, organizationCode, departmentName } = params;
  const slotMap = new Map(timeSlots.map((ts) => [ts.slotIndex, ts]));
  const courseMap = new Map(courses.map((c) => [c.id, c]));

  return entries.map((e, idx) => {
    const startTs = slotMap.get(e.startSlot);
    const endTs = slotMap.get(e.startSlot + (e.durationSlots || 1) - 1) || startTs;
    const matchedCourse = courseMap.get(e.subjectId);

    return {
      id: String(e._id || e.id || e.sessionId || `tt_${idx}`),
      organizationId: organizationId || matchedCourse?.organizationId,
      organizationCode: organizationCode || matchedCourse?.organizationCode,
      courseId: e.subjectId,
      courseCode: e.subjectCode || matchedCourse?.courseCode || e.subjectId,
      courseName: e.subjectName || matchedCourse?.courseName || e.subjectCode || e.subjectId,
      teacherId: e.facultyId,
      teacherName: e.facultyName || 'Faculty',
      department: departmentName || matchedCourse?.department || 'Engineering',
      yearOfStudy: matchedCourse?.yearOfStudy,
      divisionId: e.divisionId,
      divisionName: e.divisionName,
      batch: e.batchName || (e.sessionType === 'THEORY' ? 'All' : undefined),
      sessionType: e.sessionType === 'PRACTICAL' ? 'practical' : 'lecture',
      dayOfWeek: e.day,
      startTime: startTs?.startTime || '09:00',
      endTime: endTs?.endTime || '10:00',
      room: e.roomName || e.roomId,
      status: 'published',
    };
  });
}
