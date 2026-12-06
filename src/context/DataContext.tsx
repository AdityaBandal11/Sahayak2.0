import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  Course, 
  CourseEnrollment, 
  EnrollmentRequest, 
  AttendanceSession, 
  AttendanceRecord,
  GeoLocationConfig
} from '../types';
import { 
  INITIAL_COURSES, 
  INITIAL_ENROLLMENTS, 
  INITIAL_REQUESTS, 
  INITIAL_SESSIONS, 
  INITIAL_ATTENDANCE_RECORDS
} from '../data/initialData';
import { 
  collection, 
  doc, 
  getDoc,
  setDoc, 
  updateDoc, 
  deleteDoc, 
  onSnapshot 
} from 'firebase/firestore';
import { db, isLiveFirebaseConfigured } from '../config/firebase';
import { calculateDistanceMeters } from '../lib/utils';
import { useAuth } from './AuthContext';

const stripUndefined = <T extends Record<string, any>>(obj: T): T => {
  const result: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (val === undefined) continue;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      result[key] = stripUndefined(val);
    } else {
      result[key] = val;
    }
  }
  return result as T;
};

interface DataContextType {
  courses: Course[];
  enrollments: CourseEnrollment[];
  requests: EnrollmentRequest[];
  sessions: AttendanceSession[];
  attendanceRecords: AttendanceRecord[];
  
  // Course actions
  addCourse: (course: Omit<Course, 'id' | 'createdAt' | 'status' | 'enrolledCount'>) => Promise<Course>;
  updateCourse: (id: string, updates: Partial<Course>) => Promise<void>;
  deleteCourse: (id: string) => Promise<void>;
  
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
    geofence?: GeoLocationConfig
  ) => Promise<AttendanceSession>;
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
  
  // Correction & manual overrides
  updateAttendanceStatus: (recordId: string, newStatus: 'present' | 'absent' | 'late' | 'excused', reason: string) => Promise<void>;
}

const DataContext = createContext<DataContextType | undefined>(undefined);

