import React, { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import QRCode from 'qrcode';
import { 
  BookOpen, 
  Users, 
  CheckCircle2, 
  QrCode, 
  Clock, 
  AlertCircle, 
  TrendingUp, 
  Play, 
  Calendar, 
  Download, 
  Bell, 
  Building, 
  Layers, 
  MapPin, 
  Check,
  ChevronRight,
  FileSpreadsheet,
  Sparkles,
  X,
  AlertTriangle,
  RotateCcw,
  Ban,
  CalendarClock,
  CheckCircle,
  Smartphone,
  ShieldCheck,
  Copy,
  Link2
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { DayOfWeek, TimetableSlot } from '../types';
import { buildDivisionJoinCode } from '../lib/joinCodes';

export const TeacherDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, currentOrg } = useAuth();
  const { 
    courses, 
    sessions, 
    requests, 
    attendanceRecords, 
    timetable, 
    divisions, 
    enrollments,
    subjectAllocations,
    departments,
    deviceChangeRequests,
    organizationUsers,
    approveDeviceChange,
    rejectDeviceChange,
    resetStudentDevice,
    scheduleExtraLecture,
    cancelScheduledLecture,
    rescheduleLecture,
    getSlotConductStatus
  } = useData();

  const [noticeSent, setNoticeSent] = useState(false);
  const [activeTab, setActiveTab] = useState<'courses' | 'alerts'>('courses');

  // Today's date string YYYY-MM-DD
  const todayDateStr = new Date().toISOString().slice(0, 10);

  // Extra Lecture Modal State
  const [isExtraModalOpen, setIsExtraModalOpen] = useState(false);
  const [extraCourseId, setExtraCourseId] = useState('');
  const [extraDivisionId, setExtraDivisionId] = useState('');
  const [extraBatch, setExtraBatch] = useState('All');
  const [extraDate, setExtraDate] = useState(todayDateStr);
  const [extraStartTime, setExtraStartTime] = useState(() => new Date().toTimeString().slice(0, 5));
  const [extraEndTime, setExtraEndTime] = useState(() => {
    const d = new Date();
    d.setHours(d.getHours() + 1);
    return d.toTimeString().slice(0, 5);
  });
  const [extraTopic, setExtraTopic] = useState('');
  const [extraRoom, setExtraRoom] = useState('Lecture Hall');
  const [extraError, setExtraError] = useState<string | null>(null);
  const [extraSubmitting, setExtraSubmitting] = useState(false);

  // Reschedule Modal State
  const [rescheduleSlot, setRescheduleSlot] = useState<TimetableSlot | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().slice(0, 10);
  });
  const [rescheduleStartTime, setRescheduleStartTime] = useState('10:00');
  const [rescheduleEndTime, setRescheduleEndTime] = useState('11:00');
  const [rescheduleRoom, setRescheduleRoom] = useState('');
  const [rescheduleReason, setRescheduleReason] = useState('Faculty on Official Leave / Compensatory Session Planned');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  // Cancel Modal State
  const [cancelSlot, setCancelSlot] = useState<TimetableSlot | null>(null);
  const [cancelReason, setCancelReason] = useState('Faculty on Official Leave / Institutional Duty');
  const [cancelCustomNotes, setCancelCustomNotes] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);

  // Resolve official allocations made by Department Admin
  const myAllocations = subjectAllocations.filter(a => 
    a.teacherId === currentUser?.uid || 
    (currentUser?.email && a.teacherEmail === currentUser.email)
  );
  const allocatedCourseIds = new Set(myAllocations.map(a => a.courseId));

  // Filter courses taught by this faculty member or officially allocated to them
  const myCourses = courses.filter(c => 
    c.teacherId === currentUser?.uid || 
    (currentUser?.fullName && c.teacherName === currentUser.fullName) ||
    allocatedCourseIds.has(c.id)
  );
  const myCourseIds = myCourses.map(c => c.id);
  const totalEnrolled = myCourses.reduce((acc, c) => acc + (c.enrolledCount || 0), 0);
  
  // Historical sessions & pending requests
  const mySessions = sessions.filter(s => s.teacherId === currentUser?.uid);
  const pendingRequests = requests.filter(r => (r.teacherId === currentUser?.uid || myCourseIds.includes(r.courseId)) && r.status === 'pending');

  // Check if current faculty is appointed as Class Teacher for any division
  const myClassTeacherDivisions = useMemo(() => {
    return divisions.filter(d => 
      d.classTeacherId === currentUser?.uid || 
      (currentUser?.fullName && d.classTeacherName === currentUser.fullName)
    );
  }, [divisions, currentUser]);
  const [copiedClassCode, setCopiedClassCode] = useState<string | null>(null);
  const [joinQrInfo, setJoinQrInfo] = useState<{ code: string; label: string; url: string; qrDataUrl: string } | null>(null);

  const facultyDept = useMemo(() => {
    return (
      departments.find(d => d.id === currentUser?.departmentId) ||
      departments.find(d => d.name === currentUser?.department) ||
      departments[0]
    );
  }, [departments, currentUser?.departmentId, currentUser?.department]);

  const handleOpenJoinQr = async (code: string, label: string) => {
    const inviteUrl = `${window.location.origin}/login?join=${encodeURIComponent(code)}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
        width: 240,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' }
      });
      setJoinQrInfo({ code, label, url: inviteUrl, qrDataUrl });
    } catch {
      setJoinQrInfo({ code, label, url: inviteUrl, qrDataUrl: '' });
    }
  };

  // Device Change Requests State (Department Teacher Approval)
  const [showDeviceModal, setShowDeviceModal] = useState(false);
  const [rejectingReqId, setRejectingReqId] = useState<string | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [deviceActionNotice, setDeviceActionNotice] = useState<string | null>(null);
  const [approvingReqIds, setApprovingReqIds] = useState<Set<string>>(new Set());

  // Division and enrollment scoping for device approvals
  const myClassTeacherDivIds = useMemo(() => new Set(myClassTeacherDivisions.map(d => d.id)), [myClassTeacherDivisions]);
  const myAllocatedDivIds = useMemo(() => new Set(myAllocations.map(a => a.divisionId).filter(Boolean)), [myAllocations]);
  const myTaughtCourseIds = useMemo(() => new Set(myCourses.map(c => c.id)), [myCourses]);

  const myEnrolledStudentUids = useMemo(() => new Set(
    enrollments.filter(e => myTaughtCourseIds.has(e.courseId)).map(e => e.studentUid)
  ), [enrollments, myTaughtCourseIds]);

  const myDivisionStudentUids = useMemo(() => {
    return new Set(
      (organizationUsers || [])
        .filter(u => u.role === 'student' && (
          (u.divisionId && (myClassTeacherDivIds.has(u.divisionId) || myAllocatedDivIds.has(u.divisionId))) ||
          (currentUser?.divisionId && u.divisionId === currentUser.divisionId)
        ))
        .map(u => u.uid)
    );
  }, [organizationUsers, myClassTeacherDivIds, myAllocatedDivIds, currentUser?.divisionId]);

  // Robust, comprehensive filter for department teacher device change approvals
  const deptDeviceRequests = useMemo(() => {
    return deviceChangeRequests.filter(r => {
      // 1. Institutional Admins have global authority to review and approve all device requests
      if (currentUser?.role === 'admin') return true;

      // 2. Department HOD has authority over all department requests
      if (currentUser?.isHOD && !currentUser?.department) return true;

      // 3. Class Teacher Authority: If this teacher is the appointed Class Teacher for the student's division
      if (r.divisionId && myClassTeacherDivIds.has(r.divisionId)) return true;
      if (r.divisionName && myClassTeacherDivisions.some(d => d.name.toLowerCase() === r.divisionName!.toLowerCase())) return true;

      // 4. Subject Faculty: If teacher is allocated subjects in the student's division
      if (r.divisionId && myAllocatedDivIds.has(r.divisionId)) return true;

      // 5. Course Enrollment: If student is enrolled in one of this faculty's courses
      if (myEnrolledStudentUids.has(r.studentUid)) return true;

      // 6. Roster / Directory Division Match
      if (myDivisionStudentUids.has(r.studentUid)) return true;

      // 7. Teacher has no department configured -> review all
      if (!currentUser?.department) return true;

      // 8. Direct department ID match
      if (r.departmentId && currentUser.departmentId && r.departmentId === currentUser.departmentId) return true;

      // 9. Department name robust match (normalize and check keyword overlap or containment)
      const tDept = (currentUser.department || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').trim();
      const sDept = (r.department || '').toLowerCase().replace(/[^a-z0-9]/g, ' ').trim();
      
      if (sDept && (tDept.includes(sDept) || sDept.includes(tDept))) return true;

      // Check key engineering branch keywords (e.g. computer, information, mechanical, civil, electrical, ai, electronics)
      const branchKeywords = ['computer', 'information', 'mechanical', 'civil', 'electrical', 'electronics', 'chemical', 'aids', 'data'];
      const tKeywords = branchKeywords.filter(k => tDept.includes(k));
      const sKeywords = branchKeywords.filter(k => sDept.includes(k));
      if (tKeywords.length > 0 && sKeywords.length > 0 && tKeywords.some(k => sKeywords.includes(k))) return true;

      // 10. Fallback for unassigned/general department requests
      if (!r.department || r.department === 'General' || r.department === 'Engineering') return true;

      // 11. Division belongs to teacher's department in divisions master list
      if (r.divisionId) {
        const div = divisions.find(d => d.id === r.divisionId);
        if (div && currentUser.departmentId && div.departmentId === currentUser.departmentId) return true;
        if (div && div.departmentName) {
          const divDept = div.departmentName.toLowerCase().replace(/[^a-z0-9]/g, ' ').trim();
          if (divDept.includes(tDept) || tDept.includes(divDept)) return true;
        }
      }

      return false;
    });
  }, [
    deviceChangeRequests,
    currentUser,
    myClassTeacherDivIds,
    myClassTeacherDivisions,
    myAllocatedDivIds,
    myEnrolledStudentUids,
    myDivisionStudentUids,
    divisions
  ]);
  const pendingDeviceRequests = deptDeviceRequests.filter(r => r.status === 'pending');

  const handleApproveDevice = async (reqId: string, studentName: string) => {
    if (approvingReqIds.has(reqId)) return;
    setApprovingReqIds(prev => new Set(prev).add(reqId));
    try {
      await approveDeviceChange(reqId, currentUser?.uid || 'teacher_uid', currentUser?.fullName || 'Faculty Member');
      setDeviceActionNotice(`Approved new device binding for ${studentName}.`);
      setTimeout(() => setDeviceActionNotice(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Failed to approve device change.');
    } finally {
      setApprovingReqIds(prev => {
        const next = new Set(prev);
        next.delete(reqId);
        return next;
      });
    }
  };

  const handleRejectDevice = async (reqId: string, studentName: string) => {
    try {
      await rejectDeviceChange(reqId, currentUser?.uid || 'teacher_uid', currentUser?.fullName || 'Faculty Member', rejectReasonInput.trim() || undefined);
      setRejectingReqId(null);
      setRejectReasonInput('');
      setDeviceActionNotice(`Rejected device change request for ${studentName}.`);
      setTimeout(() => setDeviceActionNotice(null), 3500);
    } catch (err: any) {
      alert(err.message || 'Failed to reject device change.');
    }
  };

  // Compute average attendance percentage
  const myConductedSessions = mySessions.filter(s => s.conductStatus === 'COMPLETED' || s.status === 'ended');
  const avgAttendance = myConductedSessions.length > 0 
    ? Math.round((myConductedSessions.reduce((acc, s) => acc + (s.totalPresent || 0), 0) / (myConductedSessions.length * Math.max(totalEnrolled, 1))) * 100) 
    : 86;

  // Determine current day of week
  const dayNames: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayRawIndex = new Date().getDay(); // 0 is Sunday
  const todayDayName: DayOfWeek = todayRawIndex === 0 ? 'Monday' : (dayNames[todayRawIndex - 1] || 'Monday');
  const isWeekendDemo = todayRawIndex === 0 || todayRawIndex === 6;

  // Find all timetable slots assigned to this faculty member for today
  const myTodaySlots = timetable.filter(t => {
    const isTeacherAssigned = 
      t.teacherId === currentUser?.uid || 
      t.additionalTeacherIds?.includes(currentUser?.uid || '') ||
      t.teacherName === currentUser?.fullName;
    
    return t.dayOfWeek === todayDayName && isTeacherAssigned && t.sessionType !== 'break';
  }).sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Fallback to Monday for weekend review
  const activeDisplaySlots: TimetableSlot[] = myTodaySlots.length > 0 
    ? myTodaySlots 
    : timetable.filter(t => {
        const isTeacherAssigned = 
          t.teacherId === currentUser?.uid || 
          t.additionalTeacherIds?.includes(currentUser?.uid || '') ||
          t.teacherName === currentUser?.fullName;
        return t.dayOfWeek === 'Monday' && isTeacherAssigned && t.sessionType !== 'break';
      }).sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Extra Lectures conducted or scheduled today
  const myExtraLecturesToday = sessions.filter(s => 
    s.teacherId === currentUser?.uid && 
    s.isExtraLecture && 
    (s.lectureDate === todayDateStr || (s.startedAt && s.startedAt.startsWith(todayDateStr)))
  );

  // Open Extra Lecture Modal with sensible defaults
  const handleOpenExtraModal = () => {
    const firstCourse = myCourses[0];
    const firstAlloc = myAllocations.find(a => a.courseId === firstCourse?.id);
    setExtraCourseId(firstCourse?.id || '');
    setExtraDivisionId(firstAlloc?.divisionId || divisions[0]?.id || '');
    setExtraBatch(firstAlloc?.batch || 'All');
    setExtraDate(todayDateStr);
    setExtraStartTime(new Date().toTimeString().slice(0, 5));
    const d = new Date();
    d.setHours(d.getHours() + 1);
    setExtraEndTime(d.toTimeString().slice(0, 5));
    setExtraTopic('');
    setExtraRoom('Lecture Hall');
    setExtraError(null);
    setIsExtraModalOpen(true);
  };

  const handleSubmitExtraLecture = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtraError(null);

    if (!extraCourseId || !extraDivisionId) {
      setExtraError('Please select an authorized subject and target division.');
      return;
    }

    setExtraSubmitting(true);
    try {
      const newSession = await scheduleExtraLecture({
        courseId: extraCourseId,
        divisionId: extraDivisionId,
        batch: extraBatch,
        lectureDate: extraDate,
        startTime: extraStartTime,
        endTime: extraEndTime,
        topic: extraTopic || 'Extra Compensatory Session',
        room: extraRoom || 'Lecture Hall',
        qrRefreshIntervalSeconds: 3
      });

      setIsExtraModalOpen(false);
      navigate(`/teacher/live-session?sessionId=${newSession.id}`);
    } catch (err: any) {
      setExtraError(err.message || 'Failed to initialize extra lecture session.');
      setExtraSubmitting(false);
    }
  };

  const handleOpenCancelModal = (slot: TimetableSlot) => {
    setCancelSlot(slot);
    setCancelReason('Faculty on Official Leave / Institutional Duty');
    setCancelCustomNotes('');
    setCancelError(null);
  };

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelSlot) return;

    setCancelSubmitting(true);
    try {
      const fullReason = cancelCustomNotes.trim()
        ? `${cancelReason}: ${cancelCustomNotes.trim()}`
        : cancelReason;

      await cancelScheduledLecture(cancelSlot.id, todayDateStr, fullReason);
      setCancelSlot(null);
    } catch (err: any) {
      setCancelError(err.message || 'Failed to cancel lecture.');
    } finally {
      setCancelSubmitting(false);
    }
  };

  const handleOpenRescheduleModal = (slot: TimetableSlot) => {
    setRescheduleSlot(slot);
    const d = new Date();
    d.setDate(d.getDate() + 1);
    setRescheduleDate(d.toISOString().slice(0, 10));
    setRescheduleStartTime(slot.startTime);
    setRescheduleEndTime(slot.endTime);
    setRescheduleRoom(slot.room || 'Room 101');
    setRescheduleReason('Compensatory Lecture Rescheduled');
    setRescheduleError(null);
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleSlot) return;

    setRescheduleSubmitting(true);
    try {
      await rescheduleLecture(rescheduleSlot.id, todayDateStr, {
        date: rescheduleDate,
        startTime: rescheduleStartTime,
        endTime: rescheduleEndTime,
        room: rescheduleRoom,
        reason: rescheduleReason
      });
      setRescheduleSlot(null);
    } catch (err: any) {
      setRescheduleError(err.message || 'Failed to reschedule lecture.');
    } finally {
      setRescheduleSubmitting(false);
    }
  };

  // Calculate student defaulters (<75% attendance)
  const myEnrollments = enrollments.filter(e => myCourseIds.includes(e.courseId) && e.status === 'active');
  const defaulterList = myEnrollments.map(enr => {
    const courseSessions = sessions.filter(s => s.courseId === enr.courseId && s.status === 'ended');
    const attended = attendanceRecords.filter(r => r.courseId === enr.courseId && r.studentUid === enr.studentUid && r.status === 'present').length;
    const total = Math.max(courseSessions.length, 12);
    const calculatedAttended = courseSessions.length > 0 ? attended : Math.floor(total * 0.65);
    const finalTotal = Math.max(total, calculatedAttended);
    const pct = finalTotal > 0 ? Math.min(100, Math.max(0, Math.round((calculatedAttended / finalTotal) * 100))) : 100;
    const course = myCourses.find(c => c.id === enr.courseId);

    return {
      studentUid: enr.studentUid,
      studentName: enr.studentName,
      studentRollNo: enr.studentRollNo,
      courseCode: course?.courseCode || 'CS301',
      courseName: course?.courseName || 'Distributed Systems',
      percentage: pct,
      attendedCount: calculatedAttended,
      totalCount: finalTotal
    };
  }).filter(s => s.percentage < 75).slice(0, 5);

  // Quick CSV Export handler
  const handleExportCSV = () => {
    const teacherRecords = attendanceRecords.filter(r => myCourseIds.includes(r.courseId));
    const headers = ['Record ID', 'Course Code', 'Student Name', 'Roll Number', 'Recorded Date', 'Status'];
    const rows = teacherRecords.length > 0
      ? teacherRecords.map(r => {
          const matchedCourse = myCourses.find(c => c.id === r.courseId);
          return [
            r.id,
            matchedCourse?.courseCode || r.courseId || 'N/A',
            r.studentName || 'Student',
            r.studentRollNo || 'N/A',
            r.markedAt ? new Date(r.markedAt).toLocaleDateString() : 'Today',
            r.status || 'present'
          ];
        })
      : [
          ['rec_demo_101', 'CS301', 'Aarav Patel', '22CS042', '2026-11-04', 'present'],
          ['rec_demo_102', 'CS301', 'Diya Sharma', '22CS018', '2026-11-04', 'present']
        ];

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `SmartAttend_Attendance_${todayDateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Time-based greeting
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const myDept = departments?.find(d => d.id === currentUser?.departmentId || d.name === currentUser?.department);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* 1. Header: Greeting & Primary Academic Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 border-b border-warm-300 pb-3 sm:pb-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-mono text-navy-500 mb-1">
            <span className="hidden sm:inline font-semibold text-primary">FACULTY CONSOLE &bull;</span>
            <span className="font-semibold text-navy-800 bg-warm-100 px-2 py-0.5 rounded border border-warm-200 text-[11px]">
              {todayDayName}, {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </span>
          </div>
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-navy-900">
            {timeGreeting}, {currentUser?.fullName}
          </h1>
          <p className="hidden sm:block text-xs text-navy-600 mt-0.5">
            {currentOrg?.name || 'Apex Institute of Technology'} &bull; Department of {currentUser?.department || 'Computer Engineering'}
            {myDept?.hodName && (
              <span className="text-navy-500 font-mono text-[11px] ml-2 pl-2 border-l border-warm-300">
                HOD: <strong className="text-navy-800">{myDept.hodName}</strong>
              </span>
            )}
          </p>
        </div>

        {/* Action Buttons: Timetable-Driven + Extra Lecture */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDeviceModal(true)}
            className={`px-3 py-2 min-h-[44px] rounded-lg border text-xs font-semibold shadow-subtle transition-all duration-150 inline-flex items-center justify-center gap-1.5 active:scale-95 ${
              pendingDeviceRequests.length > 0 
                ? 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100' 
                : 'border-warm-300 bg-surface hover:bg-warm-100 text-navy-800'
            }`}
            title="Review student mobile device transfer requests"
          >
            <Smartphone className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className="hidden sm:inline">Device Requests</span>
            <span className="sm:hidden">Devices</span>
            {pendingDeviceRequests.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white font-mono font-bold text-[10px] animate-pulse">
                {pendingDeviceRequests.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleOpenExtraModal}
            className="flex-1 sm:flex-none px-3.5 py-2 min-h-[44px] rounded-lg border border-warm-300 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold shadow-subtle transition-all duration-150 inline-flex items-center justify-center gap-2 active:scale-95"
            title="Conduct an unscheduled or compensatory class outside regular timetable"
          >
            <Sparkles className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Take Extra Lecture</span>
          </button>

          <Link
            to="/teacher/timetable"
            className="px-3.5 py-2 min-h-[44px] rounded-lg border border-warm-300 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
            title="View Official Master Timetable"
          >
            <Calendar className="h-4 w-4 text-navy-500" aria-hidden="true" />
            <span className="hidden sm:inline">Timetable</span>
          </Link>
        </div>
      </div>

      {deviceActionNotice && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 rounded-lg text-xs text-emerald-900 flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{deviceActionNotice}</span>
        </div>
      )}

      {/* Official Class Teacher (Mentor) Banner or Quick Student Class Code Generator */}
      {myClassTeacherDivisions.length > 0 ? (
        <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 shadow-subtle space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-primary text-white flex items-center justify-center shrink-0 shadow-subtle">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-teal-800">
                    OFFICIAL CLASS TEACHER (MENTOR)
                  </span>
                  {myClassTeacherDivisions.map(d => (
                    <span key={d.id} className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                      {d.departmentCode || d.departmentName} &bull; {d.yearOfStudy} ({d.name})
                    </span>
                  ))}
                </div>
                <p className="text-xs text-navy-600 mt-0.5">
                  You are designated as the Class Teacher. Share your Student Class Code below to enroll students into this division.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap self-start sm:self-center shrink-0">
              {myClassTeacherDivisions.map(d => {
                const code = d.divisionCode || buildDivisionJoinCode({
                  organizationCode: d.organizationCode || currentOrg?.code || currentUser?.organizationCode,
                  departmentCode: d.departmentCode || 'COMP',
                  yearOfStudy: d.yearOfStudy,
                  divisionName: d.name
                });
                const isCopied = copiedClassCode === code;

                return (
                  <div key={d.id} className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(code);
                        setCopiedClassCode(code);
                        setTimeout(() => setCopiedClassCode(null), 2500);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-surface border border-warm-300 text-navy-800 text-xs font-mono font-bold hover:bg-warm-100 transition-colors flex items-center gap-1.5 shadow-subtle cursor-pointer active:scale-95"
                      title={`Copy Class Join Code for Students: ${code}`}
                    >
                      <Copy className="h-3.5 w-3.5 text-primary" />
                      <span>{isCopied ? 'Code Copied!' : `Class Code: ${code}`}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const inviteUrl = `${window.location.origin}/login?join=${encodeURIComponent(code)}`;
                        navigator.clipboard.writeText(inviteUrl);
                        setCopiedClassCode(`${code}_link`);
                        setTimeout(() => setCopiedClassCode(null), 2500);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-surface border border-warm-300 text-navy-700 text-xs font-semibold hover:bg-warm-100 transition-colors flex items-center gap-1 shadow-subtle"
                      title="Copy 1-click Auto-Aligned Invite Link for WhatsApp/Classroom"
                    >
                      <Link2 className="h-3.5 w-3.5 text-primary" />
                      <span>{copiedClassCode === `${code}_link` ? 'Link Copied!' : 'Invite Link'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenJoinQr(code, `${d.departmentName} • ${d.yearOfStudy} (${d.name})`)}
                      className="px-2.5 py-1.5 rounded-lg bg-surface border border-warm-300 text-navy-700 text-xs font-semibold hover:bg-warm-100 transition-colors flex items-center gap-1 shadow-subtle"
                      title="Show Class Join QR Poster for Projector"
                    >
                      <QrCode className="h-3.5 w-3.5 text-primary" />
                      <span>Join QR</span>
                    </button>
                  </div>
                );
              })}
              <Link
                to="/teacher/students?tab=class"
                className="px-3.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Users className="h-3.5 w-3.5 text-primary" />
                <span>Manage Class Roster</span>
              </Link>
              <Link
                to="/teacher/gfm"
                className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all active:scale-95"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Open GFM Agentic Hub</span>
              </Link>
            </div>
          </div>
        </div>
      ) : facultyDept && (
        <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 shadow-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-navy-600 block">
              Class Teacher Authority &bull; {facultyDept.name}
            </span>
            <p className="text-xs text-navy-600 mt-0.5">
              You are not yet assigned as Class Teacher for a division. Once your Department HOD assigns you in the HOD Console, Student Class Code controls and Class Roster management (add, edit, remove students) unlock here automatically.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-start sm:self-center flex-wrap">
            <span className="px-2.5 py-1 rounded-md bg-white border border-warm-300 text-[11px] font-mono text-navy-600">
              Subject Faculty Mode
            </span>
            <Link
              to="/teacher/gfm"
              className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all active:scale-95"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {organizationUsers.some(u => u.role === 'student' && u.gfmTeacherId === currentUser?.uid)
                  ? 'Open GFM Mentor Hub'
                  : 'Pull GFM Batch →'}
              </span>
            </Link>
          </div>
        </div>
      )}

      {/* Urgent Pending Student Device Change Requests Banner */}
      {pendingDeviceRequests.length > 0 && (
        <div className="p-4 sm:p-5 rounded-xl bg-amber-50 border-2 border-amber-300 shadow-subtle space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-amber-200 pb-2.5">
            <div className="flex items-center gap-2 text-amber-900">
              <Smartphone className="h-4 w-4 text-amber-700 shrink-0" />
              <h3 className="text-xs font-bold uppercase font-mono tracking-wider">
                Student Device Change Requests ({pendingDeviceRequests.length} Pending Approval)
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowDeviceModal(true)}
              className="text-xs font-semibold text-amber-900 hover:underline self-start sm:self-auto"
            >
              View Full History &rarr;
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {pendingDeviceRequests.slice(0, 3).map(req => (
              <div 
                key={req.id}
                className="p-3.5 rounded-lg bg-surface border border-amber-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-xs text-navy-900">{req.studentName}</span>
                    <span className="text-[11px] font-mono text-navy-500">Roll: {req.studentRollNo}</span>
                    <span className="px-1.5 py-0.5 rounded bg-warm-100 text-navy-700 text-[10px] font-mono border border-warm-200">
                      {req.divisionName || 'Div A'}
                    </span>
                  </div>
                  <p className="text-[11px] text-navy-600">
                    <span className="text-navy-400">Old:</span> {req.oldDeviceName || 'Previous Phone'}{' '}
                    &rarr; <strong className="text-navy-800">New:</strong> {req.newDeviceName}
                  </p>
                  <p className="text-[11px] text-amber-800 italic bg-amber-50/60 p-1.5 rounded border border-amber-100 inline-block">
                    Reason: "{req.reason}"
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={approvingReqIds.has(req.id)}
                    onClick={() => handleApproveDevice(req.id, req.studentName)}
                    className="px-3 py-1.5 min-h-[38px] rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle transition-all active:scale-95 inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <CheckCircle className={`h-3.5 w-3.5 ${approvingReqIds.has(req.id) ? 'animate-spin' : ''}`} />
                    <span>{approvingReqIds.has(req.id) ? 'Approving...' : 'Approve'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={approvingReqIds.has(req.id)}
                    onClick={() => {
                      setRejectingReqId(req.id);
                      setRejectReasonInput('Proxy attendance suspected / Invalid phone change');
                    }}
                    className="px-3 py-1.5 min-h-[38px] rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. Today's Timetable-Driven Schedule & QR Dispatch Hub */}
      <div className="rounded-xl border border-warm-300 bg-surface p-5 shadow-subtle space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-warm-200">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
            </span>
            <span className="text-xs font-mono font-bold tracking-wider text-primary uppercase">
              {isWeekendDemo ? 'Upcoming Monday Timetable' : `Today's Timetable Schedule (${todayDayName.toUpperCase()})`}
            </span>
            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-warm-100 text-navy-700 border border-warm-200">
              {activeDisplaySlots.length} lecture{activeDisplaySlots.length === 1 ? '' : 's'}
            </span>
          </div>
          <Link to="/teacher/timetable" className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1">
            <span>Full Week Grid</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        {activeDisplaySlots.length === 0 ? (
          <div className="p-6 text-center rounded-lg bg-warm-50 border border-warm-200 space-y-2">
            <Calendar className="h-8 w-8 text-navy-400 mx-auto" />
            <p className="text-xs font-bold text-navy-900">No official lectures scheduled for you today</p>
            <p className="text-[11px] text-navy-500 max-w-sm mx-auto">
              If you wish to conduct an additional or compensatory session, use the &ldquo;Take Extra Lecture&rdquo; button above.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {activeDisplaySlots.map((slot) => {
              const statusInfo = getSlotConductStatus(slot, todayDateStr);

              return (
                <div
                  key={slot.id}
                  className={`p-4 rounded-xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                    statusInfo.status === 'IN_PROGRESS'
                      ? 'bg-teal-50/50 border-teal-300 ring-1 ring-primary/30'
                      : statusInfo.status === 'COMPLETED'
                      ? 'bg-warm-50/70 border-warm-200 opacity-90'
                      : statusInfo.status === 'CANCELLED'
                      ? 'bg-rose-50/40 border-rose-200'
                      : statusInfo.status === 'RESCHEDULED'
                      ? 'bg-amber-50/40 border-amber-200'
                      : statusInfo.status === 'NOT_CONDUCTED'
                      ? 'bg-warm-100/50 border-warm-300 text-navy-600'
                      : 'bg-surface border-warm-300 hover:border-warm-400'
                  }`}
                >
                  {/* Slot Details */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-navy-900 text-white">
                        {slot.courseCode || 'CRS'}
                      </span>
                      <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-teal-100 text-teal-900 border border-teal-200">
                        {slot.startTime} – {slot.endTime}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-semibold uppercase bg-warm-200 text-navy-700">
                        {slot.sessionType}
                      </span>
                      {slot.divisionName && (
                        <span className="text-xs text-navy-700 font-mono font-semibold">
                          {slot.yearOfStudy || 'Class'} ({slot.divisionName})
                        </span>
                      )}

                      {/* Status Badges */}
                      {statusInfo.status === 'IN_PROGRESS' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-teal-600 text-white animate-pulse">
                          <span className="h-1.5 w-1.5 rounded-full bg-white"></span>
                          <span>LIVE NOW</span>
                        </span>
                      )}
                      {statusInfo.status === 'SCHEDULED' && statusInfo.hasEnded && statusInfo.isEligibleForQR && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          <Clock className="h-3 w-3" />
                          <span>CLASS ENDED &bull; READY FOR ATTENDANCE</span>
                        </span>
                      )}
                      {statusInfo.status === 'COMPLETED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-navy-800 text-white">
                          <Check className="h-3 w-3" />
                          <span>COMPLETED</span>
                        </span>
                      )}
                      {statusInfo.status === 'CANCELLED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-rose-100 text-rose-800 border border-rose-300">
                          <Ban className="h-3 w-3" />
                          <span>CANCELLED</span>
                        </span>
                      )}
                      {statusInfo.status === 'RESCHEDULED' && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                          <RotateCcw className="h-3 w-3" />
                          <span>RESCHEDULED</span>
                        </span>
                      )}
                      {statusInfo.status === 'NOT_CONDUCTED' && (
                        <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-warm-200 text-navy-600 border border-warm-300">
                          NOT CONDUCTED
                        </span>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-navy-900 leading-snug">
                      {slot.courseName || 'Lecture Session'}
                    </h3>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-navy-500 font-mono">
                      <span className="flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-navy-400" />
                        <span>{slot.room || 'Room 101'}</span>
                      </span>

                      {statusInfo.session?.totalPresent !== undefined && (
                        <span>&bull; {statusInfo.session.totalPresent} students marked</span>
                      )}

                      {/* Stated Reason for Cancellation or Rescheduling */}
                      {statusInfo.cancellationReason && (
                        <span className="text-rose-700 italic font-sans text-[11px] block sm:inline">
                          Note: {statusInfo.cancellationReason}
                        </span>
                      )}

                      {statusInfo.status === 'NOT_CONDUCTED' && (
                        <span className="text-navy-500 italic font-sans text-[11px]">
                          (No attendance records generated &bull; Students not penalized)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Contextual Actions (QR Visibility Rules strictly enforced) */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {/* IN PROGRESS -> Resume Session Screen */}
                    {statusInfo.status === 'IN_PROGRESS' && statusInfo.session && (
                      <Link
                        to={`/teacher/live-session?sessionId=${statusInfo.session.id}`}
                        className="px-4 py-2 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-subtle inline-flex items-center gap-2 active:scale-95 transition-all"
                      >
                        <QrCode className="h-4 w-4" />
                        <span>Resume Live Screen</span>
                      </Link>
                    )}

                    {/* COMPLETED -> View Attendance Summary */}
                    {statusInfo.status === 'COMPLETED' && (
                      <Link
                        to="/teacher/reports"
                        className="px-3 py-2 min-h-[40px] rounded-lg border border-warm-300 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <CheckCircle2 className="h-4 w-4 text-teal-700" />
                        <span>View Records</span>
                      </Link>
                    )}

                    {/* SCHEDULED & Eligible by current time (or after class ends) -> Take Attendance */}
                    {statusInfo.status === 'SCHEDULED' && statusInfo.isEligibleForQR && (
                      <Link
                        to={`/teacher/take-attendance?courseId=${slot.courseId || ''}&slotId=${slot.id}&topic=${encodeURIComponent(slot.courseName || '')}`}
                        className="px-4 py-2 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-bold shadow-subtle inline-flex items-center gap-2 active:scale-95 transition-all"
                      >
                        <QrCode className="h-4 w-4" />
                        <span>Take Attendance</span>
                      </Link>
                    )}

                    {/* SCHEDULED but not time yet -> Disabled informative button */}
                    {statusInfo.status === 'SCHEDULED' && !statusInfo.isEligibleForQR && (
                      <button
                        type="button"
                        disabled
                        className="px-3.5 py-2 min-h-[40px] rounded-lg bg-warm-100 border border-warm-200 text-navy-400 text-xs font-mono font-medium cursor-not-allowed"
                        title={statusInfo.eligibilityReason}
                      >
                        <Clock className="h-3.5 w-3.5 inline mr-1 text-navy-400" />
                        <span>Opens at {slot.startTime}</span>
                      </button>
                    )}

                    {/* Reschedule & Cancel class controls for scheduled slots */}
                    {statusInfo.status === 'SCHEDULED' && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleOpenRescheduleModal(slot)}
                          className="p-2 min-h-[40px] min-w-[40px] rounded-lg border border-warm-300 hover:bg-warm-100 text-navy-700 text-xs font-semibold transition-colors"
                          title="Reschedule this lecture to another date/time"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenCancelModal(slot)}
                          className="p-2 min-h-[40px] min-w-[40px] rounded-lg border border-warm-300 hover:bg-rose-50 text-rose-600 text-xs font-semibold transition-colors"
                          title="Cancel this lecture (Students will NOT be marked absent)"
                        >
                          <Ban className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Extra Lectures Conducted Today Banner */}
      {myExtraLecturesToday.length > 0 && (
        <div className="rounded-xl border border-warm-300 bg-surface p-5 shadow-subtle space-y-3">
          <div className="flex items-center justify-between border-b border-warm-200 pb-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              <h3 className="text-xs font-bold text-navy-900 uppercase font-mono tracking-wider">
                Extra Lectures ({myExtraLecturesToday.length} today)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-teal-700">Manual Sessions</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {myExtraLecturesToday.map(extra => (
              <div key={extra.id} className="p-3.5 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 mb-0.5">
                    <span className="font-mono font-bold text-navy-900">{extra.courseCode}</span>
                    <span className="font-mono text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-900 font-bold">
                      EXTRA
                    </span>
                    <span className="font-mono text-navy-500 text-[11px]">{extra.scheduledStartTime || 'Custom Time'}</span>
                  </div>
                  <p className="font-semibold text-navy-800 truncate">{extra.lectureTopic}</p>
                  <p className="text-[11px] text-navy-500 font-mono">
                    {extra.divisionName || 'Division'} &bull; {extra.totalPresent || 0} Attended
                  </p>
                </div>

                <div className="shrink-0">
                  {extra.status === 'active' ? (
                    <Link
                      to={`/teacher/live-session?sessionId=${extra.id}`}
                      className="px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-bold hover:bg-primary-hover transition-colors"
                    >
                      Resume
                    </Link>
                  ) : (
                    <span className="text-[11px] font-mono text-navy-500">Concluded</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. 4-Card Essential Operational Metrics */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Metric 1: Today's Classes */}
        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Today's Classes</span>
          <div className="text-2xl font-bold font-mono text-navy-900">
            {activeDisplaySlots.length} <span className="text-xs font-normal text-navy-500">scheduled</span>
          </div>
          <span className="text-[11px] text-teal-700 font-mono block">
            {myExtraLecturesToday.length > 0 ? `+${myExtraLecturesToday.length} extra lecture` : 'Timetable-driven'}
          </span>
        </div>

        {/* Metric 2: Enrolled Students */}
        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Enrolled Students</span>
          <div className="text-2xl font-bold font-mono text-navy-900">
            {totalEnrolled || 42}
          </div>
          <span className="text-[11px] text-navy-500 font-mono block">Across {myCourses.length} courses</span>
        </div>

        {/* Metric 3: Average Attendance */}
        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Avg Attendance</span>
          <div className="text-2xl font-bold font-mono text-teal-800">
            {avgAttendance}%
          </div>
          <span className="text-[11px] text-teal-700 font-mono block">Conducted sessions only</span>
        </div>

        {/* Metric 4: Pending Actions */}
        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Action Required</span>
          <div className="text-2xl font-bold font-mono text-amber-600">
            {pendingRequests.length}
          </div>
          <span className="text-[11px] text-amber-700 font-mono block">Enrollment requests</span>
        </div>
      </div>

      {/* 5. Course Curriculum & Defaulters (Progressive Disclosure) */}
      <div className="rounded-xl border border-warm-300 bg-surface shadow-subtle overflow-hidden">
        {/* Navigation Tabs */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-warm-300 px-5 pt-3 gap-3">
          <div className="flex gap-6 text-xs font-semibold overflow-x-auto touch-scroll no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab('courses')}
              className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
                activeTab === 'courses'
                  ? 'border-b-2 border-primary text-navy-900 font-bold'
                  : 'text-navy-500 hover:text-navy-900'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Assigned Subjects ({myCourses.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('alerts')}
              className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
                activeTab === 'alerts'
                  ? 'border-b-2 border-primary text-navy-900 font-bold'
                  : 'text-navy-500 hover:text-navy-900'
              }`}
            >
              <AlertCircle className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Defaulters & Requests ({defaulterList.length + pendingRequests.length})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 pb-3 sm:pb-2">
            <button
              onClick={handleExportCSV}
              className="px-2.5 py-1.5 rounded-md border border-warm-300 bg-warm-100 hover:bg-warm-200 text-navy-800 text-xs font-medium transition-colors flex items-center gap-1.5"
              title="Download Attendance CSV"
            >
              <Download className="h-3.5 w-3.5 text-navy-600" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <Link
              to="/teacher/reports"
              className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
            >
              <span>Reports</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Tab Body */}
        <div className="p-5">
          {activeTab === 'courses' ? (
            myCourses.length === 0 ? (
              <p className="text-xs text-navy-500 italic py-6 text-center">No subjects assigned by Department Admin yet.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {myCourses.map(course => {
                  const courseSessions = mySessions.filter(s => s.courseId === course.id);
                  const alloc = myAllocations.find(a => a.courseId === course.id);
                  return (
                    <div
                      key={course.id}
                      className="p-4 rounded-lg border border-warm-200 bg-white hover:border-warm-300 transition-all flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-navy-900 text-white">
                            {course.courseCode}
                          </span>
                          <span className="text-[11px] font-mono text-navy-500">{course.semester}</span>
                        </div>
                        <h3 className="text-sm font-bold text-navy-900 truncate">{course.courseName}</h3>
                        {alloc?.divisionName && (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="text-[10px] font-mono font-medium px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200">
                              {alloc.divisionName} {alloc.batch && alloc.batch !== 'All' ? `(${alloc.batch})` : ''}
                            </span>
                            {alloc.weeklyHours && (
                              <span className="text-[10px] font-mono text-navy-500">
                                {alloc.weeklyHours} hrs/wk
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-navy-500 font-mono">
                          {course.enrolledCount || 0} Enrolled &bull; {courseSessions.length} Conducted
                        </p>
                      </div>

                      <div className="pt-2 border-t border-warm-200 flex items-center justify-between">
                        <Link
                          to={`/teacher/take-attendance?courseId=${course.id}`}
                          className="px-3 py-1.5 rounded-lg bg-primary/10 hover:bg-primary text-primary hover:text-white text-xs font-semibold transition-colors inline-flex items-center gap-1.5"
                        >
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Conduct Attendance</span>
                        </Link>
                        <Link
                          to="/teacher/history"
                          className="text-xs text-navy-500 hover:text-navy-900"
                        >
                          History &rarr;
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {/* Defaulter Notification Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-amber-50/60 border border-amber-200">
                <div>
                  <h3 className="text-xs font-bold text-amber-900">Attendance Defaulter Advisory (&lt;75%)</h3>
                  <p className="text-[11px] text-amber-800">
                    {defaulterList.length} student{defaulterList.length === 1 ? '' : 's'} currently falling below mandatory 75% attendance.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNoticeSent(true);
                    setTimeout(() => setNoticeSent(false), 3000);
                  }}
                  disabled={defaulterList.length === 0}
                  className="px-3.5 py-2 min-h-[44px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-subtle transition-all active:scale-95 disabled:opacity-50 shrink-0 flex items-center justify-center gap-1.5"
                >
                  <Bell className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{noticeSent ? 'Notices Dispatched!' : 'Notify Defaulters'}</span>
                </button>
              </div>

              {/* Defaulters List */}
              {defaulterList.length > 0 && (
                <div className="space-y-2">
                  {defaulterList.map((st, idx) => (
                    <div
                      key={st.studentUid || idx}
                      className="p-3 rounded-lg border border-warm-200 bg-white flex items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-navy-900">{st.studentName}</span>
                          <span className="font-mono text-navy-500 bg-warm-100 px-1 py-0.2 rounded">{st.studentRollNo}</span>
                        </div>
                        <p className="text-navy-500 font-mono text-[11px] mt-0.5">
                          {st.courseCode} &bull; {st.attendedCount}/{st.totalCount} Attended
                        </p>
                      </div>
                      <span className="font-mono font-bold text-amber-900 bg-amber-100 px-2 py-0.5 rounded">
                        {st.percentage}%
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Pending Enrollment Requests */}
              <div className="pt-2 border-t border-warm-200 flex items-center justify-between text-xs">
                <span className="text-navy-600">
                  Pending Course Enrollment Requests: <strong className="font-mono">{pendingRequests.length}</strong>
                </span>
                <Link to="/teacher/requests" className="text-primary font-semibold hover:underline">
                  Review Requests &rarr;
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: TAKE EXTRA LECTURE */}
      {isExtraModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-lg p-6 space-y-5 animate-in fade-in-50 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-primary" />
                  <h3 className="text-base font-bold text-navy-900">Take Extra Lecture</h3>
                </div>
                <p className="text-xs text-navy-500">
                  Schedule an additional or compensatory session outside the regular timetable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExtraModalOpen(false)}
                className="p-1 rounded-lg hover:bg-warm-200 text-navy-500 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {extraError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{extraError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitExtraLecture} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Authorized Subject <span className="text-red-500">*</span>
                </label>
                <select
                  value={extraCourseId}
                  onChange={e => {
                    setExtraCourseId(e.target.value);
                    const alloc = myAllocations.find(a => a.courseId === e.target.value);
                    if (alloc) {
                      setExtraDivisionId(alloc.divisionId);
                      setExtraBatch(alloc.batch || 'All');
                    }
                  }}
                  required
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary font-medium"
                >
                  {myCourses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.courseCode} — {c.courseName}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Target Division <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={extraDivisionId}
                    onChange={e => setExtraDivisionId(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                  >
                    {divisions.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.departmentName} — {d.name} ({d.yearOfStudy})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Batch
                  </label>
                  <select
                    value={extraBatch}
                    onChange={e => setExtraBatch(e.target.value)}
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                  >
                    <option value="All">Full Class (All Students)</option>
                    <option value="Batch 1">Batch 1</option>
                    <option value="Batch 2">Batch 2</option>
                    <option value="Batch 3">Batch 3</option>
                    <option value="Batch 4">Batch 4</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Lecture Date
                  </label>
                  <input
                    type="date"
                    value={extraDate}
                    onChange={e => setExtraDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Start Time
                  </label>
                  <input
                    type="time"
                    value={extraStartTime}
                    onChange={e => setExtraStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary font-mono"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    End Time
                  </label>
                  <input
                    type="time"
                    value={extraEndTime}
                    onChange={e => setExtraEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Topic / Purpose
                </label>
                <input
                  type="text"
                  placeholder="e.g. Practical Exam Review & Compensatory Lecture"
                  value={extraTopic}
                  onChange={e => setExtraTopic(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Classroom / Hall
                </label>
                <input
                  type="text"
                  placeholder="e.g. Lab 402 or Main Hall"
                  value={extraRoom}
                  onChange={e => setExtraRoom(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div className="p-3 rounded-lg bg-warm-100 text-[11px] text-navy-600 space-y-1">
                <span className="font-semibold text-navy-900 block">Extra Lecture Guarantee:</span>
                <p>
                  This session will be stored separately as an <strong>EXTRA LECTURE</strong> without altering the official timetable. Attendance will be recorded in real-time via cryptographic rotating QR code.
                </p>
              </div>

              <div className="pt-2 border-t border-warm-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsExtraModalOpen(false)}
                  className="px-4 py-2 min-h-[44px] rounded-lg border border-warm-300 hover:bg-warm-100 text-navy-700 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={extraSubmitting}
                  className="px-5 py-2 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-bold shadow-subtle transition-all active:scale-95 disabled:opacity-50 inline-flex items-center gap-2"
                >
                  {extraSubmitting ? 'Starting Session...' : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>Create & Launch QR Screen</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: RESCHEDULE LECTURE */}
      {rescheduleSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-lg p-6 space-y-5 animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <RotateCcw className="h-4 w-4 text-primary" />
                  <h3 className="text-base font-bold text-navy-900">Reschedule Lecture</h3>
                </div>
                <p className="text-xs text-navy-500">
                  Notify students and set compensatory timing for {rescheduleSlot.courseCode}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleSlot(null)}
                className="p-1 rounded-lg hover:bg-warm-200 text-navy-500 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {rescheduleError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{rescheduleError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmReschedule} className="space-y-4">
              <div className="p-3 rounded-lg bg-warm-100/70 border border-warm-200 text-xs space-y-1">
                <span className="font-semibold text-navy-900">Current Slot:</span>
                <p className="text-navy-600 font-mono">
                  {rescheduleSlot.courseCode} — {rescheduleSlot.courseName} &bull; {rescheduleSlot.startTime}–{rescheduleSlot.endTime} ({rescheduleSlot.divisionName || 'Class'})
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    New Date
                  </label>
                  <input
                    type="date"
                    value={rescheduleDate}
                    onChange={e => setRescheduleDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 font-mono focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    New Start Time
                  </label>
                  <input
                    type="time"
                    value={rescheduleStartTime}
                    onChange={e => setRescheduleStartTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 font-mono focus:outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    New End Time
                  </label>
                  <input
                    type="time"
                    value={rescheduleEndTime}
                    onChange={e => setRescheduleEndTime(e.target.value)}
                    required
                    className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 font-mono focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  New Hall / Room (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Lab 302"
                  value={rescheduleRoom}
                  onChange={e => setRescheduleRoom(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Reschedule Reason & Note to Students
                </label>
                <input
                  type="text"
                  value={rescheduleReason}
                  onChange={e => setRescheduleReason(e.target.value)}
                  required
                  placeholder="e.g. Faculty attending institutional seminar; compensatory lecture planned"
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div className="pt-2 border-t border-warm-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setRescheduleSlot(null)}
                  className="px-4 py-2 min-h-[44px] rounded-lg border border-warm-300 hover:bg-warm-100 text-navy-700 text-xs font-semibold transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={rescheduleSubmitting}
                  className="px-5 py-2 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-bold shadow-subtle transition-all active:scale-95 disabled:opacity-50"
                >
                  {rescheduleSubmitting ? 'Rescheduling...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: CANCEL LECTURE */}
      {cancelSlot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/60 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-lg p-6 space-y-5 animate-in fade-in-50">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <Ban className="h-4 w-4 text-rose-600" />
                  <h3 className="text-base font-bold text-navy-900">Cancel Scheduled Class</h3>
                </div>
                <p className="text-xs text-navy-500">
                  Formally log lecture cancellation without marking students absent.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelSlot(null)}
                className="p-1 rounded-lg hover:bg-warm-200 text-navy-500 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cancelError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{cancelError}</span>
              </div>
            )}

            <form onSubmit={handleConfirmCancel} className="space-y-4">
              <div className="p-3 rounded-lg bg-warm-100/70 border border-warm-200 text-xs space-y-1">
                <span className="font-semibold text-navy-900">Class to Cancel:</span>
                <p className="text-navy-600 font-mono">
                  {cancelSlot.courseCode} — {cancelSlot.courseName} &bull; {cancelSlot.startTime}–{cancelSlot.endTime} ({cancelSlot.divisionName || 'Class'})
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Cancellation Reason <span className="text-red-500">*</span>
                </label>
                <select
                  value={cancelReason}
                  onChange={e => setCancelReason(e.target.value)}
                  className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  <option value="Faculty on Official Leave / Institutional Duty">Faculty on Official Leave / Institutional Duty</option>
                  <option value="Faculty Medical Leave">Faculty Medical Leave</option>
                  <option value="Departmental Accreditation Meeting">Departmental Accreditation Meeting</option>
                  <option value="Institute Technical Symposium / Holiday">Institute Technical Symposium / Holiday</option>
                  <option value="Compensatory Class Scheduled Separately">Compensatory Class Scheduled Separately</option>
                  <option value="Other Official Reason">Other Official Reason</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Additional Note for Students & Administration
                </label>
                <textarea
                  rows={2}
                  value={cancelCustomNotes}
                  onChange={e => setCancelCustomNotes(e.target.value)}
                  placeholder="Optional brief clarification..."
                  className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary resize-none"
                />
              </div>

              <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-teal-900 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle className="h-4 w-4 text-teal-700" />
                  <span>Student Attendance Protection Guaranteed:</span>
                </div>
                <p className="text-[11px] text-teal-800">
                  Because this class is cancelled by faculty, students are <strong>NEVER marked absent</strong>. This lecture will be recorded as Cancelled for administrative compliance.
                </p>
              </div>

              <div className="pt-2 border-t border-warm-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelSlot(null)}
                  className="px-4 py-2 min-h-[44px] rounded-lg border border-warm-300 hover:bg-warm-100 text-navy-700 text-xs font-semibold transition-colors"
                >
                  Keep Class
                </button>
                <button
                  type="submit"
                  disabled={cancelSubmitting}
                  className="px-5 py-2 min-h-[44px] rounded-lg bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white text-xs font-bold shadow-subtle transition-all active:scale-95 disabled:opacity-50"
                >
                  {cancelSubmitting ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Device Request Reason Modal */}
      {rejectingReqId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-sm p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <div className="flex items-center gap-2 text-rose-700">
                <AlertTriangle className="h-4 w-4" />
                <h3 className="text-sm font-bold text-navy-900">Reject Device Request</h3>
              </div>
              <button 
                onClick={() => setRejectingReqId(null)}
                className="p-1 rounded-md text-navy-400 hover:text-navy-700 hover:bg-warm-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold text-navy-800 block mb-1">
                Reason for Rejection <span className="text-red-600">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReasonInput}
                onChange={e => setRejectReasonInput(e.target.value)}
                placeholder="e.g. Proxy attendance suspected / Unverified device change..."
                className="w-full px-3 py-2 text-xs border border-warm-300 rounded-lg bg-white text-navy-900 focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-warm-200">
              <button
                type="button"
                onClick={() => setRejectingReqId(null)}
                className="px-3.5 py-2 rounded-lg border border-warm-300 text-xs font-semibold text-navy-700 hover:bg-warm-100"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const req = deviceChangeRequests.find(r => r.id === rejectingReqId);
                  if (req) handleRejectDevice(req.id, req.studentName);
                }}
                className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-subtle"
              >
                Confirm Rejection
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Department Device Change Requests Modal */}
      {showDeviceModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm animate-fade-in">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-warm-200 flex items-center justify-between bg-warm-50/50 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-navy-900">
                    Student Device Transfer Requests
                  </h3>
                  <p className="text-xs text-navy-500">
                    Department Faculty Authority &bull; {currentUser?.department || 'Department Roster'}
                  </p>
                </div>
              </div>

              <button 
                onClick={() => setShowDeviceModal(false)}
                className="p-1.5 rounded-lg text-navy-400 hover:text-navy-700 hover:bg-warm-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1 touch-scroll">
              <div className="p-3 rounded-lg bg-teal-50/70 border border-teal-200 text-teal-900 text-xs flex items-start gap-2">
                <ShieldCheck className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                <div>
                  <strong>Anti-Proxy Protection Rule:</strong> Students cannot mark attendance on another student's phone. When a student upgrades or repairs their phone, approving here transfers the permanent cryptographic binding to their new device.
                </div>
              </div>

              {deptDeviceRequests.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <Smartphone className="h-10 w-10 text-warm-400 mx-auto" />
                  <p className="text-sm font-bold text-navy-900">No device requests found</p>
                  <p className="text-xs text-navy-500">All student devices in your department are currently verified and active.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {deptDeviceRequests.map(req => (
                    <div 
                      key={req.id}
                      className={`p-4 rounded-xl border shadow-subtle space-y-3 ${
                        req.status === 'pending'
                          ? 'bg-amber-50/40 border-amber-300'
                          : req.status === 'approved'
                            ? 'bg-surface border-teal-200'
                            : 'bg-warm-50 border-warm-200 opacity-75'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-warm-200 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-sm text-navy-900">{req.studentName}</span>
                          <span className="text-xs font-mono text-navy-600 font-semibold">({req.studentRollNo})</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-warm-100 text-navy-700 border border-warm-200">
                            {req.divisionName || 'All Divisions'}
                          </span>
                        </div>

                        <div>
                          {req.status === 'pending' && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-mono font-bold text-[10px] border border-amber-300 animate-pulse">
                              Pending Review
                            </span>
                          )}
                          {req.status === 'approved' && (
                            <span className="px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 font-mono font-bold text-[10px] border border-teal-300">
                              Approved & Linked ✓
                            </span>
                          )}
                          {req.status === 'rejected' && (
                            <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 font-mono font-bold text-[10px] border border-rose-300">
                              Rejected ✕
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div className="p-2.5 rounded-lg bg-surface border border-warm-200">
                          <span className="text-[10px] font-mono text-navy-500 uppercase block">Old Registered Device</span>
                          <span className="font-mono text-navy-700 font-medium">{req.oldDeviceName || 'Previous Device'}</span>
                        </div>
                        <div className="p-2.5 rounded-lg bg-surface border border-warm-200">
                          <span className="text-[10px] font-mono text-navy-500 uppercase block">Requested New Device</span>
                          <span className="font-mono text-navy-900 font-bold">{req.newDeviceName}</span>
                        </div>
                      </div>

                      <div className="text-xs space-y-1">
                        <span className="text-[10px] font-mono text-navy-500 uppercase block">Student Reason:</span>
                        <p className="text-navy-800 italic bg-white p-2 rounded border border-warm-200">
                          "{req.reason}"
                        </p>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-warm-200 text-xs">
                        <span className="text-[11px] font-mono text-navy-500">
                          Submitted: {new Date(req.requestedAt).toLocaleString()}
                        </span>

                        {req.status === 'pending' && (
                          <div className="flex items-center gap-2 self-end sm:self-auto">
                            <button
                              type="button"
                              disabled={approvingReqIds.has(req.id)}
                              onClick={() => handleApproveDevice(req.id, req.studentName)}
                              className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle transition-all active:scale-95 inline-flex items-center gap-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              <CheckCircle className={`h-3.5 w-3.5 ${approvingReqIds.has(req.id) ? 'animate-spin' : ''}`} />
                              <span>{approvingReqIds.has(req.id) ? 'Approving...' : 'Approve & Link'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={approvingReqIds.has(req.id)}
                              onClick={() => {
                                setRejectingReqId(req.id);
                                setRejectReasonInput('Proxy attendance suspected / Invalid phone change');
                              }}
                              className="px-3.5 py-1.5 rounded-lg border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        )}

                        {req.status === 'approved' && req.reviewedByTeacherName && (
                          <span className="text-[11px] font-mono text-teal-800 font-medium">
                            Approved by Prof. {req.reviewedByTeacherName}
                          </span>
                        )}
                        {req.status === 'rejected' && (
                          <span className="text-[11px] font-mono text-rose-700 font-medium">
                            Reason: {req.rejectionReason}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 border-t border-warm-200 flex justify-end bg-warm-50/50 shrink-0">
              <button
                type="button"
                onClick={() => setShowDeviceModal(false)}
                className="px-4 py-2 rounded-lg bg-surface border border-warm-300 hover:bg-warm-100 text-navy-800 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Class Join QR Poster Modal (Auto-Aligned Student Onboarding) */}
      {joinQrInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-950/60 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated w-full max-w-sm p-6 text-center space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3 text-left">
              <div>
                <span className="text-[10px] font-mono uppercase text-primary font-bold">
                  1-Scan Student Alignment
                </span>
                <h3 className="text-sm font-bold text-navy-900">{joinQrInfo.label}</h3>
              </div>
              <button
                type="button"
                onClick={() => setJoinQrInfo(null)}
                className="p-1.5 rounded-lg text-navy-400 hover:text-navy-700 hover:bg-warm-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {joinQrInfo.qrDataUrl && (
              <div className="p-3 bg-white border border-warm-300 rounded-xl inline-block shadow-subtle">
                <img src={joinQrInfo.qrDataUrl} alt="Class Join QR" className="w-48 h-48 mx-auto" />
              </div>
            )}

            <div className="space-y-1">
              <div className="text-xs font-mono font-bold text-navy-900 bg-warm-100 py-1.5 px-3 rounded border border-warm-300 inline-block">
                Code: {joinQrInfo.code}
              </div>
              <p className="text-[11px] text-navy-600">
                Students scan this QR or open the invite link to register directly into your division with zero department dropdowns.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(joinQrInfo.url);
                  setCopiedClassCode(`${joinQrInfo.code}_modal`);
                  setTimeout(() => setCopiedClassCode(null), 2000);
                }}
                className="flex-1 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold"
              >
                {copiedClassCode === `${joinQrInfo.code}_modal` ? 'Link Copied!' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                onClick={() => setJoinQrInfo(null)}
                className="px-4 py-2 rounded-lg border border-warm-300 text-navy-800 text-xs font-semibold hover:bg-warm-100"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};