import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Cpu,
  Calendar,
  Building,
  Users,
  Layers,
  ShieldCheck,
  BarChart3,
  History,
  Sparkles,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  DEFAULT_COLLEGE_TIME_SLOTS,
  EngineBatch,
  EngineFaculty,
  EngineRoom,
  EngineSubjectRequirement,
  EngineTimeSlot,
  LockState,
  SoftWeightsConfig,
  SolverSettingsConfig,
  TimetableEntryRecord,
  TimetableVersionRecord,
  getTimetableApiBaseUrl,
  mapEntriesToErpSlots,
  setTimetableApiBaseUrl,
  timetableApi
} from '../../lib/timetableApi';
import { TimetableGrid } from './TimetableGrid';
import { TimetableAnalytics } from './TimetableAnalytics';
import { GenerationWizardModal } from './GenerationWizardModal';
import { TimetableGovernance } from './TimetableGovernance';

type ConsoleView = 'dashboard' | 'viewer' | 'workload' | 'rooms' | 'report' | 'approval' | 'ai';

const DEFAULT_SOFT_WEIGHTS: SoftWeightsConfig = {
  minimizeStudentGaps: 12,
  minimizeFacultyGaps: 10,
  balanceFacultyWorkload: 15,
  spreadSubjectAcrossDays: 18,
  spreadPracticalsAcrossWeek: 14,
  respectFacultyPreferences: 8,
  avoidExcessiveConsecutiveLectures: 16,
  preferDesignatedRooms: 10,
  preservePreferredAssignments: 25
};

const DEFAULT_SOLVER_SETTINGS: SolverSettingsConfig = {
  timeLimitSeconds: 15,
  numWorkers: 4,
  autoAllocateFaculty: true,
  maxConsecutiveTheoryPerDayPerDivision: 2
};

function yearToShort(yearOfStudy?: string): string {
  if (yearOfStudy === 'First Year') return 'FE';
  if (yearOfStudy === 'Second Year') return 'SE';
  if (yearOfStudy === 'Third Year') return 'TE';
  return 'BE';
}

