import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  Course, 
  CourseEnrollment, 
  EnrollmentRequest, 
  AttendanceSession, 
  AttendanceRecord, 
  TimetableSlot, 
  GeoLocationConfig,
  UserProfile,
  Department,
  Division,
  SubjectAllocation,
  YearOfStudy,
  Organization,
  DayOfWeek,
  LectureConductStatus,
  LectureSessionCategory,
  DeviceChangeRequest,
  UserRole,
  LeaveOdRequest,
  GfmCounselingLog,
  AgentActionItem,
  AgentActionDraftPayload,
  GfmOutreachDispatch
} from '../types';
import {
  evaluateLeaveOdRequest,
  generateMorningGfmDigest,
  GfmMorningDigest
} from '../lib/gfmAgentTools';
import {
  runSahayakAgentPrompt,
  SahayakAgentResponse
} from '../lib/gfmAgentOrchestrator';
import { sendGfmOutreachDispatch } from '../lib/gfmOutreachService';
import { 
  INITIAL_COURSES, 
  INITIAL_ENROLLMENTS, 
  INITIAL_REQUESTS, 
  INITIAL_SESSIONS, 
  INITIAL_ATTENDANCE_RECORDS,
  INITIAL_TIMETABLE,
  INITIAL_DEPARTMENTS,
  INITIAL_DIVISIONS,
  INITIAL_SUBJECT_ALLOCATIONS,
  INITIAL_ORGANIZATION_USERS
} from '../data/initialData';
import { 
  collection, 
  doc, 
  getDoc,
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot,
  writeBatch
} from 'firebase/firestore';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { db, getSecondaryAuth, isLiveFirebaseConfigured } from '../config/firebase';
import { calculateDistanceMeters, stripUndefined } from '../lib/utils';
import { buildDepartmentJoinCodes, buildDivisionJoinCode, generateInstituteUserId } from '../lib/joinCodes';
import { buildCompEngineeringSeedPayload } from '../lib/compDemoSeed';
import { DEFAULT_COLLEGE_TIME_SLOTS, timetableApi } from '../lib/timetableApi';
import { useAuth, DEMO_ADMIN, DEMO_TEACHER, DEMO_STUDENT } from './AuthContext';

interface DataContextType {
  courses: Course[];
  enrollments: CourseEnrollment[];
  requests: EnrollmentRequest[];
  sessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  timetable: TimetableSlot[];
  organizationUsers: UserProfile[];
  departments: Department[];
  divisions: Division[];
  subjectAllocations: SubjectAllocation[];
  
  // Academic Hierarchy CRUD
  addDepartmentHierarchy: (dept: Omit<Department, 'id'>) => Promise<Department>;
  updateDepartmentHierarchy: (id: string, updates: Partial<Department>) => Promise<void>;
  deleteDepartmentHierarchy: (id: string) => Promise<void>;
  assignDepartmentHOD: (departmentId: string, facultyUid: string) => Promise<void>;
  
  addDivision: (div: Omit<Division, 'id'>) => Promise<Division>;
  updateDivision: (id: string, updates: Partial<Division>) => Promise<void>;
  deleteDivision: (id: string) => Promise<void>;
  saveAndPublishDivisionTimetable: (divisionId: string, slots: TimetableSlot[]) => Promise<{ syncedAllocationsCount: number }>;
  syncAllocationsFromTimetableSlots: (slots: TimetableSlot[]) => Promise<number>;
  bulkAddCoursesForYear: (params: {
    departmentId: string;
    yearOfStudy: YearOfStudy;
    semester: string;
    academicYear?: string;
    items: Array<{ courseCode: string; courseName: string; description?: string }>;
  }) => Promise<Course[]>;
  deleteCourse: (courseId: string) => Promise<void>;
  
  allocateSubjectToDivision: (alloc: Omit<SubjectAllocation, 'id'>) => Promise<SubjectAllocation>;
  updateSubjectAllocation: (allocationId: string, updates: Partial<SubjectAllocation>) => Promise<void>;
  removeSubjectAllocation: (allocationId: string) => Promise<void>;
  isFacultyAuthorizedForCourse: (teacherId: string, courseId: string, divisionId?: string, batch?: string) => boolean;
  bulkAddStudentsToDivision: (divisionId: string, students: Array<{ fullName: string; email: string; rollNo?: string; yearOfStudy?: YearOfStudy }>) => Promise<{ addedCount: number; message: string }>;
  bulkImportStudentsWithAuthToDivision: (
    divisionId: string,
    students: Array<{ prn: string; fullName: string; email?: string; rollNo?: string }>,
    onProgress?: (completed: number, total: number) => void
  ) => Promise<{
    importedCount: number;
    updatedCount: number;
    errors: Array<{ prn: string; fullName: string; reason: string }>;
    message: string;
  }>;
  addStudentToDivision: (divisionId: string, studentData: { fullName: string; email: string; rollNo?: string; semester?: string }) => Promise<UserProfile>;
  updateClassStudentInfo: (studentUid: string, divisionId: string, updates: { fullName?: string; email?: string; rollNo?: string; studentId?: string; semester?: string; yearOfStudy?: YearOfStudy; divisionId?: string }) => Promise<void>;
  removeStudentFromDivision: (studentUid: string, divisionId: string) => Promise<void>;
  bulkAddFacultyToDepartment: (departmentId: string, facultyList: Array<{ fullName: string; email: string; facultyId: string; role?: 'teacher' | 'admin' }>) => Promise<{ addedCount: number; message: string }>;
  bulkImportFacultyWithAuthToDepartment: (
    departmentId: string,
    facultyList: Array<{ fullName: string; email: string; password?: string; designation?: string }>,
    onProgress?: (completed: number, total: number) => void
  ) => Promise<{
    importedCount: number;
    updatedCount: number;
    credentials: Array<{
      fullName: string;
      username: string;
      email: string;
      password: string;
      department: string;
      status: 'Created' | 'Updated';
    }>;
    errors: Array<{ fullName: string; email: string; reason: string }>;
    message: string;
  }>;
  seedDepartmentDemoData: (departmentId?: string) => Promise<{
    message: string;
    divisionsCount: number;
    facultyCount: number;
    studentsCount: number;
    coursesCount: number;
  }>;
  
  completeInstituteOnboarding: (onboardingData: {
    institute: Partial<Organization>;
    departments: Array<{ name: string; code: string; hodName?: string; hodEmail?: string }>;
    divisions: Array<{ departmentCode: string; yearOfStudy: YearOfStudy; name: string; classTeacherName?: string; roomNumber?: string }>;
    faculty: Array<{ fullName: string; email: string; facultyId: string; departmentCode: string }>;
    students: Array<{ fullName: string; email: string; rollNo: string; departmentCode: string; yearOfStudy: YearOfStudy; divisionName: string }>;
  }) => Promise<void>;

  // Course actions
  addCourse: (course: Omit<Course, 'id' | 'createdAt' | 'status' | 'enrolledCount'>) => Promise<Course>;
  updateCourse: (id: string, updates: Partial<Course>) => Promise<void>;
  
  // Student Enrollment actions
  requestEnrollment: (studentUid: string, studentName: string, studentRollNo: string, studentEmail: string, courseId: string) => Promise<{ success: boolean; message: string }>;
  approveRequest: (requestId: string) => Promise<void>;
  rejectRequest: (requestId: string, reason?: string) => Promise<void>;
  manuallyEnrollStudent: (courseId: string, studentUid: string, studentName: string, studentRollNo: string, studentEmail: string) => Promise<{ success: boolean; message: string }>;
  removeStudentFromCourse: (courseId: string, studentUid: string) => Promise<void>;
  
  // Session & QR actions
  startAttendanceSession: (
    courseId: string, 
    teacherId: string, 
    lectureTopic: string, 
    qrRefreshIntervalSeconds: 3 | 5,
    geofence?: GeoLocationConfig,
    divisionId?: string,
    batch?: string,
    options?: {
      sessionCategory?: 'regular' | 'extra';
      timetableSlotId?: string;
      lectureDate?: string;
      scheduledStartTime?: string;
      scheduledEndTime?: string;
      room?: string;
    }
  ) => Promise<AttendanceSession>;
  cancelScheduledLecture: (slotId: string, date: string, reason: string) => Promise<AttendanceSession>;
  rescheduleLecture: (slotId: string, date: string, rescheduledTo: { date: string; startTime: string; endTime: string; room?: string; reason?: string }) => Promise<AttendanceSession>;
  scheduleExtraLecture: (data: {
    courseId: string;
    divisionId: string;
    batch?: string;
    lectureDate: string;
    startTime: string;
    endTime: string;
    topic: string;
    room?: string;
    qrRefreshIntervalSeconds?: 3 | 5;
    geofence?: GeoLocationConfig;
  }) => Promise<AttendanceSession>;
  getSlotConductStatus: (slot: TimetableSlot, dateStr?: string) => {
    status: LectureConductStatus;
    session?: AttendanceSession;
    cancellationReason?: string;
    isLiveNow: boolean;
    isEligibleForQR: boolean;
    hasEnded?: boolean;
    eligibilityReason?: string;
  };
  updateSessionToken: (sessionId: string, token: string, expiresAt: number) => Promise<void>;
  pauseSession: (sessionId: string) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  endSession: (sessionId: string) => Promise<void>;
  
  // Live attendance verification & recording (with Geofencing coordinates)
  verifyAndRecordAttendance: (
    token: string, 
    studentUid: string, 
    studentName: string, 
    studentRollNo: string, 
    studentCoords?: { latitude: number; longitude: number }
  ) => Promise<{ success: boolean; message: string; courseName?: string; sessionTopic?: string; markedAt?: string; distanceMeters?: number }>;
  
  // Faculty Manual Attendance Override (Offline / Battery Dead / No Smartphone)
  markManualAttendance: (
    sessionId: string,
    studentUid: string,
    studentName: string,
    studentRollNo: string,
    reason?: string
  ) => Promise<AttendanceRecord>;
  removeManualAttendance: (sessionId: string, studentUid: string) => Promise<void>;
  
  // Published Timetable Sync (Populated exclusively by validated CP-SAT Engine publications)
  setPublishedTimetableSlots: (slots: TimetableSlot[]) => Promise<void>;
  dayConfigs: Record<string, { isWorkingDay: boolean; holidayReason?: string }>;
  setDayConfig: (divisionId: string, day: DayOfWeek, isWorkingDay: boolean, holidayReason?: string) => Promise<void>;

  // Correction & manual overrides
  updateAttendanceStatus: (recordId: string, newStatus: 'present' | 'absent' | 'late' | 'excused', reason: string) => Promise<void>;

  // Admin Department & Faculty Management
  addDepartment: (deptName: string) => Promise<void>;
  removeDepartment: (deptName: string) => Promise<void>;
  assignFacultyDepartment: (facultyUid: string, department: string) => Promise<void>;
  removeFaculty: (facultyUid: string) => Promise<void>;

  // 1-Student = 1-Device Binding & Change Requests (Department Teacher Approval)
  deviceChangeRequests: DeviceChangeRequest[];
  requestDeviceChange: (reason: string, newDevice: { deviceId: string; deviceName: string; platform?: string }) => Promise<{ success: boolean; message: string }>;
  approveDeviceChange: (requestId: string, teacherId: string, teacherName: string) => Promise<void>;
  rejectDeviceChange: (requestId: string, teacherId: string, teacherName: string, reason?: string) => Promise<void>;
  resetStudentDevice: (studentUid: string, teacherId: string, teacherName: string) => Promise<void>;
  bindCurrentDevice: (studentUid: string, device: { deviceId: string; deviceName: string; platform?: string }) => Promise<void>;

  // GFM (Guardian Faculty Member) & Agentic AI Workflows
  leaveOdRequests: LeaveOdRequest[];
  gfmCounselingLogs: GfmCounselingLog[];
  agentActionQueue: AgentActionItem[];
  outreachDispatches: GfmOutreachDispatch[];
  submitLeaveOdRequest: (data: {
    category: LeaveOdRequest['category'];
    fromDate: string;
    toDate: string;
    reason: string;
    proofSummary?: string;
  }) => Promise<{ success: boolean; message: string; request?: LeaveOdRequest }>;
  reviewLeaveOdRequest: (
    requestId: string,
    decision: 'approved' | 'rejected',
    teacherId: string,
    teacherName: string,
    reviewerNotes?: string
  ) => Promise<void>;
  addGfmCounselingLog: (log: Omit<GfmCounselingLog, 'id' | 'createdAt'>) => Promise<GfmCounselingLog>;
  updateGfmCounselingLog: (logId: string, updates: Partial<GfmCounselingLog>) => Promise<void>;
  runGfmAgentScan: (teacherUid?: string, teacherName?: string) => Promise<GfmMorningDigest>;
  askSahayakGfmAgent: (prompt: string, teacherUid?: string, teacherName?: string) => Promise<SahayakAgentResponse>;
  claimGfmStudentBatch: (
    divisionId: string,
    count: number,
    teacherUid?: string,
    teacherName?: string
  ) => Promise<{ claimedCount: number; claimedStudents: UserProfile[]; message: string }>;
  releaseGfmStudent: (studentUid: string, teacherUid?: string) => Promise<void>;
  releaseGfmBatch: (teacherUid?: string) => Promise<void>;
  approveAgentAction: (
    actionId: string,
    teacherId: string,
    teacherName: string,
    editedDraftPayload?: Partial<AgentActionDraftPayload>
  ) => Promise<void>;
  dismissAgentAction: (actionId: string, teacherId: string, teacherName: string) => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const currentOrgId = currentUser?.organizationId || 'org_apex_tech';

  const [courses, setCourses] = useState<Course[]>(() => {
    const saved = localStorage.getItem('smartattend_courses');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_COURSES;
  });

  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>(() => {
    const saved = localStorage.getItem('smartattend_enrollments');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_ENROLLMENTS;
  });

  const [requests, setRequests] = useState<EnrollmentRequest[]>(() => {
    const saved = localStorage.getItem('smartattend_requests');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_REQUESTS;
  });

