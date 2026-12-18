import React, { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import {
  Users,
  Search,
  Plus,
  Trash2,
  Smartphone,
  RotateCcw,
  Edit2,
  ShieldCheck,
  Copy,
  Check,
  AlertCircle,
  Lock,
  X,
  Upload,
  Download,
  FileSpreadsheet
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { formatDate } from '../../lib/utils';
import { UserProfile } from '../../types';
import { buildDivisionJoinCode, generateInstituteUserId } from '../../lib/joinCodes';

export const ManageStudents: React.FC = () => {
  const { currentUser, currentOrg } = useAuth();
  const {
    courses,
    enrollments,
    organizationUsers,
    divisions,
    subjectAllocations,
    manuallyEnrollStudent,
    removeStudentFromCourse,
    resetStudentDevice,
    addStudentToDivision,
    bulkImportStudentsWithAuthToDivision,
    updateClassStudentInfo,
    removeStudentFromDivision
  } = useData();
  const [searchParams] = useSearchParams();

  const isPrivilegedAdmin =
    currentUser?.role === 'admin' || currentUser?.role === 'dept_admin' || Boolean(currentUser?.isHOD);

  // Divisions where this faculty member is officially assigned as Class Teacher (or all org divisions for HOD/Admin)
  const managedClassDivisions = useMemo(() => {
    if (isPrivilegedAdmin) return divisions;
    return divisions.filter(
      d =>
        d.classTeacherId === currentUser?.uid ||
        (Boolean(currentUser?.email) && d.classTeacherEmail?.toLowerCase() === currentUser.email.toLowerCase()) ||
        (Boolean(currentUser?.fullName) && d.classTeacherName === currentUser?.fullName)
    );
  }, [divisions, currentUser, isPrivilegedAdmin]);

  const hasClassTeacherAccess = managedClassDivisions.length > 0;

  const [activeTab, setActiveTab] = useState<'class' | 'courses'>(() => {
    if (searchParams.get('tab') === 'class') return 'class';
    return managedClassDivisions.length > 0 ? 'class' : 'courses';
  });

  useEffect(() => {
    if (searchParams.get('tab') === 'class') {
      setActiveTab('class');
    }
  }, [searchParams]);

  // Selected Division for Class Teacher Roster
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>(managedClassDivisions[0]?.id || '');
  useEffect(() => {
    if (managedClassDivisions.length === 0) {
      setSelectedDivisionId('');
      return;
    }
    if (!managedClassDivisions.some(d => d.id === selectedDivisionId)) {
      setSelectedDivisionId(managedClassDivisions[0].id);
    }
  }, [managedClassDivisions, selectedDivisionId]);

  const activeDivision = useMemo(
    () => managedClassDivisions.find(d => d.id === selectedDivisionId) || managedClassDivisions[0],
    [managedClassDivisions, selectedDivisionId]
  );

  // Courses taught or allocated to current faculty
  const allocatedCourseIds = new Set(
    subjectAllocations
      .filter(a => a.teacherId === currentUser?.uid || (currentUser?.email && a.teacherEmail === currentUser.email))
      .map(a => a.courseId)
  );
  const myCourses = courses.filter(
    c =>
      c.teacherId === currentUser?.uid ||
      (currentUser?.fullName && c.teacherName === currentUser.fullName) ||
      allocatedCourseIds.has(c.id)
  );

  const [selectedCourseId, setSelectedCourseId] = useState<string>(myCourses[0]?.id || '');
  useEffect(() => {
    if (myCourses.length > 0 && !myCourses.some(c => c.id === selectedCourseId)) {
      setSelectedCourseId(myCourses[0].id);
    }
  }, [myCourses, selectedCourseId]);

  const [search, setSearch] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Course-level Manual Add Modal
  const [isAddCourseModalOpen, setIsAddCourseModalOpen] = useState(false);
  const [studentName, setStudentName] = useState('');
  const [studentRollNo, setStudentRollNo] = useState('');
  const [studentEmail, setStudentEmail] = useState('');

  // Class-Teacher Add / Edit Student Modal
  const [isClassStudentModalOpen, setIsClassStudentModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<UserProfile | null>(null);
  const [clsFullName, setClsFullName] = useState('');
  const [clsEmail, setClsEmail] = useState('');
  const [clsRollNo, setClsRollNo] = useState('');

  // Excel Bulk Import Modal State
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelTargetDivisionId, setExcelTargetDivisionId] = useState<string>('');
  const [excelFileName, setExcelFileName] = useState<string>('');
  const [parsedExcelRows, setParsedExcelRows] = useState<
    Array<{ prn: string; fullName: string; email?: string; rollNo?: string }>
  >([]);
  const [excelParseError, setExcelParseError] = useState<string | null>(null);
  const [isImportingExcel, setIsImportingExcel] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);
  const [importSummary, setImportSummary] = useState<{
    importedCount: number;
    updatedCount: number;
    errors: Array<{ prn: string; fullName: string; reason: string }>;
    message: string;
  } | null>(null);
  const [clsSemester, setClsSemester] = useState('6th Semester');
  const [clsTargetDivisionId, setClsTargetDivisionId] = useState('');
  const [clsSubmitting, setClsSubmitting] = useState(false);

  const divisionStudents = useMemo(() => {
    if (!activeDivision) return [];
    return organizationUsers.filter(
      u =>
        u.role === 'student' &&
        (u.divisionId === activeDivision.id ||
          (u.department === activeDivision.departmentName &&
            u.divisionName === activeDivision.name &&
            u.yearOfStudy === activeDivision.yearOfStudy))
    );
  }, [organizationUsers, activeDivision]);

  const filteredClassStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return divisionStudents;
    return divisionStudents.filter(
      s =>
        s.fullName.toLowerCase().includes(q) ||
        (s.studentId || s.rollNo || '').toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q)
    );
  }, [divisionStudents, search]);

  const currentCourseEnrollments = enrollments.filter(
    e => e.courseId === selectedCourseId && e.status === 'active'
  );

  const filteredEnrollments = currentCourseEnrollments.filter(
    e =>
      e.studentName.toLowerCase().includes(search.toLowerCase()) ||
      e.studentRollNo.toLowerCase().includes(search.toLowerCase()) ||
      e.studentEmail.toLowerCase().includes(search.toLowerCase())
  );

  const previewAutoStudentId = useMemo(() => {
    if (!activeDivision) return '';
    const orgCode = (
      activeDivision.organizationCode ||
      currentOrg?.code ||
      currentUser?.organizationCode ||
      'APEX101'
    ).toUpperCase();
    return generateInstituteUserId({
      organizationCode: orgCode,
      departmentCode: activeDivision.departmentCode,
      departmentName: activeDivision.departmentName,
      role: 'student',
      yearOfStudy: activeDivision.yearOfStudy,
      existingUsers: organizationUsers.filter(u => (u.organizationCode || '').toUpperCase() === orgCode)
    });
  }, [activeDivision, currentOrg?.code, currentUser?.organizationCode, organizationUsers]);

  const activeDivisionJoinCode = activeDivision
    ? activeDivision.divisionCode ||
      buildDivisionJoinCode({
        organizationCode: activeDivision.organizationCode || currentOrg?.code || currentUser?.organizationCode,
        departmentCode: activeDivision.departmentCode,
        yearOfStudy: activeDivision.yearOfStudy,
        divisionName: activeDivision.name
      })
    : '';

  const handleOpenAddClassStudent = () => {
    setEditingStudent(null);
    setClsFullName('');
    setClsEmail('');
    setClsRollNo('');
    setClsSemester('6th Semester');
    setClsTargetDivisionId(activeDivision?.id || '');
    setActionMessage(null);
    setIsClassStudentModalOpen(true);
  };

  const handleOpenEditClassStudent = (stu: UserProfile) => {
    setEditingStudent(stu);
    setClsFullName(stu.fullName);
    setClsEmail(stu.email);
    setClsRollNo(stu.studentId || stu.rollNo || '');
    setClsSemester(stu.semester || '6th Semester');
    setClsTargetDivisionId(stu.divisionId || activeDivision?.id || '');
    setActionMessage(null);
    setIsClassStudentModalOpen(true);
  };

  const handleSaveClassStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDivision) return;
    setClsSubmitting(true);
    setActionMessage(null);

    try {
      if (editingStudent) {
        await updateClassStudentInfo(editingStudent.uid, activeDivision.id, {
          fullName: clsFullName,
          email: clsEmail,
          rollNo: clsRollNo || undefined,
          semester: clsSemester,
          divisionId: clsTargetDivisionId || activeDivision.id
        });
        setActionMessage({ type: 'success', text: `Updated student record for ${clsFullName.trim()}.` });
      } else {
        const created = await addStudentToDivision(activeDivision.id, {
          fullName: clsFullName,
          email: clsEmail,
          rollNo: clsRollNo || undefined,
          semester: clsSemester
        });
        setActionMessage({
          type: 'success',
          text: `Added ${created.fullName} to ${activeDivision.name} with Institute ID ${created.studentId}.`
        });
      }
      setIsClassStudentModalOpen(false);
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Failed to save student record.' });
    } finally {
      setClsSubmitting(false);
    }
  };

  const handleRemoveClassStudent = async (stu: UserProfile) => {
    if (!activeDivision) return;
    if (
      !window.confirm(
        `Remove ${stu.fullName} (${stu.studentId || stu.rollNo || 'No ID'}) from ${activeDivision.departmentName} - ${activeDivision.name}?`
      )
    ) {
      return;
    }
    try {
      await removeStudentFromDivision(stu.uid, activeDivision.id);
      setActionMessage({ type: 'success', text: `Removed ${stu.fullName} from ${activeDivision.name}.` });
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err?.message || 'Failed to remove student.' });
    }
  };

  const handleManualCourseAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;

    const targetCourse = myCourses.find(c => c.id === selectedCourseId);
    const orgCode = (targetCourse?.organizationCode || currentOrg?.code || currentUser?.organizationCode || 'APEX101').toUpperCase();
    const resolvedRoll =
      studentRollNo.trim().toUpperCase() ||
      generateInstituteUserId({
        organizationCode: orgCode,
        departmentCode: targetCourse?.departmentCode,
        departmentName: targetCourse?.department,
        role: 'student',
        existingUsers: organizationUsers.filter(u => (u.organizationCode || '').toUpperCase() === orgCode)
      });

    manuallyEnrollStudent(
      selectedCourseId,
      `student_custom_${Date.now()}`,
      studentName.trim(),
      resolvedRoll,
      studentEmail.trim()
    );

    setIsAddCourseModalOpen(false);
    setStudentName('');
    setStudentRollNo('');
    setStudentEmail('');
  };

  const handleOpenExcelModal = () => {
    setExcelTargetDivisionId(activeDivision?.id || managedClassDivisions[0]?.id || '');
    setExcelFileName('');
    setParsedExcelRows([]);
    setExcelParseError(null);
    setImportProgress(null);
    setImportSummary(null);
    setIsExcelModalOpen(true);
  };

  const handleDownloadSampleExcel = () => {
    const sampleRows = [
      { PRN: '72214589G', Name: 'Aarav Sharma' },
      { PRN: '72214590K', Name: 'Priya Nair' },
      { PRN: '72214591M', Name: 'Rohan Kulkarni' }
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'student_prn_import_template.xlsx');
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setExcelParseError(null);
    setImportSummary(null);
    setParsedExcelRows([]);
    if (!file) return;

    setExcelFileName(file.name);
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        setExcelParseError('The uploaded Excel file has no sheets.');
        return;
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: '' });

      if (rawRows.length === 0) {
        setExcelParseError('The uploaded Excel sheet is empty.');
        return;
      }

      const pickField = (row: Record<string, any>, candidates: string[]): string => {
        const entries = Object.entries(row);
        for (const [k, v] of entries) {
          const norm = k.trim().toLowerCase().replace(/[^a-z0-9]/g, '');
          if (candidates.includes(norm)) {
            return String(v ?? '').trim();
          }
        }
        return '';
      };

      const extracted: Array<{ prn: string; fullName: string; email?: string; rollNo?: string }> = [];
      const seenPrns = new Set<string>();

      for (const r of rawRows) {
        const prn = pickField(r, [
          'prn',
          'prnno',
          'prnnumber',
          'prnid',
          'studentid',
          'regno',
          'registrationno',
          'registrationnumber'
        ]);
        const fullName = pickField(r, [
          'name',
          'fullname',
          'studentname',
          'nameofstudent',
          'studentfullname'
        ]);
        const email = pickField(r, ['email', 'emailid', 'mail', 'collegeemail']);
        const rollNo = pickField(r, ['rollno', 'roll', 'rollnumber']);

        if (!prn && !fullName) continue;
        const cleanPrn = prn.toUpperCase();
        if (cleanPrn && seenPrns.has(cleanPrn)) continue;
        if (cleanPrn) seenPrns.add(cleanPrn);

        extracted.push({
          prn: cleanPrn,
          fullName,
          email: email || undefined,
          rollNo: rollNo || undefined
        });
      }

      if (extracted.length === 0) {
        setExcelParseError(
          'Could not find "PRN" and "Name" columns. Please ensure your Excel header row has PRN and Name columns.'
        );
        return;
      }

      setParsedExcelRows(extracted);
    } catch (err: any) {
      setExcelParseError(err?.message || 'Failed to parse Excel file. Please upload a valid .xlsx, .xls, or .csv file.');
    }
  };

  const handleConfirmExcelImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!excelTargetDivisionId || parsedExcelRows.length === 0) return;

    setIsImportingExcel(true);
    setExcelParseError(null);
    setImportSummary(null);
    setImportProgress({ done: 0, total: parsedExcelRows.length });

    try {
      const res = await bulkImportStudentsWithAuthToDivision(
        excelTargetDivisionId,
        parsedExcelRows,
        (done, total) => setImportProgress({ done, total })
      );
      setImportSummary(res);
      setSelectedDivisionId(excelTargetDivisionId);
      setActionMessage({
        type: res.errors.length > 0 && res.importedCount === 0 ? 'error' : 'success',
        text: res.message
      });
    } catch (err: any) {
      setExcelParseError(err?.message || 'Failed to import students.');
    } finally {
      setIsImportingExcel(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Editorial Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-warm-300 pb-4">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-primary font-semibold">
            {activeTab === 'class' ? 'CLASS TEACHER AUTHORITY' : 'ROSTER DIRECTORY'}
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-navy-900 mt-0.5">
            Manage Students &amp; Class Roster
          </h1>
          <p className="text-xs text-navy-600 mt-1">
            Assigned Class Teachers manage full class student rosters (add, update, remove, and device resets). Subject faculty manage course enrollments.
          </p>
        </div>

        {activeTab === 'class' && hasClassTeacherAccess && activeDivision ? (
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handleOpenExcelModal}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg border border-primary text-primary hover:bg-primary/5 text-xs font-semibold transition-all"
            >
              <Upload className="h-4 w-4" />
              <span>Import Excel</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAddClassStudent}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover text-surface text-xs font-semibold shadow-subtle transition-all active:scale-95"
            >
              <Plus className="h-4 w-4" />
              <span>Add Student to Class</span>
            </button>
          </div>
        ) : activeTab === 'courses' && myCourses.length > 0 ? (
          <button
            type="button"
            onClick={() => setIsAddCourseModalOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover text-surface text-xs font-semibold shadow-subtle transition-all active:scale-95"
          >
            <Plus className="h-4 w-4" />
            <span>Add Student Manually</span>
          </button>
        ) : null}
      </div>

      {/* Mode Tabs: Class Teacher Roster vs Subject Course Rosters */}
      <div className="flex items-center gap-2 border-b border-warm-200 pb-2">
        <button
          type="button"
          onClick={() => setActiveTab('class')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            activeTab === 'class'
              ? 'bg-navy-900 text-white shadow-subtle'
              : 'bg-warm-100 text-navy-700 hover:bg-warm-200'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Class Teacher Roster</span>
          {hasClassTeacherAccess && (
            <span className="px-1.5 py-0.2 rounded bg-primary/20 text-[10px] font-mono">
              {divisionStudents.length}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('courses')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
            activeTab === 'courses'
              ? 'bg-navy-900 text-white shadow-subtle'
              : 'bg-warm-100 text-navy-700 hover:bg-warm-200'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          <span>Subject Course Rosters</span>
        </button>
      </div>

      {actionMessage && (
        <div
          className={`p-3 rounded-lg text-xs flex items-center justify-between gap-2 ${
            actionMessage.type === 'success'
              ? 'bg-teal-50 border border-teal-200 text-teal-900'
              : 'bg-red-50 border border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{actionMessage.text}</span>
          </div>
          <button type="button" onClick={() => setActionMessage(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* TAB 1: CLASS TEACHER ROSTER (EXTRA AUTHORITY) */}
      {activeTab === 'class' && (
        <>
          {!hasClassTeacherAccess ? (
            <div className="p-8 rounded-xl bg-surface border border-dashed border-warm-300 text-center space-y-2.5">
              <div className="h-10 w-10 rounded-full bg-warm-100 text-navy-500 mx-auto flex items-center justify-center">
                <Lock className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Class Teacher Authority Not Assigned</h3>
              <p className="text-xs text-navy-600 max-w-md mx-auto">
                Only a faculty member assigned as <strong>Class Teacher</strong> by the Department HOD can add, edit, or remove students in a class division. Use the <strong>Subject Course Rosters</strong> tab for your lecture enrollments.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Division Picker, Student Class Code & Search */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 p-4 rounded-xl bg-teal-50/60 border border-teal-200">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-navy-800 font-mono uppercase">Division:</label>
                    <select
                      value={selectedDivisionId}
                      onChange={e => setSelectedDivisionId(e.target.value)}
                      className="px-3 py-1.5 rounded-md border border-warm-300 text-xs bg-surface text-navy-900 font-semibold"
                    >
                      {managedClassDivisions.map(d => (
                        <option key={d.id} value={d.id}>
                          {d.departmentCode} &bull; {d.yearOfStudy} &bull; {d.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {activeDivisionJoinCode && (
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-1 rounded bg-white border border-teal-300 font-mono text-xs font-bold text-primary">
                        Class Code: {activeDivisionJoinCode}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(activeDivisionJoinCode);
                          setCopiedCode(true);
                          setTimeout(() => setCopiedCode(false), 2000);
                        }}
                        className="p-1.5 rounded bg-white border border-warm-300 hover:bg-warm-100 text-navy-700"
                        title="Copy Student Class Code"
                      >
                        {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  )}
                </div>

                <div className="relative w-full lg:w-64">
                  <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-navy-400" />
                  <input
                    type="text"
                    placeholder="Search student or Institute ID..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-1.5 rounded-md bg-surface border border-warm-300 text-xs text-navy-900 placeholder-navy-400 focus:outline-none focus:border-primary shadow-subtle"
                  />
                </div>
              </div>

              {/* Division Roster Table */}
              <div className="bg-surface rounded-lg border border-warm-300 overflow-x-auto touch-scroll shadow-subtle">
                <table className="w-full text-left text-xs min-w-[760px]">
                  <thead className="bg-warm-100 border-b border-warm-300 text-navy-600 font-mono uppercase text-[10px]">
                    <tr>
                      <th className="p-3">#</th>
                      <th className="p-3">Student Name</th>
                      <th className="p-3">Institute ID / Roll No</th>
                      <th className="p-3">Email Address</th>
                      <th className="p-3">Semester / Year</th>
                      <th className="p-3">Registered Device</th>
                      <th className="p-3 text-right">Class Teacher Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-warm-200">
                    {filteredClassStudents.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="p-8 text-center text-navy-500 italic">
                          No students in {activeDivision?.name} yet. Click &ldquo;Add Student to Class&rdquo; or share Class Code{' '}
                          <strong className="font-mono text-primary">{activeDivisionJoinCode}</strong>.
                        </td>
                      </tr>
                    ) : (
                      filteredClassStudents.map((stu, idx) => (
                        <tr key={stu.uid} className="hover:bg-warm-50 transition-colors">
                          <td className="p-3 font-mono text-navy-400 text-[11px]">{idx + 1}</td>
                          <td className="p-3 font-semibold text-navy-900">{stu.fullName}</td>
                          <td className="p-3 font-mono text-primary font-bold">
                            {stu.studentId || stu.rollNo || 'Pending ID'}
                          </td>
                          <td className="p-3 font-mono text-navy-500">{stu.email}</td>
                          <td className="p-3 text-navy-700">
                            {stu.yearOfStudy || activeDivision?.yearOfStudy}
                            {stu.semester ? ` · ${stu.semester}` : ''}
                          </td>
                          <td className="p-3">
                            {stu.boundDeviceId ? (
                              <div className="flex items-center gap-1.5">
                                <Smartphone className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                                <span className="font-mono text-[11px] text-navy-800 truncate max-w-[140px]">
                                  {stu.boundDeviceName || 'Bound Device'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[11px] font-mono text-navy-400 italic">Unbound</span>
                            )}
                          </td>
                          <td className="p-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleOpenEditClassStudent(stu)}
                                className="p-1.5 rounded text-navy-600 hover:text-primary hover:bg-warm-100 transition-colors"
                                title="Edit Student Info"
                              >
                                <Edit2 className="h-4 w-4" />
                              </button>
                              {stu.boundDeviceId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (window.confirm(`Reset device binding for ${stu.fullName}?`)) {
                                      resetStudentDevice(stu.uid, currentUser?.uid || '', currentUser?.fullName || 'Class Teacher');
                                    }
                                  }}
                                  className="p-1.5 rounded text-navy-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                                  title="Reset Bound Device"
                                >
                                  <RotateCcw className="h-4 w-4" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleRemoveClassStudent(stu)}
                                className="p-1.5 rounded text-navy-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                                title="Remove Student from Class"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {/* TAB 2: SUBJECT COURSE ROSTERS */}
      {activeTab === 'courses' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label className="text-xs font-semibold text-navy-700 font-mono uppercase">Course:</label>
              <select
                value={selectedCourseId}
                onChange={e => setSelectedCourseId(e.target.value)}
                className="px-3 py-1.5 rounded-md border border-warm-300 text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary font-medium"
              >
                {myCourses.length === 0 ? (
                  <option value="">No courses allocated yet</option>
                ) : (
                  myCourses.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.courseCode} — {c.courseName}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-navy-400" />
              <input
                type="text"
                placeholder="Search student or roll no..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 rounded-md bg-surface border border-warm-300 text-xs text-navy-900 placeholder-navy-400 focus:outline-none focus:border-primary shadow-subtle"
              />
            </div>
          </div>

          <div className="bg-surface rounded-lg border border-warm-300 overflow-x-auto touch-scroll shadow-subtle">
            <table className="w-full text-left text-xs min-w-[720px]">
              <thead className="bg-warm-100 border-b border-warm-300 text-navy-600 font-mono uppercase text-[10px]">
                <tr>
                  <th className="p-3">#</th>
                  <th className="p-3">Student Name</th>
                  <th className="p-3">Roll Number</th>
                  <th className="p-3">Email Address</th>
                  <th className="p-3">Registered Device</th>
                  <th className="p-3">Enrolled Date</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200">
                {filteredEnrollments.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-6 text-center text-navy-500 italic">
                      No students currently enrolled in this course roster.
                    </td>
                  </tr>
                ) : (
                  filteredEnrollments.map((student, idx) => {
                    const studentProfile = organizationUsers.find(u => u.uid === student.studentUid);
                    return (
                      <tr key={student.id} className="hover:bg-warm-50 transition-colors">
                        <td className="p-3 font-mono text-navy-400 text-[11px]">{idx + 1}</td>
                        <td className="p-3 font-semibold text-navy-900">{student.studentName}</td>
                        <td className="p-3 font-mono text-navy-700 font-medium">{student.studentRollNo}</td>
                        <td className="p-3 font-mono text-navy-500">{student.studentEmail}</td>
                        <td className="p-3">
                          {studentProfile?.boundDeviceId ? (
                            <div className="flex items-center gap-1.5">
                              <Smartphone className="h-3.5 w-3.5 text-teal-700 shrink-0" />
                              <div className="truncate max-w-[150px]">
                                <span className="font-mono text-[11px] text-navy-800 font-medium block truncate" title={studentProfile.boundDeviceName || 'Registered Phone'}>
                                  {studentProfile.boundDeviceName || 'Registered Phone'}
                                </span>
                                <span className="block text-[10px] text-teal-700 font-mono">1-Device Locked</span>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] font-mono text-navy-400 italic">
                              Unbound (Auto-locks on 1st login)
                            </span>
                          )}
                        </td>
                        <td className="p-3 font-mono text-navy-500">{formatDate(student.enrolledAt)}</td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            {studentProfile?.boundDeviceId && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm(`Reset device authorization for ${student.studentName}? This unlinks their current device so they can bind a new phone.`)) {
                                    resetStudentDevice(student.studentUid, currentUser?.uid || '', currentUser?.fullName || 'Faculty');
                                  }
                                }}
                                className="p-1.5 rounded text-navy-500 hover:text-amber-700 hover:bg-amber-50 transition-colors"
                                title="Reset Bound Device"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Remove ${student.studentName} from this course? Historical attendance records will remain preserved.`)) {
                                  removeStudentFromCourse(selectedCourseId, student.studentUid);
                                }
                              }}
                              className="p-1.5 rounded text-navy-400 hover:text-red-700 hover:bg-red-50 transition-colors"
                              title="Remove from course roster"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CLASS TEACHER ADD / EDIT STUDENT MODAL */}
      {isClassStudentModalOpen && activeDivision && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-elevated w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-warm-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  {editingStudent ? 'Update Student Information' : 'Add Student to Class'}
                </h3>
                <p className="text-xs text-navy-500">
                  {activeDivision.departmentName} &bull; {activeDivision.yearOfStudy} ({activeDivision.name})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsClassStudentModalOpen(false)}
                className="p-1 rounded hover:bg-warm-100 text-navy-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveClassStudent} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">Student Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Diya Sharma"
                  value={clsFullName}
                  onChange={e => setClsFullName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">Official Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. diya.s@college.edu"
                  value={clsEmail}
                  onChange={e => setClsEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">
                    {editingStudent ? 'Institute ID / Roll No' : `Institute ID (Auto: ${previewAutoStudentId})`}
                  </label>
                  <input
                    type="text"
                    placeholder={previewAutoStudentId}
                    value={clsRollNo}
                    onChange={e => setClsRollNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs font-mono uppercase focus:outline-none focus:border-primary"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">Semester</label>
                  <input
                    type="text"
                    placeholder="6th Semester"
                    value={clsSemester}
                    onChange={e => setClsSemester(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              {editingStudent && managedClassDivisions.length > 1 && (
                <div>
                  <label className="text-xs font-semibold text-navy-700 block mb-1">Assigned Division</label>
                  <select
                    value={clsTargetDivisionId}
                    onChange={e => setClsTargetDivisionId(e.target.value)}
                    className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs bg-white text-navy-900"
                  >
                    {managedClassDivisions.map(d => (
                      <option key={d.id} value={d.id}>
                        {d.departmentCode} &bull; {d.yearOfStudy} &bull; {d.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-warm-200">
                <button
                  type="button"
                  onClick={() => setIsClassStudentModalOpen(false)}
                  className="px-4 py-2 rounded-md text-xs font-medium text-navy-700 hover:bg-warm-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={clsSubmitting}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-primary hover:bg-primary-hover text-white shadow-subtle disabled:opacity-50"
                >
                  {clsSubmitting ? 'Saving...' : editingStudent ? 'Save Changes' : 'Add Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* COURSE MANUAL ADD STUDENT MODAL */}
      {isAddCourseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-navy-900/50 backdrop-blur-sm">
          <div className="bg-surface rounded-xl border border-warm-300 shadow-elevated w-full max-w-md p-6 space-y-4">
            <div className="border-b border-warm-200 pb-3">
              <h3 className="text-base font-bold text-navy-900">Manually Enroll Student</h3>
              <p className="text-xs text-navy-500">Directly add a student to the selected course roster.</p>
            </div>

            <form onSubmit={handleManualCourseAdd} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">Student Full Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Diya Sharma"
                  value={studentName}
                  onChange={e => setStudentName(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Roll Number / Institute ID (Auto-generated if left blank)
                </label>
                <input
                  type="text"
                  placeholder="Auto-assigned if blank"
                  value={studentRollNo}
                  onChange={e => setStudentRollNo(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs font-mono uppercase focus:outline-none focus:border-primary"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">College Email Address</label>
                <input
                  type="email"
                  required
                  placeholder="e.g. diya.s@college.edu"
                  value={studentEmail}
                  onChange={e => setStudentEmail(e.target.value)}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-warm-200">
                <button
                  type="button"
                  onClick={() => setIsAddCourseModalOpen(false)}
                  className="px-4 py-2 rounded-md text-xs font-medium text-navy-700 hover:bg-warm-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-primary hover:bg-primary-hover text-white shadow-subtle"
                >
                  Add Student
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Students from Excel Modal */}
      {isExcelModalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-warm-300 rounded-xl shadow-modal w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-4 border-b border-warm-200 flex items-center justify-between bg-warm-50 shrink-0">
              <div className="flex items-center gap-2.5">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <div>
                  <h3 className="text-sm font-bold text-navy-900">Import Students from Excel</h3>
                  <p className="text-[11px] text-navy-600">
                    Creates student profiles &amp; logins automatically using PRN as both Student ID and initial Password.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isImportingExcel && setIsExcelModalOpen(false)}
                className="text-navy-400 hover:text-navy-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmExcelImport} className="p-6 space-y-4 overflow-y-auto">
              {/* Division Selector */}
              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">
                  Target Division to Import Into *
                </label>
                <select
                  required
                  value={excelTargetDivisionId}
                  onChange={e => setExcelTargetDivisionId(e.target.value)}
                  disabled={isImportingExcel}
                  className="w-full px-3 py-2 rounded-md border border-warm-300 text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary"
                >
                  {managedClassDivisions.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.departmentName} — {d.yearOfStudy} — {d.name} ({d.studentCount || 0} students)
                    </option>
                  ))}
                </select>
              </div>

              {/* Template + Upload */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-lg bg-warm-50 border border-warm-200">
                <div className="text-xs text-navy-700">
                  <div className="font-semibold">Excel Format: PRN &amp; Name</div>
                  <div className="text-[11px] text-navy-500">
                    Supports <code className="font-mono">.xlsx</code>, <code className="font-mono">.xls</code>, or <code className="font-mono">.csv</code> with columns <code className="font-mono">PRN</code> and <code className="font-mono">Name</code>.
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadSampleExcel}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-warm-300 bg-white hover:bg-warm-100 text-xs font-semibold text-navy-800 shrink-0"
                >
                  <Download className="h-3.5 w-3.5 text-primary" />
                  <span>Sample Excel</span>
                </button>
              </div>

              <div>
                <label className="text-xs font-semibold text-navy-700 block mb-1">Upload Excel File *</label>
                <input
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleExcelFileChange}
                  disabled={isImportingExcel}
                  className="w-full text-xs text-navy-700 file:mr-3 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20 border border-warm-300 rounded-md p-1.5 bg-white"
                />
                {excelFileName && (
                  <p className="text-[11px] text-navy-500 mt-1">
                    Selected: <span className="font-medium text-navy-800">{excelFileName}</span> ({parsedExcelRows.length} student row(s) detected)
                  </p>
                )}
              </div>

              {excelParseError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{excelParseError}</span>
                </div>
              )}

              {/* Preview Table */}
              {parsedExcelRows.length > 0 && (
                <div className="border border-warm-200 rounded-lg overflow-hidden">
                  <div className="px-3 py-2 bg-warm-100 border-b border-warm-200 flex items-center justify-between text-[11px] font-semibold text-navy-700">
                    <span>Preview ({parsedExcelRows.length} students)</span>
                    <span className="font-mono text-navy-500">Login ID = PRN | Password = PRN</span>
                  </div>
                  <div className="max-h-52 overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-warm-50 text-[10px] uppercase text-navy-500 sticky top-0">
                        <tr>
                          <th className="px-3 py-2">#</th>
                          <th className="px-3 py-2">PRN</th>
                          <th className="px-3 py-2">Student Name</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-warm-200">
                        {parsedExcelRows.map((row, idx) => {
                          const tooShort = row.prn.length < 6;
                          const missing = !row.prn || !row.fullName;
                          return (
                            <tr key={`${row.prn}-${idx}`} className="bg-white">
                              <td className="px-3 py-1.5 font-mono text-[11px] text-navy-400">{idx + 1}</td>
                              <td className="px-3 py-1.5 font-mono font-semibold text-navy-900">{row.prn || '—'}</td>
                              <td className="px-3 py-1.5 text-navy-800">{row.fullName || '—'}</td>
                              <td className="px-3 py-1.5">
                                {missing ? (
                                  <span className="text-[10px] font-semibold text-red-600">Missing PRN/Name</span>
                                ) : tooShort ? (
                                  <span className="text-[10px] font-semibold text-amber-700">PRN &lt; 6 chars</span>
                                ) : (
                                  <span className="text-[10px] font-semibold text-emerald-700">Ready</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Progress Bar */}
              {importProgress && isImportingExcel && (
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[11px] font-medium text-navy-700">
                    <span>Creating student profiles &amp; login accounts...</span>
                    <span className="font-mono">
                      {importProgress.done} / {importProgress.total}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-warm-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-primary transition-all duration-200"
                      style={{
                        width: `${Math.round((importProgress.done / Math.max(importProgress.total, 1)) * 100)}%`
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Import Summary */}
              {importSummary && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-2">
                  <div className="font-semibold">{importSummary.message}</div>
                  {importSummary.errors.length > 0 && (
                    <div className="text-[11px] text-red-700 space-y-1 max-h-24 overflow-y-auto">
                      {importSummary.errors.map((err, i) => (
                        <div key={i}>
                          • <span className="font-mono font-semibold">{err.prn}</span> ({err.fullName}): {err.reason}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-warm-200">
                <button
                  type="button"
                  disabled={isImportingExcel}
                  onClick={() => setIsExcelModalOpen(false)}
                  className="px-4 py-2 rounded-md text-xs font-medium text-navy-700 hover:bg-warm-100 disabled:opacity-50"
                >
                  {importSummary ? 'Close' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={isImportingExcel || parsedExcelRows.length === 0 || !excelTargetDivisionId}
                  className="px-4 py-2 rounded-md text-xs font-semibold bg-primary hover:bg-primary-hover text-white shadow-subtle disabled:opacity-50"
                >
                  {isImportingExcel
                    ? `Importing (${importProgress?.done || 0}/${importProgress?.total || 0})...`
                    : `Import ${parsedExcelRows.length || ''} Student${parsedExcelRows.length === 1 ? '' : 's'}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
