import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { 
  BookOpen, 
  QrCode, 
  CheckCircle2, 
  Clock, 
  GraduationCap, 
  TrendingUp, 
  MapPin, 
  Calendar, 
  ChevronRight,
  ChevronLeft,
  ShieldCheck,
  AlertTriangle,
  Radio
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { formatTime } from '../lib/utils';
import { DayOfWeek } from '../types';

export const StudentDashboard: React.FC = () => {
  const { currentUser, currentOrg } = useAuth();
  const { 
    courses, 
    enrollments, 
    sessions, 
    attendanceRecords, 
    timetable, 
    divisions,
    getSlotConductStatus 
  } = useData();

  const [activeTab, setActiveTab] = useState<'schedule' | 'courses'>('schedule');

  // Student enrollments & courses
  const myEnrollments = enrollments.filter(e => e.studentUid === currentUser?.uid && e.status === 'active');
  const enrolledCourseIds = myEnrollments.map(e => e.courseId);
  
  const myCourses = courses.filter(c => 
    enrolledCourseIds.includes(c.id) || 
    (c.department === currentUser?.department && (!c.semester || c.semester === currentUser?.semester))
  );
  const activeCourseIds = myCourses.map(c => c.id);

  // Student's division details
  const myDivision = divisions.find(d => 
    d.id === currentUser?.divisionId || 
    (d.name === currentUser?.divisionName && d.yearOfStudy === currentUser?.yearOfStudy)
  );

  // Active / Live sessions right now matching student's enrolled courses
  const liveSessions = sessions.filter(
    s => activeCourseIds.includes(s.courseId) && 
         (s.status === 'active' || s.status === 'paused')
  );

  // Today's schedule calculation
  const dayNames: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const todayRawIndex = new Date().getDay(); // 0 is Sunday
  const todayDayName: DayOfWeek = todayRawIndex === 0 ? 'Monday' : (dayNames[todayRawIndex - 1] || 'Monday');
  const isWeekendDemo = todayRawIndex === 0 || todayRawIndex === 6;

  // Selected Day for interactive timetable preview & swipe navigation
  const [selectedScheduleDay, setSelectedScheduleDay] = useState<DayOfWeek>(todayDayName);

  const handlePrevDay = () => {
    const idx = dayNames.indexOf(selectedScheduleDay);
    const prev = (idx - 1 + dayNames.length) % dayNames.length;
    setSelectedScheduleDay(dayNames[prev]);
  };

  const handleNextDay = () => {
    const idx = dayNames.indexOf(selectedScheduleDay);
    const next = (idx + 1) % dayNames.length;
    setSelectedScheduleDay(dayNames[next]);
  };

  const touchStartX = React.useRef<number | null>(null);
  const touchStartY = React.useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const deltaX = e.changedTouches[0].clientX - touchStartX.current;
    const deltaY = e.changedTouches[0].clientY - touchStartY.current;

    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 40) {
      if (deltaX < 0) {
        handleNextDay();
      } else {
        handlePrevDay();
      }
    }
    touchStartX.current = null;
    touchStartY.current = null;
  };

  // Timetable slots for this student's division or enrolled courses on selected day
  const scheduleDaySlots = timetable.filter(t => {
    const matchesDivision = t.divisionId === currentUser?.divisionId || t.divisionName === currentUser?.divisionName;
    const matchesCourse = activeCourseIds.includes(t.courseId || '');
    return t.dayOfWeek === selectedScheduleDay && (matchesDivision || matchesCourse) && t.sessionType !== 'break';
  }).sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Timetable slots for today (for top metrics & active check)
  const todayDateStr = new Date().toISOString().slice(0, 10);

  // Extra lectures scheduled or conducted for this student's division today
  const divisionExtraLectures = sessions.filter(s => 
    s.isExtraLecture && 
    (s.divisionId === currentUser?.divisionId || s.divisionName === currentUser?.divisionName || activeCourseIds.includes(s.courseId)) &&
    (s.lectureDate === todayDateStr || (s.startedAt && s.startedAt.startsWith(todayDateStr)))
  );

  const divisionSlots = timetable.filter(t => {
    const matchesDivision = t.divisionId === currentUser?.divisionId || t.divisionName === currentUser?.divisionName;
    const matchesCourse = activeCourseIds.includes(t.courseId || '');
    return t.dayOfWeek === todayDayName && (matchesDivision || matchesCourse) && t.sessionType !== 'break';
  }).sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Fallback to Monday for weekend review
  const activeDisplaySlots = divisionSlots.length > 0
    ? divisionSlots
    : timetable.filter(t => {
        const matchesDivision = t.divisionId === currentUser?.divisionId || t.divisionName === currentUser?.divisionName;
        const matchesCourse = activeCourseIds.includes(t.courseId || '');
        return t.dayOfWeek === 'Monday' && (matchesDivision || matchesCourse) && t.sessionType !== 'break';
      }).sort((a, b) => a.startTime.localeCompare(b.startTime));

  // Next or current slot
  const currentHourMinute = new Date().toTimeString().slice(0, 5);
  const currentActiveSlot = activeDisplaySlots.find(
    s => currentHourMinute >= s.startTime && currentHourMinute <= s.endTime
  ) || activeDisplaySlots[0];

  // Unified, robust calculation of course-by-course and overall attendance statistics
  const courseSummaries = useMemo(() => {
    return myCourses.map(course => {
      // 1. All conducted sessions registered for this course (excluding cancelled or non-conducted sessions)
      const courseSessions = sessions.filter(s => 
        s.courseId === course.id && 
        s.conductStatus !== 'CANCELLED' && 
        s.conductStatus !== 'NOT_CONDUCTED' &&
        (s.status === 'ended' || s.status === 'active')
      );
      
      // 2. Attendance records for this student in this course
      const studentRecords = attendanceRecords.filter(
        r => r.courseId === course.id && r.studentUid === currentUser?.uid && r.status === 'present'
      );

      // Deduplicate by sessionId so a student is counted at most once per session
      const attendedSessionIds = new Set(
        studentRecords.map(r => r.sessionId || r.id)
      );
      const attended = attendedSessionIds.size;

      // 3. All valid conducted sessions for this course (from conducted sessions list + any recorded attendances)
      const allConductedSessionIds = new Set([
        ...courseSessions.map(s => s.id),
        ...attendanceRecords.filter(r => r.courseId === course.id).map(r => r.sessionId).filter(Boolean)
      ]);

      // Total conducted sessions for this course can NEVER be less than attended
      const totalConducted = Math.max(allConductedSessionIds.size, attended);

      const percentage = totalConducted > 0 
        ? Math.min(100, Math.max(0, Math.round((attended / totalConducted) * 100)))
        : 100;

      return {
        course,
        attended,
        totalConducted,
        percentage,
        isSafe: percentage >= 75
      };
    });
  }, [myCourses, sessions, attendanceRecords, currentUser?.uid]);

  // Aggregate overall attendance across all enrolled courses
  const attendedCount = courseSummaries.reduce((sum, c) => sum + c.attended, 0);
  const totalConducted = courseSummaries.reduce((sum, c) => sum + c.totalConducted, 0);

  // Overall percentage strictly clamped between 0% and 100%
  const overallPercentage = totalConducted > 0 
    ? Math.min(100, Math.max(0, Math.round((attendedCount / totalConducted) * 100))) 
    : 100;
  const isBelowThreshold = overallPercentage < 75;

  // Mathematically sound safety buffer calculation:
  // Can only have a safe buffer if overall attendance >= 75% and classes were held
  const safeBufferMiss = (overallPercentage >= 75 && totalConducted > 0)
    ? Math.max(0, Math.floor((4 * attendedCount - 3 * totalConducted) / 3))
    : 0;

  // Consecutive classes needed to reach 75%
  const requiredCatchupAttend = (overallPercentage < 75 && totalConducted > 0)
    ? Math.max(1, Math.ceil(3 * totalConducted - 4 * attendedCount))
    : 0;

  // Time-of-day greeting
  const hour = new Date().getHours();
  const timeGreeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const firstName = currentUser?.fullName?.split(' ')[0] || 'Student';

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* 1. Header: Clean Personalized Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-300 pb-3 sm:pb-5">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-mono text-navy-500 mb-1">
            <span className="hidden sm:inline font-semibold text-primary">STUDENT PORTAL &bull;</span>
            <span className="font-semibold text-navy-800 bg-warm-100 px-2 py-0.5 rounded border border-warm-200 text-[11px]">
              {currentUser?.divisionName || 'Div A'}
            </span>
            <span className="text-warm-400">&bull;</span>
            <span className="text-navy-700">Roll: <strong className="font-mono text-navy-900">{currentUser?.studentId || currentUser?.rollNo || '22CS042'}</strong></span>
            <span className="hidden sm:inline text-warm-400">&bull;</span>
            <span className="hidden sm:inline text-navy-600">{currentUser?.yearOfStudy || 'Third Year'}</span>
          </div>
          <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-navy-900">
            {timeGreeting}, {firstName}
          </h1>
          <p className="hidden sm:block text-xs text-navy-600 mt-0.5">
            {currentOrg?.name || 'Apex Institute of Technology'} &bull; Department of {currentUser?.department || 'Computer Engineering'}
          </p>
        </div>

        {/* Primary Action Button (Desktop Only — mobile uses persistent thumb-first bottom bar) */}
        <div className="hidden sm:flex items-center gap-2.5 shrink-0">
          <Link
            to="/student/scan"
            className="px-5 py-2.5 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-semibold shadow-subtle transition-all duration-150 inline-flex items-center gap-2 active:scale-95"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            <span>Scan QR Attendance</span>
          </Link>
        </div>
      </div>

      {/* 2. Concise Metrics Row (Simplified 2-Column on Mobile, 3-Card on Desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-4">
        {/* Metric 1: Overall Attendance */}
        <div className="p-3.5 sm:p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1.5 sm:space-y-2">
          <div className="flex items-center justify-between text-navy-600">
            <span className="text-[10px] sm:text-xs font-mono font-semibold uppercase tracking-wider">Attendance</span>
            <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" aria-hidden="true" />
          </div>
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:gap-2">
            <span className={`text-2xl sm:text-3xl font-bold font-mono ${overallPercentage >= 75 ? 'text-teal-800' : 'text-amber-700'}`}>
              {overallPercentage}%
            </span>
            <span className="text-[10px] sm:text-xs text-navy-500 font-mono">
              ({attendedCount}/{totalConducted} classes)
            </span>
          </div>
          <div className="w-full bg-warm-200 h-1.5 sm:h-2 rounded-full overflow-hidden">
            <div 
              className={`h-full ${overallPercentage >= 75 ? 'bg-primary' : 'bg-amber-600'}`} 
              style={{ width: `${Math.min(100, overallPercentage)}%` }} 
            />
          </div>
          <span className="text-[10px] sm:text-[11px] text-navy-500 font-mono block">
            Target: &ge;75% required
          </span>
        </div>

        {/* Metric 2: Attendance Safety Margin */}
        <div className={`p-3.5 sm:p-5 rounded-xl border shadow-subtle space-y-1.5 sm:space-y-2 ${
          safeBufferMiss > 0 
            ? 'bg-teal-50/40 border-teal-200' 
            : isBelowThreshold 
              ? 'bg-amber-50/50 border-amber-300' 
              : 'bg-surface border-warm-300'
        }`}>
          <div className="flex items-center justify-between">
            <span className="text-[10px] sm:text-xs font-mono font-semibold uppercase tracking-wider text-navy-700 flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-primary" aria-hidden="true" />
              <span>Safety</span>
            </span>
            <span className={`text-[9px] sm:text-[10px] font-mono font-bold px-1.5 sm:px-2 py-0.5 rounded ${
              safeBufferMiss > 0 ? 'bg-teal-100 text-teal-800' : 'bg-amber-100 text-amber-900'
            }`}>
              {safeBufferMiss > 0 ? 'Good' : 'Risk'}
            </span>
          </div>

          <div className="text-xl sm:text-2xl font-bold font-mono text-navy-900">
            {safeBufferMiss > 0 ? (
              <span>+{safeBufferMiss} <span className="text-[10px] sm:text-xs font-normal text-navy-600">buffer</span></span>
            ) : isBelowThreshold ? (
              <span className="text-amber-800">{Math.max(requiredCatchupAttend, 1)} <span className="text-[10px] sm:text-xs font-normal text-amber-700">needed</span></span>
            ) : (
              <span>0 <span className="text-[10px] sm:text-xs font-normal text-navy-600">buffer</span></span>
            )}
          </div>

          <p className="text-[10px] sm:text-xs text-navy-600 line-clamp-1 sm:line-clamp-none">
            {safeBufferMiss > 0 
              ? `Can miss up to ${safeBufferMiss} safely.`
              : isBelowThreshold 
                ? `Attend next ${Math.max(requiredCatchupAttend, 1)} sessions.`
                : 'At 75% boundary.'}
          </p>
        </div>

        {/* Metric 3: Enrolled Courses Summary */}
        <div className="hidden sm:block p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-2">
          <div className="flex items-center justify-between text-navy-600">
            <span className="text-xs font-mono font-semibold uppercase tracking-wider">Enrolled Courses</span>
            <GraduationCap className="h-4 w-4 text-navy-500" aria-hidden="true" />
          </div>
          <div className="text-3xl font-bold font-mono text-navy-900">
            {myCourses.length} <span className="text-xs font-normal text-navy-500">active</span>
          </div>
          <p className="text-xs text-navy-600 truncate">
            {liveSessions.length > 0 ? `${liveSessions.length} live session(s) active now` : 'No live sessions right now'}
          </p>
          <div className="text-[11px] text-navy-500 font-mono">
            Division: {currentUser?.divisionName || 'Div A'}
          </div>
        </div>
      </div>

      {/* Live Attendance Sessions Banner */}
      {liveSessions.length > 0 && (
        <div className="rounded-xl border border-teal-300 bg-teal-50/60 p-4 sm:p-5 shadow-subtle space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-primary"></span>
              </span>
              <span className="text-xs font-mono font-bold uppercase tracking-wider text-primary">
                Live Attendance Sessions ({liveSessions.length})
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {liveSessions.map(sess => (
              <div key={sess.id} className="p-3.5 rounded-lg bg-surface border border-teal-200 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-navy-900 text-white">{sess.courseCode}</span>
                    <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 uppercase">{sess.status}</span>
                  </div>
                  <p className="text-xs font-bold text-navy-900 truncate mt-1">{sess.courseName}</p>
                  <p className="text-[11px] text-navy-500 truncate">{sess.lectureTopic}</p>
                </div>
                <Link
                  to="/student/scan"
                  className="px-3.5 py-2 min-h-[38px] rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-subtle inline-flex items-center gap-1.5 shrink-0"
                >
                  <QrCode className="h-3.5 w-3.5" />
                  <span>Scan Now</span>
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Subject Attendance Breakdown */}
      <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-warm-200">
          <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
            <BookOpen className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Subject Attendance ({myCourses.length})</span>
          </div>

          <Link 
            to="/student/courses" 
            className="text-xs text-primary font-semibold hover:underline inline-flex items-center gap-1"
          >
            <span>All Courses</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {courseSummaries.map(({ course, attended, totalConducted: total, percentage, isSafe }) => (
              <div
                key={course.id}
                className="p-4 rounded-lg border border-warm-200 bg-white hover:border-warm-300 transition-all space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-navy-900 text-white">
                    {course.courseCode}
                  </span>
                  <span className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                    isSafe ? 'bg-teal-50 text-teal-800 border border-teal-200' : 'bg-amber-50 text-amber-900 border border-amber-200'
                  }`}>
                    {percentage}% {isSafe ? 'Good' : 'At Risk'}
                  </span>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-navy-900 truncate">{course.courseName}</h3>
                  <p className="text-[11px] text-navy-500">Instructor: {course.teacherName || 'Faculty'}</p>
                </div>

                <div className="space-y-1 pt-1">
                  <div className="w-full bg-warm-200 h-1.5 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${isSafe ? 'bg-primary' : 'bg-amber-600'}`}
                      style={{ width: `${Math.min(100, percentage)}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-navy-500">
                    <span>{attended}/{total} attended</span>
                    <span>{isSafe ? 'Above 75%' : 'Defaulter Risk'}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