  const [sessions, setSessions] = useState<AttendanceSession[]>(() => {
    const saved = localStorage.getItem('smartattend_sessions');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_SESSIONS;
  });

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    const saved = localStorage.getItem('smartattend_attendance_records');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_ATTENDANCE_RECORDS;
  });

  const [timetable, setTimetable] = useState<TimetableSlot[]>(() => {
    const saved = localStorage.getItem('smartattend_timetable');
    if (saved) {
      try { 
        const parsed = JSON.parse(saved);
        if (parsed.length >= 8) return parsed;
      } catch {}
    }
    return INITIAL_TIMETABLE;
  });

  const [organizationUsers, setOrganizationUsers] = useState<UserProfile[]>(() => {
    const saved = localStorage.getItem('smartattend_all_users');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const seenUids = new Set(parsed.map((u: UserProfile) => u.uid));
          return [...parsed, ...INITIAL_ORGANIZATION_USERS.filter(u => !seenUids.has(u.uid))];
        }
      } catch {}
    }
    return INITIAL_ORGANIZATION_USERS;
  });

  useEffect(() => {
    if (!currentUser?.uid) return;
    setOrganizationUsers(prev => {
      const idx = prev.findIndex(u => u.uid === currentUser.uid);
      if (idx === -1) {
        const next = [currentUser, ...prev];
        try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
        return next;
      }
      return prev;
    });
  }, [currentUser?.uid]);

  const [departments, setDepartments] = useState<Department[]>(() => {
    const saved = localStorage.getItem('smartattend_departments');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_DEPARTMENTS;
  });

  const [divisions, setDivisions] = useState<Division[]>(() => {
    const saved = localStorage.getItem('smartattend_divisions');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_DIVISIONS;
  });

  const [subjectAllocations, setSubjectAllocations] = useState<SubjectAllocation[]>(() => {
    const saved = localStorage.getItem('smartattend_subject_allocations');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return INITIAL_SUBJECT_ALLOCATIONS;
  });

  const [deviceChangeRequests, setDeviceChangeRequests] = useState<DeviceChangeRequest[]>(() => {
    const saved = localStorage.getItem('smartattend_device_requests');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [
      {
        id: 'dreq_demo_101',
        studentUid: 'student_aarav_patel',
        studentName: 'Aarav Patel',
        studentRollNo: '22CS042',
        studentEmail: 'aarav.cs22@college.edu',
        department: 'Computer Engineering',
        departmentId: 'dept_comp',
        divisionId: 'div_comp_te_a',
        divisionName: 'Division A',
        yearOfStudy: 'Third Year',
        oldDeviceId: 'dev_old_samsung_a54',
        oldDeviceName: 'Google Chrome on Android (Samsung Galaxy A54)',
        newDeviceId: 'dev_new_oneplus_12',
        newDeviceName: 'Google Chrome on Android (OnePlus 12)',
        newDevicePlatform: 'Android',
        reason: 'Upgraded to a new phone; old screen was cracked and unresponsive.',
        status: 'pending',
        requestedAt: new Date(Date.now() - 3600000 * 3).toISOString()
      }
    ];
  });

  const [leaveOdRequests, setLeaveOdRequests] = useState<LeaveOdRequest[]>(() => {
    const saved = localStorage.getItem('smartattend_leave_od_requests');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [
      {
        id: 'leave_demo_101',
        organizationId: 'org_apex_tech',
        organizationCode: 'APEX101',
        studentUid: 'student_aarav_patel',
        studentName: 'Aarav Patel',
        studentRollNo: '22CS042',
        studentEmail: 'aarav.cs22@college.edu',
        department: 'Computer Engineering',
        departmentId: 'dept_comp',
        divisionId: 'div_comp_te_a',
        divisionName: 'Division A',
        category: 'hackathon_od',
        fromDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        toDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        reason: 'Selected finalist for Smart India Hackathon regional screening round.',
        proofSummary: 'SIH Official Shortlist Email #SIH-2026-441',
        affectedSlotIds: ['slot_te_mon_1', 'slot_te_mon_2'],
        affectedLectureCount: 2,
        credibilityScore: 95,
        credibilityNotes: ['Supporting proof/reference provided.', 'Impacts 2 scheduled lecture/practical slot(s).'],
        status: 'pending',
        requestedAt: new Date(Date.now() - 3600000 * 2).toISOString()
      }
    ];
  });

  const [gfmCounselingLogs, setGfmCounselingLogs] = useState<GfmCounselingLog[]>(() => {
    const saved = localStorage.getItem('smartattend_gfm_counseling_logs');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [];
  });

  const [agentActionQueue, setAgentActionQueue] = useState<AgentActionItem[]>(() => {
    const saved = localStorage.getItem('smartattend_agent_action_queue');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [];
  });

  const [outreachDispatches, setOutreachDispatches] = useState<GfmOutreachDispatch[]>(() => {
    const saved = localStorage.getItem('smartattend_outreach_dispatches');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return [];
  });

  const [dayConfigs, setDayConfigs] = useState<Record<string, { isWorkingDay: boolean; holidayReason?: string }>>(() => {
    const saved = localStorage.getItem('smartattend_day_configs');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return {
      'div_comp_te_a_Sunday': { isWorkingDay: false, holidayReason: 'Weekly Off' }
    };
  });

  const setDayConfig = async (divisionId: string, day: DayOfWeek, isWorkingDay: boolean, holidayReason?: string) => {
    const key = `${divisionId}_${day}`;
    setDayConfigs(prev => {
      const next = { ...prev, [key]: { isWorkingDay, holidayReason } };
      localStorage.setItem('smartattend_day_configs', JSON.stringify(next));
      return next;
    });
  };

  // Always keep localStorage updated
  useEffect(() => {
    localStorage.setItem('smartattend_courses', JSON.stringify(courses));
    localStorage.setItem('smartattend_enrollments', JSON.stringify(enrollments));
    localStorage.setItem('smartattend_requests', JSON.stringify(requests));
    localStorage.setItem('smartattend_sessions', JSON.stringify(sessions));
    localStorage.setItem('smartattend_attendance_records', JSON.stringify(attendanceRecords));
    localStorage.setItem('smartattend_timetable', JSON.stringify(timetable));
    localStorage.setItem('smartattend_all_users', JSON.stringify(organizationUsers));
    localStorage.setItem('smartattend_departments', JSON.stringify(departments));
    localStorage.setItem('smartattend_divisions', JSON.stringify(divisions));
    localStorage.setItem('smartattend_subject_allocations', JSON.stringify(subjectAllocations));
    localStorage.setItem('smartattend_device_requests', JSON.stringify(deviceChangeRequests));
    localStorage.setItem('smartattend_leave_od_requests', JSON.stringify(leaveOdRequests));
    localStorage.setItem('smartattend_gfm_counseling_logs', JSON.stringify(gfmCounselingLogs));
    localStorage.setItem('smartattend_agent_action_queue', JSON.stringify(agentActionQueue));
    localStorage.setItem('smartattend_outreach_dispatches', JSON.stringify(outreachDispatches));
  }, [courses, enrollments, requests, sessions, attendanceRecords, timetable, organizationUsers, departments, divisions, subjectAllocations, deviceChangeRequests, leaveOdRequests, gfmCounselingLogs, agentActionQueue, outreachDispatches]);

  // Real-time Firestore Sync Listeners
  useEffect(() => {
    if (!isLiveFirebaseConfigured) return;

    // 1. Courses
    const unsubCourses = onSnapshot(collection(db, 'courses'), (snapshot) => {
      const items: Course[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setCourses(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Courses sync notice:', err));

    // 2. Enrollments
    const unsubEnrollments = onSnapshot(collection(db, 'enrollments'), (snapshot) => {
      const items: CourseEnrollment[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setEnrollments(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Enrollments sync notice:', err));

    // 3. Requests
    const unsubRequests = onSnapshot(collection(db, 'enrollmentRequests'), (snapshot) => {
      const items: EnrollmentRequest[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime());
        setRequests(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Requests sync notice:', err));

    // 4. Sessions
    const unsubSessions = onSnapshot(collection(db, 'attendanceSessions'), (snapshot) => {
      const items: AttendanceSession[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime());
        setSessions(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Sessions sync notice:', err));

    // 5. Attendance Records
    const unsubAttendance = onSnapshot(collection(db, 'attendanceRecords'), (snapshot) => {
      const items: AttendanceRecord[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.markedAt || 0).getTime() - new Date(a.markedAt || 0).getTime());
        setAttendanceRecords(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Attendance sync notice:', err));

    // 6. Timetable Slots
    const unsubTimetable = onSnapshot(collection(db, 'timetable'), (snapshot) => {
      const items: TimetableSlot[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setTimetable(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Timetable sync notice:', err));

    // 7. Users Directory
    const unsubUsers = onSnapshot(collection(db, 'users'), (snapshot) => {
      const items: UserProfile[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ uid: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setOrganizationUsers(prev => {
          const ids = new Set(items.map(i => i.uid));
          const localOnly = prev.filter(p => !ids.has(p.uid));
          const merged = [...items, ...localOnly];
          if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
          return merged;
        });
      }
    }, err => console.warn('Users directory sync notice:', err));

    // 8. Departments
    const unsubDepartments = onSnapshot(collection(db, 'departments'), (snapshot) => {
      const items: Department[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setDepartments(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Departments sync notice:', err));

    // 9. Divisions
    const unsubDivisions = onSnapshot(collection(db, 'divisions'), (snapshot) => {
      const items: Division[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setDivisions(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Divisions sync notice:', err));

    // 10. Subject Allocations
    const unsubAllocations = onSnapshot(collection(db, 'subjectAllocations'), (snapshot) => {
      const items: SubjectAllocation[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        setSubjectAllocations(prev => {
          const ids = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !ids.has(p.id));
          return [...items, ...localOnly];
        });
      }
    }, err => console.warn('Subject allocations sync notice:', err));

    // 11. Device Change Requests (Real-time sync to Department Faculty)
    const unsubDeviceRequests = onSnapshot(collection(db, 'deviceChangeRequests'), (snapshot) => {
      const items: DeviceChangeRequest[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime());
        setDeviceChangeRequests(prev => {
          // If local state has 'approved' or 'rejected' and incoming Firestore item is still 'pending' (network in-flight latency), keep the reviewed state
          const merged = items.map(item => {
            const local = prev.find(p => p.id === item.id);
            if (local && (local.status === 'approved' || local.status === 'rejected') && item.status === 'pending') {
              return local;
            }
            return item;
          });
          const firestoreIds = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !firestoreIds.has(p.id));
          const finalResult = [...merged, ...localOnly];
          // Prevent state mutation loops if identical
          if (JSON.stringify(prev) === JSON.stringify(finalResult)) return prev;
          try {
            localStorage.setItem('smartattend_device_requests', JSON.stringify(finalResult));
          } catch {}
          return finalResult;
        });
      }
    }, err => console.warn('Device change requests sync notice:', err));

    // 12. GFM Leave & OD Requests
    const unsubLeaveOd = onSnapshot(collection(db, 'leaveOdRequests'), (snapshot) => {
      const items: LeaveOdRequest[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime());
        setLeaveOdRequests(prev => {
          const firestoreIds = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !firestoreIds.has(p.id));
          const merged = [...items, ...localOnly];
          if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
          try {
            localStorage.setItem('smartattend_leave_od_requests', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }, err => console.warn('Leave/OD sync notice:', err));

    // 13. GFM Counseling Logs
    const unsubCounselingLogs = onSnapshot(collection(db, 'gfmCounselingLogs'), (snapshot) => {
      const items: GfmCounselingLog[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setGfmCounselingLogs(prev => {
          const firestoreIds = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !firestoreIds.has(p.id));
          const merged = [...items, ...localOnly];
          if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
          try {
            localStorage.setItem('smartattend_gfm_counseling_logs', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }, err => console.warn('Counseling logs sync notice:', err));

    // 14. GFM Agent Action Queue
    const unsubAgentQueue = onSnapshot(collection(db, 'agentActionQueue'), (snapshot) => {
      const items: AgentActionItem[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setAgentActionQueue(prev => {
          const firestoreIds = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !firestoreIds.has(p.id));
          const merged = [...items, ...localOnly];
          if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
          try {
            localStorage.setItem('smartattend_agent_action_queue', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }, err => console.warn('Agent action queue sync notice:', err));

    // 15. GFM Parent & HOD Outreach Dispatches
    const unsubOutreach = onSnapshot(collection(db, 'outreachDispatches'), (snapshot) => {
      const items: GfmOutreachDispatch[] = [];
      snapshot.forEach((docSnap) => {
        items.push({ id: docSnap.id, ...(docSnap.data() as any) });
      });
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.sentAt || 0).getTime() - new Date(a.sentAt || 0).getTime());
        setOutreachDispatches(prev => {
          const firestoreIds = new Set(items.map(i => i.id));
          const localOnly = prev.filter(p => !firestoreIds.has(p.id));
          const merged = [...items, ...localOnly];
          if (JSON.stringify(prev) === JSON.stringify(merged)) return prev;
          try {
            localStorage.setItem('smartattend_outreach_dispatches', JSON.stringify(merged));
          } catch {}
          return merged;
        });
      }
    }, err => console.warn('Outreach dispatches sync notice:', err));

    return () => {
      unsubCourses();
      unsubEnrollments();
      unsubRequests();
      unsubSessions();
      unsubAttendance();
      unsubTimetable();
      unsubUsers();
      unsubDepartments();
      unsubDivisions();
      unsubAllocations();
      unsubDeviceRequests();
      unsubLeaveOd();
      unsubCounselingLogs();
      unsubAgentQueue();
      unsubOutreach();
    };
  }, [isLiveFirebaseConfigured]);

  // Synchronize cross-tab and cross-window local state changes (with strict loop-breaking check)
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'smartattend_attendance_records' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setAttendanceRecords(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_sessions' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setSessions(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_device_requests' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setDeviceChangeRequests(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_all_users' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setOrganizationUsers(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_leave_od_requests' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setLeaveOdRequests(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_gfm_counseling_logs' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setGfmCounselingLogs(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_agent_action_queue' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setAgentActionQueue(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
      if (e.key === 'smartattend_outreach_dispatches' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setOutreachDispatches(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Course actions
  const addCourse = async (data: Omit<Course, 'id' | 'createdAt' | 'status' | 'enrolledCount'>) => {
    const courseId = `course_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newCourse: Course = stripUndefined({
      ...data,
      id: courseId,
      createdAt: new Date().toISOString(),
      status: 'active',
      enrolledCount: 0,
      organizationId: data.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: data.organizationCode || currentUser?.organizationCode || 'APEX101'
    });

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'courses', courseId), newCourse);
      }
    } catch (err) {
      console.warn('Firestore setDoc notice:', err);
    }

    setCourses(prev => [newCourse, ...prev.filter(c => c.id !== courseId)]);
    return newCourse;
  };

  const bulkAddCoursesForYear = async (params: {
    departmentId: string;
    yearOfStudy: YearOfStudy;
    semester: string;
    academicYear?: string;
    items: Array<{ courseCode: string; courseName: string; description?: string }>;
  }): Promise<Course[]> => {
    const targetDept = departments.find(d => d.id === params.departmentId);
    const deptName = targetDept?.name || currentUser?.department || 'Engineering';
    const deptCode = targetDept?.code || deptName.slice(0, 4).toUpperCase();
    const orgId = targetDept?.organizationId || userOrgId;
    const orgCode = (targetDept?.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const now = new Date().toISOString();
    const created: Course[] = [];

    for (const item of params.items) {
      const cleanCode = item.courseCode.trim().toUpperCase();
      const cleanName = item.courseName.trim();
      if (!cleanCode || !cleanName) continue;

      const duplicate = courses.find(
        c =>
          (c.departmentId === params.departmentId || c.department === deptName) &&
          c.yearOfStudy === params.yearOfStudy &&
          c.courseCode.toUpperCase() === cleanCode
      );
      if (duplicate) continue;

      const courseId = `course_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const courseObj: Course = stripUndefined({
        id: courseId,
        organizationId: orgId,
        organizationCode: orgCode,
        courseCode: cleanCode,
        courseName: cleanName,
        department: deptName,
        departmentId: params.departmentId,
        departmentCode: deptCode,
        yearOfStudy: params.yearOfStudy,
        semester: params.semester,
        academicYear: params.academicYear || '2026-27',
        teacherId: currentUser?.uid || '',
        teacherName: currentUser?.fullName || 'Department Curriculum',
        description: item.description?.trim() || `${cleanName} (${params.yearOfStudy} • ${params.semester})`,
        createdAt: now,
        status: 'active',
        enrolledCount: 0
      });

      if (isLiveFirebaseConfigured) {
        try {
          await setDoc(doc(db, 'courses', courseId), courseObj);
        } catch (err) {
          console.warn('bulkAddCoursesForYear firestore notice:', err);
        }
      }
      created.push(courseObj);
    }

    if (created.length > 0) {
      setCourses(prev => [...created, ...prev]);
    }
    return created;
  };

  const updateCourse = async (id: string, updates: Partial<Course>) => {
    if (isLiveFirebaseConfigured) {
      await updateDoc(doc(db, 'courses', id), stripUndefined(updates as any));
    }
    setCourses(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const deleteCourse = async (courseId: string) => {
    if (isLiveFirebaseConfigured) {
      try {
        await deleteDoc(doc(db, 'courses', courseId));
      } catch (err) {
        console.warn('deleteCourse firestore notice:', err);
      }
    }
    setCourses(prev => prev.filter(c => c.id !== courseId));
  };

  // Enrollment actions
  const requestEnrollment = async (
    studentUid: string, 
    studentName: string, 
    studentRollNo: string, 
    studentEmail: string, 
    courseId: string
  ) => {
    const course = courses.find(c => c.id === courseId);
    if (!course) return { success: false, message: 'Course not found.' };

    const alreadyEnrolled = enrollments.some(e => e.courseId === courseId && e.studentUid === studentUid && e.status === 'active');
    if (alreadyEnrolled) return { success: false, message: 'You are already enrolled in this course.' };

    const existingPending = requests.some(r => r.courseId === courseId && r.studentId === studentUid && r.status === 'pending');
    if (existingPending) return { success: false, message: 'An enrollment request is already pending for this course.' };

    const reqId = `req_${Date.now()}`;
    const newReq: EnrollmentRequest = {
      id: reqId,
      studentId: studentUid,
      studentName,
      studentRollNo,
      studentEmail,
      courseId,
      courseCode: course.courseCode,
      courseName: course.courseName,
      teacherId: course.teacherId,
      organizationId: course.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: course.organizationCode || currentUser?.organizationCode || 'APEX101',
      status: 'pending',
      requestedAt: new Date().toISOString()
    };

    if (isLiveFirebaseConfigured) {
      await setDoc(doc(db, 'enrollmentRequests', reqId), newReq);
    } else {
      setRequests(prev => [newReq, ...prev]);
    }

    return { success: true, message: 'Enrollment request submitted successfully to instructor.' };
  };

  const approveRequest = async (requestId: string) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;

    const exists = enrollments.some(e => e.courseId === req.courseId && e.studentUid === req.studentId);
    const enrId = `enr_${Date.now()}`;

    if (!exists) {
      const newEnrollment: CourseEnrollment = {
        id: enrId,
        courseId: req.courseId,
        studentUid: req.studentId,
        studentName: req.studentName,
        studentRollNo: req.studentRollNo,
        studentEmail: req.studentEmail,
        enrolledAt: new Date().toISOString(),
        status: 'active'
      };

      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'enrollments', enrId), newEnrollment);
        const course = courses.find(c => c.id === req.courseId);
        if (course) {
          await updateDoc(doc(db, 'courses', req.courseId), {
            enrolledCount: (course.enrolledCount || 0) + 1
          });
        }
      } else {
        setEnrollments(prev => [...prev, newEnrollment]);
        setCourses(prev => prev.map(c => c.id === req.courseId ? { ...c, enrolledCount: (c.enrolledCount || 0) + 1 } : c));
      }
    }

    if (isLiveFirebaseConfigured) {
      await updateDoc(doc(db, 'enrollmentRequests', requestId), {
        status: 'approved',
        reviewedAt: new Date().toISOString()
      });
    } else {
      setRequests(prev => prev.map(r => r.id === requestId ? { ...r, status: 'approved', reviewedAt: new Date().toISOString() } : r));
    }
  };

  const rejectRequest = async (requestId: string, reason?: string) => {
    if (isLiveFirebaseConfigured) {
      await updateDoc(doc(db, 'enrollmentRequests', requestId), {
        status: 'rejected',
        reviewedAt: new Date().toISOString(),
        decisionReason: reason || 'Application criteria not met'
      });
    } else {
      setRequests(prev => prev.map(r => r.id === requestId ? { 
        ...r, 
        status: 'rejected', 
        reviewedAt: new Date().toISOString(),
        decisionReason: reason || 'Application criteria not met'
      } : r));
    }
  };

  const manuallyEnrollStudent = async (
    courseId: string, 
    studentUid: string, 
    studentName: string, 
    studentRollNo: string, 
    studentEmail: string
  ) => {
    const course = courses.find(c => c.id === courseId);
    if (!course) return { success: false, message: 'Course not found.' };

    const exists = enrollments.some(e => e.courseId === courseId && e.studentUid === studentUid && e.status === 'active');
    if (exists) return { success: false, message: 'Student is already enrolled.' };

    const enrId = `enr_${Date.now()}`;
    const newEnrollment: CourseEnrollment = {
      id: enrId,
      courseId,
      studentUid,
      studentName,
      studentRollNo,
      studentEmail,
      enrolledAt: new Date().toISOString(),
      status: 'active'
    };

    if (isLiveFirebaseConfigured) {
      await setDoc(doc(db, 'enrollments', enrId), newEnrollment);
      await updateDoc(doc(db, 'courses', courseId), {
        enrolledCount: (course.enrolledCount || 0) + 1
      });
    } else {
      setEnrollments(prev => [...prev, newEnrollment]);
      setCourses(prev => prev.map(c => c.id === courseId ? { ...c, enrolledCount: (c.enrolledCount || 0) + 1 } : c));
    }

    return { success: true, message: `${studentName} was successfully enrolled.` };
  };

  const removeStudentFromCourse = async (courseId: string, studentUid: string) => {
    const enr = enrollments.find(e => e.courseId === courseId && e.studentUid === studentUid);
    const course = courses.find(c => c.id === courseId);

    if (isLiveFirebaseConfigured && enr) {
      await deleteDoc(doc(db, 'enrollments', enr.id));
      if (course) {
        await updateDoc(doc(db, 'courses', courseId), {
          enrolledCount: Math.max(0, (course.enrolledCount || 1) - 1)
        });
      }
    } else {
      setEnrollments(prev => prev.filter(e => !(e.courseId === courseId && e.studentUid === studentUid)));
      setCourses(prev => prev.map(c => c.id === courseId ? { ...c, enrolledCount: Math.max(0, (c.enrolledCount || 1) - 1) } : c));
    }
  };

  // Faculty Subject Authorization Validation
  const isFacultyAuthorizedForCourse = (
    teacherId: string, 
    courseId: string, 
    divisionId?: string, 
    batch?: string
  ): boolean => {
    if (!teacherId || !courseId) return false;
    
    // Admins have institutional authority to supervise/conduct all courses
    if (currentUser?.role === 'admin') return true;

    // Check 1: Direct course assignment
    const course = courses.find(c => c.id === courseId);
    if (course && (course.teacherId === teacherId || (currentUser?.fullName && course.teacherName === currentUser.fullName))) {
      return true;
    }

    // Check 2: Subject Allocation established by Department Admin
    const hasAllocation = subjectAllocations.some(a => {
      if (a.courseId !== courseId) return false;
      const matchesTeacher = a.teacherId === teacherId || (currentUser?.email && a.teacherEmail === currentUser.email);
      if (!matchesTeacher) return false;
      if (divisionId && a.divisionId && a.divisionId !== divisionId) return false;
      if (batch && a.batch && a.batch !== 'All' && a.batch !== batch) return false;
      return true;
    });

    if (hasAllocation) return true;

    // Check 3: Timetable slot assignment
    const hasSlot = timetable.some(t => {
      if (t.courseId !== courseId) return false;
      const isPrimary = t.teacherId === teacherId;
      const isAdditional = t.additionalTeacherIds?.includes(teacherId);
      if (!isPrimary && !isAdditional) return false;
      if (divisionId && t.divisionId && t.divisionId !== divisionId) return false;
      return true;
    });

    return Boolean(hasSlot);
  };

  // Date and Time calculation helpers for intelligent timetable resolution
  const getTodayDateString = (): string => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  const parseTimeToMinutes = (timeStr: string): number => {
    if (!timeStr) return 0;
    const [h, m] = timeStr.split(':').map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  // Determines real-time conduct status of a timetable slot without penalizing student attendance
  const getSlotConductStatus = (
    slot: TimetableSlot, 
    dateStr?: string
  ): {
    status: LectureConductStatus;
    session?: AttendanceSession;
    cancellationReason?: string;
    isLiveNow: boolean;
    isEligibleForQR: boolean;
    hasEnded?: boolean;
    eligibilityReason?: string;
  } => {
    const targetDate = dateStr || getTodayDateString();
    const today = getTodayDateString();

    // Check if an explicit attendance session, cancellation, or reschedule already exists
    const matchingSession = sessions.find(s => 
      (s.timetableSlotId === slot.id || (s.courseId === slot.courseId && s.divisionId === slot.divisionId && s.scheduledStartTime === slot.startTime)) &&
      (s.lectureDate === targetDate || (s.startedAt && s.startedAt.startsWith(targetDate)))
    );

    if (matchingSession) {
      if (matchingSession.conductStatus === 'CANCELLED') {
        return {
          status: 'CANCELLED',
          session: matchingSession,
          cancellationReason: matchingSession.cancellationReason || 'Lecture cancelled by faculty.',
          isLiveNow: false,
          isEligibleForQR: false,
          eligibilityReason: 'This lecture was explicitly cancelled.'
        };
      }
      if (matchingSession.conductStatus === 'RESCHEDULED') {
        return {
          status: 'RESCHEDULED',
          session: matchingSession,
          cancellationReason: matchingSession.cancellationReason,
          isLiveNow: false,
          isEligibleForQR: false,
          eligibilityReason: 'This lecture was rescheduled.'
        };
      }
      if (matchingSession.status === 'active') {
        return {
          status: 'IN_PROGRESS',
          session: matchingSession,
          isLiveNow: true,
          isEligibleForQR: true,
          eligibilityReason: 'Attendance session currently active and broadcasting.'
        };
      }
      if (matchingSession.status === 'ended') {
        return {
          status: 'COMPLETED',
          session: matchingSession,
          isLiveNow: false,
          isEligibleForQR: false,
          eligibilityReason: 'Attendance session has already been completed for this lecture.'
        };
      }
    }

    // Determine based on slot time
    const now = new Date();
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    const slotStartMinutes = parseTimeToMinutes(slot.startTime);
    const slotEndMinutes = parseTimeToMinutes(slot.endTime);

    const isPastDate = targetDate < today;
    const isFutureDate = targetDate > today;

    if (isPastDate) {
      // Historical slot without attendance conducted -> NOT CONDUCTED (Never marks students absent)
      return {
        status: 'NOT_CONDUCTED',
        isLiveNow: false,
        isEligibleForQR: false,
        eligibilityReason: 'Scheduled time passed without attendance being conducted.'
      };
    }

    if (isFutureDate) {
      return {
        status: 'SCHEDULED',
        isLiveNow: false,
        isEligibleForQR: false,
        eligibilityReason: 'Scheduled for an upcoming date.'
      };
    }

    // Target date is TODAY
    // Allow launching attendance 15 minutes prior to start through the end of the scheduled day
    // so teachers can click "Take Attendance" during class OR right after their class ends.
    const earliestEligible = slotStartMinutes - 15;
    const isLiveNow = currentMinutes >= slotStartMinutes && currentMinutes <= slotEndMinutes;
    const hasEnded = currentMinutes > slotEndMinutes;
    const isEligibleWindow = currentMinutes >= earliestEligible;

    if (isEligibleWindow) {
      return {
        status: isLiveNow ? 'IN_PROGRESS' : 'SCHEDULED',
        isLiveNow,
        hasEnded,
        isEligibleForQR: true,
        eligibilityReason: hasEnded
          ? 'Class ended — ready to mark today’s attendance.'
          : 'Eligible for live QR attendance.'
      };
    }

    // Class is scheduled later today
    return {
      status: 'SCHEDULED',
      isLiveNow: false,
      hasEnded: false,
      isEligibleForQR: currentUser?.role === 'admin', // Admin bypass for preview
      eligibilityReason: `Scheduled for ${slot.startTime}. Take Attendance opens 15 minutes before class.`
    };
  };

  // Session actions with Geofence configuration & strict timetable-based authorization enforcement
  const startAttendanceSession = async (
    courseId: string, 
    teacherId: string, 
    lectureTopic: string, 
    qrRefreshIntervalSeconds: 3 | 5,
    geofence?: GeoLocationConfig,
    divisionId?: string,
    batch?: string,
    options?: {
      sessionCategory?: 'regular' | 'extra';
      timetableSlotId?: string;
      lectureDate?: string;
      scheduledStartTime?: string;
      scheduledEndTime?: string;
      room?: string;
    }
  ) => {
    if (!currentUser) {
      throw new Error('Authentication required to start an attendance session.');
    }

    // Security check: Teacher cannot start session on behalf of another teacher unless admin
    if (currentUser.role !== 'admin' && currentUser.uid !== teacherId) {
      throw new Error('Unauthorized: You cannot start an attendance session on behalf of another faculty member.');
    }

    // Authorization check: Verify faculty is assigned and authorized for this course & division
    const isAuthorized = isFacultyAuthorizedForCourse(teacherId, courseId, divisionId, batch);
    if (!isAuthorized) {
      throw new Error('Unauthorized: You are not assigned to conduct attendance for this subject.');
    }

    // Timetable-based QR check for regular sessions
    if (options?.timetableSlotId && options.sessionCategory !== 'extra') {
      const slot = timetable.find(t => t.id === options.timetableSlotId);
      if (slot) {
        const slotCheck = getSlotConductStatus(slot, options.lectureDate);
        if (slotCheck.status === 'COMPLETED') {
          throw new Error('Duplicate Session Prevented: Attendance has already been completed for this scheduled lecture today.');
        }
        if (slotCheck.status === 'CANCELLED') {
          throw new Error('Lecture Cancelled: This scheduled lecture was marked as cancelled.');
        }
        if (!slotCheck.isEligibleForQR && currentUser.role !== 'admin') {
          throw new Error(`Schedule Restriction: ${slotCheck.eligibilityReason || 'This lecture slot is not currently eligible for attendance.'}`);
        }
      }
    }

    const course = courses.find(c => c.id === courseId);
    const div = divisionId ? divisions.find(d => d.id === divisionId) : undefined;
    const sessId = `sess_${Date.now()}`;
    const newSession: AttendanceSession = {
      id: sessId,
      courseId,
      courseCode: course?.courseCode || 'CRS',
      courseName: course?.courseName || 'Lecture Session',
      teacherId,
      teacherName: currentUser.fullName,
      lectureTopic: lectureTopic.trim() || 'Scheduled Lecture',
      startedAt: new Date().toISOString(),
      status: 'active',
      conductStatus: 'IN_PROGRESS',
      sessionCategory: options?.sessionCategory || 'regular',
      isExtraLecture: options?.sessionCategory === 'extra',
      timetableSlotId: options?.timetableSlotId,
      lectureDate: options?.lectureDate || getTodayDateString(),
      scheduledStartTime: options?.scheduledStartTime,
      scheduledEndTime: options?.scheduledEndTime,
      room: options?.room,
      qrRefreshIntervalSeconds,
      totalPresent: 0,
      createdAt: new Date().toISOString(),
      organizationId: course?.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: course?.organizationCode || currentUser?.organizationCode || 'APEX101',
      departmentId: course?.departmentId || div?.departmentId,
      departmentName: course?.department || div?.departmentName,
      academicYear: course?.academicYear || div?.academicYear || '2026–27',
      yearOfStudy: course?.yearOfStudy || div?.yearOfStudy,
      semester: course?.semester,
      divisionId: divisionId || course?.divisionId,
      divisionName: div?.name || course?.divisionName,
      batch: batch || 'All',
      ...(geofence ? { geofence } : {})
    };

    // Always update in-memory state and localStorage immediately
    setSessions(prev => [newSession, ...prev]);
    try {
      const saved = localStorage.getItem('smartattend_sessions');
      const list = saved ? JSON.parse(saved) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify([newSession, ...list.filter((s: any) => s.id !== sessId)]));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceSessions', sessId), newSession);
      } catch (err) {
        console.warn('Firestore setDoc notice for attendanceSessions (fallback to local state):', err);
      }
    }

    return newSession;
  };

  // Faculty Cancellation of a Scheduled Lecture with Reason (Students not marked absent)
  const cancelScheduledLecture = async (
    slotId: string, 
    date: string, 
    reason: string
  ): Promise<AttendanceSession> => {
    if (!currentUser) throw new Error('Authentication required.');

    const slot = timetable.find(t => t.id === slotId);
    if (!slot) throw new Error('Timetable slot not found.');

    const isOwner = slot.teacherId === currentUser.uid || 
      slot.additionalTeacherIds?.includes(currentUser.uid) || 
      currentUser.role === 'admin';
    if (!isOwner) throw new Error('Unauthorized: You can only cancel your own scheduled lectures.');

    const course = courses.find(c => c.id === slot.courseId);
    const div = slot.divisionId ? divisions.find(d => d.id === slot.divisionId) : undefined;
    const sessId = `sess_cancel_${slot.id}_${date.replace(/[^0-9]/g, '')}`;

    const cancelRecord: AttendanceSession = {
      id: sessId,
      courseId: slot.courseId || '',
      courseCode: slot.courseCode || course?.courseCode || 'CRS',
      courseName: slot.courseName || course?.courseName || 'Lecture Session',
      teacherId: currentUser.uid,
      teacherName: currentUser.fullName,
      lectureTopic: slot.notes || 'Scheduled Lecture',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      status: 'ended',
      conductStatus: 'CANCELLED',
      sessionCategory: 'regular',
      timetableSlotId: slot.id,
      lectureDate: date,
      scheduledStartTime: slot.startTime,
      scheduledEndTime: slot.endTime,
      room: slot.room,
      cancellationReason: reason.trim() || 'Faculty officially unavailable / on approved institutional leave.',
      qrRefreshIntervalSeconds: 3,
      totalPresent: 0,
      createdAt: new Date().toISOString(),
      organizationId: slot.organizationId || currentUser.organizationId || 'org_apex_tech',
      organizationCode: slot.organizationCode || currentUser.organizationCode || 'APEX101',
      divisionId: slot.divisionId,
      divisionName: slot.divisionName || div?.name,
      departmentId: slot.departmentId,
      departmentName: slot.department,
      academicYear: slot.academicYear || '2026–27',
      yearOfStudy: slot.yearOfStudy,
      semester: slot.semester
    };

    setSessions(prev => [cancelRecord, ...prev.filter(s => s.id !== sessId)]);
    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceSessions', sessId), cancelRecord);
      } catch (err) {
        console.warn('cancelScheduledLecture setDoc notice:', err);
      }
    }

    return cancelRecord;
  };

  // Faculty Rescheduling of a Scheduled Lecture with Notification Reason
  const rescheduleLecture = async (
    slotId: string, 
    date: string, 
    rescheduledTo: { date: string; startTime: string; endTime: string; room?: string; reason?: string }
  ): Promise<AttendanceSession> => {
    if (!currentUser) throw new Error('Authentication required.');

    const slot = timetable.find(t => t.id === slotId);
    if (!slot) throw new Error('Timetable slot not found.');

    const isOwner = slot.teacherId === currentUser.uid || 
      slot.additionalTeacherIds?.includes(currentUser.uid) || 
      currentUser.role === 'admin';
    if (!isOwner) throw new Error('Unauthorized: You can only reschedule your own scheduled lectures.');

    const course = courses.find(c => c.id === slot.courseId);
    const div = slot.divisionId ? divisions.find(d => d.id === slot.divisionId) : undefined;
    const sessId = `sess_resched_${slot.id}_${date.replace(/[^0-9]/g, '')}`;

    const reschedRecord: AttendanceSession = {
      id: sessId,
      courseId: slot.courseId || '',
      courseCode: slot.courseCode || course?.courseCode || 'CRS',
      courseName: slot.courseName || course?.courseName || 'Lecture Session',
      teacherId: currentUser.uid,
      teacherName: currentUser.fullName,
      lectureTopic: slot.notes || 'Scheduled Lecture',
      startedAt: new Date().toISOString(),
      endedAt: new Date().toISOString(),
      status: 'ended',
      conductStatus: 'RESCHEDULED',
      sessionCategory: 'regular',
      timetableSlotId: slot.id,
      lectureDate: date,
      scheduledStartTime: slot.startTime,
      scheduledEndTime: slot.endTime,
      room: slot.room,
      cancellationReason: rescheduledTo.reason || `Rescheduled to ${rescheduledTo.date} (${rescheduledTo.startTime}–${rescheduledTo.endTime})`,
      rescheduledTo,
      qrRefreshIntervalSeconds: 3,
      totalPresent: 0,
      createdAt: new Date().toISOString(),
      organizationId: slot.organizationId || currentUser.organizationId || 'org_apex_tech',
      organizationCode: slot.organizationCode || currentUser.organizationCode || 'APEX101',
      divisionId: slot.divisionId,
      divisionName: slot.divisionName || div?.name,
      departmentId: slot.departmentId,
      departmentName: slot.department,
      academicYear: slot.academicYear || '2026–27',
      yearOfStudy: slot.yearOfStudy,
      semester: slot.semester
    };

    setSessions(prev => [reschedRecord, ...prev.filter(s => s.id !== sessId)]);
    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceSessions', sessId), reschedRecord);
      } catch (err) {
        console.warn('rescheduleLecture setDoc notice:', err);
      }
    }

    return reschedRecord;
  };

  // Schedule and Launch an Extra Lecture (Manual Scheduling without modifying official timetable)
  const scheduleExtraLecture = async (data: {
    courseId: string;
    divisionId: string;
    batch?: string;
    lectureDate: string;
    startTime: string;
    endTime: string;
    topic: string;
    room?: string;
    qrRefreshIntervalSeconds?: 3 | 5;
    geofence?: GeoLocationConfig;
  }): Promise<AttendanceSession> => {
    if (!currentUser) throw new Error('Authentication required.');

    // 1. Authorization check: Course and division must be allocated to logged-in faculty (or admin)
    const isAuthorized = isFacultyAuthorizedForCourse(currentUser.uid, data.courseId, data.divisionId, data.batch);
    if (!isAuthorized) {
      throw new Error('Unauthorized: You can only conduct extra lectures for subjects and divisions allocated to you by your Department Admin.');
    }

    // 2. Validate time boundaries
    if (data.startTime >= data.endTime) {
      throw new Error('Invalid Time Window: Start time must be strictly earlier than end time.');
    }

    // 3. Prevent duplicate active extra lecture for same teacher + course + date + start time
    const existing = sessions.find(s => 
      s.isExtraLecture && 
      s.teacherId === currentUser.uid && 
      s.courseId === data.courseId && 
      s.divisionId === data.divisionId && 
      s.lectureDate === data.lectureDate &&
      s.scheduledStartTime === data.startTime &&
      s.status !== 'ended'
    );
    if (existing) {
      throw new Error('Duplicate Extra Lecture: An extra lecture session is already active or scheduled for this time.');
    }

    const course = courses.find(c => c.id === data.courseId);
    const div = divisions.find(d => d.id === data.divisionId);
    const sessId = `sess_extra_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const extraSession: AttendanceSession = {
      id: sessId,
      courseId: data.courseId,
      courseCode: course?.courseCode || 'CRS',
      courseName: course?.courseName || 'Extra Lecture',
      teacherId: currentUser.uid,
      teacherName: currentUser.fullName,
      lectureTopic: `[EXTRA LECTURE] ${data.topic.trim() || 'Additional Academic Session'}`,
      startedAt: new Date().toISOString(),
      status: 'active',
      conductStatus: 'IN_PROGRESS',
      sessionCategory: 'extra',
      isExtraLecture: true,
      lectureDate: data.lectureDate,
      scheduledStartTime: data.startTime,
      scheduledEndTime: data.endTime,
      room: data.room || 'Classroom Hall',
      qrRefreshIntervalSeconds: data.qrRefreshIntervalSeconds || 3,
      totalPresent: 0,
      createdAt: new Date().toISOString(),
      organizationId: course?.organizationId || currentUser.organizationId || 'org_apex_tech',
      organizationCode: course?.organizationCode || currentUser.organizationCode || 'APEX101',
      divisionId: data.divisionId,
      divisionName: div?.name || course?.divisionName,
      batch: data.batch || 'All',
      departmentId: course?.departmentId || div?.departmentId,
      departmentName: course?.department || div?.departmentName,
      academicYear: course?.academicYear || div?.academicYear || '2026–27',
      yearOfStudy: course?.yearOfStudy || div?.yearOfStudy,
      semester: course?.semester,
      ...(data.geofence ? { geofence: data.geofence } : {})
    };

    setSessions(prev => [extraSession, ...prev]);
    try {
      const saved = localStorage.getItem('smartattend_sessions');
      const list = saved ? JSON.parse(saved) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify([extraSession, ...list.filter((s: any) => s.id !== sessId)]));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceSessions', sessId), extraSession);
      } catch (err) {
        console.warn('scheduleExtraLecture setDoc notice:', err);
      }
    }

    return extraSession;
  };

  const updateSessionToken = async (sessionId: string, token: string, expiresAt: number) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session && currentUser?.role !== 'admin' && session.teacherId !== currentUser?.uid) {
      console.warn(`[SECURITY] Blocked unauthorized token update on session ${sessionId} by ${currentUser?.uid}`);
      return;
    }

    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, currentQrToken: token, tokenExpiresAt: expiresAt } : s));
    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), {
          currentQrToken: token,
          tokenExpiresAt: expiresAt
        });
      } catch (err) {
        console.warn('Firestore updateDoc notice for session token (fallback to local state):', err);
      }
    }
  };

  const pauseSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session && currentUser?.role !== 'admin' && session.teacherId !== currentUser?.uid) {
      throw new Error('Unauthorized: You can only control your own attendance sessions.');
    }

    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, status: 'paused' } : s));
    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { status: 'paused' });
      } catch (err) {
        console.warn('Firestore updateDoc notice for pause session (fallback to local state):', err);
      }
    }
  };

  const resumeSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session && currentUser?.role !== 'admin' && session.teacherId !== currentUser?.uid) {
      throw new Error('Unauthorized: You can only control your own attendance sessions.');
    }

    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, status: 'active' } : s));
    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { status: 'active' });
      } catch (err) {
        console.warn('Firestore updateDoc notice for resume session (fallback to local state):', err);
      }
    }
  };

  const endSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session && currentUser?.role !== 'admin' && session.teacherId !== currentUser?.uid) {
      throw new Error('Unauthorized: You can only end your own attendance sessions.');
    }

    const sessionPresentCount = attendanceRecords.filter(r => r.sessionId === sessionId && r.status === 'present').length;
    const finalTotalPresent = Math.max(session?.totalPresent || 0, sessionPresentCount);

    setSessions(prev => prev.map(s => s.id === sessionId ? { 
      ...s, 
      status: 'ended', 
      conductStatus: 'COMPLETED',
      totalPresent: finalTotalPresent,
      endedAt: new Date().toISOString() 
    } : s));

    try {
      const saved = localStorage.getItem('smartattend_sessions');
      if (saved) {
        const list: AttendanceSession[] = JSON.parse(saved);
        localStorage.setItem('smartattend_sessions', JSON.stringify(
          list.map(s => s.id === sessionId ? {
            ...s,
            status: 'ended',
            conductStatus: 'COMPLETED',
            totalPresent: finalTotalPresent,
            endedAt: new Date().toISOString()
          } : s)
        ));
      }
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { 
          status: 'ended', 
          conductStatus: 'COMPLETED',
          totalPresent: finalTotalPresent,
          endedAt: new Date().toISOString() 
        });
      } catch (err) {
        console.warn('Firestore updateDoc notice for end session (fallback to local state):', err);
      }
    }
  };

  // Real-time verification with GPS Geofencing
  const verifyAndRecordAttendance = async (
    token: string, 
    studentUid: string, 
    studentName: string, 
    studentRollNo: string,
    studentCoords?: { latitude: number; longitude: number }
  ) => {
    if (!token || !token.startsWith('SA_TOKEN::')) {
      return { success: false, message: 'Invalid QR code format. Please scan an authentic SmartAttend QR code.' };
    }

    const parts = token.split('::');
    if (parts.length < 4) {
      return { success: false, message: 'Malformed QR code data.' };
    }

    const [, sessionId, tokenTimestampStr] = parts;
    const tokenTime = parseInt(tokenTimestampStr, 10);
    const now = Date.now();

    // 0. Resolve session (In-memory -> localStorage -> Firestore direct fetch fallback)
    let session = sessions.find(s => s.id === sessionId);
    if (!session) {
      try {
        const saved = localStorage.getItem('smartattend_sessions');
        if (saved) {
          const parsed: AttendanceSession[] = JSON.parse(saved);
          session = parsed.find((s: AttendanceSession) => s.id === sessionId);
        }
      } catch {}
    }

    if (!session && isLiveFirebaseConfigured) {
      try {
        const snap = await getDoc(doc(db, 'attendanceSessions', sessionId));
        if (snap.exists()) {
          session = { id: snap.id, ...(snap.data() as any) };
        }
      } catch (e) {
        console.warn('Direct fetch session in verify notice:', e);
      }
    }

    if (!session) {
      return { success: false, message: 'Attendance session not found or has expired.' };
    }

    if (session.status === 'ended') {
      return { success: false, message: 'This attendance session has ended. Submissions are closed.' };
    }

    if (session.status === 'paused') {
      return { success: false, message: 'The attendance session is temporarily paused by the instructor.' };
    }

    // 1. Server-Side Expiry Check
    const maxAllowedAgeMs = (session.qrRefreshIntervalSeconds * 1000) + 3500;
    if (now - tokenTime > maxAllowedAgeMs) {
      return { 
        success: false, 
        message: 'QR code has expired. Please point your camera at the newly refreshed QR code on screen.' 
      };
    }

    // 2. Geofence Perimeter Validation
    let distanceMeters: number | undefined;
    if (session.geofence?.enabled) {
      if (!studentCoords) {
        return {
          success: false,
          message: 'GPS location is required for this lecture. Please enable location permissions on your device.'
        };
      }

      distanceMeters = calculateDistanceMeters(
        session.geofence.latitude,
        session.geofence.longitude,
        studentCoords.latitude,
        studentCoords.longitude
      );

      if (distanceMeters > session.geofence.radiusMeters) {
        return {
          success: false,
          message: `Location check failed: You are ${distanceMeters}m away from the classroom perimeter (Maximum allowed: ${session.geofence.radiusMeters}m). Attendance rejected.`,
          distanceMeters
        };
      }
    }

    // 3. Enrollment Check
    const isEnrolled = enrollments.some(e => e.courseId === session.courseId && e.studentUid === studentUid && e.status === 'active');
    const isDivisionMatch = Boolean(
      (session.divisionId && currentUser?.divisionId === session.divisionId) ||
      (session.divisionName && currentUser?.divisionName === session.divisionName)
    );
    if (!isEnrolled && !isDivisionMatch && currentUser?.role === 'student') {
      return { 
        success: false, 
        message: `You are not enrolled in ${session.courseCode}. Please submit an enrollment request first.` 
      };
    }

    // 4. Idempotency Check
    const alreadyMarked = attendanceRecords.some(r => r.sessionId === sessionId && r.studentUid === studentUid);
    if (alreadyMarked) {
      return { 
        success: false, 
        message: 'Attendance already marked! Your presence for this session is already recorded.' 
      };
    }

    // 5. Record Attendance
    const markedAt = new Date().toISOString();
    const recordId = `rec_${sessionId}_${studentUid}`;

    // Clean coordinates: only include distanceMeters if it's an actual number (never undefined)
    const studentCoordinates = studentCoords ? {
      latitude: studentCoords.latitude,
      longitude: studentCoords.longitude,
      ...(typeof distanceMeters === 'number' && !isNaN(distanceMeters) ? { distanceMeters } : {})
    } : undefined;

    const newRecord: AttendanceRecord = {
      id: recordId,
      organizationId: session.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: session.organizationCode || currentUser?.organizationCode || 'APEX101',
      sessionId,
      courseId: session.courseId,
      studentUid,
      studentName: studentName || currentUser?.fullName || 'Student',
      studentRollNo: studentRollNo || currentUser?.studentId || currentUser?.rollNo || 'N/A',
      markedAt,
      status: 'present',
      source: 'qr_scan',
      verified: true,
      ...(studentCoordinates ? { studentCoordinates } : {})
    };

    const cleanRecord = stripUndefined(newRecord);

    // Update in-memory state and localStorage immediately
    setAttendanceRecords(prev => [cleanRecord, ...prev.filter(r => r.id !== recordId)]);
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, totalPresent: (s.totalPresent || 0) + 1 } : s));

    try {
      const savedRecs = localStorage.getItem('smartattend_attendance_records');
      const list: AttendanceRecord[] = savedRecs ? JSON.parse(savedRecs) : [];
      localStorage.setItem('smartattend_attendance_records', JSON.stringify([cleanRecord, ...list.filter(r => r.id !== recordId)]));
    } catch {}

    try {
      const savedSess = localStorage.getItem('smartattend_sessions');
      const sList: AttendanceSession[] = savedSess ? JSON.parse(savedSess) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify(
        sList.map(s => s.id === sessionId ? { ...s, totalPresent: (s.totalPresent || 0) + 1 } : s)
      ));
    } catch {}

    // Cloud Firestore Sync (Atomic and resilient with error reporting)
    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceRecords', recordId), cleanRecord);
      } catch (err: any) {
        console.error('CRITICAL: Firestore setDoc failed in verifyAndRecordAttendance:', err);
        return {
          success: false,
          message: `Cloud sync notice: ${err.message || 'Failed to save attendance record to Firestore.'}`
        };
      }

      try {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), {
          totalPresent: (session.totalPresent || 0) + 1
        });
      } catch (err) {
        console.warn('Firestore updateDoc notice for attendanceSessions totalPresent:', err);
      }
    }

    return { 
      success: true, 
      message: session.geofence?.enabled 
        ? `Attendance verified! Physical presence confirmed (${distanceMeters}m from instructor).`
        : 'Attendance recorded successfully!', 
      courseName: `${session.courseCode} — ${session.courseName}`,
      sessionTopic: session.lectureTopic,
      markedAt,
      distanceMeters
    };
  };

  // Faculty Manual Attendance Override (For students with dead phone battery / no phone / technical difficulty)
  const markManualAttendance = async (
    sessionId: string,
    studentUid: string,
    studentName: string,
    studentRollNo: string,
    reason?: string
  ): Promise<AttendanceRecord> => {
    const session = sessions.find(s => s.id === sessionId);
    const markedAt = new Date().toISOString();
    const recordId = `rec_${sessionId}_${studentUid}`;

    // If student already has a record in this session
    const existing = attendanceRecords.find(r => r.sessionId === sessionId && r.studentUid === studentUid);
    if (existing) {
      if (existing.status !== 'present') {
        const updatedRecord: AttendanceRecord = {
          ...existing,
          status: 'present',
          source: 'manual_teacher',
          markedAt
        };
        setAttendanceRecords(prev => prev.map(r => r.id === existing.id ? updatedRecord : r));
        try {
          const savedRecs = localStorage.getItem('smartattend_attendance_records');
          const list: AttendanceRecord[] = savedRecs ? JSON.parse(savedRecs) : [];
          localStorage.setItem('smartattend_attendance_records', JSON.stringify(list.map(r => r.id === existing.id ? updatedRecord : r)));
        } catch {}
        if (isLiveFirebaseConfigured) {
          try {
            await updateDoc(doc(db, 'attendanceRecords', existing.id), updatedRecord as any);
          } catch (err) {
            console.warn('Firestore markManualAttendance update error:', err);
          }
        }
        return updatedRecord;
      }
      return existing;
    }

    const newRecord: AttendanceRecord = {
      id: recordId,
      organizationId: session?.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: session?.organizationCode || currentUser?.organizationCode || 'APEX101',
      sessionId,
      courseId: session?.courseId || '',
      studentUid,
      studentName,
      studentRollNo,
      markedAt,
      status: 'present',
      source: 'manual_teacher',
      verified: true
    };
    const cleanRecord = stripUndefined(newRecord);

    setAttendanceRecords(prev => [newRecord, ...prev]);
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, totalPresent: (s.totalPresent || 0) + 1 } : s));

    try {
      const savedRecs = localStorage.getItem('smartattend_attendance_records');
      const list: AttendanceRecord[] = savedRecs ? JSON.parse(savedRecs) : [];
      localStorage.setItem('smartattend_attendance_records', JSON.stringify([newRecord, ...list]));

      const savedSess = localStorage.getItem('smartattend_sessions');
      const sList: AttendanceSession[] = savedSess ? JSON.parse(savedSess) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify(
        sList.map(s => s.id === sessionId ? { ...s, totalPresent: (s.totalPresent || 0) + 1 } : s)
      ));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'attendanceRecords', recordId), cleanRecord);
        if (session) {
          await updateDoc(doc(db, 'attendanceSessions', sessionId), {
            totalPresent: (session.totalPresent || 0) + 1
          });
        }
      } catch (err) {
        console.warn('Firestore write error in markManualAttendance:', err);
      }
    }

    return newRecord;
  };

  const removeManualAttendance = async (sessionId: string, studentUid: string): Promise<void> => {
    const existing = attendanceRecords.find(r => r.sessionId === sessionId && r.studentUid === studentUid);
    if (!existing) return;

    setAttendanceRecords(prev => prev.filter(r => r.id !== existing.id));
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, totalPresent: Math.max(0, (s.totalPresent || 1) - 1) } : s));

    try {
      const savedRecs = localStorage.getItem('smartattend_attendance_records');
      const list: AttendanceRecord[] = savedRecs ? JSON.parse(savedRecs) : [];
      localStorage.setItem('smartattend_attendance_records', JSON.stringify(list.filter(r => r.id !== existing.id)));

      const savedSess = localStorage.getItem('smartattend_sessions');
      const sList: AttendanceSession[] = savedSess ? JSON.parse(savedSess) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify(
        sList.map(s => s.id === sessionId ? { ...s, totalPresent: Math.max(0, (s.totalPresent || 1) - 1) } : s)
      ));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await deleteDoc(doc(db, 'attendanceRecords', existing.id));
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
          await updateDoc(doc(db, 'attendanceSessions', sessionId), {
            totalPresent: Math.max(0, (session.totalPresent || 1) - 1)
          });
        }
      } catch (err) {
        console.warn('Firestore delete error in removeManualAttendance:', err);
      }
    }
  };

  // Auto-upsert SubjectAllocation authorizations from published timetable slots so
  // Teacher Dashboard ("My Courses"), Today's Agenda & Take Attendance unlock immediately.
  const syncAllocationsFromTimetableSlots = async (slots: TimetableSlot[]): Promise<number> => {
    const teachingSlots = slots.filter(
      s => s.sessionType !== 'break' && s.courseId && s.teacherId && s.divisionId
    );
    if (teachingSlots.length === 0) return 0;

    // Group weekly hours per (courseId, teacherId, divisionId, batch)
    const grouped = new Map<string, { slot: TimetableSlot; hours: number }>();
    for (const s of teachingSlots) {
      const batchKey = s.batch && s.batch.trim() ? s.batch.trim() : 'All';
      const key = `${s.divisionId}__${s.courseId}__${s.teacherId}__${batchKey}`;
      const prev = grouped.get(key);
      grouped.set(key, {
        slot: s,
        hours: (prev?.hours || 0) + (s.sessionType === 'practical' ? 2 : 1)
      });
    }

    const toCreate: SubjectAllocation[] = [];
    const now = new Date().toISOString();

    for (const { slot, hours } of grouped.values()) {
      const targetDiv = divisions.find(d => d.id === slot.divisionId);
      const targetCourse = courses.find(c => c.id === slot.courseId);
      const targetTeacher = organizationUsers.find(u => u.uid === slot.teacherId);
      const batchKey = slot.batch && slot.batch.trim() ? slot.batch.trim() : 'All';

      const exists = subjectAllocations.some(
        a =>
          a.divisionId === slot.divisionId &&
          a.courseId === slot.courseId &&
          a.teacherId === slot.teacherId &&
          (a.batch || 'All') === batchKey
      );
      if (exists) continue;

      const allocId = `alloc_tt_${slot.divisionId}_${slot.courseId}_${slot.teacherId}_${batchKey}`.replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );

      const newAlloc: SubjectAllocation = stripUndefined({
        id: allocId,
        organizationId: slot.organizationId || targetDiv?.organizationId || userOrgId,
        organizationCode: slot.organizationCode || targetDiv?.organizationCode || userOrgCode || 'APEX101',
        courseId: slot.courseId,
        courseCode: slot.courseCode || targetCourse?.courseCode || 'SUB',
        courseName: slot.courseName || targetCourse?.courseName || 'Subject',
        teacherId: slot.teacherId,
        teacherName: slot.teacherName || targetTeacher?.fullName || 'Faculty',
        teacherEmail: targetTeacher?.email,
        departmentId: targetDiv?.departmentId || targetCourse?.departmentId,
        departmentName: targetDiv?.departmentName || slot.department || targetCourse?.department || 'Engineering',
        yearOfStudy: slot.yearOfStudy || targetDiv?.yearOfStudy || targetCourse?.yearOfStudy,
        divisionId: slot.divisionId!,
        divisionName: slot.divisionName || targetDiv?.name || 'Division A',
        academicYear: targetDiv?.academicYear || targetCourse?.academicYear || '2026-27',
        semester: targetCourse?.semester || 'Semester 1',
        batch: batchKey,
        weeklyHours: hours,
        assignedBy: currentUser?.uid || 'timetable_auto_sync',
        assignedAt: now,
        status: 'active'
      });

      toCreate.push(newAlloc);
    }

    if (toCreate.length > 0) {
      if (isLiveFirebaseConfigured) {
        try {
          const batch = writeBatch(db);
          toCreate.forEach(a => batch.set(doc(db, 'subjectAllocations', a.id), a, { merge: true }));
          await batch.commit();
        } catch (err) {
          console.warn('syncAllocationsFromTimetableSlots firestore notice:', err);
        }
      }
      setSubjectAllocations(prev => {
        const createdIds = new Set(toCreate.map(a => a.id));
        const next = [...toCreate, ...prev.filter(a => !createdIds.has(a.id))];
        try { localStorage.setItem('smartattend_allocations', JSON.stringify(next)); } catch {}
        return next;
      });
    }

    return toCreate.length;
  };

  // Save & Publish Timetable for a Single Division (preserves other divisions' schedules)
  const saveAndPublishDivisionTimetable = async (
    divisionId: string,
    divisionSlots: TimetableSlot[]
  ): Promise<{ syncedAllocationsCount: number }> => {
    const cleanSlots = divisionSlots.map(s =>
      stripUndefined({
        ...s,
        divisionId,
        organizationId: s.organizationId || currentUser?.organizationId || userOrgId,
        organizationCode: s.organizationCode || currentUser?.organizationCode || userOrgCode || 'APEX101',
        status: 'published' as const
      })
    );

    const existingForDiv = timetable.filter(t => t.divisionId === divisionId);
    const remainingSlots = timetable.filter(t => t.divisionId !== divisionId);
    const nextAll = [...remainingSlots, ...cleanSlots];

    setTimetable(nextAll);
    try {
      localStorage.setItem('smartattend_timetable', JSON.stringify(nextAll));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        const batch = writeBatch(db);
        existingForDiv.forEach(s => batch.delete(doc(db, 'timetable', s.id)));
        cleanSlots.forEach(s => batch.set(doc(db, 'timetable', s.id), s));
        await batch.commit();
      } catch (err) {
        console.warn('saveAndPublishDivisionTimetable firestore notice:', err);
      }
    }

    const syncedAllocationsCount = await syncAllocationsFromTimetableSlots(cleanSlots);
    return { syncedAllocationsCount };
  };

  // Sync Published Timetable Version into ERP Active Schedule
  // Ensures Live Attendance, Teacher Agenda, Student Schedule & GFM Free-Slot Finder reflect CP-SAT published output.
  const setPublishedTimetableSlots = async (publishedSlots: TimetableSlot[]) => {
    const cleanSlots = publishedSlots.map(s =>
      stripUndefined({
        ...s,
        organizationId: s.organizationId || currentUser?.organizationId || 'org_apex_tech',
        organizationCode: s.organizationCode || currentUser?.organizationCode || 'APEX101',
        status: 'published' as const
      })
    );

    const otherOrgSlots = timetable.filter(
      t => (t.organizationId || 'org_apex_tech') !== (currentUser?.organizationId || 'org_apex_tech')
    );
    const nextAll = [...otherOrgSlots, ...cleanSlots];

    setTimetable(nextAll);
    try {
      localStorage.setItem('smartattend_timetable', JSON.stringify(nextAll));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        const batch = writeBatch(db);
        const existingScoped = timetable.filter(
          t => (t.organizationId || 'org_apex_tech') === (currentUser?.organizationId || 'org_apex_tech')
        );
        existingScoped.forEach(s => batch.delete(doc(db, 'timetable', s.id)));
        cleanSlots.forEach(s => batch.set(doc(db, 'timetable', s.id), s));
        await batch.commit();
      } catch (err) {
        console.warn('Firestore setPublishedTimetableSlots notice:', err);
      }
    }

    await syncAllocationsFromTimetableSlots(cleanSlots);
  };

  const updateAttendanceStatus = async (recordId: string, newStatus: 'present' | 'absent' | 'late' | 'excused', reason: string) => {
    const record = attendanceRecords.find(r => r.id === recordId);
    if (record) {
      const session = sessions.find(s => s.id === record.sessionId);
      if (session && currentUser?.role !== 'admin' && session.teacherId !== currentUser?.uid) {
        throw new Error('Unauthorized: You can only modify attendance records for your own sessions.');
      }
    }

    if (isLiveFirebaseConfigured) {
      await updateDoc(doc(db, 'attendanceRecords', recordId), { status: newStatus });
    } else {
      setAttendanceRecords(prev => prev.map(r => r.id === recordId ? { ...r, status: newStatus } : r));
    }
    console.info(`[AUDIT] Record ${recordId} changed to ${newStatus}. Reason: ${reason}`);
  };

  // Admin Department & Faculty Management
  const addDepartment = async (deptName: string) => {
    const cleanDept = deptName.trim();
    if (!cleanDept) return;
    try {
      const currentOrgData = localStorage.getItem('smartattend_current_org');
      const org = currentOrgData ? JSON.parse(currentOrgData) : null;
      if (org) {
        const currentDepts = org.departments || [];
        if (!currentDepts.includes(cleanDept)) {
          const updatedDepts = [...currentDepts, cleanDept];
          const updatedOrg = { ...org, departments: updatedDepts };
          localStorage.setItem('smartattend_current_org', JSON.stringify(updatedOrg));
          if (isLiveFirebaseConfigured) {
            await updateDoc(doc(db, 'organizations', org.id), { departments: updatedDepts });
          }
        }
      }
    } catch (e) {
      console.warn('addDepartment notice:', e);
    }
  };

  const removeDepartment = async (deptName: string) => {
    try {
      const currentOrgData = localStorage.getItem('smartattend_current_org');
      const org = currentOrgData ? JSON.parse(currentOrgData) : null;
      if (org) {
        const updatedDepts = (org.departments || []).filter((d: string) => d !== deptName);
        const updatedOrg = { ...org, departments: updatedDepts };
        localStorage.setItem('smartattend_current_org', JSON.stringify(updatedOrg));
        if (isLiveFirebaseConfigured) {
          await updateDoc(doc(db, 'organizations', org.id), { departments: updatedDepts });
        }
      }
    } catch (e) {
      console.warn('removeDepartment notice:', e);
    }
  };

  const assignFacultyDepartment = async (facultyUid: string, department: string) => {
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'users', facultyUid), { department });
      }
    } catch (e) {
      console.warn('assignFacultyDepartment notice:', e);
    }
    setOrganizationUsers(prev => prev.map(u => u.uid === facultyUid ? { ...u, department } : u));
  };

  const removeFaculty = async (facultyUid: string) => {
    try {
      if (isLiveFirebaseConfigured) {
        await deleteDoc(doc(db, 'users', facultyUid));
      }
    } catch (e) {
      console.warn('removeFaculty notice:', e);
    }
    setOrganizationUsers(prev => prev.filter(u => u.uid !== facultyUid));
  };

  // Department Hierarchy CRUD
  const addDepartmentHierarchy = async (data: Omit<Department, 'id'>) => {
    const orgId = data.organizationId || userOrgId;
    const orgCode = (data.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const orgSlug = orgCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'org';
    const deptSlug = data.code.toLowerCase().replace(/[^a-z0-9]/g, '');
    const deptId = `${orgSlug}_dept_${deptSlug}_${Date.now()}`;
    const generatedCodes = buildDepartmentJoinCodes(orgCode, data.code);

    const newDept = stripUndefined<Department>({
      ...data,
      id: deptId,
      code: data.code.trim().toUpperCase(),
      organizationId: orgId,
      organizationCode: orgCode,
      hodJoinCode: (data.hodJoinCode || generatedCodes.hodJoinCode).toUpperCase(),
      facultyJoinCode: (data.facultyJoinCode || generatedCodes.facultyJoinCode).toUpperCase(),
      createdAt: new Date().toISOString()
    });
    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'departments', deptId), newDept);
      }
    } catch (e) {
      console.warn('addDepartmentHierarchy firestore notice:', e);
    }
    setDepartments(prev => [newDept, ...prev.filter(d => d.id !== deptId)]);
    addDepartment(newDept.name);
    return newDept;
  };

  const updateDepartmentHierarchy = async (id: string, updates: Partial<Department>) => {
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'departments', id), updates);
      }
    } catch (e) {
      console.warn('updateDepartmentHierarchy firestore notice:', e);
    }
    setDepartments(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d));
  };

  const deleteDepartmentHierarchy = async (id: string) => {
    const dept = departments.find(d => d.id === id);
    try {
      if (isLiveFirebaseConfigured) {
        await deleteDoc(doc(db, 'departments', id));
      }
    } catch (e) {
      console.warn('deleteDepartmentHierarchy firestore notice:', e);
    }
    setDepartments(prev => prev.filter(d => d.id !== id));
    if (dept) {
      removeDepartment(dept.name);
    }
  };

  const assignDepartmentHOD = async (departmentId: string, facultyUid: string) => {
    const targetDept = departments.find(d => d.id === departmentId);
    const faculty = organizationUsers.find(u => u.uid === facultyUid);
    if (!targetDept || !faculty) {
      throw new Error('Department or faculty member not found.');
    }

    // 1. Update department record with HOD details
    await updateDepartmentHierarchy(departmentId, {
      hodId: faculty.uid,
      hodName: faculty.fullName,
      hodEmail: faculty.email
    });

    // 2. Update users in department: set selected faculty as HOD (dept_admin) and revoke any other HOD in that department
    const updatedUsers = organizationUsers.map(u => {
      const inSameDept = (u.departmentId && u.departmentId === departmentId) || u.department === targetDept.name;
      if (u.uid === facultyUid) {
        return { 
          ...u, 
          isHOD: true, 
          role: 'dept_admin' as UserRole, 
          departmentId: targetDept.id, 
          department: targetDept.name,
          updatedAt: new Date().toISOString()
        };
      } else if (inSameDept && u.isHOD) {
        return { 
          ...u, 
          isHOD: false, 
          role: (u.role === 'dept_admin' ? 'teacher' : u.role) as UserRole,
          updatedAt: new Date().toISOString()
        };
      }
      return u;
    });

    setOrganizationUsers(updatedUsers);

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'users', facultyUid), { 
          isHOD: true, 
          role: 'dept_admin', 
          departmentId: targetDept.id, 
          department: targetDept.name,
          updatedAt: new Date().toISOString()
        });
      } catch (e) {
        console.warn('assignDepartmentHOD firestore notice:', e);
      }
    }
  };

  // Keep UserProfile.isClassTeacher / divisionId / divisionName synced with Division.classTeacherId
  const syncClassTeacherFlags = async (nextDivisions: Division[], affectedTeacherIds: Array<string | undefined>) => {
    const uniqueIds = Array.from(new Set(affectedTeacherIds.filter((id): id is string => Boolean(id))));
    if (uniqueIds.length === 0) return;

    const updatesMap = new Map<string, { isClassTeacher: boolean; divisionId?: string; divisionName?: string }>();
    for (const uid of uniqueIds) {
      const assignedDiv = nextDivisions.find(d => d.classTeacherId === uid);
      updatesMap.set(uid, {
        isClassTeacher: Boolean(assignedDiv),
        divisionId: assignedDiv?.id,
        divisionName: assignedDiv?.name
      });
    }

    setOrganizationUsers(prev => {
      const next = prev.map(u => {
        const patch = updatesMap.get(u.uid);
        if (!patch) return u;
        return stripUndefined({
          ...u,
          isClassTeacher: patch.isClassTeacher,
          divisionId: patch.divisionId,
          divisionName: patch.divisionName,
          updatedAt: new Date().toISOString()
        });
      });
      try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
      return next;
    });

    if (currentUser && updatesMap.has(currentUser.uid)) {
      const patch = updatesMap.get(currentUser.uid)!;
      try {
        localStorage.setItem(
          'smartattend_current_user',
          JSON.stringify(stripUndefined({ ...currentUser, ...patch }))
        );
      } catch {}
    }

    if (isLiveFirebaseConfigured) {
      for (const [uid, patch] of updatesMap.entries()) {
        try {
          await updateDoc(doc(db, 'users', uid), {
            isClassTeacher: patch.isClassTeacher,
            divisionId: patch.divisionId || null,
            divisionName: patch.divisionName || null,
            updatedAt: new Date().toISOString()
          });
        } catch (e) {
          console.warn('syncClassTeacherFlags firestore notice:', e);
        }
      }
    }
  };

  // Division CRUD
  const addDivision = async (data: Omit<Division, 'id'>) => {
    const orgId = data.organizationId || userOrgId;
    const orgCode = (data.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const divId = `div_${data.departmentCode.toLowerCase()}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const divCode =
      data.divisionCode ||
      buildDivisionJoinCode({
        organizationCode: orgCode,
        departmentCode: data.departmentCode,
        yearOfStudy: data.yearOfStudy,
        divisionName: data.name
      });

    const newDiv = stripUndefined<Division>({
      ...data,
      id: divId,
      divisionCode: divCode,
      organizationId: orgId,
      organizationCode: orgCode,
      createdAt: new Date().toISOString()
    });
    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'divisions', divId), newDiv);
      }
    } catch (e) {
      console.warn('addDivision firestore notice:', e);
    }
    const nextDivisions = [newDiv, ...divisions.filter(d => d.id !== divId)];
    setDivisions(nextDivisions);
    await syncClassTeacherFlags(nextDivisions, [newDiv.classTeacherId]);
    return newDiv;
  };

  const updateDivision = async (id: string, updates: Partial<Division>) => {
    const existingDiv = divisions.find(d => d.id === id);
    const cleanedUpdates: Partial<Division> = stripUndefined({ ...updates });
    const firestoreUpdates: Record<string, any> = { ...updates };
    if ('classTeacherId' in updates && !updates.classTeacherId) {
      cleanedUpdates.classTeacherId = undefined;
      cleanedUpdates.classTeacherName = undefined;
      cleanedUpdates.classTeacherEmail = undefined;
      firestoreUpdates.classTeacherId = null;
      firestoreUpdates.classTeacherName = null;
      firestoreUpdates.classTeacherEmail = null;
    }

    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'divisions', id), firestoreUpdates);
      }
    } catch (e) {
      console.warn('updateDivision firestore notice:', e);
    }
    const nextDivisions = divisions.map(d => d.id === id ? { ...d, ...cleanedUpdates } : d);
    setDivisions(nextDivisions);
    await syncClassTeacherFlags(nextDivisions, [existingDiv?.classTeacherId, updates.classTeacherId]);
  };

  const deleteDivision = async (id: string) => {
    const existingDiv = divisions.find(d => d.id === id);
    try {
      if (isLiveFirebaseConfigured) {
        await deleteDoc(doc(db, 'divisions', id));
      }
    } catch (e) {
      console.warn('deleteDivision firestore notice:', e);
    }
    const nextDivisions = divisions.filter(d => d.id !== id);
    setDivisions(nextDivisions);
    await syncClassTeacherFlags(nextDivisions, [existingDiv?.classTeacherId]);
  };

  // Subject Allocation with Duplicate Protection & Admin Authorization
  const allocateSubjectToDivision = async (allocData: Omit<SubjectAllocation, 'id'>) => {
    if (currentUser?.role !== 'admin' && currentUser?.role !== 'dept_admin' && !currentUser?.isHOD) {
      throw new Error('Unauthorized: Only Department Administrators or HODs can assign subjects to faculty members.');
    }

    if (!allocData.courseId || !allocData.teacherId || !allocData.divisionId) {
      throw new Error('Missing required fields: Subject, Faculty, and Division are required.');
    }

    // Duplicate check: Prevent assigning the exact same course to the same division and batch
    const targetBatch = allocData.batch || 'All';
    const targetAcademicYear = allocData.academicYear || '';
    const isDuplicate = subjectAllocations.some(a => 
      a.divisionId === allocData.divisionId &&
      a.courseId === allocData.courseId &&
      (a.batch || 'All') === targetBatch &&
      (!targetAcademicYear || !a.academicYear || a.academicYear === targetAcademicYear)
    );

    if (isDuplicate) {
      throw new Error(`Duplicate assignment: This subject is already assigned to this division (${targetBatch === 'All' ? 'Full Class' : targetBatch}). Please edit or remove the existing assignment.`);
    }

    const allocId = `alloc_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const newAlloc: SubjectAllocation = {
      ...allocData,
      id: allocId,
      organizationId: allocData.organizationId || userOrgId,
      organizationCode: allocData.organizationCode || userOrgCode || 'APEX101',
      batch: targetBatch,
      assignedBy: currentUser.uid,
      assignedAt: new Date().toISOString(),
      status: 'active'
    };

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'subjectAllocations', allocId), newAlloc);
      }
    } catch (e) {
      console.warn('allocateSubjectToDivision firestore notice:', e);
    }
    setSubjectAllocations(prev => [newAlloc, ...prev]);
    return newAlloc;
  };

  const updateSubjectAllocation = async (allocationId: string, updates: Partial<SubjectAllocation>) => {
    if (currentUser?.role !== 'admin' && currentUser?.role !== 'dept_admin' && !currentUser?.isHOD) {
      throw new Error('Unauthorized: Only Department Administrators or HODs can edit subject assignments.');
    }

    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'subjectAllocations', allocationId), updates);
      }
    } catch (e) {
      console.warn('updateSubjectAllocation firestore notice:', e);
    }
    setSubjectAllocations(prev => prev.map(a => a.id === allocationId ? { ...a, ...updates } : a));
  };

  const removeSubjectAllocation = async (allocationId: string) => {
    if (currentUser?.role !== 'admin' && currentUser?.role !== 'dept_admin' && !currentUser?.isHOD) {
      throw new Error('Unauthorized: Only Department Administrators or HODs can remove subject assignments.');
    }

    try {
      if (isLiveFirebaseConfigured) {
        await deleteDoc(doc(db, 'subjectAllocations', allocationId));
      }
    } catch (e) {
      console.warn('removeSubjectAllocation firestore notice:', e);
    }
    setSubjectAllocations(prev => prev.filter(a => a.id !== allocationId));
  };

  // Bulk Operations & Class Teacher Roster Authority (Add / Update / Remove Class Students)
  const canManageDivisionStudents = (divisionId: string): boolean => {
    if (!currentUser) return false;
    if (currentUser.role === 'admin' || currentUser.role === 'dept_admin' || currentUser.isHOD) return true;
    const div = divisions.find(d => d.id === divisionId);
    if (!div) return false;
    return (
      div.classTeacherId === currentUser.uid ||
      (Boolean(currentUser.email) && div.classTeacherEmail?.toLowerCase() === currentUser.email.toLowerCase())
    );
  };

  const bulkAddStudentsToDivision = async (
    divisionId: string, 
    studentsList: Array<{ fullName: string; email: string; rollNo?: string; yearOfStudy?: YearOfStudy }>
  ) => {
    const targetDivision = divisions.find(d => d.id === divisionId);
    if (!targetDivision) return { addedCount: 0, message: 'Division not found' };

    const orgCode = (targetDivision.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const orgUsersPool = [...organizationUsers];
    const newUsers: UserProfile[] = [];

    for (const s of studentsList) {
      const studentUid = `student_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const assignedId = (
        s.rollNo?.trim() ||
        generateInstituteUserId({
          organizationCode: orgCode,
          departmentCode: targetDivision.departmentCode,
          departmentName: targetDivision.departmentName,
          role: 'student',
          yearOfStudy: s.yearOfStudy || targetDivision.yearOfStudy,
          existingUsers: orgUsersPool
        })
      ).toUpperCase();

      const profile: UserProfile = stripUndefined({
        uid: studentUid,
        fullName: s.fullName.trim(),
        email: s.email.trim(),
        role: 'student',
        studentId: assignedId,
        rollNo: assignedId,
        organizationId: targetDivision.organizationId || userOrgId,
        organizationCode: orgCode,
        organizationName: currentUser?.organizationName || 'Institute',
        department: targetDivision.departmentName,
        departmentId: targetDivision.departmentId,
        yearOfStudy: s.yearOfStudy || targetDivision.yearOfStudy,
        divisionId: targetDivision.id,
        divisionName: targetDivision.name,
        divisionCode: targetDivision.divisionCode,
        academicYear: targetDivision.academicYear,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      newUsers.push(profile);
      orgUsersPool.push(profile);
      try {
        if (isLiveFirebaseConfigured) {
          await setDoc(doc(db, 'users', studentUid), profile);
        }
      } catch (e) {
        console.warn('bulk student firestore notice:', e);
      }
    }

    setOrganizationUsers(prev => {
      const next = [...newUsers, ...prev];
      try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
      return next;
    });
    await updateDivision(divisionId, {
      studentCount: (targetDivision.studentCount || 0) + newUsers.length
    });

    return { 
      addedCount: newUsers.length, 
      message: `Successfully added ${newUsers.length} students to ${targetDivision.departmentName} - ${targetDivision.name}` 
    };
  };

  const bulkImportStudentsWithAuthToDivision = async (
    divisionId: string,
    studentsList: Array<{ prn: string; fullName: string; email?: string; rollNo?: string }>,
    onProgress?: (completed: number, total: number) => void
  ) => {
    if (!canManageDivisionStudents(divisionId)) {
      throw new Error('Unauthorized: Only the assigned Class Teacher or HOD can import students into this division.');
    }
    const targetDivision = divisions.find(d => d.id === divisionId);
    if (!targetDivision) {
      throw new Error('Selected division was not found.');
    }

    const orgCode = (targetDivision.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const orgId = targetDivision.organizationId || userOrgId;
    const secondaryAuth = isLiveFirebaseConfigured ? getSecondaryAuth() : null;

    let importedCount = 0;
    let updatedCount = 0;
    const errors: Array<{ prn: string; fullName: string; reason: string }> = [];
    const upsertedUsers: UserProfile[] = [];
    const now = new Date().toISOString();

    for (let i = 0; i < studentsList.length; i++) {
      const row = studentsList[i];
      const rawPrn = String(row.prn || '').trim();
      const prnUpper = rawPrn.toUpperCase();
      const fullName = String(row.fullName || '').trim();

      if (!prnUpper || !fullName) {
        errors.push({ prn: rawPrn || '-', fullName: fullName || '-', reason: 'Missing PRN or Name' });
        onProgress?.(i + 1, studentsList.length);
        continue;
      }

      if (rawPrn.length < 6) {
        errors.push({
          prn: prnUpper,
          fullName,
          reason: 'PRN must be at least 6 characters to be used as login password.'
        });
        onProgress?.(i + 1, studentsList.length);
        continue;
      }

      const email = (
        row.email?.trim() || `${prnUpper.toLowerCase()}@${orgCode.toLowerCase()}.student.edu`
      ).toLowerCase();
      const rollNo = (row.rollNo?.trim() || prnUpper).toUpperCase();

      const existingLocal = organizationUsers.find(
        u =>
          u.email.toLowerCase() === email ||
          u.studentId?.toUpperCase() === prnUpper ||
          u.rollNo?.toUpperCase() === prnUpper
      );

      let uid = existingLocal?.uid || `student_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      if (isLiveFirebaseConfigured && secondaryAuth) {
        try {
          const cred = await createUserWithEmailAndPassword(secondaryAuth, email, rawPrn);
          await updateProfile(cred.user, { displayName: fullName });
          uid = cred.user.uid;
        } catch (err: any) {
          if (err?.code === 'auth/email-already-in-use') {
            try {
              const cred = await signInWithEmailAndPassword(secondaryAuth, email, rawPrn);
              uid = cred.user.uid;
            } catch (signInErr: any) {
              if (!existingLocal) {
                errors.push({
                  prn: prnUpper,
                  fullName,
                  reason: signInErr?.message || 'Account already exists with a different password.'
                });
                onProgress?.(i + 1, studentsList.length);
                continue;
              }
            }
          } else {
            errors.push({
              prn: prnUpper,
              fullName,
              reason: err?.message || 'Failed to create Firebase Auth account.'
            });
            onProgress?.(i + 1, studentsList.length);
            continue;
          }
        }
      }

      const profile: UserProfile = stripUndefined({
        ...(existingLocal || {}),
        uid,
        fullName,
        email,
        role: 'student',
        studentId: prnUpper,
        rollNo,
        organizationId: orgId,
        organizationCode: orgCode,
        organizationName: currentUser?.organizationName || 'Institute',
        department: targetDivision.departmentName,
        departmentId: targetDivision.departmentId,
        yearOfStudy: targetDivision.yearOfStudy,
        divisionId: targetDivision.id,
        divisionName: targetDivision.name,
        divisionCode: targetDivision.divisionCode,
        academicYear: targetDivision.academicYear,
        createdAt: existingLocal?.createdAt || now,
        updatedAt: now
      });

      if (isLiveFirebaseConfigured) {
        try {
          await setDoc(doc(db, 'users', uid), profile, { merge: true });
          await setDoc(
            doc(db, 'prnDirectory', prnUpper),
            {
              prn: prnUpper,
              email,
              organizationId: orgId,
              organizationCode: orgCode,
              divisionId: targetDivision.id,
              updatedAt: now
            },
            { merge: true }
          );
        } catch (fsErr: any) {
          errors.push({
            prn: prnUpper,
            fullName,
            reason: fsErr?.message || 'Failed to save student profile to Firestore.'
          });
          onProgress?.(i + 1, studentsList.length);
          continue;
        }
      }

      if (existingLocal) updatedCount++;
      else importedCount++;

      upsertedUsers.push(profile);
      onProgress?.(i + 1, studentsList.length);
    }

    if (upsertedUsers.length > 0) {
      setOrganizationUsers(prev => {
        const upsertedByEmail = new Map(upsertedUsers.map(u => [u.email.toLowerCase(), u]));
        const upsertedByUid = new Map(upsertedUsers.map(u => [u.uid, u]));
        const remaining = prev.filter(
          u => !upsertedByEmail.has(u.email.toLowerCase()) && !upsertedByUid.has(u.uid)
        );
        const next = [...upsertedUsers, ...remaining];
        try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
        return next;
      });

      if (importedCount > 0) {
        await updateDivision(divisionId, {
          studentCount: (targetDivision.studentCount || 0) + importedCount
        });
      }
    }

    return {
      importedCount,
      updatedCount,
      errors,
      message: `Imported ${importedCount} new and updated ${updatedCount} existing students into ${targetDivision.departmentName} - ${targetDivision.name}.${
        errors.length > 0 ? ` ${errors.length} row(s) had errors.` : ''
      }`
    };
  };

  const addStudentToDivision = async (
    divisionId: string,
    studentData: { fullName: string; email: string; rollNo?: string; semester?: string }
  ): Promise<UserProfile> => {
    if (!canManageDivisionStudents(divisionId)) {
      throw new Error('Unauthorized: Only the assigned Class Teacher or HOD can add students to this division.');
    }
    const targetDivision = divisions.find(d => d.id === divisionId);
    if (!targetDivision) {
      throw new Error('Division not found.');
    }

    const orgCode = (targetDivision.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const orgId = targetDivision.organizationId || userOrgId;
    const assignedId = (
      studentData.rollNo?.trim() ||
      generateInstituteUserId({
        organizationCode: orgCode,
        departmentCode: targetDivision.departmentCode,
        departmentName: targetDivision.departmentName,
        role: 'student',
        yearOfStudy: targetDivision.yearOfStudy,
        existingUsers: organizationUsers.filter(u => (u.organizationCode || '').toUpperCase() === orgCode)
      })
    ).toUpperCase();

    const studentUid = `student_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const newStudent: UserProfile = stripUndefined({
      uid: studentUid,
      fullName: studentData.fullName.trim(),
      email: studentData.email.trim(),
      role: 'student',
      studentId: assignedId,
      rollNo: assignedId,
      semester: studentData.semester?.trim() || undefined,
      organizationId: orgId,
      organizationCode: orgCode,
      organizationName: currentUser?.organizationName || 'Institute',
      department: targetDivision.departmentName,
      departmentId: targetDivision.departmentId,
      yearOfStudy: targetDivision.yearOfStudy,
      divisionId: targetDivision.id,
      divisionName: targetDivision.name,
      divisionCode: targetDivision.divisionCode,
      academicYear: targetDivision.academicYear,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'users', studentUid), newStudent);
      } catch (e) {
        console.warn('addStudentToDivision firestore notice:', e);
      }
    }

    setOrganizationUsers(prev => {
      const next = [newStudent, ...prev.filter(u => u.email.toLowerCase() !== newStudent.email.toLowerCase())];
      try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
      return next;
    });

    await updateDivision(divisionId, {
      studentCount: (targetDivision.studentCount || 0) + 1
    });

    return newStudent;
  };

  const updateClassStudentInfo = async (
    studentUid: string,
    divisionId: string,
    updates: {
      fullName?: string;
      email?: string;
      rollNo?: string;
      studentId?: string;
      semester?: string;
      yearOfStudy?: YearOfStudy;
      divisionId?: string;
    }
  ): Promise<void> => {
    if (!canManageDivisionStudents(divisionId)) {
      throw new Error('Unauthorized: Only the assigned Class Teacher or HOD can update student information.');
    }

    const targetDiv = updates.divisionId ? divisions.find(d => d.id === updates.divisionId) : divisions.find(d => d.id === divisionId);
    const cleanPatch: Partial<UserProfile> = stripUndefined({
      ...(updates.fullName !== undefined ? { fullName: updates.fullName.trim() } : {}),
      ...(updates.email !== undefined ? { email: updates.email.trim() } : {}),
      ...(updates.rollNo !== undefined ? { rollNo: updates.rollNo.trim().toUpperCase(), studentId: updates.rollNo.trim().toUpperCase() } : {}),
      ...(updates.studentId !== undefined ? { studentId: updates.studentId.trim().toUpperCase() } : {}),
      ...(updates.semester !== undefined ? { semester: updates.semester.trim() } : {}),
      ...(updates.yearOfStudy !== undefined ? { yearOfStudy: updates.yearOfStudy } : {}),
      ...(targetDiv
        ? {
            divisionId: targetDiv.id,
            divisionName: targetDiv.name,
            divisionCode: targetDiv.divisionCode,
            yearOfStudy: updates.yearOfStudy || targetDiv.yearOfStudy
          }
        : {}),
      updatedAt: new Date().toISOString()
    });

    setOrganizationUsers(prev => {
      const next = prev.map(u => (u.uid === studentUid ? { ...u, ...cleanPatch } : u));
      try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
      return next;
    });

    setEnrollments(prev =>
      prev.map(e =>
        e.studentUid === studentUid
          ? {
              ...e,
              ...(cleanPatch.fullName ? { studentName: cleanPatch.fullName } : {}),
              ...(cleanPatch.rollNo ? { studentRollNo: cleanPatch.rollNo } : {}),
              ...(cleanPatch.email ? { studentEmail: cleanPatch.email } : {})
            }
          : e
      )
    );

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'users', studentUid), cleanPatch);
      } catch (e) {
        console.warn('updateClassStudentInfo firestore notice:', e);
      }
    }
  };

  const removeStudentFromDivision = async (studentUid: string, divisionId: string): Promise<void> => {
    if (!canManageDivisionStudents(divisionId)) {
      throw new Error('Unauthorized: Only the assigned Class Teacher or HOD can remove students from this division.');
    }
    const targetDivision = divisions.find(d => d.id === divisionId);

    setOrganizationUsers(prev => {
      const next = prev.filter(u => u.uid !== studentUid);
      try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
      return next;
    });

    if (targetDivision) {
      await updateDivision(divisionId, {
        studentCount: Math.max(0, (targetDivision.studentCount || 1) - 1)
      });
    }

    if (isLiveFirebaseConfigured) {
      try {
        await deleteDoc(doc(db, 'users', studentUid));
      } catch (e) {
        console.warn('removeStudentFromDivision firestore notice:', e);
      }
    }
  };

  const bulkAddFacultyToDepartment = async (
    departmentId: string, 
    facultyList: Array<{ fullName: string; email: string; facultyId: string; role?: 'teacher' | 'admin' }>
  ) => {
    const targetDept = departments.find(d => d.id === departmentId);
    const deptName = targetDept?.name || 'General';

    const newFaculty: UserProfile[] = [];
    for (const f of facultyList) {
      const facultyUid = `faculty_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const profile: UserProfile = {
        uid: facultyUid,
        fullName: f.fullName.trim(),
        email: f.email.trim(),
        role: f.role || 'teacher',
        facultyId: f.facultyId.trim(),
        organizationId: userOrgId,
        organizationCode: userOrgCode || 'APEX101',
        organizationName: currentUser?.organizationName || 'Institute',
        department: deptName,
        departmentId,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      newFaculty.push(profile);
      try {
        if (isLiveFirebaseConfigured) {
          await setDoc(doc(db, 'users', facultyUid), profile);
        }
      } catch (e) {
        console.warn('bulk faculty firestore notice:', e);
      }
    }

    setOrganizationUsers(prev => [...newFaculty, ...prev]);
    return {
      addedCount: newFaculty.length,
      message: `Successfully onboarded ${newFaculty.length} faculty to ${deptName}`
    };
  };

  // Bulk import department faculty with real Firebase Auth accounts, generated Username + Password, and credential export payload
  const bulkImportFacultyWithAuthToDepartment = async (
    departmentId: string,
    facultyList: Array<{ fullName: string; email: string; password?: string; designation?: string }>,
    onProgress?: (completed: number, total: number) => void
  ) => {
    const targetDept = departments.find(d => d.id === departmentId);
    const deptName = targetDept?.name || currentUser?.department || 'Engineering';
    const deptCode = (targetDept?.code || deptName.slice(0, 4)).toUpperCase();
    const orgId = targetDept?.organizationId || userOrgId;
    const orgCode = (targetDept?.organizationCode || userOrgCode || 'APEX101').toUpperCase();
    const orgName = currentUser?.organizationName || 'Institute';
    const secondaryAuth = isLiveFirebaseConfigured ? getSecondaryAuth() : null;

    const existingPool = [...organizationUsers];
    const now = new Date().toISOString();

    let importedCount = 0;
    let updatedCount = 0;
    const credentials: Array<{
      fullName: string;
      username: string;
      email: string;
      password: string;
      department: string;
      status: 'Created' | 'Updated';
    }> = [];
    const errors: Array<{ fullName: string; email: string; reason: string }> = [];
    const upsertedUsers: UserProfile[] = [];

    const makeFacultyPassword = (codePrefix: string) => {
      const prefix = codePrefix.replace(/[^A-Za-z]/g, '').slice(0, 4) || 'Fac';
      const formattedPrefix = prefix.charAt(0).toUpperCase() + prefix.slice(1).toLowerCase();
      const num = Math.floor(1000 + Math.random() * 9000);
      return `${formattedPrefix}@${num}`;
    };

    for (let i = 0; i < facultyList.length; i++) {
      const row = facultyList[i];
      const fullName = String(row.fullName || '').trim();
      const email = String(row.email || '').trim().toLowerCase();

      if (!fullName || !email || !email.includes('@')) {
        errors.push({
          fullName: fullName || '-',
          email: email || '-',
          reason: 'Missing valid Name or Email address'
        });
        onProgress?.(i + 1, facultyList.length);
        continue;
      }

      const existingLocal = existingPool.find(u => u.email.toLowerCase() === email);
      const username =
        existingLocal?.facultyId ||
        generateInstituteUserId({
          organizationCode: orgCode,
          departmentCode: deptCode,
          departmentName: deptName,
          role: 'teacher',
          existingUsers: existingPool
        });

      const generatedPassword =
        row.password && row.password.trim().length >= 6
          ? row.password.trim()
          : makeFacultyPassword(deptCode);

      let uid = existingLocal?.uid || `faculty_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      let accountStatus: 'Created' | 'Updated' = existingLocal ? 'Updated' : 'Created';

      if (isLiveFirebaseConfigured && secondaryAuth) {
        try {
          const cred = await createUserWithEmailAndPassword(secondaryAuth, email, generatedPassword);
          await updateProfile(cred.user, { displayName: fullName });
          uid = cred.user.uid;
          accountStatus = 'Created';
        } catch (err: any) {
          if (err?.code === 'auth/email-already-in-use') {
            accountStatus = 'Updated';
            if (!existingLocal) {
              errors.push({
                fullName,
                email,
                reason: 'Auth account already exists in Firebase with an earlier password.'
              });
              onProgress?.(i + 1, facultyList.length);
              continue;
            }
          } else {
            errors.push({
              fullName,
              email,
              reason: err?.message || 'Failed to create Firebase Auth login.'
            });
            onProgress?.(i + 1, facultyList.length);
            continue;
          }
        }
      }

      const profile: UserProfile = stripUndefined({
        ...(existingLocal || {}),
        uid,
        fullName,
        email,
        role: (existingLocal?.role === 'dept_admin' || existingLocal?.role === 'admin') ? existingLocal.role : 'teacher',
        facultyId: username,
        organizationId: orgId,
        organizationCode: orgCode,
        organizationName: orgName,
        department: deptName,
        departmentId,
        designation: row.designation?.trim() || existingLocal?.designation || 'Assistant Professor',
        isHOD: existingLocal?.isHOD || false,
        isClassTeacher: existingLocal?.isClassTeacher || false,
        createdAt: existingLocal?.createdAt || now,
        updatedAt: now
      });

      if (isLiveFirebaseConfigured) {
        try {
          await setDoc(doc(db, 'users', uid), profile, { merge: true });
          await setDoc(
            doc(db, 'loginDirectory', username.toUpperCase()),
            {
              identifier: username.toUpperCase(),
              email,
              organizationId: orgId,
              organizationCode: orgCode,
              departmentId,
              updatedAt: now
            },
            { merge: true }
          );
        } catch (fsErr: any) {
          errors.push({
            fullName,
            email,
            reason: fsErr?.message || 'Failed to save faculty profile to Firestore.'
          });
          onProgress?.(i + 1, facultyList.length);
          continue;
        }
      }

      if (accountStatus === 'Created') importedCount++;
      else updatedCount++;

      credentials.push({
        fullName,
        username,
        email,
        password: accountStatus === 'Created' ? generatedPassword : '(Existing password preserved)',
        department: deptName,
        status: accountStatus
      });

      upsertedUsers.push(profile);
      existingPool.push(profile);
      onProgress?.(i + 1, facultyList.length);
    }

    if (upsertedUsers.length > 0) {
      setOrganizationUsers(prev => {
        const upsertedEmails = new Set(upsertedUsers.map(u => u.email.toLowerCase()));
        const upsertedUids = new Set(upsertedUsers.map(u => u.uid));
        const next = [
          ...upsertedUsers,
          ...prev.filter(u => !upsertedEmails.has(u.email.toLowerCase()) && !upsertedUids.has(u.uid))
        ];
        try { localStorage.setItem('smartattend_all_users', JSON.stringify(next)); } catch {}
        return next;
      });
    }

    return {
      importedCount,
      updatedCount,
      credentials,
      errors,
      message: `Created ${importedCount} new and updated ${updatedCount} faculty account(s) in ${deptName}.${
        errors.length > 0 ? ` ${errors.length} row(s) had errors.` : ''
      }`
    };
  };

  // Seed realistic Computer Engineering demo data (faculty, students, divisions, courses, allocations & timetable config)
  const seedDepartmentDemoData = async (departmentId?: string) => {
    const orgId = currentUser?.organizationId || userOrgId || 'org_tae27';
    const orgCode = (currentUser?.organizationCode || userOrgCode || 'TAE27').toUpperCase();
    const orgName = currentUser?.organizationName || `Institute (${orgCode})`;

    let targetDept =
      (departmentId ? departments.find(d => d.id === departmentId) : undefined) ||
      departments.find(d => d.name.toLowerCase().includes('computer') || d.code?.toUpperCase() === 'COMP') ||
      departments[0];

    if (!targetDept) {
      targetDept = await addDepartmentHierarchy({
        name: 'Computer Engineering',
        code: 'COMP',
        organizationId: orgId,
        organizationCode: orgCode,
        hodId: currentUser?.uid,
        hodName: currentUser?.fullName,
        hodEmail: currentUser?.email
      });
    }

    const bundle = buildCompEngineeringSeedPayload({
      organizationId: orgId,
      organizationCode: orgCode,
      organizationName: orgName,
      departmentId: targetDept.id,
      departmentName: targetDept.name,
      departmentCode: targetDept.code
    });

    const mergeByKey = <T,>(existing: T[], incoming: T[], keyFn: (item: T) => string): T[] => {
      const incomingKeys = new Set(incoming.map(keyFn));
      return [...incoming, ...existing.filter(item => !incomingKeys.has(keyFn(item)))];
    };

    const nextDivisions = mergeByKey(divisions, bundle.divisions, d => d.id);
    const nextUsers = mergeByKey(organizationUsers, [...bundle.faculty, ...bundle.students], u => u.uid);
    const nextCourses = mergeByKey(courses, bundle.courses, c => c.id);
    const nextAllocations = mergeByKey(subjectAllocations, bundle.allocations, a => a.id);
    const nextEnrollments = mergeByKey(enrollments, bundle.enrollments, e => e.id);
    const nextSessions = mergeByKey(sessions, bundle.sessions, s => s.id);
    const nextRecords = mergeByKey(attendanceRecords, bundle.attendanceRecords, r => r.id);

    setDivisions(nextDivisions);
    setOrganizationUsers(nextUsers);
    setCourses(nextCourses);
    setSubjectAllocations(nextAllocations);
    setEnrollments(nextEnrollments);
    setSessions(nextSessions);
    setAttendanceRecords(nextRecords);

    try {
      localStorage.setItem('smartattend_divisions', JSON.stringify(nextDivisions));
      localStorage.setItem('smartattend_all_users', JSON.stringify(nextUsers));
      localStorage.setItem('smartattend_courses', JSON.stringify(nextCourses));
      localStorage.setItem('smartattend_subject_allocations', JSON.stringify(nextAllocations));
      localStorage.setItem('smartattend_enrollments', JSON.stringify(nextEnrollments));
      localStorage.setItem('smartattend_sessions', JSON.stringify(nextSessions));
      localStorage.setItem('smartattend_attendance_records', JSON.stringify(nextRecords));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        const writeChunked = async (collName: string, items: Array<{ id?: string; uid?: string }>) => {
          for (let i = 0; i < items.length; i += 40) {
            const batch = writeBatch(db);
            items.slice(i, i + 40).forEach(item => {
              const docId = item.id || item.uid!;
              batch.set(doc(db, collName, docId), stripUndefined(item));
            });
            await batch.commit();
          }
        };
        await writeChunked('divisions', bundle.divisions);
        await writeChunked('users', [...bundle.faculty, ...bundle.students]);
        await writeChunked('courses', bundle.courses);
        await writeChunked('subjectAllocations', bundle.allocations);
        await writeChunked('enrollments', bundle.enrollments);
        await writeChunked('attendanceSessions', bundle.sessions);
        await writeChunked('attendanceRecords', bundle.attendanceRecords);
      } catch (err) {
        console.warn('Firestore seedDepartmentDemoData notice:', err);
      }
    }

    // Also sync directly into MongoDB Timetable Engine if backend :5001 is reachable
    try {
      await timetableApi.syncErp(currentUser, {
        departmentId: targetDept.id,
        semesterId: 'sem_current',
        ...bundle.timetableSyncPayload,
        timeSlots: DEFAULT_COLLEGE_TIME_SLOTS
      });
    } catch (err) {
      console.warn('Timetable MongoDB auto-sync notice:', err);
    }

    return {
      message: `Loaded ${orgCode} ${targetDept.name} demo dataset: ${bundle.divisions.length} divisions (SE-A, TE-A, BE-A), ${bundle.faculty.length} faculty, ${bundle.courses.length} assigned subjects & allocations, ${bundle.students.length} students, and 6 labs/rooms synced to Timetable Engine.`,
      divisionsCount: bundle.divisions.length,
      facultyCount: bundle.faculty.length,
      studentsCount: bundle.students.length,
      coursesCount: bundle.courses.length
    };
  };

  // Complete Institute Onboarding Wizard Batch Execution
  const completeInstituteOnboarding = async (onboardingData: {
    institute: Partial<Organization>;
    departments: Array<{ name: string; code: string; hodName?: string; hodEmail?: string }>;
    divisions: Array<{ departmentCode: string; yearOfStudy: YearOfStudy; name: string; classTeacherName?: string; roomNumber?: string }>;
    faculty: Array<{ fullName: string; email: string; facultyId: string; departmentCode: string }>;
    students: Array<{ fullName: string; email: string; rollNo: string; departmentCode: string; yearOfStudy: YearOfStudy; divisionName: string }>;
  }) => {
    const currentOrgData = localStorage.getItem('smartattend_current_org');
    const existingOrg = currentOrgData ? JSON.parse(currentOrgData) : {};
    const targetOrgCode = (
      onboardingData.institute.code ||
      existingOrg.code ||
      userOrgCode ||
      'APEX101'
    ).toUpperCase();
    const targetOrgId =
      existingOrg.id ||
      onboardingData.institute.id ||
      (targetOrgCode === 'APEX101' ? 'org_apex_tech' : `org_${targetOrgCode.toLowerCase()}`);
    const orgSlug = targetOrgCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'org';

    const updatedOrg = stripUndefined({
      ...existingOrg,
      ...onboardingData.institute,
      id: targetOrgId,
      code: targetOrgCode,
      departments: onboardingData.departments.map(d => d.name),
      onboardingCompleted: true
    });
    localStorage.setItem('smartattend_current_org', JSON.stringify(updatedOrg));
    if (isLiveFirebaseConfigured && updatedOrg.id) {
      try {
        await setDoc(doc(db, 'organizations', updatedOrg.id), updatedOrg, { merge: true });
      } catch (e) {
        console.warn('Onboarding org update notice:', e);
      }
    }

    const createdDepts: Department[] = [];
    for (const d of onboardingData.departments) {
      const deptSlug = d.code.toLowerCase().replace(/[^a-z0-9]/g, '');
      const deptId = targetOrgId === 'org_apex_tech' ? `dept_${deptSlug}` : `${orgSlug}_dept_${deptSlug}`;
      const cleanDeptCode = d.code.trim().toUpperCase();
      const codes = buildDepartmentJoinCodes(targetOrgCode, cleanDeptCode);
      const newD = stripUndefined<Department>({
        id: deptId,
        organizationId: targetOrgId,
        organizationCode: targetOrgCode,
        name: d.name,
        code: cleanDeptCode,
        hodJoinCode: codes.hodJoinCode,
        facultyJoinCode: codes.facultyJoinCode,
        hodName: d.hodName?.trim() || undefined,
        hodEmail: d.hodEmail?.trim() || undefined,
        createdAt: new Date().toISOString()
      });
      createdDepts.push(newD);
      if (isLiveFirebaseConfigured) {
        try { await setDoc(doc(db, 'departments', deptId), newD); } catch {}
      }
    }
    setDepartments(prev => [...createdDepts, ...prev.filter(p => !createdDepts.some(c => c.id === p.id))]);

    const createdDivs: Division[] = [];
    for (const div of onboardingData.divisions) {
      const dept = createdDepts.find(d => d.code === div.departmentCode) || createdDepts[0];
      const divKey = `${div.departmentCode.toLowerCase()}_${div.yearOfStudy.replace(/\s+/g, '_').toLowerCase()}_${div.name.replace(/\s+/g, '_').toLowerCase()}`;
      const divId = targetOrgId === 'org_apex_tech' ? `div_${divKey}` : `${orgSlug}_div_${divKey}`;
      const divCode = buildDivisionJoinCode({
        organizationCode: targetOrgCode,
        departmentCode: div.departmentCode,
        yearOfStudy: div.yearOfStudy,
        divisionName: div.name
      });
      const newDiv = stripUndefined<Division>({
        id: divId,
        divisionCode: divCode,
        organizationId: targetOrgId,
        organizationCode: targetOrgCode,
        departmentId: dept ? dept.id : `${orgSlug}_dept_general`,
        departmentCode: div.departmentCode,
        departmentName: dept ? dept.name : 'Engineering',
        yearOfStudy: div.yearOfStudy,
        name: div.name,
        academicYear: updatedOrg.currentAcademicYear || '2026–27',
        classTeacherName: div.classTeacherName,
        roomNumber: div.roomNumber || 'Room 101',
        studentCount: onboardingData.students.filter(s => s.departmentCode === div.departmentCode && s.yearOfStudy === div.yearOfStudy && s.divisionName === div.name).length,
        createdAt: new Date().toISOString()
      });
      createdDivs.push(newDiv);
      if (isLiveFirebaseConfigured) {
        try { await setDoc(doc(db, 'divisions', divId), newDiv); } catch {}
      }
    }
    setDivisions(prev => [...createdDivs, ...prev.filter(p => !createdDivs.some(c => c.id === p.id))]);

    const newFacultyUsers: UserProfile[] = [];
    for (const f of onboardingData.faculty) {
      const dept = createdDepts.find(d => d.code === f.departmentCode) || createdDepts[0];
      const facultyUid = `faculty_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const profile = stripUndefined<UserProfile>({
        uid: facultyUid,
        fullName: f.fullName,
        email: f.email,
        role: 'teacher',
        facultyId: f.facultyId,
        department: dept ? dept.name : 'General',
        departmentId: dept ? dept.id : undefined,
        organizationId: targetOrgId,
        organizationCode: targetOrgCode,
        organizationName: updatedOrg.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      newFacultyUsers.push(profile);
      if (isLiveFirebaseConfigured) {
        try { await setDoc(doc(db, 'users', facultyUid), profile); } catch {}
      }
    }

    const newStudentUsers: UserProfile[] = [];
    for (const s of onboardingData.students) {
      const dept = createdDepts.find(d => d.code === s.departmentCode) || createdDepts[0];
      const div = createdDivs.find(d => d.departmentCode === s.departmentCode && d.yearOfStudy === s.yearOfStudy && d.name === s.divisionName);
      const studentUid = `student_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      const profile = stripUndefined<UserProfile>({
        uid: studentUid,
        fullName: s.fullName,
        email: s.email,
        role: 'student',
        studentId: s.rollNo,
        rollNo: s.rollNo,
        department: dept ? dept.name : 'General',
        departmentId: dept ? dept.id : undefined,
        yearOfStudy: s.yearOfStudy,
        divisionId: div ? div.id : undefined,
        divisionName: s.divisionName,
        academicYear: updatedOrg.currentAcademicYear || '2026–27',
        organizationId: targetOrgId,
        organizationCode: targetOrgCode,
        organizationName: updatedOrg.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      newStudentUsers.push(profile);
      if (isLiveFirebaseConfigured) {
        try { await setDoc(doc(db, 'users', studentUid), profile); } catch {}
      }
    }

    setOrganizationUsers(prev => [...newFacultyUsers, ...newStudentUsers, ...prev]);
  };

  // 1-Student = 1-Device Binding & Change Requests (Department Teacher Approval)
  const bindCurrentDevice = async (
    studentUid: string, 
    device: { deviceId: string; deviceName: string; platform?: string }
  ) => {
    const boundAt = new Date().toISOString();
    const updates: Partial<UserProfile> = {
      boundDeviceId: device.deviceId,
      boundDeviceName: device.deviceName,
      boundDevicePlatform: device.platform || 'Mobile',
      boundAt,
      deviceStatus: 'active'
    };

    setOrganizationUsers(prev => prev.map(u => u.uid === studentUid ? { ...u, ...updates } : u));

    if (currentUser?.uid === studentUid) {
      const updatedUser = { ...currentUser, ...updates, updatedAt: boundAt };
      localStorage.setItem('smartattend_current_user', JSON.stringify(updatedUser));
    }

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'users', studentUid), updates);
      } catch (err) {
        console.warn('Failed to bind device in Firestore:', err);
      }
    }
  };

  const requestDeviceChange = async (
    reason: string, 
    newDevice: { deviceId: string; deviceName: string; platform?: string }
  ): Promise<{ success: boolean; message: string }> => {
    if (!currentUser) return { success: false, message: 'You must be logged in to request a device change.' };

    const existingPending = deviceChangeRequests.some(
      r => r.studentUid === currentUser.uid && r.status === 'pending'
    );
    if (existingPending) {
      return { success: false, message: 'You already have a device change request pending approval from your Department Teacher.' };
    }

    // 1. Resolve full student profile from directory if available
    const studentProfile = organizationUsers.find(u => u.uid === currentUser.uid) || currentUser;

    // 2. Resolve division and department details
    const targetDivisionId = studentProfile.divisionId || currentUser.divisionId;
    const matchedDivision = divisions.find(d => 
      (targetDivisionId && d.id === targetDivisionId) || 
      (studentProfile.divisionName && d.name.toLowerCase() === studentProfile.divisionName.toLowerCase())
    );

    const resolvedDeptName = studentProfile.department || currentUser.department || matchedDivision?.departmentName || 'Computer Engineering';
    const resolvedDeptId = studentProfile.departmentId || currentUser.departmentId || matchedDivision?.departmentId;
    const resolvedDivId = targetDivisionId || matchedDivision?.id;
    const resolvedDivName = studentProfile.divisionName || currentUser.divisionName || matchedDivision?.name;
    const resolvedRollNo = studentProfile.studentId || studentProfile.rollNo || currentUser.studentId || currentUser.rollNo || 'N/A';
    const resolvedOldDeviceId = studentProfile.boundDeviceId || currentUser.boundDeviceId;
    const resolvedOldDeviceName = studentProfile.boundDeviceName || currentUser.boundDeviceName;

    const reqId = `dreq_${Date.now()}`;
    const newReq: DeviceChangeRequest = {
      id: reqId,
      organizationId: studentProfile.organizationId || currentUser.organizationId || 'org_apex_tech',
      organizationCode: studentProfile.organizationCode || currentUser.organizationCode || 'APEX101',
      studentUid: currentUser.uid,
      studentName: studentProfile.fullName || currentUser.fullName,
      studentRollNo: resolvedRollNo,
      studentEmail: studentProfile.email || currentUser.email,
      department: resolvedDeptName,
      ...(resolvedDeptId ? { departmentId: resolvedDeptId } : {}),
      ...(resolvedDivId ? { divisionId: resolvedDivId } : {}),
      ...(resolvedDivName ? { divisionName: resolvedDivName } : {}),
      ...(studentProfile.yearOfStudy || currentUser.yearOfStudy ? { yearOfStudy: studentProfile.yearOfStudy || currentUser.yearOfStudy } : {}),
      ...(resolvedOldDeviceId ? { oldDeviceId: resolvedOldDeviceId } : {}),
      ...(resolvedOldDeviceName ? { oldDeviceName: resolvedOldDeviceName } : {}),
      newDeviceId: newDevice.deviceId,
      newDeviceName: newDevice.deviceName,
      ...(newDevice.platform ? { newDevicePlatform: newDevice.platform } : {}),
      reason,
      status: 'pending',
      requestedAt: new Date().toISOString()
    };

    const cleanReq = stripUndefined(newReq);

    setDeviceChangeRequests(prev => {
      const next = [cleanReq, ...prev.filter(r => r.id !== reqId)];
      try {
        localStorage.setItem('smartattend_device_requests', JSON.stringify(next));
      } catch {}
      return next;
    });

    setOrganizationUsers(prev => prev.map(u => u.uid === currentUser.uid ? { ...u, deviceStatus: 'change_pending' } : u));
    if (currentUser) {
      const updatedUser = { ...currentUser, deviceStatus: 'change_pending' as const };
      localStorage.setItem('smartattend_current_user', JSON.stringify(updatedUser));
    }

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'deviceChangeRequests', reqId), cleanReq);
        await updateDoc(doc(db, 'users', currentUser.uid), { deviceStatus: 'change_pending' });
      } catch (err) {
        console.warn('Firestore deviceChangeRequest error:', err);
      }
    }

    return { success: true, message: 'Device change request sent to Department Teacher.' };
  };

  const approveDeviceChange = async (requestId: string, teacherId: string, teacherName: string): Promise<void> => {
    const req = deviceChangeRequests.find(r => r.id === requestId);
    if (!req) return;

    const reviewedAt = new Date().toISOString();
    const updatedRequests = deviceChangeRequests.map(r => r.id === requestId ? {
      ...r,
      status: 'approved' as const,
      reviewedByTeacherId: teacherId,
      reviewedByTeacherName: teacherName,
      reviewedAt
    } : r);

    setDeviceChangeRequests(updatedRequests);
    try {
      localStorage.setItem('smartattend_device_requests', JSON.stringify(updatedRequests));
    } catch {}

    const studentUpdates: Partial<UserProfile> = {
      boundDeviceId: req.newDeviceId,
      boundDeviceName: req.newDeviceName,
      boundDevicePlatform: req.newDevicePlatform || 'Mobile',
      boundAt: reviewedAt,
      deviceStatus: 'active'
    };

    const updatedUsers = organizationUsers.map(u => u.uid === req.studentUid ? { ...u, ...studentUpdates } : u);
    setOrganizationUsers(updatedUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(updatedUsers));
    } catch {}

    try {
      const savedUserStr = localStorage.getItem('smartattend_current_user');
      if (savedUserStr) {
        const savedUser = JSON.parse(savedUserStr);
        if (savedUser.uid === req.studentUid) {
          const updated = { ...savedUser, ...studentUpdates, updatedAt: reviewedAt };
          localStorage.setItem('smartattend_current_user', JSON.stringify(updated));
        }
      }
    } catch {}

    if (currentUser?.uid === req.studentUid) {
      const updatedUser = { ...currentUser, ...studentUpdates, updatedAt: reviewedAt };
      localStorage.setItem('smartattend_current_user', JSON.stringify(updatedUser));
    }

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'deviceChangeRequests', requestId), {
          status: 'approved',
          reviewedByTeacherId: teacherId,
          reviewedByTeacherName: teacherName,
          reviewedAt
        });
        await updateDoc(doc(db, 'users', req.studentUid), studentUpdates);
      } catch (err) {
        console.warn('Firestore approveDeviceChange error:', err);
      }
    }
  };

  const rejectDeviceChange = async (requestId: string, teacherId: string, teacherName: string, reason?: string): Promise<void> => {
    const req = deviceChangeRequests.find(r => r.id === requestId);
    if (!req) return;

    const reviewedAt = new Date().toISOString();
    const updatedRequests = deviceChangeRequests.map(r => r.id === requestId ? {
      ...r,
      status: 'rejected' as const,
      rejectionReason: reason || 'Suspicious proxy attempt / Invalid request',
      reviewedByTeacherId: teacherId,
      reviewedByTeacherName: teacherName,
      reviewedAt
    } : r);

    setDeviceChangeRequests(updatedRequests);
    try {
      localStorage.setItem('smartattend_device_requests', JSON.stringify(updatedRequests));
    } catch {}

    const updatedUsers = organizationUsers.map(u => u.uid === req.studentUid ? { ...u, deviceStatus: 'active' as const } : u);
    setOrganizationUsers(updatedUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(updatedUsers));
    } catch {}

    if (currentUser?.uid === req.studentUid) {
      const updatedUser = { ...currentUser, deviceStatus: 'active' as const };
      localStorage.setItem('smartattend_current_user', JSON.stringify(updatedUser));
    }

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'deviceChangeRequests', requestId), {
          status: 'rejected',
          rejectionReason: reason || 'Suspicious proxy attempt / Invalid request',
          reviewedByTeacherId: teacherId,
          reviewedByTeacherName: teacherName,
          reviewedAt
        });
        await updateDoc(doc(db, 'users', req.studentUid), { deviceStatus: 'active' });
      } catch (err) {
        console.warn('Firestore rejectDeviceChange error:', err);
      }
    }
  };

  const resetStudentDevice = async (studentUid: string, teacherId: string, teacherName: string): Promise<void> => {
    const studentUpdates: Partial<UserProfile> = {
      boundDeviceId: undefined,
      boundDeviceName: undefined,
      boundDevicePlatform: undefined,
      boundAt: undefined,
      deviceStatus: 'unlinked'
    };

    const updatedUsers = organizationUsers.map(u => u.uid === studentUid ? { ...u, ...studentUpdates } : u);
    setOrganizationUsers(updatedUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(updatedUsers));
    } catch {}

    if (currentUser?.uid === studentUid) {
      const updatedUser = { ...currentUser, ...studentUpdates };
      localStorage.setItem('smartattend_current_user', JSON.stringify(updatedUser));
    }

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'users', studentUid), {
          boundDeviceId: null,
          boundDeviceName: null,
          boundDevicePlatform: null,
          boundAt: null,
          deviceStatus: 'unlinked'
        });
      } catch (err) {
        console.warn('Firestore resetStudentDevice error:', err);
      }
    }
  };

  // Multi-tenant organization scoping:
  // Scopes courses, enrollments, requests, sessions, and timetable to the logged-in user's institution.
  const userOrgId = currentUser?.organizationId || 'org_apex_tech';
  const userOrgCode = currentUser?.organizationCode?.toUpperCase();

  const isOrgMatch = (itemOrgId?: string, itemOrgCode?: string) => {
    if (itemOrgId && userOrgId && itemOrgId === userOrgId) return true;
    if (itemOrgCode && userOrgCode && itemOrgCode.toUpperCase() === userOrgCode) return true;
    if (!itemOrgId && userOrgId === 'org_apex_tech') return true;
    return false;
  };

  const scopedCourses = courses.filter(c => isOrgMatch(c.organizationId, c.organizationCode));
  const scopedCourseIds = new Set(scopedCourses.map(c => c.id));

  const scopedEnrollments = enrollments.filter(e => scopedCourseIds.has(e.courseId));
  const scopedRequests = requests.filter(r => isOrgMatch(r.organizationId, r.organizationCode) || scopedCourseIds.has(r.courseId));
  const scopedSessions = sessions.filter(s => isOrgMatch(s.organizationId, s.organizationCode) || scopedCourseIds.has(s.courseId));
  const scopedSessionIds = new Set(scopedSessions.map(s => s.id));
  const scopedAttendanceRecords = attendanceRecords.filter(r => 
    scopedCourseIds.has(r.courseId) || (r.sessionId && scopedSessionIds.has(r.sessionId))
  );
  const scopedTimetable = timetable.filter(t => isOrgMatch(t.organizationId, t.organizationCode));
  const scopedUsers = organizationUsers.filter(u => isOrgMatch(u.organizationId, u.organizationCode));
  // Before login (!currentUser), expose all departments & divisions so /login can auto-align ANY institute's Class/Dept Join Code
  const scopedDepartments = currentUser
    ? departments.filter(d => isOrgMatch(d.organizationId, d.organizationCode))
    : departments;
  const scopedDepartmentIds = new Set(scopedDepartments.map(d => d.id));
  const scopedDivisions = currentUser
    ? divisions.filter(div => isOrgMatch(div.organizationId, div.organizationCode) || scopedDepartmentIds.has(div.departmentId))
    : divisions;
  const scopedDivisionIds = new Set(scopedDivisions.map(d => d.id));
  const scopedAllocations = subjectAllocations.filter(a => 
    isOrgMatch(a.organizationId, a.organizationCode) || 
    scopedDivisionIds.has(a.divisionId) ||
    scopedCourseIds.has(a.courseId)
  );
  const scopedDeviceRequests = deviceChangeRequests.filter(r => 
    isOrgMatch(r.organizationId, r.organizationCode) || !r.organizationId
  );
  const scopedLeaveOdRequests = leaveOdRequests.filter(r =>
    isOrgMatch(r.organizationId, r.organizationCode) || !r.organizationId
  );
  const scopedCounselingLogs = gfmCounselingLogs.filter(l =>
    isOrgMatch(l.organizationId, l.organizationCode) || !l.organizationId
  );
  const scopedAgentActions = agentActionQueue.filter(a =>
    isOrgMatch(a.organizationId, a.organizationCode) || !a.organizationId
  );
  const scopedOutreachDispatches = outreachDispatches.filter(d =>
    isOrgMatch(d.organizationId, d.organizationCode) || !d.organizationId
  );

  // =========================================================================
  // GFM (Guardian Faculty Member) & Agentic AI Workflows
  // =========================================================================

  const submitLeaveOdRequest = async (data: {
    category: LeaveOdRequest['category'];
    fromDate: string;
    toDate: string;
    reason: string;
    proofSummary?: string;
  }): Promise<{ success: boolean; message: string; request?: LeaveOdRequest }> => {
    if (!currentUser) {
      return { success: false, message: 'You must be logged in to submit a leave or OD request.' };
    }

    const evaluation = evaluateLeaveOdRequest({
      studentUid: currentUser.uid,
      divisionId: currentUser.divisionId,
      fromDate: data.fromDate,
      toDate: data.toDate,
      category: data.category,
      proofSummary: data.proofSummary,
      timetable: scopedTimetable,
      existingLeaves: scopedLeaveOdRequests
    });

    const reqId = `leave_${Date.now()}`;
    const newReq = stripUndefined<LeaveOdRequest>({
      id: reqId,
      organizationId: currentUser.organizationId || 'org_apex_tech',
      organizationCode: currentUser.organizationCode || 'APEX101',
      studentUid: currentUser.uid,
      studentName: currentUser.fullName,
      studentRollNo: currentUser.studentId || currentUser.rollNo || 'N/A',
      studentEmail: currentUser.email,
      department: currentUser.department,
      departmentId: currentUser.departmentId,
      divisionId: currentUser.divisionId,
      divisionName: currentUser.divisionName,
      category: data.category,
      fromDate: data.fromDate,
      toDate: data.toDate,
      reason: data.reason.trim(),
      proofSummary: data.proofSummary?.trim() || undefined,
      affectedSlotIds: evaluation.affectedSlotIds,
      affectedLectureCount: evaluation.affectedLectureCount,
      credibilityScore: evaluation.credibilityScore,
      credibilityNotes: evaluation.credibilityNotes,
      status: 'pending',
      requestedAt: new Date().toISOString()
    });

    setLeaveOdRequests(prev => {
      const next = [newReq, ...prev.filter(r => r.id !== reqId)];
      try { localStorage.setItem('smartattend_leave_od_requests', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'leaveOdRequests', reqId), newReq);
      } catch (err) {
        console.warn('Firestore submitLeaveOdRequest error:', err);
      }
    }

    return {
      success: true,
      message: `Request submitted (${evaluation.affectedLectureCount} lecture slot(s) analyzed).`,
      request: newReq
    };
  };

  const reviewLeaveOdRequest = async (
    requestId: string,
    decision: 'approved' | 'rejected',
    teacherId: string,
    teacherName: string,
    reviewerNotes?: string
  ): Promise<void> => {
    const req = leaveOdRequests.find(r => r.id === requestId);
    if (!req) return;

    const reviewedAt = new Date().toISOString();
    const updates = stripUndefined({
      status: decision,
      reviewedByTeacherId: teacherId,
      reviewedByTeacherName: teacherName,
      reviewedAt,
      reviewerNotes: reviewerNotes?.trim() || undefined
    });

    setLeaveOdRequests(prev => {
      const next = prev.map(r => (r.id === requestId ? { ...r, ...updates } : r));
      try { localStorage.setItem('smartattend_leave_od_requests', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'leaveOdRequests', requestId), updates);
      } catch (err) {
        console.warn('Firestore reviewLeaveOdRequest error:', err);
      }
    }

    // If approved, automatically excuse any attendance records / conducted sessions in the date range
    if (decision === 'approved') {
      const matchingSessions = scopedSessions.filter(s => {
        const sDate = (s.lectureDate || s.startedAt || '').slice(0, 10);
        if (!sDate || sDate < req.fromDate || sDate > req.toDate) return false;
        const matchesSlot = req.affectedSlotIds?.length && s.timetableSlotId && req.affectedSlotIds.includes(s.timetableSlotId);
        const matchesDiv = req.divisionId && s.divisionId === req.divisionId;
        return Boolean(matchesSlot || matchesDiv);
      });

      const updatedRecords: AttendanceRecord[] = [...attendanceRecords];
      for (const sess of matchingSessions) {
        const existingIdx = updatedRecords.findIndex(
          r => r.sessionId === sess.id && r.studentUid === req.studentUid
        );
        if (existingIdx >= 0) {
          if (updatedRecords[existingIdx].status === 'absent') {
            updatedRecords[existingIdx] = { ...updatedRecords[existingIdx], status: 'excused' };
            if (isLiveFirebaseConfigured) {
              try {
                await updateDoc(doc(db, 'attendanceRecords', updatedRecords[existingIdx].id), { status: 'excused' });
              } catch {}
            }
          }
        } else {
          const recId = `session_${sess.id}_student_${req.studentUid}`;
          const excusedRec = stripUndefined<AttendanceRecord>({
            id: recId,
            organizationId: req.organizationId || userOrgId,
            organizationCode: req.organizationCode || userOrgCode,
            sessionId: sess.id,
            courseId: sess.courseId,
            studentUid: req.studentUid,
            studentName: req.studentName,
            studentRollNo: req.studentRollNo,
            markedAt: reviewedAt,
            status: 'excused',
            source: 'manual_teacher',
            verified: true
          });
          updatedRecords.unshift(excusedRec);
          if (isLiveFirebaseConfigured) {
            try {
              await setDoc(doc(db, 'attendanceRecords', recId), excusedRec);
            } catch {}
          }
        }
      }

      if (matchingSessions.length > 0) {
        setAttendanceRecords(updatedRecords);
        try { localStorage.setItem('smartattend_attendance_records', JSON.stringify(updatedRecords)); } catch {}
      }
    }
  };

  const addGfmCounselingLog = async (
    log: Omit<GfmCounselingLog, 'id' | 'createdAt'>
  ): Promise<GfmCounselingLog> => {
    const logId = `counsel_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const newLog = stripUndefined<GfmCounselingLog>({
      ...log,
      id: logId,
      organizationId: log.organizationId || currentUser?.organizationId || 'org_apex_tech',
      organizationCode: log.organizationCode || currentUser?.organizationCode || 'APEX101',
      createdAt: new Date().toISOString()
    });

    setGfmCounselingLogs(prev => {
      const next = [newLog, ...prev.filter(l => l.id !== logId)];
      try { localStorage.setItem('smartattend_gfm_counseling_logs', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await setDoc(doc(db, 'gfmCounselingLogs', logId), newLog);
      } catch (err) {
        console.warn('Firestore addGfmCounselingLog error:', err);
      }
    }

    return newLog;
  };

  const updateGfmCounselingLog = async (
    logId: string,
    updates: Partial<GfmCounselingLog>
  ): Promise<void> => {
    const cleanUpdates = stripUndefined({ ...updates, updatedAt: new Date().toISOString() });
    setGfmCounselingLogs(prev => {
      const next = prev.map(l => (l.id === logId ? { ...l, ...cleanUpdates } : l));
      try { localStorage.setItem('smartattend_gfm_counseling_logs', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'gfmCounselingLogs', logId), cleanUpdates);
      } catch (err) {
        console.warn('Firestore updateGfmCounselingLog error:', err);
      }
    }
  };

  const persistProposedAgentActions = async (
    candidates: Omit<AgentActionItem, 'id' | 'createdAt' | 'status'>[]
  ): Promise<AgentActionItem[]> => {
    if (candidates.length === 0) return [];
    const now = Date.now();
    const createdActions: AgentActionItem[] = candidates.map((candidate, idx) =>
      stripUndefined<AgentActionItem>({
        ...candidate,
        id: `gfm_act_${now}_${idx}`,
        organizationId: userOrgId,
        organizationCode: userOrgCode || 'APEX101',
        status: 'pending_approval',
        createdAt: new Date(now + idx).toISOString()
      })
    );

    setAgentActionQueue(prev => {
      const next = [...createdActions, ...prev];
      try { localStorage.setItem('smartattend_agent_action_queue', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      for (const item of createdActions) {
        try {
          await setDoc(doc(db, 'agentActionQueue', item.id), item);
        } catch (err) {
          console.warn('Firestore agentActionQueue setDoc notice:', err);
        }
      }
    }
    return createdActions;
  };

  const runGfmAgentScan = async (
    teacherUid?: string,
    teacherName?: string
  ): Promise<GfmMorningDigest> => {
    const targetUid = teacherUid || currentUser?.uid || 'teacher_prof_sharma';
    const targetName = teacherName || currentUser?.fullName || 'Dr. Alok Sharma';

    const digest = generateMorningGfmDigest({
      teacherUid: targetUid,
      teacherName: targetName,
      divisions: scopedDivisions,
      organizationUsers: scopedUsers,
      courses: scopedCourses,
      enrollments: scopedEnrollments,
      sessions: scopedSessions,
      attendanceRecords: scopedAttendanceRecords,
      timetable: scopedTimetable,
      dayConfigs,
      deviceChangeRequests: scopedDeviceRequests,
      leaveOdRequests: scopedLeaveOdRequests,
      counselingLogs: scopedCounselingLogs,
      existingActions: scopedAgentActions
    });

    await persistProposedAgentActions(digest.proposedActions);

    return digest;
  };

  const askSahayakGfmAgent = async (
    prompt: string,
    teacherUid?: string,
    teacherName?: string
  ): Promise<SahayakAgentResponse> => {
    const targetUid = teacherUid || currentUser?.uid || 'teacher_prof_sharma';
    const targetName = teacherName || currentUser?.fullName || 'Dr. Alok Sharma';

    const response = await runSahayakAgentPrompt(prompt, {
      teacherUid: targetUid,
      teacherName: targetName,
      divisions: scopedDivisions,
      organizationUsers: scopedUsers,
      courses: scopedCourses,
      enrollments: scopedEnrollments,
      sessions: scopedSessions,
      attendanceRecords: scopedAttendanceRecords,
      timetable: scopedTimetable,
      dayConfigs,
      deviceChangeRequests: scopedDeviceRequests,
      leaveOdRequests: scopedLeaveOdRequests,
      counselingLogs: scopedCounselingLogs,
      existingActions: scopedAgentActions
    });

    await persistProposedAgentActions(response.queuedActions);

    return response;
  };

  const claimGfmStudentBatch = async (
    divisionId: string,
    count: number,
    teacherUid?: string,
    teacherName?: string
  ): Promise<{ claimedCount: number; claimedStudents: UserProfile[]; message: string }> => {
    const targetUid = teacherUid || currentUser?.uid;
    const targetName = teacherName || currentUser?.fullName || 'Faculty Mentor';
    if (!targetUid) {
      throw new Error('You must be signed in to claim a GFM student batch.');
    }

    const targetDiv = divisions.find(d => d.id === divisionId);
    if (!targetDiv) {
      throw new Error('Selected division not found.');
    }

    const requestedCount = Math.max(0, Math.floor(count));
    if (requestedCount <= 0) {
      throw new Error('Please choose at least 1 student to pull into your GFM batch.');
    }

    const available = scopedUsers
      .filter(
        u =>
          u.role === 'student' &&
          !u.gfmTeacherId &&
          (u.divisionId === targetDiv.id ||
            (u.department === targetDiv.departmentName &&
              u.divisionName === targetDiv.name &&
              u.yearOfStudy === targetDiv.yearOfStudy))
      )
      .sort((a, b) =>
        (a.studentId || a.rollNo || a.fullName).localeCompare(b.studentId || b.rollNo || b.fullName)
      );

    if (available.length === 0) {
      return {
        claimedCount: 0,
        claimedStudents: [],
        message: `No unassigned students left in ${targetDiv.departmentName} - ${targetDiv.name}.`
      };
    }

    const selected = available.slice(0, requestedCount);
    const selectedUids = new Set(selected.map(s => s.uid));
    const assignedAt = new Date().toISOString();

    const nextAllUsers = organizationUsers.map(u =>
      selectedUids.has(u.uid)
        ? {
            ...u,
            gfmTeacherId: targetUid,
            gfmTeacherName: targetName,
            gfmAssignedAt: assignedAt,
            updatedAt: assignedAt
          }
        : u
    );

    setOrganizationUsers(nextAllUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(nextAllUsers));
    } catch {}

    if (isLiveFirebaseConfigured) {
      for (const stu of selected) {
        try {
          await updateDoc(doc(db, 'users', stu.uid), {
            gfmTeacherId: targetUid,
            gfmTeacherName: targetName,
            gfmAssignedAt: assignedAt,
            updatedAt: assignedAt
          });
        } catch (err) {
          console.warn('Firestore claimGfmStudentBatch notice:', err);
        }
      }
    }

    // Activate GFM Agent immediately on the newly claimed student batch
    const nextScopedUsers = nextAllUsers.filter(u => isOrgMatch(u.organizationId, u.organizationCode));
    const digest = generateMorningGfmDigest({
      teacherUid: targetUid,
      teacherName: targetName,
      divisions: scopedDivisions,
      organizationUsers: nextScopedUsers,
      courses: scopedCourses,
      enrollments: scopedEnrollments,
      sessions: scopedSessions,
      attendanceRecords: scopedAttendanceRecords,
      timetable: scopedTimetable,
      dayConfigs,
      deviceChangeRequests: scopedDeviceRequests,
      leaveOdRequests: scopedLeaveOdRequests,
      counselingLogs: scopedCounselingLogs,
      existingActions: scopedAgentActions
    });
    await persistProposedAgentActions(digest.proposedActions);

    const updatedClaimed = nextAllUsers.filter(u => selectedUids.has(u.uid));
    return {
      claimedCount: updatedClaimed.length,
      claimedStudents: updatedClaimed,
      message: `Pulled ${updatedClaimed.length} student(s) from ${targetDiv.yearOfStudy} (${targetDiv.name}) into your GFM batch and activated Sahayak AI.`
    };
  };

  const releaseGfmStudent = async (studentUid: string, teacherUid?: string): Promise<void> => {
    const callerUid = teacherUid || currentUser?.uid;
    const isAdminOrHod =
      currentUser?.role === 'admin' || currentUser?.role === 'dept_admin' || Boolean(currentUser?.isHOD);
    const targetStudent = organizationUsers.find(u => u.uid === studentUid);
    if (!targetStudent) return;
    if (!isAdminOrHod && targetStudent.gfmTeacherId !== callerUid) {
      throw new Error('Unauthorized: You can only release students from your own GFM batch.');
    }

    const updatedAt = new Date().toISOString();
    const nextAllUsers = organizationUsers.map(u => {
      if (u.uid !== studentUid) return u;
      return stripUndefined({
        ...u,
        gfmTeacherId: undefined,
        gfmTeacherName: undefined,
        gfmAssignedAt: undefined,
        updatedAt
      });
    });

    setOrganizationUsers(nextAllUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(nextAllUsers));
    } catch {}

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'users', studentUid), {
          gfmTeacherId: null,
          gfmTeacherName: null,
          gfmAssignedAt: null,
          updatedAt
        });
      } catch (err) {
        console.warn('Firestore releaseGfmStudent notice:', err);
      }
    }
  };

  const releaseGfmBatch = async (teacherUid?: string): Promise<void> => {
    const targetUid = teacherUid || currentUser?.uid;
    if (!targetUid) return;

    const releasedUids = organizationUsers
      .filter(u => u.role === 'student' && u.gfmTeacherId === targetUid)
      .map(u => u.uid);
    if (releasedUids.length === 0) return;

    const releasedSet = new Set(releasedUids);
    const updatedAt = new Date().toISOString();
    const nextAllUsers = organizationUsers.map(u => {
      if (!releasedSet.has(u.uid)) return u;
      return stripUndefined({
        ...u,
        gfmTeacherId: undefined,
        gfmTeacherName: undefined,
        gfmAssignedAt: undefined,
        updatedAt
      });
    });

    setOrganizationUsers(nextAllUsers);
    try {
      localStorage.setItem('smartattend_all_users', JSON.stringify(nextAllUsers));
    } catch {}

    if (isLiveFirebaseConfigured) {
      for (const uid of releasedUids) {
        try {
          await updateDoc(doc(db, 'users', uid), {
            gfmTeacherId: null,
            gfmTeacherName: null,
            gfmAssignedAt: null,
            updatedAt
          });
        } catch (err) {
          console.warn('Firestore releaseGfmBatch notice:', err);
        }
      }
    }
  };

  const approveAgentAction = async (
    actionId: string,
    teacherId: string,
    teacherName: string,
    editedDraftPayload?: Partial<AgentActionDraftPayload>
  ): Promise<void> => {
    const action = agentActionQueue.find(a => a.id === actionId);
    if (!action) return;

    const mergedDraft = { ...action.draftPayload, ...(editedDraftPayload || {}) };
    const reviewedAt = new Date().toISOString();
    let executionResult = `Approved and executed by ${teacherName} at ${new Date(reviewedAt).toLocaleTimeString()}.`;

    // Execute real workflow side-effects based on actionType
    if (action.actionType === 'counseling_invite') {
      const sessionDate = mergedDraft.suggestedDate || reviewedAt.slice(0, 10);
      await addGfmCounselingLog({
        organizationId: action.organizationId || userOrgId,
        organizationCode: action.organizationCode || userOrgCode || 'APEX101',
        gfmTeacherId: teacherId,
        gfmTeacherName: teacherName,
        studentUid: action.targetStudentUid,
        studentName: action.targetStudentName,
        studentRollNo: action.targetStudentRollNo,
        divisionId: action.divisionId,
        divisionName: action.divisionName,
        sessionDate,
        startTime: mergedDraft.suggestedStartTime || '14:00',
        endTime: mergedDraft.suggestedEndTime || '14:30',
        issueCategory: mergedDraft.issueCategory || 'attendance_drop',
        summaryNotes: mergedDraft.messageBody || action.rationale,
        actionAgreed: 'Scheduled 1-on-1 mentoring review via GFM Agent.',
        status: 'scheduled',
        createdByAgent: true
      });
      executionResult = `Scheduled 1-on-1 counseling slot on ${sessionDate}${mergedDraft.suggestedStartTime ? ` at ${mergedDraft.suggestedStartTime}` : ''}.`;
    } else if (action.actionType === 'od_leave_approval' && mergedDraft.leaveRequestId) {
      await reviewLeaveOdRequest(
        mergedDraft.leaveRequestId,
        'approved',
        teacherId,
        teacherName,
        'Approved via GFM Agent Action Queue'
      );
      executionResult = 'Approved student Leave/OD request and updated matching attendance logs.';
    } else if (action.actionType === 'parent_notice' || action.actionType === 'hod_escalation') {
      const subject =
        mergedDraft.subject ||
        (action.actionType === 'hod_escalation'
          ? `Urgent Attendance Condonation Review — ${action.targetStudentName} (${action.targetStudentRollNo})`
          : `Attendance Advisory — ${action.targetStudentName} (${action.targetStudentRollNo})`);
      const messageBody = mergedDraft.messageBody || action.rationale;
      const recipientLabel =
        mergedDraft.recipientLabel ||
        (action.actionType === 'hod_escalation'
          ? 'Department HOD'
          : `Parent/Guardian of ${action.targetStudentName}`);

      const delivery = await sendGfmOutreachDispatch({
        actionId: action.id,
        actionType: action.actionType,
        targetStudentUid: action.targetStudentUid,
        targetStudentName: action.targetStudentName,
        targetStudentRollNo: action.targetStudentRollNo,
        recipientLabel,
        recipientEmail: mergedDraft.recipientEmail,
        subject,
        messageBody,
        teacherId,
        teacherName
      });

      const dispatchId = `outreach_${Date.now()}`;
      const newDispatch = stripUndefined<GfmOutreachDispatch>({
        id: dispatchId,
        organizationId: action.organizationId || userOrgId,
        organizationCode: action.organizationCode || userOrgCode || 'APEX101',
        actionId: action.id,
        actionType: action.actionType,
        targetStudentUid: action.targetStudentUid,
        targetStudentName: action.targetStudentName,
        targetStudentRollNo: action.targetStudentRollNo,
        recipientLabel,
        recipientEmail: mergedDraft.recipientEmail,
        subject,
        messageBody,
        channel: delivery.channel,
        deliveryStatus: delivery.deliveryStatus,
        deliveryNote: delivery.deliveryNote,
        sentByTeacherId: teacherId,
        sentByTeacherName: teacherName,
        sentAt: reviewedAt
      });

      setOutreachDispatches(prev => {
        const next = [newDispatch, ...prev.filter(d => d.id !== dispatchId)];
        try { localStorage.setItem('smartattend_outreach_dispatches', JSON.stringify(next)); } catch {}
        return next;
      });

      if (isLiveFirebaseConfigured) {
        try {
          await setDoc(doc(db, 'outreachDispatches', dispatchId), newDispatch);
        } catch (err) {
          console.warn('Firestore outreachDispatches setDoc notice:', err);
        }
      }

      executionResult = delivery.deliveryNote;
    }

    const updates = stripUndefined({
      draftPayload: mergedDraft,
      status: 'executed' as const,
      executionResult,
      reviewedAt,
      reviewedByTeacherId: teacherId,
      reviewedByTeacherName: teacherName
    });

    setAgentActionQueue(prev => {
      const next = prev.map(a => (a.id === actionId ? { ...a, ...updates } : a));
      try { localStorage.setItem('smartattend_agent_action_queue', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'agentActionQueue', actionId), updates);
      } catch (err) {
        console.warn('Firestore approveAgentAction error:', err);
      }
    }
  };

  const dismissAgentAction = async (
    actionId: string,
    teacherId: string,
    teacherName: string
  ): Promise<void> => {
    const reviewedAt = new Date().toISOString();
    const updates = {
      status: 'dismissed' as const,
      reviewedAt,
      reviewedByTeacherId: teacherId,
      reviewedByTeacherName: teacherName
    };

    setAgentActionQueue(prev => {
      const next = prev.map(a => (a.id === actionId ? { ...a, ...updates } : a));
      try { localStorage.setItem('smartattend_agent_action_queue', JSON.stringify(next)); } catch {}
      return next;
    });

    if (isLiveFirebaseConfigured) {
      try {
        await updateDoc(doc(db, 'agentActionQueue', actionId), updates);
      } catch (err) {
        console.warn('Firestore dismissAgentAction error:', err);
      }
    }
  };

  return (
    <DataContext.Provider
      value={{
        courses: scopedCourses,
        enrollments: scopedEnrollments,
        requests: scopedRequests,
        sessions: scopedSessions,
        attendanceRecords: scopedAttendanceRecords,
        timetable: scopedTimetable,
        organizationUsers: scopedUsers,
        departments: scopedDepartments,
        divisions: scopedDivisions,
        subjectAllocations: scopedAllocations,
        addCourse,
        bulkAddCoursesForYear,
        updateCourse,
        deleteCourse,
        requestEnrollment,
        approveRequest,
        rejectRequest,
        manuallyEnrollStudent,
        removeStudentFromCourse,
        startAttendanceSession,
        updateSessionToken,
        pauseSession,
        resumeSession,
        endSession,
        verifyAndRecordAttendance,
        setPublishedTimetableSlots,
        saveAndPublishDivisionTimetable,
        syncAllocationsFromTimetableSlots,
        dayConfigs,
        setDayConfig,
        updateAttendanceStatus,
        addDepartment,
        removeDepartment,
        assignFacultyDepartment,
        removeFaculty,
        addDepartmentHierarchy,
        updateDepartmentHierarchy,
        deleteDepartmentHierarchy,
        assignDepartmentHOD,
        addDivision,
        updateDivision,
        deleteDivision,
        allocateSubjectToDivision,
        updateSubjectAllocation,
        removeSubjectAllocation,
        isFacultyAuthorizedForCourse,
        cancelScheduledLecture,
        rescheduleLecture,
        scheduleExtraLecture,
        getSlotConductStatus,
        bulkAddStudentsToDivision,
        bulkImportStudentsWithAuthToDivision,
        addStudentToDivision,
        updateClassStudentInfo,
        removeStudentFromDivision,
        bulkAddFacultyToDepartment,
        bulkImportFacultyWithAuthToDepartment,
        seedDepartmentDemoData,
        completeInstituteOnboarding,
        deviceChangeRequests: scopedDeviceRequests,
        requestDeviceChange,
        approveDeviceChange,
        rejectDeviceChange,
        resetStudentDevice,
        bindCurrentDevice,
        markManualAttendance,
        removeManualAttendance,
        leaveOdRequests: scopedLeaveOdRequests,
        gfmCounselingLogs: scopedCounselingLogs,
        agentActionQueue: scopedAgentActions,
        outreachDispatches: scopedOutreachDispatches,
        submitLeaveOdRequest,
        reviewLeaveOdRequest,
        addGfmCounselingLog,
        updateGfmCounselingLog,
        runGfmAgentScan,
        askSahayakGfmAgent,
        claimGfmStudentBatch,
        releaseGfmStudent,
        releaseGfmBatch,
        approveAgentAction,
        dismissAgentAction
      }}
    >
      {children}
    </DataContext.Provider>
  );
};

export const useData = () => {
  const context = useContext(DataContext);
  if (!context) {
    throw new Error('useData must be used within a DataProvider');
  }
  return context;
};