export const DataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const userOrgId = currentUser?.organizationId || 'org_apex_tech';
  const userOrgCode = currentUser?.organizationCode || 'APEX101';

  const [courses, setCourses] = useState<Course[]>(() => {
    const saved = localStorage.getItem('smartattend_courses');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isLiveFirebaseConfigured ? [] : INITIAL_COURSES;
  });

  const [enrollments, setEnrollments] = useState<CourseEnrollment[]>(() => {
    const saved = localStorage.getItem('smartattend_enrollments');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isLiveFirebaseConfigured ? [] : INITIAL_ENROLLMENTS;
  });

  const [requests, setRequests] = useState<EnrollmentRequest[]>(() => {
    const saved = localStorage.getItem('smartattend_requests');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isLiveFirebaseConfigured ? [] : INITIAL_REQUESTS;
  });

  const [sessions, setSessions] = useState<AttendanceSession[]>(() => {
    const saved = localStorage.getItem('smartattend_sessions');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isLiveFirebaseConfigured ? [] : INITIAL_SESSIONS;
  });

  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>(() => {
    const saved = localStorage.getItem('smartattend_attendance_records');
    if (saved) {
      try { return JSON.parse(saved); } catch {}
    }
    return isLiveFirebaseConfigured ? [] : INITIAL_ATTENDANCE_RECORDS;
  });

  // Always keep localStorage updated
  useEffect(() => {
    localStorage.setItem('smartattend_courses', JSON.stringify(courses));
    localStorage.setItem('smartattend_enrollments', JSON.stringify(enrollments));
    localStorage.setItem('smartattend_requests', JSON.stringify(requests));
    localStorage.setItem('smartattend_sessions', JSON.stringify(sessions));
    localStorage.setItem('smartattend_attendance_records', JSON.stringify(attendanceRecords));
  }, [courses, enrollments, requests, sessions, attendanceRecords]);

  // Real-time Firestore Sync Listeners
  useEffect(() => {
    if (!isLiveFirebaseConfigured) return;

    const unsubCourses = onSnapshot(collection(db, 'courses'), (snapshot) => {
      const items: Course[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
        setCourses(prev => {
          const ids = new Set(items.map(i => i.id));
          return [...items, ...prev.filter(p => !ids.has(p.id))];
        });
      }
    }, err => console.warn('Courses sync notice:', err));

    const unsubEnrollments = onSnapshot(collection(db, 'enrollments'), (snapshot) => {
      const items: CourseEnrollment[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      if (items.length > 0) {
        setEnrollments(prev => {
          const ids = new Set(items.map(i => i.id));
          return [...items, ...prev.filter(p => !ids.has(p.id))];
        });
      }
    }, err => console.warn('Enrollments sync notice:', err));

    const unsubRequests = onSnapshot(collection(db, 'enrollmentRequests'), (snapshot) => {
      const items: EnrollmentRequest[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.requestedAt || 0).getTime() - new Date(a.requestedAt || 0).getTime());
        setRequests(prev => {
          const ids = new Set(items.map(i => i.id));
          return [...items, ...prev.filter(p => !ids.has(p.id))];
        });
      }
    }, err => console.warn('Requests sync notice:', err));

    const unsubSessions = onSnapshot(collection(db, 'attendanceSessions'), (snapshot) => {
      const items: AttendanceSession[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime());
        setSessions(prev => {
          const ids = new Set(items.map(i => i.id));
          return [...items, ...prev.filter(p => !ids.has(p.id))];
        });
      }
    }, err => console.warn('Sessions sync notice:', err));

    const unsubAttendance = onSnapshot(collection(db, 'attendanceRecords'), (snapshot) => {
      const items: AttendanceRecord[] = [];
      snapshot.forEach((docSnap) => items.push({ id: docSnap.id, ...(docSnap.data() as any) }));
      if (items.length > 0) {
        items.sort((a, b) => new Date(b.markedAt || 0).getTime() - new Date(a.markedAt || 0).getTime());
        setAttendanceRecords(prev => {
          const ids = new Set(items.map(i => i.id));
          return [...items, ...prev.filter(p => !ids.has(p.id))];
        });
      }
    }, err => console.warn('Attendance sync notice:', err));

    return () => {
      unsubCourses();
      unsubEnrollments();
      unsubRequests();
      unsubSessions();
      unsubAttendance();
    };
  }, [isLiveFirebaseConfigured]);

  // Cross-tab localStorage sync
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'smartattend_sessions' && e.newValue) {
        try { setSessions(JSON.parse(e.newValue)); } catch {}
      }
      if (e.key === 'smartattend_attendance_records' && e.newValue) {
        try { setAttendanceRecords(JSON.parse(e.newValue)); } catch {}
      }
      if (e.key === 'smartattend_requests' && e.newValue) {
        try { setRequests(JSON.parse(e.newValue)); } catch {}
      }
      if (e.key === 'smartattend_enrollments' && e.newValue) {
        try { setEnrollments(JSON.parse(e.newValue)); } catch {}
      }
      if (e.key === 'smartattend_courses' && e.newValue) {
        try { setCourses(JSON.parse(e.newValue)); } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);

  // Course actions
  const addCourse = async (data: Omit<Course, 'id' | 'createdAt' | 'status' | 'enrolledCount'>) => {
    const courseId = `course_${Date.now()}`;
    const newCourse: Course = stripUndefined({
      ...data,
      id: courseId,
      organizationId: data.organizationId || userOrgId,
      organizationCode: data.organizationCode || userOrgCode,
      createdAt: new Date().toISOString(),
      status: 'active',
      enrolledCount: 0
    });

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'courses', courseId), newCourse);
      }
    } catch (err) {
      console.warn('Firestore addCourse notice:', err);
    }
    setCourses(prev => [newCourse, ...prev.filter(c => c.id !== courseId)]);
    return newCourse;
  };

  const updateCourse = async (id: string, updates: Partial<Course>) => {
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'courses', id), stripUndefined(updates));
      }
    } catch (err) {
      console.warn('Firestore updateCourse notice:', err);
    }
    setCourses(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
  };

  const deleteCourse = async (id: string) => {
    try {
      if (isLiveFirebaseConfigured) {
        await deleteDoc(doc(db, 'courses', id));
      }
    } catch (err) {
      console.warn('Firestore deleteCourse notice:', err);
    }
    setCourses(prev => prev.filter(c => c.id !== id));
    setEnrollments(prev => prev.filter(e => e.courseId !== id));
    setRequests(prev => prev.filter(r => r.courseId !== id));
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
    const newReq: EnrollmentRequest = stripUndefined({
      id: reqId,
      organizationId: course.organizationId || userOrgId,
      organizationCode: course.organizationCode || userOrgCode,
      studentId: studentUid,
      studentName,
      studentRollNo,
      studentEmail,
      courseId,
      courseCode: course.courseCode,
      courseName: course.courseName,
      teacherId: course.teacherId,
      status: 'pending',
      requestedAt: new Date().toISOString()
    });

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'enrollmentRequests', reqId), newReq);
      }
    } catch (err) {
      console.warn('Firestore requestEnrollment notice:', err);
    }

    setRequests(prev => [newReq, ...prev.filter(r => r.id !== reqId)]);
    return { success: true, message: 'Enrollment request submitted successfully to instructor.' };
  };

  const approveRequest = async (requestId: string) => {
    const req = requests.find(r => r.id === requestId);
    if (!req) return;

    const exists = enrollments.some(e => e.courseId === req.courseId && e.studentUid === req.studentId && e.status === 'active');
    const enrId = `enr_${Date.now()}`;

    if (!exists) {
      const newEnrollment: CourseEnrollment = stripUndefined({
        id: enrId,
        organizationId: req.organizationId || userOrgId,
        organizationCode: req.organizationCode || userOrgCode,
        courseId: req.courseId,
        studentUid: req.studentId,
        studentName: req.studentName,
        studentRollNo: req.studentRollNo,
        studentEmail: req.studentEmail,
        enrolledAt: new Date().toISOString(),
        status: 'active'
      });

      try {
        if (isLiveFirebaseConfigured) {
          await setDoc(doc(db, 'enrollments', enrId), newEnrollment);
          const course = courses.find(c => c.id === req.courseId);
          if (course) {
            await updateDoc(doc(db, 'courses', req.courseId), {
              enrolledCount: (course.enrolledCount || 0) + 1
            });
          }
        }
      } catch (err) {
        console.warn('Firestore approveRequest enrollment notice:', err);
      }

      setEnrollments(prev => [...prev, newEnrollment]);
      setCourses(prev => prev.map(c => c.id === req.courseId ? { ...c, enrolledCount: (c.enrolledCount || 0) + 1 } : c));
    }

    const reviewedAt = new Date().toISOString();
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'enrollmentRequests', requestId), {
          status: 'approved',
          reviewedAt
        });
      }
    } catch (err) {
      console.warn('Firestore approveRequest status notice:', err);
    }

    setRequests(prev => prev.map(r => r.id === requestId ? { ...r, status: 'approved', reviewedAt } : r));
  };

  const rejectRequest = async (requestId: string, reason?: string) => {
    const reviewedAt = new Date().toISOString();
    const decisionReason = reason || 'Application criteria not met';

    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'enrollmentRequests', requestId), {
          status: 'rejected',
          reviewedAt,
          decisionReason
        });
      }
    } catch (err) {
      console.warn('Firestore rejectRequest notice:', err);
    }

    setRequests(prev => prev.map(r => r.id === requestId ? { 
      ...r, 
      status: 'rejected', 
      reviewedAt,
      decisionReason
    } : r));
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
    const newEnrollment: CourseEnrollment = stripUndefined({
      id: enrId,
      organizationId: course.organizationId || userOrgId,
      organizationCode: course.organizationCode || userOrgCode,
      courseId,
      studentUid,
      studentName,
      studentRollNo,
      studentEmail,
      enrolledAt: new Date().toISOString(),
      status: 'active'
    });

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'enrollments', enrId), newEnrollment);
        await updateDoc(doc(db, 'courses', courseId), {
          enrolledCount: (course.enrolledCount || 0) + 1
        });
      }
    } catch (err) {
      console.warn('Firestore manuallyEnrollStudent notice:', err);
    }

    setEnrollments(prev => [...prev, newEnrollment]);
    setCourses(prev => prev.map(c => c.id === courseId ? { ...c, enrolledCount: (c.enrolledCount || 0) + 1 } : c));
    return { success: true, message: `${studentName} was successfully enrolled.` };
  };

  const removeStudentFromCourse = async (courseId: string, studentUid: string) => {
    const enr = enrollments.find(e => e.courseId === courseId && e.studentUid === studentUid);
    const course = courses.find(c => c.id === courseId);

    try {
      if (isLiveFirebaseConfigured && enr) {
        await deleteDoc(doc(db, 'enrollments', enr.id));
        if (course) {
          await updateDoc(doc(db, 'courses', courseId), {
            enrolledCount: Math.max(0, (course.enrolledCount || 1) - 1)
          });
        }
      }
    } catch (err) {
      console.warn('Firestore removeStudentFromCourse notice:', err);
    }

    setEnrollments(prev => prev.filter(e => !(e.courseId === courseId && e.studentUid === studentUid)));
    setCourses(prev => prev.map(c => c.id === courseId ? { ...c, enrolledCount: Math.max(0, (c.enrolledCount || 1) - 1) } : c));
  };

  // Session actions with Geofence configuration
  const startAttendanceSession = async (
    courseId: string, 
    teacherId: string, 
    lectureTopic: string, 
    qrRefreshIntervalSeconds: 3 | 5,
    geofence?: GeoLocationConfig
  ) => {
    const course = courses.find(c => c.id === courseId);
    const sessId = `sess_${Date.now()}`;
    const newSession: AttendanceSession = stripUndefined({
      id: sessId,
      organizationId: course?.organizationId || userOrgId,
      organizationCode: course?.organizationCode || userOrgCode,
      courseId,
      courseCode: course?.courseCode || 'CRS',
      courseName: course?.courseName || 'Lecture Session',
      teacherId,
      lectureTopic: lectureTopic.trim() || 'Scheduled Lecture',
      startedAt: new Date().toISOString(),
      status: 'active',
      qrRefreshIntervalSeconds,
      totalPresent: 0,
      createdAt: new Date().toISOString(),
      ...(geofence ? { geofence } : {})
    });

    setSessions(prev => [newSession, ...prev.filter(s => s.id !== sessId)]);
    try {
      const saved = localStorage.getItem('smartattend_sessions');
      const list = saved ? JSON.parse(saved) : [];
      localStorage.setItem('smartattend_sessions', JSON.stringify([newSession, ...list.filter((s: any) => s.id !== sessId)]));
    } catch {}

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'attendanceSessions', sessId), newSession);
      }
    } catch (err) {
      console.warn('Firestore startAttendanceSession notice:', err);
    }

    return newSession;
  };

  const updateSessionToken = async (sessionId: string, token: string, expiresAt: number) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, currentQrToken: token, tokenExpiresAt: expiresAt } : s));
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), {
          currentQrToken: token,
          tokenExpiresAt: expiresAt
        });
      }
    } catch (err) {
      console.warn('Firestore updateSessionToken notice:', err);
    }
  };

  const pauseSession = async (sessionId: string) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, status: 'paused' } : s));
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { status: 'paused' });
      }
    } catch (err) {
      console.warn('Firestore pauseSession notice:', err);
    }
  };

  const resumeSession = async (sessionId: string) => {
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, status: 'active' } : s));
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { status: 'active' });
      }
    } catch (err) {
      console.warn('Firestore resumeSession notice:', err);
    }
  };

  const endSession = async (sessionId: string) => {
    const endedAt = new Date().toISOString();
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, status: 'ended', endedAt } : s));
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'attendanceSessions', sessionId), { status: 'ended', endedAt });
      }
    } catch (err) {
      console.warn('Firestore endSession notice:', err);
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

    let session = sessions.find(s => s.id === sessionId);
    if (!session) {
      try {
        const saved = localStorage.getItem('smartattend_sessions');
        if (saved) {
          const parsed: AttendanceSession[] = JSON.parse(saved);
          session = parsed.find(s => s.id === sessionId);
        }
      } catch {}
    }

    if (!session && isLiveFirebaseConfigured) {
      try {
        const snap = await getDoc(doc(db, 'attendanceSessions', sessionId));
        if (snap.exists()) {
          session = { id: snap.id, ...(snap.data() as any) };
        }
      } catch (err) {
        console.warn('Direct fetch session notice:', err);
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
    const isEnrolled = enrollments.some(e => e.courseId === session!.courseId && e.studentUid === studentUid && e.status === 'active');
    if (!isEnrolled) {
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
    const newRecord: AttendanceRecord = stripUndefined({
      id: recordId,
      organizationId: session.organizationId || userOrgId,
      organizationCode: session.organizationCode || userOrgCode,
      sessionId,
      courseId: session.courseId,
      studentUid,
      studentName,
      studentRollNo,
      markedAt,
      status: 'present',
      source: 'qr_scan',
      verified: true,
      ...(studentCoords ? {
        studentCoordinates: {
          latitude: studentCoords.latitude,
          longitude: studentCoords.longitude,
          ...(typeof distanceMeters === 'number' && !isNaN(distanceMeters) ? { distanceMeters } : {})
        }
      } : {})
    });

    setAttendanceRecords(prev => [newRecord, ...prev.filter(r => r.id !== recordId)]);
    setSessions(prev => prev.map(s => s.id === sessionId ? { ...s, totalPresent: (s.totalPresent || 0) + 1 } : s));

    try {
      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'attendanceRecords', recordId), newRecord);
        await updateDoc(doc(db, 'attendanceSessions', sessionId), {
          totalPresent: (session.totalPresent || 0) + 1
        });
      }
    } catch (err) {
      console.warn('Firestore verifyAndRecordAttendance notice:', err);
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

  const updateAttendanceStatus = async (recordId: string, newStatus: 'present' | 'absent' | 'late' | 'excused', reason: string) => {
    setAttendanceRecords(prev => prev.map(r => r.id === recordId ? { ...r, status: newStatus } : r));
    try {
      if (isLiveFirebaseConfigured) {
        await updateDoc(doc(db, 'attendanceRecords', recordId), { status: newStatus });
      }
    } catch (err) {
      console.warn('Firestore updateAttendanceStatus notice:', err);
    }
    console.info(`[AUDIT] Record ${recordId} changed to ${newStatus}. Reason: ${reason}`);
  };

  // Scope data to the user's institute (preserving untagged legacy/demo items)
  const isOrgMatch = (orgId?: string, orgCode?: string) => {
    if (!orgId && !orgCode) return true;
    return orgId === userOrgId || orgCode === userOrgCode;
  };

  const scopedCourses = courses.filter(c => isOrgMatch(c.organizationId, c.organizationCode));
  const scopedCourseIds = new Set(scopedCourses.map(c => c.id));
  const scopedEnrollments = enrollments.filter(e => isOrgMatch(e.organizationId, e.organizationCode) || scopedCourseIds.has(e.courseId));
  const scopedRequests = requests.filter(r => isOrgMatch(r.organizationId, r.organizationCode) || scopedCourseIds.has(r.courseId));
  const scopedSessions = sessions.filter(s => isOrgMatch(s.organizationId, s.organizationCode) || scopedCourseIds.has(s.courseId));
  const scopedSessionIds = new Set(scopedSessions.map(s => s.id));
  const scopedAttendanceRecords = attendanceRecords.filter(r => isOrgMatch(r.organizationId, r.organizationCode) || scopedCourseIds.has(r.courseId) || scopedSessionIds.has(r.sessionId));

  return (
    <DataContext.Provider
      value={{
        courses: scopedCourses,
        enrollments: scopedEnrollments,
        requests: scopedRequests,
        sessions: scopedSessions,
        attendanceRecords: scopedAttendanceRecords,
        addCourse,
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
        updateAttendanceStatus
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