export const IntelligentTimetableModule: React.FC = () => {
  const { currentUser, currentOrg } = useAuth();
  const {
    departments,
    divisions: erpDivisions,
    courses: erpCourses,
    organizationUsers,
    subjectAllocations,
    timetable: erpPublishedTimetable,
    setPublishedTimetableSlots,
    seedDepartmentDemoData
  } = useData();

  const isManager =
    currentUser?.role === 'admin' ||
    currentUser?.role === 'dept_admin' ||
    Boolean(currentUser?.isHOD);

  const activeDepartment = useMemo(() => {
    return (
      departments.find(d => d.id === currentUser?.departmentId) ||
      departments.find(d => d.name === currentUser?.department) ||
      departments[0] || {
        id: 'dept_comp',
        name: currentUser?.department || 'Computer Engineering',
        code: 'COMP'
      }
    );
  }, [departments, currentUser]);

  const departmentId = activeDepartment.id;
  const semesterId = 'sem_current';
  const academicYearId = currentOrg?.currentAcademicYear || '2026-27';

  const [view, setView] = useState<ConsoleView>(isManager ? 'dashboard' : 'viewer');
  const [wizardOpen, setWizardOpen] = useState(false);

  const [backendStatus, setBackendStatus] = useState<{
    checked: boolean;
    apiUp: boolean;
    solverUp: boolean;
    error?: string;
  }>({ checked: false, apiUp: false, solverUp: false });

  // MongoDB Timetable Configuration State
  const [mongoDivisions, setMongoDivisions] = useState<
    Array<{ id: string; name: string; academicYearCode: string; studentCount: number }>
  >([]);
  const [batches, setBatches] = useState<EngineBatch[]>([]);
  const [subjects, setSubjects] = useState<Array<{ id: string; code: string; name: string }>>([]);
  const [requirements, setRequirements] = useState<EngineSubjectRequirement[]>([]);
  const [faculty, setFaculty] = useState<EngineFaculty[]>([]);
  const [rooms, setRooms] = useState<EngineRoom[]>([]);
  const [timeSlots, setTimeSlots] = useState<EngineTimeSlot[]>(DEFAULT_COLLEGE_TIME_SLOTS);
  const [facultyAvailability, setFacultyAvailability] = useState<any[]>([]);
  const [softWeights, setSoftWeights] = useState<SoftWeightsConfig>(DEFAULT_SOFT_WEIGHTS);
  const [solverSettings, setSolverSettings] = useState<SolverSettingsConfig>(DEFAULT_SOLVER_SETTINGS);

  // Versions & Entries
  const [versions, setVersions] = useState<TimetableVersionRecord[]>([]);
  const [selectedVersion, setSelectedVersion] = useState<TimetableVersionRecord | null>(null);
  const [selectedEntries, setSelectedEntries] = useState<TimetableEntryRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const [showApiConfig, setShowApiConfig] = useState(false);
  const [customApiUrl, setCustomApiUrl] = useState(() => getTimetableApiBaseUrl());

  const loadBackendData = useCallback(
    async (focusVersionId?: string) => {
      setLoading(true);
      try {
        const health = await timetableApi.checkEngineHealth(currentUser);
        setBackendStatus({
          checked: true,
          apiUp: true,
          solverUp: Boolean(health.healthy),
          error: health.healthy ? undefined : 'Python OR-Tools CP-SAT microservice offline on :8001.'
        });

        const [cfg, verRes] = await Promise.all([
          timetableApi.fetchAllConfig(currentUser, departmentId, semesterId),
          timetableApi.getVersions(currentUser, departmentId, semesterId)
        ]);

        const mappedDivs = (cfg.divisions || []).map((d: any) => ({
          id: String(d.id || d._id),
          name: d.name,
          academicYearCode: d.academicYearCode || 'TE',
          studentCount: d.studentCount || 60
        }));

        setMongoDivisions(mappedDivs);
        setBatches(cfg.batches || []);
        setSubjects(
          (cfg.subjects || []).map((s: any) => ({
            id: String(s.id || s._id),
            code: s.code,
            name: s.name
          }))
        );
        setRequirements(cfg.requirements || []);
        setFaculty(cfg.faculty || []);
        setRooms(cfg.rooms || []);
        setTimeSlots(cfg.timeSlots?.length ? cfg.timeSlots : DEFAULT_COLLEGE_TIME_SLOTS);
        setFacultyAvailability(cfg.facultyAvailability || []);
        if (cfg.constraints?.softWeights) setSoftWeights(cfg.constraints.softWeights);
        if (cfg.constraints?.solverSettings) setSolverSettings(cfg.constraints.solverSettings);

        const list = verRes.versions || [];
        setVersions(list);

        const targetVer =
          (focusVersionId && list.find(v => v._id === focusVersionId)) ||
          list.find(v => v.status === 'PUBLISHED') ||
          list[0] ||
          null;

        if (targetVer) {
          const details = await timetableApi.getVersionDetails(currentUser, targetVer._id);
          setSelectedVersion(details.version);
          setSelectedEntries(details.entries || []);
        } else {
          setSelectedVersion(null);
          setSelectedEntries([]);
        }
      } catch (err: any) {
        setBackendStatus({
          checked: true,
          apiUp: false,
          solverUp: false,
          error: err?.message || 'Express Timetable API unreachable on :5001.'
        });
      } finally {
        setLoading(false);
      }
    },
    [currentUser, departmentId, semesterId]
  );

  // Sync live SmartAttend ERP entities into MongoDB master configuration when manager opens module
  const handleSyncErpMasterData = useCallback(async () => {
    if (!isManager) return;
    setLoading(true);
    setSyncNotice(null);
    try {
      const deptDivs = erpDivisions.filter(
        d => d.departmentId === departmentId || d.departmentName === activeDepartment.name
      );
      const deptFaculty = organizationUsers.filter(
        u =>
          (u.role === 'teacher' || u.role === 'dept_admin') &&
          (u.departmentId === departmentId || u.department === activeDepartment.name)
      );
      const deptCourses = erpCourses.filter(
        c => c.departmentId === departmentId || c.department === activeDepartment.name
      );

      const payloadDivisions = deptDivs.map(d => ({
        id: d.id,
        academicYearId,
        academicYearCode: yearToShort(d.yearOfStudy),
        name: `${yearToShort(d.yearOfStudy)}-${d.name.replace(/Division\s*/i, '') || d.name}`,
        studentCount: d.studentCount || d.enrolledCount || 60
      }));

      // Create Batch A & Batch B per division if not yet in MongoDB
      const payloadBatches: any[] = [];
      for (const div of payloadDivisions) {
        const existingBatches = batches.filter(b => b.divisionId === div.id);
        if (existingBatches.length === 0) {
          payloadBatches.push(
            {
              id: `batch_${div.id}_a`,
              divisionId: div.id,
              name: 'Batch A',
              studentCount: Math.ceil(div.studentCount / 2)
            },
            {
              id: `batch_${div.id}_b`,
              divisionId: div.id,
              name: 'Batch B',
              studentCount: Math.floor(div.studentCount / 2)
            }
          );
        }
      }

      const payloadSubjects = deptCourses.map(c => ({
        id: c.id,
        code: c.courseCode,
        name: c.courseName,
        credits: 3
      }));

      const payloadFaculty = deptFaculty.map(f => {
        const mappedIds = subjectAllocations
          .filter(a => a.teacherId === f.uid)
          .map(a => a.courseId);
        const directCourseIds = deptCourses.filter(c => c.teacherId === f.uid).map(c => c.id);
        const eligible = Array.from(new Set([...mappedIds, ...directCourseIds]));
        return {
          id: f.uid,
          name: f.fullName,
          email: f.email,
          facultyCode: f.facultyId,
          eligibleSubjectIds: eligible.length > 0 ? eligible : deptCourses.map(c => c.id),
          minWeeklyPeriods: 0,
          maxWeeklyPeriods: 20,
          maxConsecutivePeriods: 3
        };
      });

      const defaultRooms =
        rooms.length === 0
          ? [
              ...payloadDivisions.map((d, idx) => ({
                id: `room_${departmentId}_c${idx + 1}`,
                name: `Hall ${301 + idx}`,
                code: `CR-${301 + idx}`,
                roomType: 'CLASSROOM',
                capacity: 75,
                designatedForDivisionIds: [d.id]
              })),
              {
                id: `lab_${departmentId}_1`,
                name: `${activeDepartment.code} Lab 1`,
                code: 'LAB-1',
                roomType: 'LABORATORY',
                capacity: 35
              },
              {
                id: `lab_${departmentId}_2`,
                name: `${activeDepartment.code} Lab 2`,
                code: 'LAB-2',
                roomType: 'LABORATORY',
                capacity: 35
              }
            ]
          : [];

      const payloadRequirements: any[] = [];
      for (const div of deptDivs) {
        const divAllocations = subjectAllocations.filter(a => a.divisionId === div.id);
        const divBatchIds = [
          ...batches.filter(b => b.divisionId === div.id).map(b => b.id || b._id || ''),
          ...payloadBatches.filter(b => b.divisionId === div.id).map(b => b.id)
        ];
        if (divAllocations.length > 0) {
          for (const alloc of divAllocations) {
            const subj = deptCourses.find(c => c.id === alloc.courseId);
            payloadRequirements.push({
              id: `req_${div.id}_${alloc.courseId}`,
              subjectId: alloc.courseId,
              subjectCode: alloc.courseCode || subj?.courseCode,
              subjectName: alloc.courseName || subj?.courseName,
              divisionId: div.id,
              academicYearCode: yearToShort(div.yearOfStudy),
              theorySessionsPerWeek: Math.max(1, alloc.weeklyHours || 3),
              theoryDurationSlots: 1,
              practicalSessionsPerWeek: divBatchIds.length > 0 ? 1 : 0,
              practicalDurationSlots: 2,
              practicalBatchIds: divBatchIds,
              requiredRoomType: 'CLASSROOM',
              requiredLabType: 'LABORATORY',
              eligibleFacultyIds: alloc.teacherId ? [alloc.teacherId] : deptFaculty.map(f => f.uid),
              preassignedTheoryFacultyId: alloc.teacherId || null
            });
          }
        } else {
          // Include Year-matched subjects created in HOD "Year Subjects" tab so Step 4 shows them for teacher assignment
          const yearCourses = deptCourses.filter(
            c => !c.yearOfStudy || c.yearOfStudy === div.yearOfStudy
          );
          for (const subj of yearCourses) {
            payloadRequirements.push({
              id: `req_${div.id}_${subj.id}`,
              subjectId: subj.id,
              subjectCode: subj.courseCode,
              subjectName: subj.courseName,
              divisionId: div.id,
              academicYearCode: yearToShort(div.yearOfStudy),
              theorySessionsPerWeek: 3,
              theoryDurationSlots: 1,
              practicalSessionsPerWeek: divBatchIds.length > 0 ? 1 : 0,
              practicalDurationSlots: 2,
              practicalBatchIds: divBatchIds,
              requiredRoomType: 'CLASSROOM',
              requiredLabType: 'LABORATORY',
              eligibleFacultyIds: deptFaculty.map(f => f.uid),
              preassignedTheoryFacultyId: null
            });
          }
        }
      }

      await timetableApi.syncErp(currentUser, {
        departmentId,
        semesterId,
        divisions: payloadDivisions,
        batches: payloadBatches,
        subjects: payloadSubjects,
        faculty: payloadFaculty,
        rooms: defaultRooms,
        timeSlots: timeSlots.length ? timeSlots : DEFAULT_COLLEGE_TIME_SLOTS,
        requirements: payloadRequirements
      });

      await loadBackendData();
      setSyncNotice(
        `Synced ${payloadDivisions.length} division(s), ${payloadFaculty.length} faculty, and ${payloadSubjects.length} subject(s) from SmartAttend ERP into MongoDB.`
      );
    } catch (err: any) {
      setSyncNotice(`Sync failed: ${err?.message || 'Ensure Express API and MongoDB are running.'}`);
    } finally {
      setLoading(false);
    }
  }, [
    isManager,
    erpDivisions,
    departmentId,
    activeDepartment.name,
    activeDepartment.code,
    organizationUsers,
    erpCourses,
    academicYearId,
    batches,
    subjectAllocations,
    rooms.length,
    timeSlots,
    currentUser,
    semesterId,
    loadBackendData
  ]);

  useEffect(() => {
    loadBackendData();
  }, [loadBackendData]);

  // Fallback read-only view for students/faculty if backend isn't running: show published ERP TimetableSlot rows
  const displayEntries: TimetableEntryRecord[] = useMemo(() => {
    if (selectedEntries.length > 0) return selectedEntries;
    if (backendStatus.apiUp) return [];
    // If Express API is offline, adapt already-published ERP slots read-only (never fake generation!)
    return erpPublishedTimetable
      .filter(s => s.sessionType !== 'break' && s.status === 'published')
      .map((s, idx) => {
        const matchedSlotIdx = DEFAULT_COLLEGE_TIME_SLOTS.findIndex(ts => ts.startTime === s.startTime);
        return {
          id: s.id || `erp_${idx}`,
          subjectId: s.courseId,
          subjectCode: s.courseCode,
          subjectName: s.courseName,
          divisionId: s.divisionId || 'div_comp_te_a',
          divisionName: s.divisionName || 'Division A',
          academicYearCode: yearToShort(s.yearOfStudy),
          batchId: s.batch && s.batch !== 'All' ? s.batch : null,
          batchName: s.batch && s.batch !== 'All' ? s.batch : null,
          facultyId: s.teacherId,
          facultyName: s.teacherName,
          roomId: s.room || 'Hall',
          roomName: s.room || 'Hall',
          day: s.dayOfWeek,
          startSlot: matchedSlotIdx >= 0 ? matchedSlotIdx : 0,
          durationSlots: s.sessionType === 'practical' ? 2 : 1,
          sessionType: s.sessionType === 'practical' ? 'PRACTICAL' : 'THEORY',
          lockState: 'LOCKED'
        };
      });
  }, [selectedEntries, backendStatus.apiUp, erpPublishedTimetable]);

  const handleLockChange = async (entryId: string, nextState: LockState) => {
    if (!selectedVersion) return;
    await timetableApi.updateEntryLock(currentUser, selectedVersion._id, entryId, nextState);
    setSelectedEntries(prev =>
      prev.map(e => (String(e._id || e.id) === entryId ? { ...e, lockState: nextState } : e))
    );
  };

  const handlePublishedToErp = async (entries: TimetableEntryRecord[]) => {
    const erpSlots = mapEntriesToErpSlots({
      entries,
      timeSlots,
      courses: erpCourses,
      organizationId: currentUser?.organizationId,
      organizationCode: currentUser?.organizationCode,
      departmentName: activeDepartment.name
    });
    await setPublishedTimetableSlots(erpSlots);
  };

  const publishedVersion = versions.find(v => v.status === 'PUBLISHED');
  const classroomCount = rooms.filter(r => r.roomType !== 'LABORATORY').length;
  const labCount = rooms.filter(r => r.roomType === 'LABORATORY').length;
  const confirmedViolations = selectedVersion?.validationReport?.hardConflicts;

  const defaultGridFilter =
    currentUser?.role === 'teacher'
      ? ({ type: 'faculty', val: currentUser.uid } as const)
      : currentUser?.role === 'student' && currentUser.divisionId
        ? ({ type: 'division', val: currentUser.divisionId } as const)
        : ({ type: 'division', val: 'ALL' } as const);

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-warm-300 pb-4">
        <div>
          <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-primary font-bold">
            <Cpu className="h-3.5 w-3.5" />
            <span>ACADEMICS &bull; INTELLIGENT TIMETABLE MANAGEMENT</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-900 mt-0.5">
            {activeDepartment.name} Timetable Control
          </h1>
          <p className="text-xs text-navy-600 mt-0.5">
            Automated year-wise and department-wide timetable generation powered by Python OR-Tools CP-SAT, MongoDB, and independent hard-constraint validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isManager && (
            <>
              <button
                type="button"
                onClick={async () => {
                  setLoading(true);
                  try {
                    const res = await seedDepartmentDemoData(departmentId);
                    await loadBackendData();
                    setSyncNotice(res.message);
                  } finally {
                    setLoading(false);
                  }
                }}
                disabled={loading}
                className="px-3.5 py-2.5 min-h-[42px] rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                <span>Load Comp Engg Demo Data</span>
              </button>
              <button
                type="button"
                onClick={handleSyncErpMasterData}
                disabled={loading}
                className="px-3.5 py-2.5 min-h-[42px] rounded-lg border border-warm-300 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-primary ${loading ? 'animate-spin' : ''}`} />
                <span>Sync ERP Master Data</span>
              </button>
              <button
                type="button"
                onClick={() => setWizardOpen(true)}
                className="px-4 py-2.5 min-h-[42px] rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-2 transition-all active:scale-95"
              >
                <Sparkles className="h-4 w-4" />
                <span>Generate Timetable</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Live Service Connectivity Status (No Silent Fallback or Fake Optimization) */}
      {backendStatus.checked && (!backendStatus.apiUp || !backendStatus.solverUp) && (() => {
        const currentUrl = getTimetableApiBaseUrl();
        const isBrowserRemote =
          typeof window !== 'undefined' &&
          !['localhost', '127.0.0.1'].includes(window.location.hostname);
        const isPointingLocalhost = /^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(currentUrl);

        return (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    Optimization Backend Not Connected ({backendStatus.apiUp ? 'Python CP-SAT Solver Offline' : 'Express Timetable API Offline'})
                  </div>
                  <p className="text-[11px]">
                    {isBrowserRemote && isPointingLocalhost ? (
                      <>
                        This deployed site is currently configured to call <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">{currentUrl}</code>, which only works on your local PC. Deploy the Timetable backend (Render / Cloud Run / Docker) and set <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">VITE_TIMETABLE_API_URL</code>, or enter a live HTTPS backend URL below.
                      </>
                    ) : (
                      <>
                        Endpoint <code className="px-1 py-0.5 rounded bg-amber-100 font-mono">{currentUrl}</code> is unreachable ({backendStatus.error}). Run <code className="px-1.5 py-0.5 rounded bg-amber-100 font-mono">npm run timetable:up</code> locally or configure a cloud backend URL.
                      </>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                <button
                  type="button"
                  onClick={() => setShowApiConfig((v) => !v)}
                  className="px-3 py-1.5 rounded-lg border border-amber-400 bg-white hover:bg-amber-100 text-amber-950 text-xs font-semibold"
                >
                  {showApiConfig ? 'Hide URL' : 'Set Backend URL'}
                </button>
                <button
                  type="button"
                  onClick={() => loadBackendData()}
                  disabled={loading}
                  className="px-3 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Retry Connection</span>
                </button>
              </div>
            </div>

            {showApiConfig && (
              <div className="pt-2 border-t border-amber-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <input
                  type="url"
                  value={customApiUrl}
                  onChange={(e) => setCustomApiUrl(e.target.value)}
                  placeholder="https://your-timetable-backend.onrender.com/api/timetable"
                  className="flex-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs font-mono text-slate-800"
                />
                <button
                  type="button"
                  onClick={() => {
                    const saved = setTimetableApiBaseUrl(customApiUrl);
                    setCustomApiUrl(saved);
                    loadBackendData();
                  }}
                  className="px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold"
                >
                  Save & Connect
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const reset = setTimetableApiBaseUrl('');
                    setCustomApiUrl(reset);
                    loadBackendData();
                  }}
                  className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100 text-amber-950 text-xs font-semibold"
                >
                  Reset
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {syncNotice && (
        <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0" />
            <span>{syncNotice}</span>
          </div>
          <button type="button" onClick={() => setSyncNotice(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-warm-200 pb-2 overflow-x-auto no-scrollbar text-xs font-semibold">
        {(
          isManager
            ? [
                { id: 'dashboard', label: 'Dashboard', icon: Layers },
                { id: 'viewer', label: 'Timetable Viewer', icon: Calendar },
                { id: 'workload', label: 'Faculty Workload', icon: Users },
                { id: 'rooms', label: 'Room Utilization', icon: Building },
                { id: 'report', label: 'Conflict & Opt. Report', icon: ShieldCheck },
                { id: 'approval', label: 'Approval & History', icon: History },
                { id: 'ai', label: 'AI Assistant', icon: Sparkles }
              ]
            : [
                { id: 'viewer', label: 'Published Timetable', icon: Calendar },
                { id: 'workload', label: 'Faculty Workload', icon: Users },
                { id: 'rooms', label: 'Room Occupancy', icon: Building }
              ]
        ).map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setView(tab.id as ConsoleView)}
              className={`px-3 py-2 rounded-lg whitespace-nowrap inline-flex items-center gap-1.5 transition-colors ${
                view === tab.id
                  ? 'bg-navy-900 text-white shadow-subtle'
                  : 'bg-warm-100 text-navy-700 hover:bg-warm-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SECTION 9A: TIMETABLE DASHBOARD */}
      {view === 'dashboard' && isManager && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase">Total Divisions</span>
              <div className="text-2xl font-bold text-navy-900 font-mono">
                {mongoDivisions.length || erpDivisions.filter(d => d.departmentId === departmentId).length}
              </div>
              <span className="text-[11px] text-navy-500">{batches.length} practical batches</span>
            </div>
            <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase">Faculty &amp; Rooms</span>
              <div className="text-2xl font-bold text-navy-900 font-mono">{faculty.length} Fac</div>
              <span className="text-[11px] text-navy-500">
                {classroomCount} Classrooms &bull; {labCount} Labs
              </span>
            </div>
            <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase">Scheduled Sessions</span>
              <div className="text-2xl font-bold text-primary font-mono">{selectedEntries.length}</div>
              <span className="text-[11px] text-navy-500">
                {selectedVersion ? `Version v${selectedVersion.versionNumber} (${selectedVersion.status})` : 'No active draft'}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase">Hard Violations</span>
              <div
                className={`text-2xl font-bold font-mono ${
                  confirmedViolations === 0
                    ? 'text-emerald-700'
                    : confirmedViolations !== undefined
                      ? 'text-rose-700'
                      : 'text-navy-500'
                }`}
              >
                {confirmedViolations !== undefined ? confirmedViolations : 'Unvalidated'}
              </div>
              <span className="text-[11px] text-navy-500">
                Published: {publishedVersion ? `v${publishedVersion.versionNumber}` : 'None yet'}
              </span>
            </div>
          </div>

          {/* Dashboard Quick Action Launchers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[
              {
                title: 'Generate Timetable',
                desc: 'Launch 7-step OR-Tools CP-SAT Wizard (Year-wise or Full Department).',
                icon: Sparkles,
                action: () => setWizardOpen(true)
              },
              {
                title: 'View Timetable',
                desc: 'Inspect Monday–Saturday grid with Division, Faculty, Room, and Batch filters.',
                icon: Calendar,
                action: () => setView('viewer')
              },
              {
                title: 'Manage Constraints',
                desc: 'Configure working periods, faculty availability, batches, and soft weights.',
                icon: SlidersHorizontal,
                action: () => setWizardOpen(true)
              },
              {
                title: 'Faculty Workload',
                desc: 'Review weekly period distribution, max workload limits, and visual bar chart.',
                icon: BarChart3,
                action: () => setView('workload')
              },
              {
                title: 'Room Utilization',
                desc: 'Inspect classroom & laboratory occupancy rates and remaining free slots.',
                icon: Building,
                action: () => setView('rooms')
              },
              {
                title: 'Generation History & Approval',
                desc: 'Compare versions, run partial regeneration, export PDF/CSV, and publish.',
                icon: History,
                action: () => setView('approval')
              }
            ].map(card => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={card.action}
                  className="p-4 rounded-xl bg-surface border border-warm-300 hover:border-primary/60 shadow-subtle text-left space-y-1.5 transition-all group"
                >
                  <div className="h-8 w-8 rounded-lg bg-warm-100 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-white transition-colors">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="text-xs font-bold text-navy-900">{card.title}</div>
                  <p className="text-[11px] text-navy-600">{card.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* SECTION 9C: TIMETABLE VIEWER */}
      {view === 'viewer' && (
        <TimetableGrid
          entries={displayEntries}
          timeSlots={timeSlots}
          divisions={mongoDivisions}
          batches={batches}
          faculty={faculty}
          rooms={rooms}
          canManage={isManager}
          defaultFilterType={defaultGridFilter.type}
          defaultFilterValue={defaultGridFilter.val}
          onChangeEntryLock={isManager && selectedVersion ? handleLockChange : undefined}
        />
      )}

      {/* SECTION 9D, 9E, 9F: ANALYTICS & VALIDATION REPORT */}
      {(view === 'workload' || view === 'rooms' || view === 'report') && (
        <TimetableAnalytics
          mode={view}
          version={selectedVersion}
          entries={displayEntries}
          faculty={faculty}
          rooms={rooms}
          timeSlots={timeSlots}
        />
      )}

      {/* SECTION 9G, 10, 11: APPROVAL / VERSIONING / PARTIAL REGEN / AI */}
      {view === 'approval' && isManager && (
        <TimetableGovernance
          mode="approval"
          currentUser={currentUser}
          departmentId={departmentId}
          semesterId={semesterId}
          versions={versions}
          activeVersion={selectedVersion}
          activeEntries={selectedEntries}
          faculty={faculty}
          timeSlots={timeSlots}
          onRefreshVersions={loadBackendData}
          onPublishedToErp={handlePublishedToErp}
        />
      )}

      {view === 'ai' && isManager && (
        <TimetableGovernance
          mode="ai_assistant"
          currentUser={currentUser}
          departmentId={departmentId}
          semesterId={semesterId}
          versions={versions}
          activeVersion={selectedVersion}
          activeEntries={selectedEntries}
          faculty={faculty}
          timeSlots={timeSlots}
          onRefreshVersions={loadBackendData}
          onPublishedToErp={handlePublishedToErp}
        />
      )}

      {/* 7-STEP GENERATION WIZARD */}
      {isManager && (
        <GenerationWizardModal
          isOpen={wizardOpen}
          onClose={() => setWizardOpen(false)}
          currentUser={currentUser}
          departmentId={departmentId}
          departmentName={activeDepartment.name}
          semesterId={semesterId}
          academicYearId={academicYearId}
          divisions={mongoDivisions}
          batches={batches}
          subjects={subjects}
          requirements={requirements}
          faculty={faculty}
          rooms={rooms}
          timeSlots={timeSlots}
          facultyAvailability={facultyAvailability}
          softWeights={softWeights}
          solverSettings={solverSettings}
          onConfigUpdated={() => loadBackendData(selectedVersion?._id)}
          onGenerationCompleted={async versionId => {
            await loadBackendData(versionId);
            setWizardOpen(false);
            setView('viewer');
          }}
        />
      )}
    </div>
  );
};
