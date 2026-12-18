import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { 
  Building, 
  Users, 
  BookOpen, 
  Plus, 
  Trash2, 
  Search, 
  GraduationCap, 
  Layers, 
  ArrowRight, 
  Calendar,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Clock,
  Filter,
  X,
  Edit2,
  BarChart3,
  QrCode,
  Sparkles,
  UserCheck,
  Copy,
  Check,
  Link2,
  Key,
  Upload,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { NavLink } from 'react-router-dom';
import { YearOfStudy, SubjectAllocation, DayOfWeek, TimetableSlot } from '../../types';
import { buildDivisionJoinCode, getDepartmentCodes } from '../../lib/joinCodes';

const YEAR_SEMESTER_MAP: Record<YearOfStudy, string[]> = {
  'First Year': ['Semester 1', 'Semester 2'],
  'Second Year': ['Semester 3', 'Semester 4'],
  'Third Year': ['Semester 5', 'Semester 6'],
  'Fourth Year': ['Semester 7', 'Semester 8']
};

const ALL_YEARS: YearOfStudy[] = ['First Year', 'Second Year', 'Third Year', 'Fourth Year'];

const STANDARD_PERIODS = [
  { label: '09:00 – 10:00', start: '09:00', end: '10:00' },
  { label: '10:00 – 11:00', start: '10:00', end: '11:00' },
  { label: '11:15 – 12:15', start: '11:15', end: '12:15' },
  { label: '12:15 – 13:15', start: '12:15', end: '13:15' },
  { label: '14:00 – 15:00', start: '14:00', end: '15:00' },
  { label: '15:00 – 16:00', start: '15:00', end: '16:00' },
  { label: '16:00 – 17:00', start: '16:00', end: '17:00' },
  { label: '14:00 – 16:00 (2h Lab)', start: '14:00', end: '16:00' },
  { label: '10:00 – 12:00 (2h Lab)', start: '10:00', end: '12:00' }
];

export const DepartmentAdminDashboard: React.FC = () => {
  const { currentUser, currentOrg } = useAuth();
  const { 
    courses, 
    organizationUsers, 
    departments,
    divisions, 
    subjectAllocations, 
    timetable,
    sessions,
    attendanceRecords,
    addDivision,
    updateDivision,
    deleteDivision,
    allocateSubjectToDivision,
    updateSubjectAllocation,
    removeSubjectAllocation,
    bulkAddStudentsToDivision,
    bulkImportFacultyWithAuthToDepartment,
    bulkAddCoursesForYear,
    deleteCourse,
    saveAndPublishDivisionTimetable,
    seedDepartmentDemoData
  } = useData();

  const [seedingDemo, setSeedingDemo] = useState(false);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<'overview' | 'divisions' | 'subjects' | 'allocations' | 'timetable' | 'faculty' | 'attendance'>('overview');

  // Determine which department this admin/HOD oversees
  // Default to currentUser's department, or if Admin, first available department
  const userDeptName = currentUser?.department || 'Computer Engineering';
  const userDeptId = currentUser?.departmentId || 'dept_comp';
  
  const [selectedDeptId, setSelectedDeptId] = useState<string>(() => {
    const matching = departments.find(d => d.id === userDeptId || d.name === userDeptName);
    return matching?.id || departments[0]?.id || 'dept_comp';
  });

  useEffect(() => {
    if (departments.length === 0) return;
    const match =
      departments.find(d => d.id === currentUser?.departmentId) ||
      departments.find(d => d.name === currentUser?.department);
    if (match) {
      setSelectedDeptId(match.id);
    } else if (!departments.some(d => d.id === selectedDeptId)) {
      setSelectedDeptId(departments[0].id);
    }
  }, [departments, currentUser?.departmentId, currentUser?.department, selectedDeptId]);

  const activeDept = useMemo(() => {
    return departments.find(d => d.id === selectedDeptId) || 
      departments.find(d => d.name === userDeptName) || 
      departments[0] || {
        id: 'dept_comp',
        name: userDeptName,
        code: userDeptName.slice(0, 4).toUpperCase(),
        organizationCode: currentOrg?.code || currentUser?.organizationCode || 'APEX101',
        hodName: currentUser?.fullName || 'Department HOD',
        hodEmail: currentUser?.email || ''
      };
  }, [departments, selectedDeptId, userDeptName, currentUser, currentOrg]);

  const [copiedInviteKey, setCopiedInviteKey] = useState<string | null>(null);
  const handleCopyInvite = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedInviteKey(val);
    setTimeout(() => setCopiedInviteKey(null), 2000);
  };

  const deptOrgCode = currentOrg?.code || currentUser?.organizationCode || activeDept.organizationCode || 'APEX101';
  const { facultyJoinCode } = useMemo(
    () => getDepartmentCodes(activeDept, deptOrgCode),
    [activeDept, deptOrgCode]
  );

  // Scoped Department Data
  const deptFaculty = useMemo(() => {
    return organizationUsers.filter(u => 
      (u.role === 'teacher' || u.role === 'dept_admin' || u.role === 'admin') &&
      (u.departmentId === activeDept.id || u.department === activeDept.name)
    );
  }, [organizationUsers, activeDept]);

  const deptDivisions = useMemo(() => {
    return divisions.filter(d => 
      d.departmentId === activeDept.id || 
      d.departmentName === activeDept.name ||
      d.departmentCode === activeDept.code
    );
  }, [divisions, activeDept]);

  const deptCourses = useMemo(() => {
    return courses.filter(c => 
      c.department === activeDept.name || 
      c.departmentId === activeDept.id ||
      c.departmentCode === activeDept.code
    );
  }, [courses, activeDept]);

  const deptAllocations = useMemo(() => {
    const divIds = new Set(deptDivisions.map(d => d.id));
    const courseIds = new Set(deptCourses.map(c => c.id));
    return subjectAllocations.filter(a => 
      a.departmentId === activeDept.id || 
      a.departmentName === activeDept.name ||
      divIds.has(a.divisionId) ||
      courseIds.has(a.courseId)
    );
  }, [subjectAllocations, activeDept, deptDivisions, deptCourses]);

  const deptStudents = useMemo(() => {
    const divIds = new Set(deptDivisions.map(d => d.id));
    return organizationUsers.filter(u => 
      u.role === 'student' && 
      ((u.divisionId && divIds.has(u.divisionId)) || u.department === activeDept.name || u.departmentId === activeDept.id)
    );
  }, [organizationUsers, deptDivisions, activeDept]);

  const deptSessions = useMemo(() => {
    const courseIds = new Set(deptCourses.map(c => c.id));
    const divIds = new Set(deptDivisions.map(d => d.id));
    return sessions.filter(s => 
      courseIds.has(s.courseId) || 
      (s.divisionId && divIds.has(s.divisionId))
    );
  }, [sessions, deptCourses, deptDivisions]);

  const deptAttendanceRate = useMemo(() => {
    if (deptSessions.length === 0) return 0;
    const completedSessions = deptSessions.filter(s => s.status === 'ended' || (s.totalPresent || 0) > 0);
    if (completedSessions.length === 0) return 0;
    let totalPresent = 0;
    let totalExpected = 0;
    completedSessions.forEach(s => {
      totalPresent += (s.totalPresent || 0);
      const div = deptDivisions.find(d => d.id === s.divisionId);
      totalExpected += (div?.studentCount || div?.enrolledCount || 45);
    });
    if (totalExpected === 0) return 0;
    return Math.min(100, Math.round((totalPresent / totalExpected) * 100));
  }, [deptSessions, deptDivisions]);

  // Division Form State
  const [isDivisionModalOpen, setIsDivisionModalOpen] = useState(false);
  const [editingDivisionId, setEditingDivisionId] = useState<string | null>(null);
  const [divYear, setDivYear] = useState<YearOfStudy>('Third Year');
  const [divName, setDivName] = useState('Division A');
  const [divRoom, setDivRoom] = useState('Room 301');
  const [divClassTeacherId, setDivClassTeacherId] = useState('');
  const [divSubmitting, setDivSubmitting] = useState(false);
  const [divError, setDivError] = useState<string | null>(null);

  // Bulk Student Modal State
  const [isBulkStudentModalOpen, setIsBulkStudentModalOpen] = useState(false);
  const [bulkTargetDivId, setBulkTargetDivId] = useState('');
  const [bulkStudentsText, setBulkStudentsText] = useState('');
  const [bulkSubmitting, setBulkSubmitting] = useState(false);
  const [bulkResult, setBulkResult] = useState<string | null>(null);

  // Subject Allocation Form State
  const [isAllocModalOpen, setIsAllocModalOpen] = useState(false);
  const [editingAllocId, setEditingAllocId] = useState<string | null>(null);
  const [allocCourseId, setAllocCourseId] = useState('');
  const [allocTeacherId, setAllocTeacherId] = useState('');
  const [allocDivisionId, setAllocDivisionId] = useState('');
  const [allocBatch, setAllocBatch] = useState('All');
  const [allocSemester, setAllocSemester] = useState('Semester 6');
  const [allocAcademicYear, setAllocAcademicYear] = useState(currentOrg?.currentAcademicYear || '2026–27');
  const [allocWeeklyHours, setAllocWeeklyHours] = useState(4);
  const [allocSearch, setAllocSearch] = useState('');
  const [allocDivFilter, setAllocDivFilter] = useState('ALL');
  const [allocError, setAllocError] = useState<string | null>(null);
  const [allocSuccess, setAllocSuccess] = useState<string | null>(null);
  const [allocSubmitting, setAllocSubmitting] = useState(false);

  // Timetable State
  const [selectedTimetableDay, setSelectedTimetableDay] = useState<DayOfWeek>('Monday');
  const [timetableDivFilter, setTimetableDivFilter] = useState<string>('ALL');

  // Faculty Excel Import + Credentials Export State
  const [isFacExcelOpen, setIsFacExcelOpen] = useState(false);
  const [facExcelFileName, setFacExcelFileName] = useState('');
  const [parsedFacRows, setParsedFacRows] = useState<
    Array<{ fullName: string; email: string; designation?: string; password?: string }>
  >([]);
  const [facExcelError, setFacExcelError] = useState<string | null>(null);
  const [isImportingFac, setIsImportingFac] = useState(false);
  const [facImportProgress, setFacImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [facImportResult, setFacImportResult] = useState<{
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
  } | null>(null);

  // Year & Semester Subject Curriculum State
  const [subjectYearTab, setSubjectYearTab] = useState<YearOfStudy>('Third Year');
  const [subjectSemFilter, setSubjectSemFilter] = useState<string>('Semester 5');
  const [newSubCode, setNewSubCode] = useState('');
  const [newSubName, setNewSubName] = useState('');
  const [newSubSemester, setNewSubSemester] = useState('Semester 5');
  const [subSubmitting, setSubSubmitting] = useState(false);
  const [subNotice, setSubNotice] = useState<string | null>(null);

  // Interactive Division Timetable Builder State
  const [builderDivId, setBuilderDivId] = useState<string>('');
  const [builderSemFilter, setBuilderSemFilter] = useState<string>('ALL');
  const [slotCourseId, setSlotCourseId] = useState<string>('');
  const [slotTeacherId, setSlotTeacherId] = useState<string>('');
  const [slotDay, setSlotDay] = useState<DayOfWeek>('Monday');
  const [slotStartTime, setSlotStartTime] = useState<string>('09:00');
  const [slotEndTime, setSlotEndTime] = useState<string>('10:00');
  const [slotSessionType, setSlotSessionType] = useState<'lecture' | 'practical'>('lecture');
  const [slotBatch, setSlotBatch] = useState<string>('All');
  const [slotRoom, setSlotRoom] = useState<string>('Hall 301');
  const [draftSlots, setDraftSlots] = useState<TimetableSlot[]>([]);
  const [builderNotice, setBuilderNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [publishingTimetable, setPublishingTimetable] = useState(false);

  // Handle Division Save
  const handleOpenNewDivision = () => {
    setEditingDivisionId(null);
    setDivYear('Third Year');
    setDivName('Division A');
    setDivRoom('Room 301');
    setDivClassTeacherId('');
    setDivError(null);
    setIsDivisionModalOpen(true);
  };

  const handleEditDivision = (div: any) => {
    setEditingDivisionId(div.id);
    setDivYear(div.yearOfStudy);
    setDivName(div.name);
    setDivRoom(div.roomNumber || 'Room 301');
    setDivClassTeacherId(div.classTeacherId || '');
    setDivError(null);
    setIsDivisionModalOpen(true);
  };

  const handleSaveDivision = async (e: React.FormEvent) => {
    e.preventDefault();
    setDivError(null);
    setDivSubmitting(true);

    try {
      const classTeacher = deptFaculty.find(f => f.uid === divClassTeacherId);
      const divCode = buildDivisionJoinCode({
        organizationCode: deptOrgCode,
        departmentCode: activeDept.code,
        yearOfStudy: divYear,
        divisionName: divName
      });

      if (editingDivisionId) {
        await updateDivision(editingDivisionId, {
          name: divName,
          yearOfStudy: divYear,
          roomNumber: divRoom,
          divisionCode: divCode,
          classTeacherId: classTeacher?.uid,
          classTeacherName: classTeacher?.fullName,
          classTeacherEmail: classTeacher?.email
        });
      } else {
        await addDivision({
          name: divName,
          yearOfStudy: divYear,
          divisionCode: divCode,
          departmentId: activeDept.id,
          departmentCode: activeDept.code,
          departmentName: activeDept.name,
          organizationId: currentOrg?.id || currentUser?.organizationId || 'org_apex_tech',
          organizationCode: deptOrgCode,
          academicYear: currentOrg?.currentAcademicYear || '2026–27',
          roomNumber: divRoom,
          classTeacherId: classTeacher?.uid,
          classTeacherName: classTeacher?.fullName,
          classTeacherEmail: classTeacher?.email,
          studentCount: 0
        });
      }
      setIsDivisionModalOpen(false);
    } catch (err: any) {
      setDivError(err.message || 'Failed to save division.');
    } finally {
      setDivSubmitting(false);
    }
  };

  const handleDeleteDivision = async (divId: string, divName: string) => {
    if (!window.confirm(`Are you sure you want to remove division ${divName}? All subject mappings for this class will need to be re-assigned.`)) {
      return;
    }
    try {
      await deleteDivision(divId);
    } catch (err: any) {
      alert(err.message || 'Failed to delete division.');
    }
  };

  // Bulk Students Handlers
  const handleOpenBulkModal = (divId?: string) => {
    setBulkTargetDivId(divId || deptDivisions[0]?.id || '');
    setBulkStudentsText('');
    setBulkResult(null);
    setIsBulkStudentModalOpen(true);
  };

  const handleBulkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bulkTargetDivId || !bulkStudentsText.trim()) return;

    setBulkSubmitting(true);
    setBulkResult(null);

    try {
      const lines = bulkStudentsText.split('\n').filter(l => l.trim().length > 0);
      const studentEntries: Array<{ fullName: string; email: string; rollNo: string }> = [];

      for (const line of lines) {
        const parts = line.split(',').map(p => p.trim());
        if (parts.length >= 2) {
          studentEntries.push({
            fullName: parts[0],
            email: parts[1],
            rollNo: parts[2] || `${studentEntries.length + 1}`
          });
        }
      }

      if (studentEntries.length === 0) {
        throw new Error('Please enter at least one valid line in format: Name, Email, RollNo');
      }

      const res = await bulkAddStudentsToDivision(bulkTargetDivId, studentEntries);
      setBulkResult(`Success: ${res.message}`);
      setTimeout(() => {
        setIsBulkStudentModalOpen(false);
      }, 1500);
    } catch (err: any) {
      setBulkResult(`Error: ${err.message}`);
    } finally {
      setBulkSubmitting(false);
    }
  };

  // Subject Allocation Handlers
  const handleOpenNewAllocation = (prefilledCourseId?: string) => {
    setEditingAllocId(null);
    setAllocCourseId(prefilledCourseId || deptCourses[0]?.id || courses[0]?.id || '');
    setAllocTeacherId(deptFaculty[0]?.uid || '');
    setAllocDivisionId(deptDivisions[0]?.id || '');
    setAllocBatch('All');
    setAllocSemester('Semester 6');
    setAllocAcademicYear(currentOrg?.currentAcademicYear || '2026–27');
    setAllocWeeklyHours(4);
    setAllocError(null);
    setAllocSuccess(null);
    setIsAllocModalOpen(true);
  };

  const handleEditAllocation = (alloc: SubjectAllocation) => {
    setEditingAllocId(alloc.id);
    setAllocCourseId(alloc.courseId);
    setAllocTeacherId(alloc.teacherId);
    setAllocDivisionId(alloc.divisionId);
    setAllocBatch(alloc.batch || 'All');
    setAllocSemester(alloc.semester || 'Semester 6');
    setAllocAcademicYear(alloc.academicYear || currentOrg?.currentAcademicYear || '2026–27');
    setAllocWeeklyHours(alloc.weeklyHours || 4);
    setAllocError(null);
    setAllocSuccess(null);
    setIsAllocModalOpen(true);
  };

  const handleSaveAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    setAllocError(null);
    setAllocSuccess(null);

    const course = courses.find(c => c.id === allocCourseId);
    const teacher = organizationUsers.find(f => f.uid === allocTeacherId);
    const division = divisions.find(d => d.id === allocDivisionId);

    if (!course || !teacher || !division) {
      setAllocError('Please select a valid Subject, Faculty Instructor, and Division.');
      return;
    }

    setAllocSubmitting(true);
    try {
      if (editingAllocId) {
        await updateSubjectAllocation(editingAllocId, {
          courseId: course.id,
          courseCode: course.courseCode,
          courseName: course.courseName,
          teacherId: teacher.uid,
          teacherName: teacher.fullName,
          teacherEmail: teacher.email,
          divisionId: division.id,
          divisionName: division.name,
          departmentId: activeDept.id,
          departmentName: activeDept.name,
          yearOfStudy: division.yearOfStudy,
          academicYear: allocAcademicYear,
          semester: allocSemester,
          batch: allocBatch,
          weeklyHours: allocWeeklyHours
        });
        setAllocSuccess(`Updated allocation for ${course.courseCode}.`);
      } else {
        await allocateSubjectToDivision({
          courseId: course.id,
          courseCode: course.courseCode,
          courseName: course.courseName,
          teacherId: teacher.uid,
          teacherName: teacher.fullName,
          teacherEmail: teacher.email,
          divisionId: division.id,
          divisionName: division.name,
          departmentId: activeDept.id,
          departmentName: activeDept.name,
          yearOfStudy: division.yearOfStudy,
          academicYear: allocAcademicYear,
          semester: allocSemester,
          batch: allocBatch,
          weeklyHours: allocWeeklyHours
        });
        setAllocSuccess(`Allocated ${course.courseCode} to Prof. ${teacher.fullName}.`);
      }

      setTimeout(() => {
        setIsAllocModalOpen(false);
        setAllocSuccess(null);
      }, 1200);
    } catch (err: any) {
      setAllocError(err.message || 'Failed to save subject assignment.');
    } finally {
      setAllocSubmitting(false);
    }
  };

  const handleDeleteAllocation = async (allocId: string, courseCode: string, teacherName: string) => {
    if (!window.confirm(`Are you sure you want to remove the subject allocation for ${courseCode} (${teacherName})? The instructor will immediately lose authorization to take attendance for this division.`)) {
      return;
    }
    try {
      await removeSubjectAllocation(allocId);
    } catch (err: any) {
      alert(err.message || 'Failed to remove allocation.');
    }
  };

  // Timetable slots for active department
  const deptTimetableSlots = useMemo(() => {
    const divIds = new Set(deptDivisions.map(d => d.id));
    return timetable.filter(slot => {
      const matchesDay = slot.dayOfWeek === selectedTimetableDay;
      const matchesDiv = timetableDivFilter === 'ALL' || slot.divisionId === timetableDivFilter;
      const belongsToDept = (slot.divisionId && divIds.has(slot.divisionId)) || slot.department === activeDept.name;
      return matchesDay && matchesDiv && belongsToDept;
    });
  }, [timetable, selectedTimetableDay, timetableDivFilter, deptDivisions, activeDept]);

  // --- YEAR & SEMESTER SUBJECTS HELPERS ---
  const yearSubjectsList = useMemo(() => {
    return deptCourses.filter(c => {
      const matchesYear = c.yearOfStudy === subjectYearTab;
      const matchesSem = subjectSemFilter === 'ALL' || c.semester === subjectSemFilter;
      return matchesYear && matchesSem;
    });
  }, [deptCourses, subjectYearTab, subjectSemFilter]);

  useEffect(() => {
    const sems = YEAR_SEMESTER_MAP[subjectYearTab] || ['Semester 1', 'Semester 2'];
    setSubjectSemFilter(sems[0]);
    setNewSubSemester(sems[0]);
  }, [subjectYearTab]);

  const handleAddYearSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubCode.trim() || !newSubName.trim()) return;
    setSubSubmitting(true);
    setSubNotice(null);
    try {
      const created = await bulkAddCoursesForYear({
        departmentId: activeDept.id,
        yearOfStudy: subjectYearTab,
        semester: newSubSemester,
        academicYear: currentOrg?.currentAcademicYear || '2026-27',
        items: [{ courseCode: newSubCode, courseName: newSubName }]
      });
      if (created.length === 0) {
        setSubNotice(`Subject code "${newSubCode.trim().toUpperCase()}" already exists for ${subjectYearTab}.`);
      } else {
        setSubNotice(`Added ${created[0].courseCode} — ${created[0].courseName} to ${subjectYearTab} (${newSubSemester}).`);
        setNewSubCode('');
        setNewSubName('');
      }
    } finally {
      setSubSubmitting(false);
    }
  };

  const handleImportSubjectsExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubNotice(null);
    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
      const items: Array<{ courseCode: string; courseName: string }> = [];
      for (const r of rows) {
        let code = '';
        let name = '';
        for (const [k, v] of Object.entries(r)) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (['code', 'coursecode', 'subjectcode', 'subcode'].includes(norm)) code = String(v).trim();
          if (['name', 'subject', 'subjectname', 'coursename', 'title'].includes(norm)) name = String(v).trim();
        }
        if (code && name) items.push({ courseCode: code, courseName: name });
      }
      if (items.length === 0) {
        setSubNotice('Could not detect "Code" and "Subject Name" columns in the uploaded spreadsheet.');
        return;
      }
      const added = await bulkAddCoursesForYear({
        departmentId: activeDept.id,
        yearOfStudy: subjectYearTab,
        semester: newSubSemester,
        academicYear: currentOrg?.currentAcademicYear || '2026-27',
        items
      });
      setSubNotice(`Imported ${added.length} subject(s) into ${subjectYearTab} (${newSubSemester}).`);
    } catch (err: any) {
      setSubNotice(err?.message || 'Failed to parse subjects Excel file.');
    }
  };

  // --- FACULTY EXCEL IMPORT & CREDENTIAL EXPORT ---
  const handleOpenFacExcel = () => {
    setFacExcelFileName('');
    setParsedFacRows([]);
    setFacExcelError(null);
    setFacImportProgress(null);
    setFacImportResult(null);
    setIsFacExcelOpen(true);
  };

  const handleDownloadSampleFacExcel = () => {
    const sample = [
      { Name: 'Prof. Aarav Deshmukh', Email: 'aarav.deshmukh@college.edu' },
      { Name: 'Dr. Sneha Kulkarni', Email: 'sneha.kulkarni@college.edu' },
      { Name: 'Prof. Rohan Patil', Email: 'rohan.patil@college.edu' }
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faculty');
    XLSX.writeFile(wb, `${activeDept.code || 'DEPT'}_faculty_import_template.xlsx`);
  };

  const handleFacExcelChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setFacExcelError(null);
    setFacImportResult(null);
    setParsedFacRows([]);
    if (!file) return;
    setFacExcelFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });
      if (rows.length === 0) {
        setFacExcelError('The uploaded file is empty.');
        return;
      }

      const pick = (row: Record<string, any>, keys: string[]) => {
        for (const [k, v] of Object.entries(row)) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (keys.includes(norm)) return String(v ?? '').trim();
        }
        return '';
      };

      const extracted: Array<{ fullName: string; email: string; designation?: string; password?: string }> = [];
      const seenEmails = new Set<string>();
      for (const r of rows) {
        const fullName = pick(r, ['name', 'fullname', 'facultyname', 'teachername', 'professorname']);
        const email = pick(r, ['email', 'emailid', 'mail', 'officialemail', 'collegeemail']).toLowerCase();
        const designation = pick(r, ['designation', 'role', 'post']);
        const password = pick(r, ['password', 'pass']);
        if (!fullName && !email) continue;
        if (email && seenEmails.has(email)) continue;
        if (email) seenEmails.add(email);
        extracted.push({ fullName, email, designation: designation || undefined, password: password || undefined });
      }

      if (extracted.length === 0) {
        setFacExcelError('Could not find "Name" and "Email" columns. Ensure your header row has Name and Email.');
        return;
      }
      setParsedFacRows(extracted);
    } catch (err: any) {
      setFacExcelError(err?.message || 'Failed to parse Excel file.');
    }
  };

  const handleConfirmFacExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedFacRows.length === 0) return;
    setIsImportingFac(true);
    setFacExcelError(null);
    setFacImportResult(null);
    setFacImportProgress({ done: 0, total: parsedFacRows.length });

    try {
      const res = await bulkImportFacultyWithAuthToDepartment(
        activeDept.id,
        parsedFacRows,
        (done, total) => setFacImportProgress({ done, total })
      );
      setFacImportResult(res);
    } catch (err: any) {
      setFacExcelError(err?.message || 'Failed to import faculty accounts.');
    } finally {
      setIsImportingFac(false);
    }
  };

  const handleExportCredentialsExcel = () => {
    if (!facImportResult || facImportResult.credentials.length === 0) return;
    const rows = facImportResult.credentials.map((c, idx) => ({
      'Sr No': idx + 1,
      'Faculty Name': c.fullName,
      Department: c.department,
      'Username (Faculty ID)': c.username,
      Email: c.email,
      Password: c.password,
      Status: c.status
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faculty Credentials');
    XLSX.writeFile(wb, `${activeDept.code || 'DEPT'}_faculty_login_credentials.xlsx`);
  };

  const handleExportDirectoryExcel = () => {
    const rows = deptFaculty.map((f, idx) => ({
      'Sr No': idx + 1,
      'Faculty Name': f.fullName,
      'Username (Faculty ID)': f.facultyId || '-',
      Email: f.email,
      Department: f.department || activeDept.name,
      Role: f.isHOD ? 'HOD' : f.isClassTeacher ? `Class Teacher (${f.divisionName || ''})` : 'Faculty'
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Faculty Directory');
    XLSX.writeFile(wb, `${activeDept.code || 'DEPT'}_faculty_directory.xlsx`);
  };

  // --- INTERACTIVE DIVISION TIMETABLE BUILDER ---
  useEffect(() => {
    if (deptDivisions.length === 0) {
      setBuilderDivId('');
      return;
    }
    if (!deptDivisions.some(d => d.id === builderDivId)) {
      setBuilderDivId(deptDivisions[0].id);
    }
  }, [deptDivisions, builderDivId]);

  const builderDivision = useMemo(
    () => deptDivisions.find(d => d.id === builderDivId) || deptDivisions[0],
    [deptDivisions, builderDivId]
  );

  // Sync draft slots whenever selected division or published timetable changes
  useEffect(() => {
    if (!builderDivision) {
      setDraftSlots([]);
      return;
    }
    const existing = timetable.filter(t => t.divisionId === builderDivision.id);
    setDraftSlots(existing);
    setSlotRoom(builderDivision.roomNumber || 'Hall 301');
  }, [builderDivision?.id, timetable]);

  // Show ONLY subjects configured for the selected Division's Academic Year (+ optional semester filter)
  const builderYearCourses = useMemo(() => {
    if (!builderDivision) return deptCourses;
    return deptCourses.filter(c => {
      const sameYear = !c.yearOfStudy || c.yearOfStudy === builderDivision.yearOfStudy;
      const sameSem = builderSemFilter === 'ALL' || !c.semester || c.semester === builderSemFilter;
      return sameYear && sameSem;
    });
  }, [deptCourses, builderDivision, builderSemFilter]);

  useEffect(() => {
    if (builderYearCourses.length > 0 && !builderYearCourses.some(c => c.id === slotCourseId)) {
      setSlotCourseId(builderYearCourses[0].id);
    } else if (builderYearCourses.length === 0) {
      setSlotCourseId('');
    }
  }, [builderYearCourses, slotCourseId]);

  useEffect(() => {
    if (deptFaculty.length > 0 && !deptFaculty.some(f => f.uid === slotTeacherId)) {
      setSlotTeacherId(deptFaculty[0].uid);
    }
  }, [deptFaculty, slotTeacherId]);

  const slotConflictWarning = useMemo(() => {
    if (!builderDivision || !slotTeacherId) return null;
    const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
      aStart < bEnd && bStart < aEnd;

    // Check division conflict inside draftSlots
    const divClash = draftSlots.find(
      s =>
        s.dayOfWeek === slotDay &&
        overlaps(slotStartTime, slotEndTime, s.startTime, s.endTime) &&
        (slotSessionType === 'lecture' || s.sessionType === 'lecture' || s.batch === slotBatch)
    );
    if (divClash) {
      return `Division clash: ${builderDivision.name} already has ${divClash.courseCode} (${divClash.startTime}–${divClash.endTime}) on ${slotDay}.`;
    }

    // Check teacher conflict across ALL department divisions
    const allOtherSlots = [
      ...draftSlots,
      ...timetable.filter(t => t.divisionId !== builderDivision.id)
    ];
    const teacherClash = allOtherSlots.find(
      s =>
        s.dayOfWeek === slotDay &&
        s.teacherId === slotTeacherId &&
        overlaps(slotStartTime, slotEndTime, s.startTime, s.endTime)
    );
    if (teacherClash) {
      return `Teacher clash: ${teacherClash.teacherName} is already teaching ${teacherClash.courseCode} in ${teacherClash.divisionName} at ${teacherClash.startTime}–${teacherClash.endTime}.`;
    }
    return null;
  }, [builderDivision, slotTeacherId, slotDay, slotStartTime, slotEndTime, slotSessionType, slotBatch, draftSlots, timetable]);

  const handleAddDraftSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderNotice(null);
    if (!builderDivision) {
      setBuilderNotice({ type: 'error', text: 'Create a division first before adding timetable slots.' });
      return;
    }
    const course = builderYearCourses.find(c => c.id === slotCourseId);
    const teacher = deptFaculty.find(f => f.uid === slotTeacherId);
    if (!course || !teacher) {
      setBuilderNotice({ type: 'error', text: 'Please select a Year Subject and Teacher.' });
      return;
    }
    if (slotStartTime >= slotEndTime) {
      setBuilderNotice({ type: 'error', text: 'End time must be after start time.' });
      return;
    }
    if (slotConflictWarning) {
      setBuilderNotice({ type: 'error', text: slotConflictWarning });
      return;
    }

    const newSlot: TimetableSlot = {
      id: `slot_${builderDivision.id}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      organizationId: builderDivision.organizationId || currentUser?.organizationId,
      organizationCode: builderDivision.organizationCode || deptOrgCode,
      courseId: course.id,
      courseCode: course.courseCode,
      courseName: course.courseName,
      teacherId: teacher.uid,
      teacherName: teacher.fullName,
      department: activeDept.name,
      yearOfStudy: builderDivision.yearOfStudy,
      divisionId: builderDivision.id,
      divisionName: builderDivision.name,
      batch: slotSessionType === 'practical' ? slotBatch : 'All',
      sessionType: slotSessionType,
      dayOfWeek: slotDay,
      startTime: slotStartTime,
      endTime: slotEndTime,
      room: slotRoom.trim() || builderDivision.roomNumber || 'Hall 301',
      status: 'published'
    };

    setDraftSlots(prev => [...prev, newSlot]);
    setBuilderNotice({
      type: 'success',
      text: `Added ${course.courseCode} (${teacher.fullName}) to ${slotDay} ${slotStartTime}–${slotEndTime}. Click "Save & Publish Timetable" when ready.`
    });
  };

  const handleAutoFillDivisionTimetable = () => {
    if (!builderDivision) return;
    if (builderYearCourses.length === 0) {
      setBuilderNotice({
        type: 'error',
        text: `No subjects configured for ${builderDivision.yearOfStudy}. Add subjects in the "Year Subjects" tab first.`
      });
      return;
    }
    if (deptFaculty.length === 0) {
      setBuilderNotice({ type: 'error', text: 'No faculty in department. Import or add faculty first.' });
      return;
    }

    const days: DayOfWeek[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    const periods = STANDARD_PERIODS.slice(0, 5); // 5 clean daily periods
    const otherDivSlots = timetable.filter(t => t.divisionId !== builderDivision.id);
    const overlaps = (aStart: string, aEnd: string, bStart: string, bEnd: string) =>
      aStart < bEnd && bStart < aEnd;

    const generated: TimetableSlot[] = [];
    // Track teacher assignment per course (prefer existing allocation if HOD assigned one, else round-robin)
    const courseTeacherMap = new Map<string, any>();
    builderYearCourses.forEach((c, idx) => {
      const existingAlloc = deptAllocations.find(
        a => a.divisionId === builderDivision.id && a.courseId === c.id
      );
      const matchedTeacher =
        (existingAlloc && deptFaculty.find(f => f.uid === existingAlloc.teacherId)) ||
        deptFaculty[idx % deptFaculty.length];
      courseTeacherMap.set(c.id, matchedTeacher);
    });

    // Place 3 weekly lectures per subject across days/periods with zero conflicts
    for (let round = 0; round < 3; round++) {
      for (const course of builderYearCourses) {
        const teacher = courseTeacherMap.get(course.id);
        let placed = false;
        for (const day of days) {
          if (placed) break;
          // Spread across different days where possible
          if (generated.some(g => g.dayOfWeek === day && g.courseId === course.id)) continue;
          for (const p of periods) {
            const divBusy = generated.some(
              g => g.dayOfWeek === day && overlaps(p.start, p.end, g.startTime, g.endTime)
            );
            const teacherBusy = [...generated, ...otherDivSlots].some(
              g =>
                g.dayOfWeek === day &&
                g.teacherId === teacher.uid &&
                overlaps(p.start, p.end, g.startTime, g.endTime)
            );
            if (!divBusy && !teacherBusy) {
              generated.push({
                id: `slot_auto_${builderDivision.id}_${course.id}_${day}_${p.start}`,
                organizationId: builderDivision.organizationId || currentUser?.organizationId,
                organizationCode: builderDivision.organizationCode || deptOrgCode,
                courseId: course.id,
                courseCode: course.courseCode,
                courseName: course.courseName,
                teacherId: teacher.uid,
                teacherName: teacher.fullName,
                department: activeDept.name,
                yearOfStudy: builderDivision.yearOfStudy,
                divisionId: builderDivision.id,
                divisionName: builderDivision.name,
                batch: 'All',
                sessionType: 'lecture',
                dayOfWeek: day,
                startTime: p.start,
                endTime: p.end,
                room: builderDivision.roomNumber || 'Hall 301',
                status: 'published'
              });
              placed = true;
              break;
            }
          }
        }
      }
    }

    setDraftSlots(generated);
    setBuilderNotice({
      type: 'success',
      text: `Auto-generated ${generated.length} conflict-free weekly lecture slots for ${builderDivision.yearOfStudy} (${builderDivision.name}). Click "Save & Publish Timetable" to assign to teachers.`
    });
  };

  const handlePublishBuilderTimetable = async () => {
    if (!builderDivision) return;
    setPublishingTimetable(true);
    setBuilderNotice(null);
    try {
      const res = await saveAndPublishDivisionTimetable(builderDivision.id, draftSlots);
      setBuilderNotice({
        type: 'success',
        text: `Published ${draftSlots.length} slot(s) for ${builderDivision.yearOfStudy} — ${builderDivision.name}. ${res.syncedAllocationsCount} teacher subject authorization(s) & attendance slots synced automatically!`
      });
    } catch (err: any) {
      setBuilderNotice({ type: 'error', text: err?.message || 'Failed to publish timetable.' });
    } finally {
      setPublishingTimetable(false);
    }
  };

  // Defaulter students (< 75% attendance)
  const deptDefaulters = useMemo(() => {
    const studentAttendanceMap = new Map<string, { present: number; total: number; student: any }>();
    
    // Group records by student
    attendanceRecords.forEach(rec => {
      const student = deptStudents.find(s => s.uid === rec.studentUid);
      if (!student) return;
      const existing = studentAttendanceMap.get(rec.studentUid) || { present: 0, total: 0, student };
      existing.total++;
      if (rec.status === 'present') existing.present++;
      studentAttendanceMap.set(rec.studentUid, existing);
    });

    const defaulters: Array<{ student: any; rate: number; total: number; present: number }> = [];
    studentAttendanceMap.forEach(({ present, total, student }) => {
      const rate = total > 0 ? Math.round((present / total) * 100) : 100;
      if (rate < 75) {
        defaulters.push({ student, rate, total, present });
      }
    });

    return defaulters.sort((a, b) => a.rate - b.rate);
  }, [attendanceRecords, deptStudents]);

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* 1. Header: Department Identity & HOD Badge */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-warm-300 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono mb-1">
            <span className="font-bold text-primary px-2 py-0.5 rounded bg-primary/10 border border-primary/20">
              DEPARTMENT ADMINISTRATION
            </span>
            <span className="text-navy-400">&bull;</span>
            <span className="font-semibold text-navy-800 bg-warm-100 px-2 py-0.5 rounded border border-warm-200">
              {activeDept.code}
            </span>
            <span className="text-navy-400">&bull;</span>
            <span className="text-navy-600">{currentOrg?.name || 'Apex Institute of Technology'}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-navy-900">
            {activeDept.name}
          </h1>

          <p className="text-xs text-navy-600 mt-1 flex items-center gap-2">
            <span>Head of Department:</span>
            <strong className="text-navy-900 font-semibold">{activeDept.hodName || currentUser?.fullName || 'HOD'}</strong>
            <span className="text-navy-400">({activeDept.hodEmail || currentUser?.email})</span>
          </p>
        </div>

        {/* Multi-department switcher if principal or superadmin */}
        {currentUser?.role === 'admin' && (
          <div className="flex items-center gap-2 self-start md:self-auto bg-warm-100 p-1.5 rounded-lg border border-warm-300">
            <span className="text-[11px] font-mono text-navy-600 font-semibold px-2">Switch Dept:</span>
            <select
              value={selectedDeptId}
              onChange={e => setSelectedDeptId(e.target.value)}
              className="px-2.5 py-1 text-xs font-semibold bg-white border border-warm-300 rounded text-navy-900 focus:outline-none focus:border-primary"
            >
              {departments.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* 2. Department Key Performance Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Divisions / Classes</span>
          <p className="text-2xl font-bold text-navy-900 font-mono">{deptDivisions.length}</p>
          <span className="text-[11px] text-teal-700 font-medium font-mono block">FE, SE, TE, BE</span>
        </div>

        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Assigned Subjects</span>
          <p className="text-2xl font-bold text-navy-900 font-mono">{deptAllocations.length}</p>
          <span className="text-[11px] text-teal-700 font-medium font-mono block">Allocated mappings</span>
        </div>

        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Dept Faculty</span>
          <p className="text-2xl font-bold text-navy-900 font-mono">{deptFaculty.length}</p>
          <span className="text-[11px] text-teal-700 font-medium font-mono block">Under HOD</span>
        </div>

        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Students Enrolled</span>
          <p className="text-2xl font-bold text-navy-900 font-mono">{deptStudents.length}</p>
          <span className="text-[11px] text-teal-700 font-medium font-mono block">Verified members</span>
        </div>

        <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1 col-span-2 sm:col-span-1">
          <span className="text-[11px] font-mono font-semibold text-navy-500 uppercase tracking-wider">Dept Attendance</span>
          <p className="text-2xl font-bold text-teal-800 font-mono">{deptAttendanceRate}%</p>
          <span className="text-[11px] text-teal-700 font-medium font-mono block">Turnout rate</span>
        </div>
      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex border-b border-warm-300 gap-6 text-xs font-semibold overflow-x-auto touch-scroll no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'overview' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <Building className="h-3.5 w-3.5" />
          <span>Department Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('divisions')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'divisions' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Divisions & Classes ({deptDivisions.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('subjects')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'subjects' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5" />
          <span>Year Subjects ({deptCourses.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('allocations')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'allocations' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Subject Allocations ({deptAllocations.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('timetable')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'timetable' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <Calendar className="h-3.5 w-3.5" />
          <span>Department Timetable</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('faculty')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'faculty' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Department Faculty ({deptFaculty.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('attendance')}
          className={`pb-3 transition-colors shrink-0 flex items-center gap-1.5 ${
            activeTab === 'attendance' 
              ? 'border-b-2 border-primary text-navy-900 font-bold' 
              : 'text-navy-500 hover:text-navy-900'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5" />
          <span>Attendance Audit & Defaulters ({deptDefaulters.length})</span>
        </button>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {seedMessage && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>{seedMessage}</span>
              </div>
              <button type="button" onClick={() => setSeedMessage(null)} className="underline text-[11px]">
                Dismiss
              </button>
            </div>
          )}

          {/* Demo Dataset Loader for Testing Faculty, Students, Subjects & CP-SAT */}
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <Sparkles className="h-3.5 w-3.5 text-amber-700" />
                <span>Quick Populate Sample Academic Dataset ({currentOrg?.code || currentUser?.organizationCode || 'TAE27'} &bull; {activeDept.name})</span>
              </div>
              <p className="text-[11px] text-amber-900">
                Load sample Computer Engineering divisions (SE-A, TE-A, BE-A), 5 faculty, 9 subjects assigned to faculty, 18 students, attendance history, and rooms/labs for testing GFM &amp; Intelligent Timetable.
              </p>
            </div>
            <button
              type="button"
              disabled={seedingDemo}
              onClick={async () => {
                setSeedingDemo(true);
                try {
                  const res = await seedDepartmentDemoData(activeDept.id);
                  setSeedMessage(res.message);
                } finally {
                  setSeedingDemo(false);
                }
              }}
              className="px-3.5 py-2 rounded-lg bg-amber-900 hover:bg-amber-950 text-white text-xs font-semibold shrink-0 self-start sm:self-center disabled:opacity-50"
            >
              {seedingDemo ? 'Loading Demo Data...' : 'Load Comp Engg Demo Data'}
            </button>
          </div>

          {/* Faculty Join Invite Bar */}
          <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                <Key className="h-3.5 w-3.5 text-primary" />
                <span>Faculty Invite Code for {activeDept.name}</span>
              </div>
              <p className="text-[11px] text-navy-600">
                Share this code with teaching staff so their accounts open in the Faculty dashboard under your department. Student Class Codes are generated below as you create divisions.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2.5 py-1.5 rounded-md bg-white border border-teal-300 font-mono text-xs font-bold text-primary">
                {facultyJoinCode}
              </span>
              <button
                type="button"
                onClick={() => handleCopyInvite(facultyJoinCode)}
                className="px-2.5 py-1.5 rounded-md bg-white hover:bg-warm-100 border border-warm-300 text-navy-800 text-xs font-semibold flex items-center gap-1"
              >
                {copiedInviteKey === facultyJoinCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copiedInviteKey === facultyJoinCode ? 'Copied' : 'Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyInvite(`${window.location.origin}/login?join=${encodeURIComponent(facultyJoinCode)}`)}
                className="px-2.5 py-1.5 rounded-md bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold flex items-center gap-1"
              >
                {copiedInviteKey === `${window.location.origin}/login?join=${encodeURIComponent(facultyJoinCode)}` ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>Invite Link</span>
              </button>
            </div>
          </div>

          {/* Quick Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={handleOpenNewDivision}
              className="p-4 rounded-xl bg-surface border border-warm-300 hover:border-primary/50 shadow-subtle transition-all space-y-1.5 group text-left"
            >
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit group-hover:bg-primary group-hover:text-white transition-colors">
                <Plus className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-navy-900 group-hover:text-primary transition-colors">
                Add New Division
              </h3>
              <p className="text-[11px] text-navy-500">
                Create FE/SE/TE/BE classes and assign Class Teachers.
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleOpenNewAllocation()}
              className="p-4 rounded-xl bg-surface border border-warm-300 hover:border-primary/50 shadow-subtle transition-all space-y-1.5 group text-left"
            >
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit group-hover:bg-primary group-hover:text-white transition-colors">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-navy-900 group-hover:text-primary transition-colors">
                Allocate Subject
              </h3>
              <p className="text-[11px] text-navy-500">
                Assign department faculty to subjects and classes.
              </p>
            </button>

            <NavLink
              to="/teacher/timetable"
              className="p-4 rounded-xl bg-surface border border-warm-300 hover:border-primary/50 shadow-subtle transition-all space-y-1.5 group text-left"
            >
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit group-hover:bg-primary group-hover:text-white transition-colors">
                <Calendar className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-navy-900 group-hover:text-primary transition-colors">
                Manage Timetable
              </h3>
              <p className="text-[11px] text-navy-500">
                Setup periods, lecture slots, and labs for divisions.
              </p>
            </NavLink>

            <button
              type="button"
              onClick={() => handleOpenBulkModal()}
              className="p-4 rounded-xl bg-surface border border-warm-300 hover:border-primary/50 shadow-subtle transition-all space-y-1.5 group text-left"
            >
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit group-hover:bg-primary group-hover:text-white transition-colors">
                <Users className="h-4 w-4" />
              </div>
              <h3 className="text-xs font-bold text-navy-900 group-hover:text-primary transition-colors">
                Bulk Add Students
              </h3>
              <p className="text-[11px] text-navy-500">
                Paste student list with name, email, and roll numbers.
              </p>
            </button>
          </div>

          {/* Department Structure Summary */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Active Classes & Class Teachers */}
            <div className="p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-3">
              <div className="flex items-center justify-between border-b border-warm-200 pb-3">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-primary" />
                  <h3 className="text-xs font-bold text-navy-900 uppercase font-mono tracking-wider">
                    Classes & Divisions ({deptDivisions.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('divisions')}
                  className="text-xs text-primary font-semibold hover:underline"
                >
                  Manage &rarr;
                </button>
              </div>

              <div className="space-y-2">
                {deptDivisions.map(div => {
                  const divAllocCount = deptAllocations.filter(a => a.divisionId === div.id).length;
                  return (
                    <div key={div.id} className="p-3 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-navy-900">{div.yearOfStudy} - {div.name}</span>
                          <span className="px-1.5 py-0.2 rounded font-mono text-[10px] bg-white border border-warm-300 text-navy-700">
                            {div.divisionCode}
                          </span>
                        </div>
                        <p className="text-[11px] text-navy-600 mt-0.5">
                          Class Teacher: <strong>{div.classTeacherName || 'Not Assigned'}</strong> &bull; Room {div.roomNumber || '301'}
                        </p>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-bold font-mono text-primary block">
                          {div.studentCount || div.enrolledCount || 0} Students
                        </span>
                        <span className="text-[10px] text-navy-500 font-mono">
                          {divAllocCount} Subjects Assigned
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Department Faculty Supervision */}
            <div className="p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-3">
              <div className="flex items-center justify-between border-b border-warm-200 pb-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-primary" />
                  <h3 className="text-xs font-bold text-navy-900 uppercase font-mono tracking-wider">
                    Department Faculty ({deptFaculty.length})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('faculty')}
                  className="text-xs text-primary font-semibold hover:underline"
                >
                  View All &rarr;
                </button>
              </div>

              <div className="space-y-2">
                {deptFaculty.slice(0, 5).map(f => {
                  const fAllocs = deptAllocations.filter(a => a.teacherId === f.uid);
                  const totalWeeklyHours = fAllocs.reduce((sum, a) => sum + (a.weeklyHours || 4), 0);

                  return (
                    <div key={f.uid} className="p-2.5 rounded-lg bg-warm-50 border border-warm-200 flex items-center justify-between text-xs">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-navy-900">{f.fullName}</span>
                          {f.isHOD && (
                            <span className="text-[9px] bg-purple-100 text-purple-800 font-mono font-bold px-1.5 py-0.2 rounded border border-purple-200">
                              HOD
                            </span>
                          )}
                          {f.isClassTeacher && (
                            <span className="text-[9px] bg-amber-100 text-amber-800 font-mono px-1 py-0.2 rounded">
                              Class Teacher
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-navy-500 font-mono">{f.email}</p>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-mono font-bold text-navy-900 block">
                          {fAllocs.length} Courses
                        </span>
                        <span className="text-[10px] text-navy-500 font-mono">
                          {totalWeeklyHours} hrs/week
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: DIVISIONS & CLASSES */}
      {activeTab === 'divisions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div>
              <h3 className="text-sm font-bold text-navy-900">
                Department Classes & Divisions
              </h3>
              <p className="text-xs text-navy-500 mt-0.5">
                Manage academic divisions for FE, SE, TE, and BE under {activeDept.name}.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleOpenBulkModal()}
                className="px-3 py-2 rounded-lg border border-warm-300 hover:bg-warm-100 text-navy-800 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Users className="h-3.5 w-3.5 text-navy-600" />
                <span>Bulk Import Students</span>
              </button>

              <button
                type="button"
                onClick={handleOpenNewDivision}
                className="px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-subtle"
              >
                <Plus className="h-4 w-4 text-primary" />
                <span>Add Division</span>
              </button>
            </div>
          </div>

          {/* Divisions Grid */}
          {deptDivisions.length === 0 ? (
            <div className="p-8 rounded-xl bg-surface border border-dashed border-warm-300 text-center space-y-2">
              <GraduationCap className="h-8 w-8 text-navy-400 mx-auto" />
              <h4 className="text-sm font-bold text-navy-900">No Class Divisions Created Yet</h4>
              <p className="text-xs text-navy-600 max-w-md mx-auto">
                Create your department&apos;s first class division (e.g. Second Year &bull; Division A) to generate a Student Class Code for student enrollment.
              </p>
              <button
                type="button"
                onClick={handleOpenNewDivision}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5 text-primary" />
                <span>Create First Division &amp; Student Code</span>
              </button>
            </div>
          ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {deptDivisions.map(div => {
              const divAllocations = deptAllocations.filter(a => a.divisionId === div.id);
              const divStudents = deptStudents.filter(s => s.divisionId === div.id || s.divisionName === div.name);
              const studentClassCode = div.divisionCode || buildDivisionJoinCode({
                organizationCode: deptOrgCode,
                departmentCode: activeDept.code,
                yearOfStudy: div.yearOfStudy,
                divisionName: div.name
              });
              const studentInviteLink = `${window.location.origin}/login?join=${encodeURIComponent(studentClassCode)}`;

              return (
                <div key={div.id} className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <span className="text-[10px] font-mono uppercase font-bold text-primary tracking-wider">
                        {div.yearOfStudy}
                      </span>
                      <h4 className="text-base font-bold text-navy-900">{div.name}</h4>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[11px] font-mono font-bold text-navy-800 bg-warm-100 px-2 py-0.5 rounded border border-warm-200">
                          {studentClassCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(studentClassCode)}
                          className="p-1 rounded bg-warm-50 border border-warm-300 hover:bg-warm-200 text-navy-700"
                          title="Copy Student Class Code"
                        >
                          {copiedInviteKey === studentClassCode ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(studentInviteLink)}
                          className="p-1 rounded bg-teal-50 border border-teal-200 hover:bg-teal-100 text-teal-800"
                          title="Copy Student Class Join Link"
                        >
                          {copiedInviteKey === studentInviteLink ? <Check className="h-3 w-3 text-emerald-600" /> : <Link2 className="h-3 w-3" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleEditDivision(div)}
                        className="p-1.5 rounded hover:bg-warm-100 text-navy-600 hover:text-navy-900 transition-colors"
                        title="Edit Division"
                      >
                        <Edit2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDivision(div.id, div.name)}
                        className="p-1.5 rounded hover:bg-red-50 text-red-600 hover:text-red-800 transition-colors"
                        title="Delete Division"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5 text-xs text-navy-700 pt-2 border-t border-warm-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-navy-500">Class Teacher:</span>
                      {div.classTeacherName ? (
                        <strong className="text-navy-900">{div.classTeacherName}</strong>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleEditDivision(div)}
                          className="text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded hover:bg-amber-100"
                        >
                          + Assign Joined Faculty
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500">Classroom:</span>
                      <strong className="text-navy-900">{div.roomNumber || 'Room 301'}</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500">Student Strength:</span>
                      <strong className="text-primary font-mono">{divStudents.length || div.studentCount || 0} Enrolled</strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-navy-500">Assigned Subjects:</span>
                      <strong className="text-navy-900 font-mono">{divAllocations.length} Courses</strong>
                    </div>
                  </div>

                  <div className="pt-2 flex items-center justify-between gap-2 border-t border-warm-200">
                    <button
                      type="button"
                      onClick={() => handleOpenBulkModal(div.id)}
                      className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
                    >
                      <Plus className="h-3 w-3" />
                      <span>Add Students</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAllocDivisionId(div.id);
                        handleOpenNewAllocation();
                      }}
                      className="text-xs font-semibold text-navy-700 hover:text-navy-900 hover:underline"
                    >
                      Assign Subject &rarr;
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          )}
        </div>
      )}

      {/* TAB 3: SUBJECT ALLOCATIONS */}
      {activeTab === 'allocations' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-primary font-semibold">
                  DEPARTMENT HOD GOVERNANCE
                </span>
                <span className="text-xs text-navy-400">&bull;</span>
                <span className="text-[11px] font-mono text-teal-800 font-semibold">
                  Faculty Authorization
                </span>
              </div>
              <h3 className="text-base font-bold text-navy-900 mt-1">
                Subject Allocation & Attendance Rights
              </h3>
              <p className="text-xs text-navy-600 max-w-2xl leading-relaxed mt-0.5">
                Assign subjects to department faculty for specific divisions/batches. Teachers can <strong>only</strong> conduct attendance for their allocated courses.
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleOpenNewAllocation()}
              className="px-4 py-2 min-h-[40px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-2 transition-all self-start md:self-auto"
            >
              <Plus className="h-4 w-4" />
              <span>Assign Subject to Faculty</span>
            </button>
          </div>

          {/* Search & Division Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-3.5 w-3.5 text-navy-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search subject code, title, faculty..."
                value={allocSearch}
                onChange={e => setAllocSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-warm-300 text-xs bg-warm-50/50 text-navy-900 focus:outline-none focus:border-primary"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="h-3.5 w-3.5 text-navy-500" />
              <select
                value={allocDivFilter}
                onChange={e => setAllocDivFilter(e.target.value)}
                className="px-3 py-1.5 border border-warm-300 rounded-lg text-xs bg-surface text-navy-800 font-medium focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Divisions ({deptDivisions.length})</option>
                {deptDivisions.map(d => (
                  <option key={d.id} value={d.id}>{d.yearOfStudy} - {d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Allocations Table */}
          <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-x-auto touch-scroll">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead className="bg-warm-100 border-b border-warm-300 font-mono text-[11px] text-navy-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Subject / Code</th>
                  <th className="px-4 py-3">Assigned Faculty</th>
                  <th className="px-4 py-3">Target Division</th>
                  <th className="px-4 py-3">Batch & Semester</th>
                  <th className="px-4 py-3">Weekly Hours</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {deptAllocations
                  .filter(a => {
                    const matchesDiv = allocDivFilter === 'ALL' || a.divisionId === allocDivFilter;
                    const matchesQuery = 
                      a.courseCode.toLowerCase().includes(allocSearch.toLowerCase()) ||
                      a.courseName.toLowerCase().includes(allocSearch.toLowerCase()) ||
                      a.teacherName.toLowerCase().includes(allocSearch.toLowerCase());
                    return matchesDiv && matchesQuery;
                  })
                  .map(alloc => (
                    <tr key={alloc.id} className="hover:bg-warm-50/60">
                      <td className="px-4 py-3 font-semibold text-navy-900">
                        <span className="font-mono font-bold text-primary block">{alloc.courseCode}</span>
                        <span>{alloc.courseName}</span>
                      </td>
                      <td className="px-4 py-3 font-bold text-navy-900">
                        👨‍🏫 {alloc.teacherName}
                        <span className="block text-[11px] font-normal text-navy-500 font-mono">{alloc.teacherEmail}</span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-navy-800">{alloc.divisionName || 'Division A'}</span>
                        <span className="block text-[11px] text-navy-500">{alloc.yearOfStudy || 'Third Year'}</span>
                      </td>
                      <td className="px-4 py-3 font-mono">
                        <span className="font-bold text-navy-800">{alloc.batch || 'All Students'}</span>
                        <span className="block text-[10px] text-navy-500">{alloc.semester || 'Sem 6'}</span>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">
                        {alloc.weeklyHours || 4} hrs/wk
                      </td>
                      <td className="px-4 py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() => handleEditAllocation(alloc)}
                          className="px-2.5 py-1 rounded border border-warm-300 hover:bg-warm-100 text-navy-700 text-xs font-semibold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteAllocation(alloc.id, alloc.courseCode, alloc.teacherName)}
                          className="px-2 py-1 rounded text-red-600 hover:bg-red-50 text-xs font-semibold"
                        >
                          Revoke
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2B: YEAR & SEMESTER SUBJECT CATALOG */}
      {activeTab === 'subjects' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-primary font-semibold">
                CURRICULUM MASTER &bull; YEAR &amp; SEMESTER SUBJECTS
              </span>
              <h3 className="text-base font-bold text-navy-900 mt-1">
                Configure Subject List for Each Academic Year
              </h3>
              <p className="text-xs text-navy-600 mt-0.5 max-w-2xl">
                Add subjects per Academic Year &amp; Semester. When creating a division&apos;s timetable, only the subjects belonging to that division&apos;s year will appear for teacher assignment.
              </p>
            </div>
            <label className="px-3.5 py-2 rounded-lg border border-primary text-primary hover:bg-primary/5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto shrink-0">
              <Upload className="h-3.5 w-3.5" />
              <span>Import Subjects Excel</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleImportSubjectsExcel}
                className="hidden"
              />
            </label>
          </div>

          {/* Year Selector Pills + Semester Filter */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div className="flex flex-wrap items-center gap-1.5">
              {ALL_YEARS.map(yr => (
                <button
                  key={yr}
                  type="button"
                  onClick={() => setSubjectYearTab(yr)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    subjectYearTab === yr
                      ? 'bg-navy-900 text-white'
                      : 'bg-warm-100 text-navy-700 hover:bg-warm-200'
                  }`}
                >
                  {yr} ({deptCourses.filter(c => c.yearOfStudy === yr).length})
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-navy-500">Semester:</span>
              <select
                value={subjectSemFilter}
                onChange={e => setSubjectSemFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 font-medium"
              >
                <option value="ALL">All Semesters ({subjectYearTab})</option>
                {(YEAR_SEMESTER_MAP[subjectYearTab] || []).map(sem => (
                  <option key={sem} value={sem}>{sem}</option>
                ))}
              </select>
            </div>
          </div>

          {subNotice && (
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-900 flex items-center justify-between">
              <span className="font-medium">{subNotice}</span>
              <button type="button" onClick={() => setSubNotice(null)} className="text-[11px] underline">
                Dismiss
              </button>
            </div>
          )}

          {/* Add Subject Inline Form */}
          <form
            onSubmit={handleAddYearSubject}
            className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-2">
              <label className="text-[11px] font-semibold text-navy-700 block mb-1">Subject Code *</label>
              <input
                type="text"
                required
                placeholder="e.g. CS301"
                value={newSubCode}
                onChange={e => setNewSubCode(e.target.value.toUpperCase())}
                className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs font-mono uppercase bg-white"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="text-[11px] font-semibold text-navy-700 block mb-1">Subject Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. Database Management Systems"
                value={newSubName}
                onChange={e => setNewSubName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="text-[11px] font-semibold text-navy-700 block mb-1">Semester *</label>
              <select
                value={newSubSemester}
                onChange={e => setNewSubSemester(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900"
              >
                {(YEAR_SEMESTER_MAP[subjectYearTab] || ['Semester 1', 'Semester 2']).map(sem => (
                  <option key={sem} value={sem}>{sem}</option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                disabled={subSubmitting}
                className="w-full px-3 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{subSubmitting ? 'Adding...' : 'Add Subject'}</span>
              </button>
            </div>
          </form>

          {/* Subjects Table */}
          <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-warm-100 border-b border-warm-300 font-mono text-[11px] text-navy-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Subject Code</th>
                  <th className="px-4 py-3">Subject Name</th>
                  <th className="px-4 py-3">Academic Year</th>
                  <th className="px-4 py-3">Semester</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {yearSubjectsList.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-navy-500">
                      No subjects added for {subjectYearTab} ({subjectSemFilter === 'ALL' ? 'Any Semester' : subjectSemFilter}) yet. Use the form above to add subjects.
                    </td>
                  </tr>
                ) : (
                  yearSubjectsList.map(c => (
                    <tr key={c.id} className="hover:bg-warm-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-primary">{c.courseCode}</td>
                      <td className="px-4 py-3 font-semibold text-navy-900">{c.courseName}</td>
                      <td className="px-4 py-3 text-navy-700">{c.yearOfStudy}</td>
                      <td className="px-4 py-3 font-mono text-navy-600">{c.semester}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => deleteCourse(c.id)}
                          className="px-2 py-1 rounded text-red-600 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DEPARTMENT TIMETABLE (BUILDER + SCHEDULE VIEWER) */}
      {activeTab === 'timetable' && (
        <div className="space-y-5">
          {/* Interactive Division Timetable Builder */}
          <div className="p-5 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-warm-200 pb-4">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-primary font-semibold">
                  DIVISION TIMETABLE CREATOR &bull; AUTO TEACHER SYNC
                </span>
                <h3 className="text-base font-bold text-navy-900 mt-0.5">
                  Build Class Timetable &amp; Auto-Assign Attendance Slots
                </h3>
                <p className="text-xs text-navy-600 mt-0.5">
                  Select a Division to view subjects defined for its Academic Year, assign teachers &amp; periods, and publish directly to Teacher Dashboards.
                </p>
              </div>
              <NavLink
                to="/teacher/timetable"
                className="px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-subtle self-start md:self-auto shrink-0"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>AI / OR-Tools CP-SAT Hub</span>
              </NavLink>
            </div>

            {deptDivisions.length === 0 ? (
              <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
                <span>Create at least one Division in &quot;Divisions &amp; Classes&quot; first.</span>
                <button
                  type="button"
                  onClick={() => setActiveTab('divisions')}
                  className="px-3 py-1 rounded bg-amber-900 text-white font-semibold"
                >
                  Create Division
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="text-[11px] font-semibold text-navy-700 block mb-1">
                      Target Division &amp; Year
                    </label>
                    <select
                      value={builderDivId}
                      onChange={e => setBuilderDivId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white font-semibold text-navy-900"
                    >
                      {deptDivisions.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.yearOfStudy} — {d.name} ({d.divisionCode})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-navy-700 block mb-1">
                      Filter Year Subjects by Semester
                    </label>
                    <select
                      value={builderSemFilter}
                      onChange={e => setBuilderSemFilter(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900"
                    >
                      <option value="ALL">All Semesters ({builderDivision?.yearOfStudy})</option>
                      {(builderDivision ? YEAR_SEMESTER_MAP[builderDivision.yearOfStudy] : []).map(sem => (
                        <option key={sem} value={sem}>{sem}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleAutoFillDivisionTimetable}
                      className="flex-1 px-3 py-2 rounded-lg border border-primary text-primary hover:bg-primary/5 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Auto-Fill Schedule</span>
                    </button>
                    <button
                      type="button"
                      disabled={publishingTimetable}
                      onClick={handlePublishBuilderTimetable}
                      className="flex-1 px-3.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-bold shadow-subtle inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      <span>{publishingTimetable ? 'Publishing...' : 'Save & Publish Timetable'}</span>
                    </button>
                  </div>
                </div>

                {builderNotice && (
                  <div
                    className={`p-3 rounded-lg text-xs border flex items-center justify-between gap-2 ${
                      builderNotice.type === 'success'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-red-50 border-red-200 text-red-800'
                    }`}
                  >
                    <span className="font-medium">{builderNotice.text}</span>
                    <button type="button" onClick={() => setBuilderNotice(null)} className="text-[11px] underline shrink-0">
                      Dismiss
                    </button>
                  </div>
                )}

                {builderYearCourses.length === 0 ? (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center justify-between">
                    <span>
                      No subjects found for <strong>{builderDivision?.yearOfStudy}</strong>. Add year subjects first so you can assign them here.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (builderDivision) setSubjectYearTab(builderDivision.yearOfStudy);
                        setActiveTab('subjects');
                      }}
                      className="px-3 py-1 rounded bg-amber-900 text-white font-semibold shrink-0"
                    >
                      Add {builderDivision?.yearOfStudy} Subjects
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleAddDraftSlot}
                    className="p-3.5 rounded-lg bg-warm-50 border border-warm-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-end"
                  >
                    <div className="lg:col-span-3">
                      <label className="text-[10px] font-mono uppercase text-navy-600 block mb-1">
                        Subject ({builderDivision?.yearOfStudy})
                      </label>
                      <select
                        value={slotCourseId}
                        onChange={e => setSlotCourseId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs bg-white text-navy-900"
                      >
                        {builderYearCourses.map(c => (
                          <option key={c.id} value={c.id}>
                            {c.courseCode} — {c.courseName}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-3">
                      <label className="text-[10px] font-mono uppercase text-navy-600 block mb-1">
                        Assign Teacher
                      </label>
                      <select
                        value={slotTeacherId}
                        onChange={e => setSlotTeacherId(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs bg-white text-navy-900"
                      >
                        {deptFaculty.map(f => (
                          <option key={f.uid} value={f.uid}>
                            {f.fullName} ({f.facultyId || f.email})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="text-[10px] font-mono uppercase text-navy-600 block mb-1">Day</label>
                      <select
                        value={slotDay}
                        onChange={e => setSlotDay(e.target.value as DayOfWeek)}
                        className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs bg-white text-navy-900"
                      >
                        {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as DayOfWeek[]).map(d => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <label className="text-[10px] font-mono uppercase text-navy-600 block mb-1">Period Preset</label>
                      <select
                        value={`${slotStartTime}-${slotEndTime}`}
                        onChange={e => {
                          const [s, en] = e.target.value.split('-');
                          if (s && en) {
                            setSlotStartTime(s);
                            setSlotEndTime(en);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs font-mono bg-white text-navy-900"
                      >
                        {STANDARD_PERIODS.map(p => (
                          <option key={p.label} value={`${p.start}-${p.end}`}>{p.label}</option>
                        ))}
                      </select>
                    </div>

                    <div className="lg:col-span-2">
                      <button
                        type="submit"
                        disabled={Boolean(slotConflictWarning)}
                        className="w-full px-3 py-1.5 rounded bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Slot</span>
                      </button>
                    </div>

                    <div className="sm:col-span-2 lg:col-span-12 flex flex-wrap items-center gap-3 pt-1 text-[11px]">
                      <label className="inline-flex items-center gap-1.5 text-navy-700">
                        <span>Start:</span>
                        <input
                          type="time"
                          value={slotStartTime}
                          onChange={e => setSlotStartTime(e.target.value)}
                          className="px-2 py-1 rounded border border-warm-300 bg-white font-mono text-[11px]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-navy-700">
                        <span>End:</span>
                        <input
                          type="time"
                          value={slotEndTime}
                          onChange={e => setSlotEndTime(e.target.value)}
                          className="px-2 py-1 rounded border border-warm-300 bg-white font-mono text-[11px]"
                        />
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-navy-700">
                        <span>Type:</span>
                        <select
                          value={slotSessionType}
                          onChange={e => setSlotSessionType(e.target.value as 'lecture' | 'practical')}
                          className="px-2 py-1 rounded border border-warm-300 bg-white text-[11px]"
                        >
                          <option value="lecture">Lecture</option>
                          <option value="practical">Practical</option>
                        </select>
                      </label>
                      {slotSessionType === 'practical' && (
                        <label className="inline-flex items-center gap-1.5 text-navy-700">
                          <span>Batch:</span>
                          <select
                            value={slotBatch}
                            onChange={e => setSlotBatch(e.target.value)}
                            className="px-2 py-1 rounded border border-warm-300 bg-white text-[11px]"
                          >
                            <option value="Batch 1">Batch 1</option>
                            <option value="Batch 2">Batch 2</option>
                            <option value="Batch 3">Batch 3</option>
                            <option value="All">All</option>
                          </select>
                        </label>
                      )}
                      <label className="inline-flex items-center gap-1.5 text-navy-700">
                        <span>Room:</span>
                        <input
                          type="text"
                          value={slotRoom}
                          onChange={e => setSlotRoom(e.target.value)}
                          className="px-2 py-1 w-28 rounded border border-warm-300 bg-white font-mono text-[11px]"
                        />
                      </label>
                      {slotConflictWarning && (
                        <span className="text-red-600 font-semibold flex items-center gap-1">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{slotConflictWarning}</span>
                        </span>
                      )}
                    </div>
                  </form>
                )}

                {/* Draft Slots List for Target Division */}
                <div className="border border-warm-200 rounded-lg overflow-hidden">
                  <div className="px-3.5 py-2 bg-warm-100 border-b border-warm-200 flex items-center justify-between text-[11px] font-semibold text-navy-800">
                    <span>
                      Scheduled Slots for {builderDivision?.yearOfStudy} — {builderDivision?.name} ({draftSlots.length})
                    </span>
                    <span className="font-mono text-navy-500">Click Save &amp; Publish above to apply</span>
                  </div>
                  <div className="overflow-x-auto max-h-64 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-warm-50 text-[10px] font-mono uppercase text-navy-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">Day &amp; Time</th>
                          <th className="px-3 py-2">Subject</th>
                          <th className="px-3 py-2">Assigned Teacher</th>
                          <th className="px-3 py-2">Type / Room</th>
                          <th className="px-3 py-2 text-right">Remove</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-200">
                        {draftSlots.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-3 py-6 text-center text-navy-500">
                              No slots scheduled for this division yet. Add slots above or click Auto-Fill Schedule.
                            </td>
                          </tr>
                        ) : (
                          [...draftSlots]
                            .sort((a, b) => a.dayOfWeek.localeCompare(b.dayOfWeek) || a.startTime.localeCompare(b.startTime))
                            .map(slot => (
                              <tr key={slot.id} className="bg-white">
                                <td className="px-3 py-2 font-mono font-semibold text-navy-900">
                                  {slot.dayOfWeek} &bull; {slot.startTime}–{slot.endTime}
                                </td>
                                <td className="px-3 py-2">
                                  <span className="font-mono font-bold text-primary mr-1.5">{slot.courseCode}</span>
                                  <span className="text-navy-800">{slot.courseName}</span>
                                </td>
                                <td className="px-3 py-2 font-medium text-navy-900">{slot.teacherName}</td>
                                <td className="px-3 py-2 font-mono text-[11px] text-navy-600">
                                  {slot.sessionType} {slot.batch && slot.batch !== 'All' ? `(${slot.batch})` : ''} &bull; {slot.room}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <button
                                    type="button"
                                    onClick={() => setDraftSlots(prev => prev.filter(s => s.id !== slot.id))}
                                    className="p-1 rounded text-red-600 hover:bg-red-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Day & Division Filters for Published Viewer */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            {/* Day Selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as DayOfWeek[]).map(day => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedTimetableDay(day)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold font-mono transition-colors ${
                    selectedTimetableDay === day
                      ? 'bg-navy-900 text-white'
                      : 'bg-warm-100 text-navy-700 hover:bg-warm-200'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            {/* Division Filter */}
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono text-navy-500">Division:</span>
              <select
                value={timetableDivFilter}
                onChange={e => setTimetableDivFilter(e.target.value)}
                className="px-2.5 py-1.5 border border-warm-300 rounded text-xs bg-white text-navy-800 font-medium focus:outline-none focus:border-primary"
              >
                <option value="ALL">All Divisions</option>
                {deptDivisions.map(d => (
                  <option key={d.id} value={d.id}>{d.name} ({d.yearOfStudy})</option>
                ))}
              </select>
            </div>
          </div>

          {/* Published Slots Table */}
          <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-x-auto touch-scroll">
            <table className="w-full text-left text-xs min-w-[650px]">
              <thead className="bg-warm-100 border-b border-warm-300 font-mono text-[11px] text-navy-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Time Slot</th>
                  <th className="px-4 py-3">Subject / Code</th>
                  <th className="px-4 py-3">Faculty Instructor</th>
                  <th className="px-4 py-3">Class / Division</th>
                  <th className="px-4 py-3">Room</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {deptTimetableSlots.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-navy-500 font-mono">
                      No published timetable slots scheduled for {selectedTimetableDay}.
                    </td>
                  </tr>
                ) : (
                  deptTimetableSlots.map(slot => (
                    <tr key={slot.id} className="hover:bg-warm-50/60">
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">
                        <Clock className="inline h-3.5 w-3.5 text-primary mr-1 -mt-0.5" />
                        {slot.startTime} – {slot.endTime}
                      </td>
                      <td className="px-4 py-3 font-semibold text-navy-900">
                        <span className="font-mono font-bold text-primary block">{slot.courseCode}</span>
                        <span>{slot.courseName}</span>
                      </td>
                      <td className="px-4 py-3 font-bold text-navy-800">
                        👨‍🏫 {slot.teacherName}
                      </td>
                      <td className="px-4 py-3">
                        <span className="font-semibold text-navy-900">{slot.divisionName || 'Division A'}</span>
                        <span className="block text-[11px] text-navy-500 font-mono">{slot.batch ? `Batch ${slot.batch}` : 'Full Class'}</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-700">
                        {slot.room || 'Hall 301'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: FACULTY */}
      {activeTab === 'faculty' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle">
            <div>
              <h3 className="text-sm font-bold text-navy-900">
                Department Faculty Directory ({deptFaculty.length})
              </h3>
              <p className="text-xs text-navy-500 mt-0.5">
                Import faculty directly from Excel (auto-generates Username, Password &amp; Auth account) or share Invite Code <strong className="font-mono text-primary">{facultyJoinCode}</strong>.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleOpenFacExcel}
                className="px-3 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold flex items-center gap-1.5 shadow-subtle"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import Faculty Excel</span>
              </button>
              <button
                type="button"
                onClick={handleExportDirectoryExcel}
                className="px-2.5 py-1.5 rounded-lg bg-warm-100 hover:bg-warm-200 border border-warm-300 text-navy-800 text-xs font-semibold flex items-center gap-1"
              >
                <Download className="h-3.5 w-3.5 text-primary" />
                <span>Export Directory</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyInvite(facultyJoinCode)}
                className="px-2.5 py-1.5 rounded-lg bg-warm-100 hover:bg-warm-200 border border-warm-300 text-navy-800 text-xs font-semibold flex items-center gap-1"
              >
                {copiedInviteKey === facultyJoinCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                <span>Copy {facultyJoinCode}</span>
              </button>
              <button
                type="button"
                onClick={() => handleCopyInvite(`${window.location.origin}/login?join=${encodeURIComponent(facultyJoinCode)}`)}
                className="px-2.5 py-1.5 rounded-lg bg-teal-50 hover:bg-teal-100 border border-teal-200 text-teal-800 text-xs font-semibold flex items-center gap-1"
              >
                {copiedInviteKey === `${window.location.origin}/login?join=${encodeURIComponent(facultyJoinCode)}` ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
                <span>Invite Link</span>
              </button>
            </div>
          </div>

          <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-x-auto touch-scroll">
            <table className="w-full text-left text-xs min-w-[650px]">
              <thead className="bg-warm-100 border-b border-warm-300 font-mono text-[11px] text-navy-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Faculty Name</th>
                  <th className="px-4 py-3">Faculty ID</th>
                  <th className="px-4 py-3">Designation</th>
                  <th className="px-4 py-3">Assigned Courses</th>
                  <th className="px-4 py-3">Workload</th>
                  <th className="px-4 py-3">Email</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {deptFaculty.map(f => {
                  const fAllocs = deptAllocations.filter(a => a.teacherId === f.uid);
                  const totalWeeklyHours = fAllocs.reduce((sum, a) => sum + (a.weeklyHours || 4), 0);

                  return (
                    <tr key={f.uid} className="hover:bg-warm-50/60">
                      <td className="px-4 py-3 font-bold text-navy-900">
                        {f.fullName}
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-600">
                        {f.facultyId || 'FAC-COMP-01'}
                      </td>
                      <td className="px-4 py-3">
                        {f.isHOD ? (
                          <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-purple-100 text-purple-800 border border-purple-200">
                            Head of Dept (HOD)
                          </span>
                        ) : f.isClassTeacher ? (
                          <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-amber-100 text-amber-800 border border-amber-200">
                            Class Teacher ({f.divisionName || 'Div A'})
                          </span>
                        ) : (
                          <span className="text-navy-600 font-medium">
                            Assistant Professor
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {fAllocs.map(a => (
                            <span key={a.id} className="px-1.5 py-0.2 rounded bg-warm-100 border border-warm-300 font-mono text-[10px] text-navy-800">
                              {a.courseCode} ({a.divisionName})
                            </span>
                          ))}
                          {fAllocs.length === 0 && (
                            <span className="text-[10px] text-amber-700 italic">No courses allocated</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-navy-900">
                        {totalWeeklyHours} hrs/wk
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-600">
                        {f.email}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: ATTENDANCE AUDIT & DEFAULTERS */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-surface border border-warm-300 shadow-subtle space-y-1">
            <h3 className="text-sm font-bold text-navy-900">
              Department Attendance Audit & Defaulter List
            </h3>
            <p className="text-xs text-navy-500">
              Students falling below the mandatory 75% attendance threshold in {activeDept.name}.
            </p>
          </div>

          <div className="bg-surface rounded-xl border border-warm-300 shadow-subtle overflow-x-auto touch-scroll">
            <table className="w-full text-left text-xs min-w-[650px]">
              <thead className="bg-warm-100 border-b border-warm-300 font-mono text-[11px] text-navy-700 uppercase">
                <tr>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-4 py-3">Roll No</th>
                  <th className="px-4 py-3">Division</th>
                  <th className="px-4 py-3">Year of Study</th>
                  <th className="px-4 py-3">Attendance Rate</th>
                  <th className="px-4 py-3">Sessions Attended</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {deptDefaulters.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-teal-800 font-mono">
                      🎉 Excellent standing! Zero student defaulters below 75% in {activeDept.name}.
                    </td>
                  </tr>
                ) : (
                  deptDefaulters.map(({ student, rate, total, present }) => (
                    <tr key={student.uid} className="hover:bg-warm-50/60">
                      <td className="px-4 py-3 font-bold text-navy-900">
                        {student.fullName}
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-600">
                        {student.studentId || student.rollNo || 'N/A'}
                      </td>
                      <td className="px-4 py-3 font-semibold text-navy-800">
                        {student.divisionName || 'Division A'}
                      </td>
                      <td className="px-4 py-3 text-navy-600">
                        {student.yearOfStudy || 'Third Year'}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-red-600">
                        {rate}%
                      </td>
                      <td className="px-4 py-3 font-mono text-navy-600">
                        {present} / {total} lectures
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="px-2 py-0.5 rounded font-mono font-bold text-[10px] bg-red-100 text-red-800 border border-red-200">
                          DEFAULTER (&lt;75%)
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT DIVISION */}
      {isDivisionModalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-modal max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <h3 className="text-sm font-bold text-navy-900">
                {editingDivisionId ? 'Edit Division' : 'Add New Division'}
              </h3>
              <button
                type="button"
                onClick={() => setIsDivisionModalOpen(false)}
                className="p-1 rounded hover:bg-warm-100 text-navy-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {divError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{divError}</span>
              </div>
            )}

            <form onSubmit={handleSaveDivision} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Year of Study <span className="text-red-500">*</span>
                </label>
                <select
                  value={divYear}
                  onChange={e => setDivYear(e.target.value as YearOfStudy)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  <option value="First Year">First Year (FE)</option>
                  <option value="Second Year">Second Year (SE)</option>
                  <option value="Third Year">Third Year (TE)</option>
                  <option value="Fourth Year">Fourth Year (BE)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Division Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Division A, Division B"
                  value={divName}
                  onChange={e => setDivName(e.target.value)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Room / Classroom Number
                </label>
                <input
                  type="text"
                  placeholder="e.g. Hall 301, Room 204"
                  value={divRoom}
                  onChange={e => setDivRoom(e.target.value)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Class Teacher (from Joined {activeDept.code} Faculty)
                </label>
                <select
                  value={divClassTeacherId}
                  onChange={e => setDivClassTeacherId(e.target.value)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  <option value="">-- Not Assigned Yet (Assign Later Once Faculty Joins) --</option>
                  {deptFaculty.map(f => (
                    <option key={f.uid} value={f.uid}>
                      {f.fullName} ({f.facultyId || 'Faculty'}{f.isHOD ? ' · HOD' : ''})
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-navy-500 mt-1">
                  {deptFaculty.filter(f => f.role === 'teacher').length === 0
                    ? `Only joined faculty appear here. Share Faculty Invite Code "${facultyJoinCode}" so teachers can join ${activeDept.name} and be assigned as Class Teacher.`
                    : 'Assigning a faculty member grants them Class Teacher authority to add, remove, and update student records in this division.'}
                </p>
              </div>

              <div className="pt-3 border-t border-warm-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsDivisionModalOpen(false)}
                  className="px-4 py-2 border border-warm-300 rounded-lg text-xs font-semibold text-navy-700 hover:bg-warm-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={divSubmitting}
                  className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {divSubmitting ? 'Saving...' : (editingDivisionId ? 'Save Changes' : 'Create Division')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: BULK ADD STUDENTS */}
      {isBulkStudentModalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-modal max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <h3 className="text-sm font-bold text-navy-900">
                Bulk Add Students to Division
              </h3>
              <button
                type="button"
                onClick={() => setIsBulkStudentModalOpen(false)}
                className="p-1 rounded hover:bg-warm-100 text-navy-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {bulkResult && (
              <div className={`p-3 rounded-lg text-xs flex items-center gap-2 ${
                bulkResult.startsWith('Success') ? 'bg-teal-50 border border-teal-300 text-teal-900' : 'bg-red-50 border border-red-300 text-red-900'
              }`}>
                {bulkResult.startsWith('Success') ? (
                  <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                )}
                <span>{bulkResult}</span>
              </div>
            )}

            <form onSubmit={handleBulkSubmit} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Target Division <span className="text-red-500">*</span>
                </label>
                <select
                  value={bulkTargetDivId}
                  onChange={e => setBulkTargetDivId(e.target.value)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  {deptDivisions.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.yearOfStudy} - {d.name} ({d.divisionCode})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Student List (Format: Name, Email, RollNumber)
                </label>
                <textarea
                  rows={6}
                  required
                  placeholder={`Rohan Verma, rohan.v@college.edu, 22CS051\nSneha Patel, sneha.p@college.edu, 22CS052\nAniket Rao, aniket.r@college.edu, 22CS053`}
                  value={bulkStudentsText}
                  onChange={e => setBulkStudentsText(e.target.value)}
                  className="w-full p-3 border border-warm-300 rounded-lg text-xs font-mono bg-white text-navy-900 focus:outline-none focus:border-primary"
                />
                <span className="text-[11px] text-navy-500 font-mono mt-1 block">
                  One student per line. Separated by commas.
                </span>
              </div>

              <div className="pt-3 border-t border-warm-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsBulkStudentModalOpen(false)}
                  className="px-4 py-2 border border-warm-300 rounded-lg text-xs font-semibold text-navy-700 hover:bg-warm-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={bulkSubmitting}
                  className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {bulkSubmitting ? 'Importing...' : 'Import Students'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: SUBJECT ALLOCATION */}
      {isAllocModalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-modal max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <h3 className="text-sm font-bold text-navy-900">
                {editingAllocId ? 'Edit Subject Assignment' : 'Assign Subject to Department Faculty'}
              </h3>
              <button
                type="button"
                onClick={() => setIsAllocModalOpen(false)}
                className="p-1 rounded hover:bg-warm-100 text-navy-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {allocError && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
                <span>{allocError}</span>
              </div>
            )}

            {allocSuccess && (
              <div className="p-3 rounded-lg bg-teal-50 border border-teal-300 text-teal-900 text-xs flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-teal-700 shrink-0" />
                <span>{allocSuccess}</span>
              </div>
            )}

            <form onSubmit={handleSaveAllocation} className="space-y-3.5">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Subject / Course <span className="text-red-500">*</span>
                </label>
                <select
                  value={allocCourseId}
                  onChange={e => setAllocCourseId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  {courses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.courseCode} — {c.courseName} ({c.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Faculty Member / Instructor ({activeDept.code}) <span className="text-red-500">*</span>
                </label>
                <select
                  value={allocTeacherId}
                  onChange={e => setAllocTeacherId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  {deptFaculty.map(f => (
                    <option key={f.uid} value={f.uid}>
                      Prof. {f.fullName} ({f.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Target Division <span className="text-red-500">*</span>
                </label>
                <select
                  value={allocDivisionId}
                  onChange={e => setAllocDivisionId(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                >
                  {deptDivisions.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.yearOfStudy} — {d.name} ({d.divisionCode})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Batch Scope
                  </label>
                  <select
                    value={allocBatch}
                    onChange={e => setAllocBatch(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 focus:outline-none focus:border-primary"
                  >
                    <option value="All">Full Class (All Students)</option>
                    <option value="Batch 1">Batch 1 (Lab)</option>
                    <option value="Batch 2">Batch 2 (Lab)</option>
                    <option value="Batch 3">Batch 3 (Lab)</option>
                    <option value="Batch 4">Batch 4 (Lab)</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    Weekly Hours
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={allocWeeklyHours}
                    onChange={e => setAllocWeeklyHours(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-warm-300 text-xs bg-white text-navy-900 font-mono focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-warm-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAllocModalOpen(false)}
                  className="px-4 py-2 border border-warm-300 rounded-lg text-xs font-semibold text-navy-700 hover:bg-warm-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={allocSubmitting}
                  className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                >
                  {allocSubmitting ? 'Saving...' : (editingAllocId ? 'Save Changes' : 'Confirm Assignment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: IMPORT FACULTY FROM EXCEL & EXPORT CREDENTIALS */}
      {isFacExcelOpen && (
        <div className="fixed inset-0 z-50 bg-navy-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-modal max-w-2xl w-full overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-warm-200 flex items-center justify-between bg-warm-50 shrink-0">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <div>
                  <h3 className="text-sm font-bold text-navy-900">Import Department Faculty from Excel</h3>
                  <p className="text-[11px] text-navy-600">
                    Creates {activeDept.name} faculty logins with auto-generated Username &amp; Password + Export to Excel.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isImportingFac && setIsFacExcelOpen(false)}
                className="p-1 rounded hover:bg-warm-100 text-navy-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmFacExcelImport} className="p-6 space-y-4 overflow-y-auto">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-warm-50 border border-warm-200">
                <div className="text-xs text-navy-700">
                  <div className="font-semibold">Excel Columns: Name &amp; Email</div>
                  <div className="text-[11px] text-navy-500">
                    Upload <code className="font-mono">.xlsx</code>, <code className="font-mono">.xls</code>, or <code className="font-mono">.csv</code> with <code className="font-mono">Name</code> and <code className="font-mono">Email</code> columns.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleFacExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-warm-300 bg-white hover:bg-warm-100 text-xs font-semibold text-navy-800 shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-primary" />
                  <span>Sample Excel</span>
                </button>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">Upload Faculty Sheet *</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFacExcelChange}
                  disabled={isImportingFac}
                  className="w-full text-xs text-navy-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 border border-warm-300 rounded-md p-1.5 bg-white"
                />
                {facExcelFileName && (
                  <p className="text-[11px] text-navy-500 mt-1">
                    Selected: <strong className="text-navy-800">{facExcelFileName}</strong> ({parsedFacRows.length} faculty detected)
                  </p>
                )}
              </div>

              {facExcelError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{facExcelError}</span>
                </div>
              )}

              {/* Preview Table before import */}
              {parsedFacRows.length > 0 && !facImportResult && (
                <div className="border border-warm-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-warm-100 border-b border-warm-200 flex items-center justify-between text-[11px] font-semibold text-navy-700">
                    <span>Preview ({parsedFacRows.length} Faculty)</span>
                    <span className="font-mono text-navy-500">Target Dept: {activeDept.code}</span>
                  </div>
                  <div className="max-h-48 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-warm-50 text-[10px] uppercase text-navy-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">Faculty Name</th>
                          <th className="px-3 py-2">Email</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-200">
                        {parsedFacRows.map((r, i) => (
                          <tr key={i} className="bg-white">
                            <td className="px-3 py-1.5 font-mono text-navy-400">{i + 1}</td>
                            <td className="px-3 py-1.5 font-semibold text-navy-900">{r.fullName || '—'}</td>
                            <td className="px-3 py-1.5 font-mono text-navy-600">{r.email || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {facImportProgress && isImportingFac && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-medium text-navy-700">
                    <span>Creating faculty accounts &amp; generating login credentials...</span>
                    <span className="font-mono">{facImportProgress.done} / {facImportProgress.total}</span>
                  </div>
                  <div className="w-full h-2 bg-warm-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{
                        width: `${Math.round((facImportProgress.done / Math.max(facImportProgress.total, 1)) * 100)}%`
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Generated Credentials Table + Export Button */}
              {facImportResult && (
                <div className="space-y-3">
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="font-semibold">{facImportResult.message}</span>
                    {facImportResult.credentials.length > 0 && (
                      <button
                        type="button"
                        onClick={handleExportCredentialsExcel}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Export Credentials (.xlsx)</span>
                      </button>
                    )}
                  </div>

                  {facImportResult.credentials.length > 0 && (
                    <div className="border border-warm-200 rounded-lg overflow-hidden">
                      <div className="max-h-52 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-warm-100 text-[10px] font-mono uppercase text-navy-700 sticky top-0">
                            <tr>
                              <th className="px-3 py-2">Name</th>
                              <th className="px-3 py-2">Username</th>
                              <th className="px-3 py-2">Email</th>
                              <th className="px-3 py-2">Password</th>
                              <th className="px-3 py-2">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-warm-200">
                            {facImportResult.credentials.map((c, idx) => (
                              <tr key={idx} className="bg-white">
                                <td className="px-3 py-1.5 font-semibold text-navy-900">{c.fullName}</td>
                                <td className="px-3 py-1.5 font-mono text-primary font-bold">{c.username}</td>
                                <td className="px-3 py-1.5 font-mono text-[11px] text-navy-600">{c.email}</td>
                                <td className="px-3 py-1.5 font-mono font-bold text-navy-900">{c.password}</td>
                                <td className="px-3 py-1.5">
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono text-[10px]">
                                    {c.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {facImportResult.errors.length > 0 && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 max-h-24 overflow-y-auto">
                      {facImportResult.errors.map((er, i) => (
                        <div key={i}>• {er.fullName} ({er.email}): {er.reason}</div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-warm-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={isImportingFac}
                  onClick={() => setIsFacExcelOpen(false)}
                  className="px-4 py-2 border border-warm-300 rounded-lg text-xs font-semibold text-navy-700 hover:bg-warm-100"
                >
                  {facImportResult ? 'Close' : 'Cancel'}
                </button>
                {!facImportResult && (
                  <button
                    type="submit"
                    disabled={isImportingFac || parsedFacRows.length === 0}
                    className="px-4 py-2 bg-primary hover:bg-primary-hover text-white rounded-lg text-xs font-bold disabled:opacity-50"
                  >
                    {isImportingFac
                      ? `Creating (${facImportProgress?.done || 0}/${facImportProgress?.total || 0})...`
                      : `Create ${parsedFacRows.length || ''} Faculty Account(s)`}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
