import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import {
  Shield,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Database,
  Building,
  KeyRound,
  Sparkles,
  QrCode,
  MapPin,
  Smartphone,
} from 'lucide-react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { UserProfile, UserRole } from '../types';
import { resolveInviteCode, generateInstituteUserId } from '../lib/joinCodes';

export const Login: React.FC = () => {
  const {
    loginAsDemoUser,
    loginWithEmail,
    registerUser,
    createOrganizationAndRegisterAdmin,
    isLiveFirebase,
  } = useAuth();
  const { divisions, departments, organizationUsers } = useData();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const initialJoinParam = (searchParams.get('join') || '').trim().toUpperCase();
  const initialRoleParam = searchParams.get('role') === 'teacher' ? 'staff' : 'student';

  const [mode, setMode] = useState<'login' | 'join_org' | 'create_org'>(() =>
    initialJoinParam ? 'join_org' : 'login'
  );
  const [joinTab, setJoinTab] = useState<'staff' | 'student'>(() => {
    if (initialJoinParam) {
      const resolved = resolveInviteCode(initialJoinParam, departments, divisions);
      if (resolved?.kind === 'hod' || resolved?.kind === 'faculty') return 'staff';
      if (resolved?.kind === 'student') return 'student';
      if (initialJoinParam.endsWith('-HOD') || initialJoinParam.endsWith('-FAC')) return 'staff';
    }
    return initialRoleParam;
  });

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Computer Engineering');
  const [studentId, setStudentId] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [facultyId, setFacultyId] = useState('');
  const [semester, setSemester] = useState('6th Semester');

  // Single Invite Code (HOD / Faculty code on Staff tab; Student Class Code on Student tab)
  const [classJoinCode, setClassJoinCode] = useState(initialJoinParam);

  // Organization Create Fields
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgCode, setNewOrgCode] = useState('');
  const [newOrgCity, setNewOrgCity] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const navigateByProfile = (profile?: UserProfile | null, fallbackRole?: UserRole) => {
    const resolvedRole = profile?.role || fallbackRole;
    if (resolvedRole === 'admin') {
      navigate('/admin');
    } else if (resolvedRole === 'dept_admin' || profile?.isHOD) {
      navigate('/dept-admin');
    } else if (resolvedRole === 'teacher') {
      navigate('/teacher');
    } else {
      navigate('/student');
    }
  };

  // Real-time strict resolution of invite codes (HOD vs Faculty vs Student Class Code)
  const resolvedInvite = useMemo(
    () => resolveInviteCode(classJoinCode, departments, divisions),
    [classJoinCode, departments, divisions]
  );

  // Auto-generated unique Institute ID
  const previewInstituteId = useMemo(() => {
    if (mode === 'create_org') {
      return generateInstituteUserId({
        organizationCode: newOrgCode || 'ORG',
        departmentName: department,
        role: 'admin',
        existingUsers: organizationUsers,
      });
    }
    if (!resolvedInvite) return '';
    if (resolvedInvite.kind === 'student') {
      const orgCode = (resolvedInvite.division.organizationCode || 'APEX101').toUpperCase();
      return generateInstituteUserId({
        organizationCode: orgCode,
        departmentCode: resolvedInvite.division.departmentCode,
        departmentName: resolvedInvite.division.departmentName,
        role: 'student',
        yearOfStudy: resolvedInvite.division.yearOfStudy,
        existingUsers: organizationUsers.filter(
          (u) => (u.organizationCode || '').toUpperCase() === orgCode
        ),
      });
    }
    const orgCode = (resolvedInvite.department.organizationCode || 'APEX101').toUpperCase();
    return generateInstituteUserId({
      organizationCode: orgCode,
      departmentCode: resolvedInvite.department.code,
      departmentName: resolvedInvite.department.name,
      role: resolvedInvite.kind === 'hod' ? 'dept_admin' : 'teacher',
      existingUsers: organizationUsers.filter(
        (u) => (u.organizationCode || '').toUpperCase() === orgCode
      ),
    });
  }, [mode, resolvedInvite, newOrgCode, department, organizationUsers]);

  useEffect(() => {
    if (!initialJoinParam || !resolvedInvite) return;
    if (resolvedInvite.kind === 'hod' || resolvedInvite.kind === 'faculty') {
      setJoinTab('staff');
    } else if (resolvedInvite.kind === 'student') {
      setJoinTab('student');
    }
  }, [initialJoinParam, resolvedInvite]);

  const availableDepartmentNames = useMemo(() => {
    const names = Array.from(new Set(departments.map((d) => d.name).filter(Boolean)));
    return names.length > 0
      ? names
      : [
          'Computer Engineering',
          'Information Technology',
          'Electronics & Telecommunication',
          'Mechanical Engineering',
          'Civil Engineering',
        ];
  }, [departments]);

  const fillSampleInstitute = () => {
    setNewOrgName('Trinity College of Engineering & Research');
    setNewOrgCode('TCOER25');
    setNewOrgCity('Pune');
    setFullName('Prof. Jareena Shaikh');
    setFacultyId('FAC-CS-01');
    setDepartment('Computer Engineering');
    setEmail('jareena.shaikh@tcoer.edu');
    setPassword('Password@123');
    setErrorMsg(null);
  };

  const fillSampleJoinStudent = () => {
    setJoinTab('student');
    setClassJoinCode('APEX101-COMP-TE-A');
    setFullName('Rohan Verma');
    setStudentId('22CS088');
    setRollNo('88');
    setSemester('6th Semester');
    setEmail('rohan.cs22@college.edu');
    setPassword('Password@123');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    if (mode === 'login') {
      const res = await loginWithEmail(email, password);
      if (res.success && res.user) {
        navigateByProfile(res.user);
      } else {
        setErrorMsg(res.error || 'Invalid credentials or user not found.');
      }
    } else if (mode === 'join_org') {
      if (!resolvedInvite) {
        setErrorMsg(
          joinTab === 'staff'
            ? 'Enter a valid HOD Access Code (e.g. ORG-DEPT-HOD) or Faculty Join Code (e.g. ORG-DEPT-FAC) from your institute.'
            : 'Enter a valid Student Class Code generated by your Faculty or HOD (e.g. APEX101-COMP-TE-A).'
        );
        setLoading(false);
        return;
      }

      if (joinTab === 'staff' && resolvedInvite.kind === 'student') {
        setErrorMsg('That is a Student Class Code. Please switch to the "Student (Class Code)" tab.');
        setLoading(false);
        return;
      }

      if (joinTab === 'student' && (resolvedInvite.kind === 'hod' || resolvedInvite.kind === 'faculty')) {
        setErrorMsg(
          'That is an HOD / Faculty invite code. Please switch to the "Faculty / HOD (Invite Code)" tab.'
        );
        setLoading(false);
        return;
      }

      const isStudentInvite = resolvedInvite.kind === 'student';
      const isHodInvite = resolvedInvite.kind === 'hod';
      const assignedRole: UserRole = isStudentInvite
        ? 'student'
        : isHodInvite
          ? 'dept_admin'
          : 'teacher';

      const targetOrgId = isStudentInvite
        ? resolvedInvite.division.organizationId
        : resolvedInvite.department.organizationId;
      const targetOrgCode = (
        (isStudentInvite
          ? resolvedInvite.division.organizationCode
          : resolvedInvite.department.organizationCode) || 'APEX101'
      ).toUpperCase();
      const targetDept = isStudentInvite
        ? resolvedInvite.division.departmentName
        : resolvedInvite.department.name;
      const targetDeptId = isStudentInvite
        ? resolvedInvite.division.departmentId
        : resolvedInvite.department.id;

      const profileData: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'> = {
        fullName: fullName.trim(),
        email: email.trim(),
        role: assignedRole,
        department: targetDept,
        ...(targetDeptId ? { departmentId: targetDeptId } : {}),
        ...(targetOrgId ? { organizationId: targetOrgId } : {}),
        organizationCode: targetOrgCode,
        isHOD: isHodInvite,
        ...(isStudentInvite
          ? {
              studentId: (rollNo || studentId || previewInstituteId).trim().toUpperCase(),
              rollNo: (rollNo || studentId || previewInstituteId).trim().toUpperCase(),
              semester,
              yearOfStudy: resolvedInvite.division.yearOfStudy,
              divisionName: resolvedInvite.division.name,
              divisionId: resolvedInvite.division.id,
              divisionCode: resolvedInvite.code,
            }
          : {
              facultyId: (facultyId || previewInstituteId).trim().toUpperCase(),
            }),
      };

      const res = await registerUser(email, password, profileData, targetOrgCode);
      if (res.success) {
        navigateByProfile(res.user, assignedRole);
      } else {
        setErrorMsg(res.error || 'Registration failed.');
      }
    } else if (mode === 'create_org') {
      const res = await createOrganizationAndRegisterAdmin(
        newOrgName,
        newOrgCode,
        newOrgCity,
        email,
        password,
        fullName,
        department,
        facultyId || previewInstituteId,
        [department]
      );
      if (res.success) {
        navigateByProfile(res.user, 'admin');
      } else {
        setErrorMsg(res.error || 'Failed to create organization.');
      }
    }

    setLoading(false);
  };

  const handleQuickDemo = (demoRole: UserRole) => {
    loginAsDemoUser(demoRole);
    navigate(
      demoRole === 'admin'
        ? '/admin'
        : demoRole === 'dept_admin'
          ? '/dept-admin'
          : demoRole === 'teacher'
            ? '/teacher'
            : '/student'
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 text-navy-900 font-sans flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-slate-300 bg-background/95">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-navy-700 hover:text-primary transition-colors duration-150"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Homepage</span>
          </Link>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono font-medium ${
              isLiveFirebase
                ? 'bg-emerald-50 text-emerald-800 border border-emerald-300'
                : 'bg-surface text-navy-700 border border-warm-400'
            }`}
          >
            <Database className="h-3 w-3 shrink-0" />
            <span className="hidden sm:inline">
              {isLiveFirebase ? 'CONNECTED TO CLOUD FIRESTORE' : 'OFFLINE DEMO MODE (APEX101)'}
            </span>
            <span className="sm:hidden">
              {isLiveFirebase ? 'FIRESTORE LIVE' : 'DEMO (APEX101)'}
            </span>
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Left Column: Brand Context & Quick Demo Access (Second on mobile so Sign In appears first) */}
          <div className="lg:col-span-5 order-2 lg:order-1 space-y-5">
            <div className="bg-background rounded-2xl border border-slate-300 p-5 sm:p-6 shadow-subtle space-y-4">
              <div className="flex items-center justify-between gap-3">
                <img
                  src="/sahayak-logo.svg"
                  alt="Sahayak"
                  className="h-8 w-auto object-contain"
                />
                <span className="text-[11px] font-mono text-navy-500">
                  SmartAttend Portal
                </span>
              </div>

              <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                Sign in with your college email, Faculty ID, or PRN—or join your department using an invite code from your Principal or HOD.
              </p>

              <div className="space-y-2.5 pt-2 border-t border-warm-200 text-xs text-navy-700">
                <div className="flex items-center gap-2.5">
                  <QrCode className="h-4 w-4 text-primary shrink-0" />
                  <span>5-second rotating QR classroom check-in</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MapPin className="h-4 w-4 text-primary shrink-0" />
                  <span>35m Haversine classroom geofence</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-4 w-4 text-primary shrink-0" />
                  <span>Single-device student binding &amp; role routing</span>
                </div>
              </div>
            </div>

            {/* Quick 1-Click Evaluation Accounts */}
            <div className="bg-background rounded-2xl border border-slate-300 p-5 shadow-subtle space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] uppercase font-mono tracking-wider text-navy-600 font-bold">
                  1-Click Demo Accounts
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200 text-navy-700 border border-slate-300">
                  APEX101
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleQuickDemo('admin')}
                  className="p-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-left transition-colors duration-150"
                >
                  <p className="text-xs font-semibold text-navy-900 truncate">Dr. R. Kulkarni</p>
                  <p className="text-[11px] text-amber-800 font-mono font-bold mt-0.5">
                    Principal &rarr;
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDemo('dept_admin')}
                  className="p-2.5 rounded-xl border border-warm-400 bg-warm-100 hover:bg-warm-200 text-left transition-colors duration-150"
                >
                  <p className="text-xs font-semibold text-navy-900 truncate">Dr. A. Sharma</p>
                  <p className="text-[11px] text-navy-700 font-mono font-bold mt-0.5">
                    HOD (Comp) &rarr;
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDemo('teacher')}
                  className="p-2.5 rounded-xl border border-warm-400 bg-warm-100 hover:bg-warm-200 text-left transition-colors duration-150"
                >
                  <p className="text-xs font-semibold text-navy-900 truncate">Prof. P. Iyer</p>
                  <p className="text-[11px] text-primary-dark font-mono font-bold mt-0.5">
                    Faculty &rarr;
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickDemo('student')}
                  className="p-2.5 rounded-xl border border-teal-200 bg-primary-light hover:bg-teal-100/70 text-left transition-colors duration-150"
                >
                  <p className="text-xs font-semibold text-navy-900 truncate">Aarav Patel</p>
                  <p className="text-[11px] text-primary-dark font-mono font-bold mt-0.5">
                    Student &rarr;
                  </p>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Auth Card (First on mobile) */}
          <div className="lg:col-span-7 order-1 lg:order-2">
            <div className="bg-background p-5 sm:p-8 shadow-card rounded-2xl border border-slate-300 space-y-5">
              {/* Mobile Brand Header */}
              <div className="flex lg:hidden items-center gap-3 pb-3 border-b border-slate-200">
                <img
                  src="/sahayak-mark.svg"
                  alt="Sahayak"
                  className="h-9 w-9 rounded-lg object-contain bg-surface p-1 border border-slate-300"
                />
                <div>
                  <h1 className="text-base font-extrabold text-navy-900 leading-none">Sahayak</h1>
                  <p className="text-[11px] font-mono text-navy-500 mt-0.5">Campus Access Portal</p>
                </div>
              </div>

              {errorMsg && (
                <div className="p-3 bg-rose-50 border border-rose-300 rounded-xl text-xs text-rose-800 flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Mode Switcher */}
              <div className="grid grid-cols-3 gap-1 bg-slate-200/80 p-1 rounded-xl border border-slate-300 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg transition-colors duration-150 ${
                    mode === 'login'
                      ? 'bg-surface text-navy-900 shadow-subtle'
                      : 'text-navy-600 hover:text-navy-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('join_org');
                    setErrorMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg transition-colors duration-150 ${
                    mode === 'join_org'
                      ? 'bg-surface text-navy-900 shadow-subtle'
                      : 'text-navy-600 hover:text-navy-900'
                  }`}
                >
                  Join Institute
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('create_org');
                    setErrorMsg(null);
                  }}
                  className={`py-2 px-2 rounded-lg transition-colors duration-150 ${
                    mode === 'create_org'
                      ? 'bg-surface text-navy-900 shadow-subtle'
                      : 'text-navy-600 hover:text-navy-900'
                  }`}
                >
                  New Institute
                </button>
              </div>

              {mode === 'login' && (
                <div className="px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-xs text-navy-700 flex items-start gap-2.5">
                  <Shield className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                  <span>
                    Sign in with your email, Faculty ID, or PRN. You will be routed automatically to your Principal, HOD, Faculty, or Student console.
                  </span>
                </div>
              )}

              {mode === 'join_org' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 p-1 bg-slate-200/80 rounded-xl border border-slate-300">
                  <button
                    type="button"
                    onClick={() => {
                      setJoinTab('staff');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors duration-150 ${
                      joinTab === 'staff'
                        ? 'bg-surface text-navy-900 shadow-subtle'
                        : 'text-navy-600 hover:text-navy-900'
                    }`}
                  >
                    Faculty / HOD (Invite Code)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setJoinTab('student');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors duration-150 ${
                      joinTab === 'student'
                        ? 'bg-surface text-navy-900 shadow-subtle'
                        : 'text-navy-600 hover:text-navy-900'
                    }`}
                  >
                    Student (Class Code)
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {/* Create New Institute */}
                {mode === 'create_org' && (
                  <div className="space-y-3.5">
                    <div className="p-4 bg-warm-100 border border-warm-300 rounded-xl space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <div className="p-2 bg-navy-900 text-warm-100 rounded-lg shrink-0">
                          <Sparkles className="h-4 w-4 text-teal-300" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-xs font-bold text-navy-900 flex flex-wrap items-center gap-1.5">
                            <span>Interactive Onboarding Wizard</span>
                            <span className="text-[10px] bg-primary-light text-primary-dark font-mono px-1.5 py-0.5 rounded border border-teal-200">
                              Recommended
                            </span>
                          </h4>
                          <p className="text-xs text-navy-600 leading-snug">
                            Configure departments, FE/SE/TE/BE divisions, HODs, faculty, and student rosters step by step.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigate('/onboarding')}
                        className="w-full py-2.5 px-3 bg-navy-900 hover:bg-navy-800 text-warm-50 text-xs font-bold rounded-lg flex items-center justify-center gap-1.5 transition-colors duration-150 shadow-subtle"
                      >
                        <span>Start College Setup Wizard</span>
                        <ArrowRight className="h-3.5 w-3.5 text-teal-300" />
                      </button>
                    </div>

                    <div className="relative flex items-center py-0.5">
                      <div className="flex-grow border-t border-warm-300" />
                      <span className="flex-shrink mx-3 text-[10px] font-mono text-navy-500 uppercase">
                        Or quick single-step setup
                      </span>
                      <div className="flex-grow border-t border-warm-300" />
                    </div>

                    <div className="space-y-3 p-3.5 rounded-xl bg-warm-100 border border-warm-300">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                          <Building className="h-4 w-4 text-primary shrink-0" />
                          <span>Express Institute Setup</span>
                        </div>
                        <button
                          type="button"
                          onClick={fillSampleInstitute}
                          className="text-[11px] font-semibold text-primary hover:underline bg-surface px-2.5 py-1 rounded-md border border-warm-300"
                        >
                          Auto-Fill Sample
                        </button>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-navy-700 mb-1">
                          Institute / College Name
                        </label>
                        <input
                          type="text"
                          required
                          placeholder="e.g. Apex Institute of Technology"
                          value={newOrgName}
                          onChange={(e) => setNewOrgName(e.target.value)}
                          className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs focus:outline-none focus:border-primary bg-surface"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-xs font-semibold text-navy-700 mb-1">
                            Unique Join Code
                          </label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. APEX24"
                            value={newOrgCode}
                            onChange={(e) => setNewOrgCode(e.target.value.toUpperCase())}
                            className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs font-mono uppercase font-bold focus:outline-none focus:border-primary bg-surface"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-navy-700 mb-1">
                            City / Campus
                          </label>
                          <input
                            type="text"
                            placeholder="e.g. Pune"
                            value={newOrgCity}
                            onChange={(e) => setNewOrgCity(e.target.value)}
                            className="w-full px-3 py-2 border border-warm-300 rounded-lg text-xs focus:outline-none focus:border-primary bg-surface"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Join Staff */}
                {mode === 'join_org' && joinTab === 'staff' && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-navy-800 mb-1">
                        HOD or Faculty Invite Code (from Principal / HOD)
                      </label>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-navy-400" />
                        <input
                          type="text"
                          required
                          placeholder="e.g. ORG-COMP-HOD or ORG-COMP-FAC"
                          value={classJoinCode}
                          onChange={(e) => setClassJoinCode(e.target.value.toUpperCase())}
                          className="w-full pl-9 pr-3 py-2.5 border border-warm-300 rounded-lg text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary bg-surface"
                        />
                      </div>
                    </div>

                    {resolvedInvite?.kind === 'hod' && (
                      <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-amber-900">
                          <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0" />
                          <span>HOD Access Code Verified: {resolvedInvite.department.name}</span>
                        </div>
                        <p className="text-[11px] text-amber-900">
                          Institute:{' '}
                          <strong>{resolvedInvite.department.organizationCode || 'APEX101'}</strong> &bull;
                          Creates a <strong>Department HOD</strong> account.
                        </p>
                      </div>
                    )}

                    {resolvedInvite?.kind === 'faculty' && (
                      <div className="p-3 rounded-xl bg-primary-light border border-teal-200 text-xs text-teal-950 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-primary-dark">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Faculty Join Code Verified: {resolvedInvite.department.name}</span>
                        </div>
                        <p className="text-[11px] text-teal-900">
                          Institute:{' '}
                          <strong>{resolvedInvite.department.organizationCode || 'APEX101'}</strong> &bull;
                          Creates a <strong>Faculty</strong> account linked to this department.
                        </p>
                      </div>
                    )}

                    {resolvedInvite?.kind === 'student' && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                        <span>This is a Student Class Code.</span>
                        <button
                          type="button"
                          onClick={() => setJoinTab('student')}
                          className="font-bold underline shrink-0"
                        >
                          Switch to Student tab
                        </button>
                      </div>
                    )}

                    {!resolvedInvite && classJoinCode.trim().length > 0 && (
                      <p className="text-[11px] text-amber-700">
                        No matching HOD (<code>-HOD</code>) or Faculty (<code>-FAC</code>) code found.
                      </p>
                    )}
                  </div>
                )}

                {/* Join Student */}
                {mode === 'join_org' && joinTab === 'student' && (
                  <div className="space-y-2.5">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-1 mb-1">
                        <label className="text-xs font-semibold text-navy-800">
                          Student Class Code (from Faculty / HOD)
                        </label>
                        <button
                          type="button"
                          onClick={fillSampleJoinStudent}
                          className="text-[11px] text-primary hover:underline font-medium"
                        >
                          Try Sample (APEX101-COMP-TE-A)
                        </button>
                      </div>
                      <div className="relative">
                        <KeyRound className="absolute left-3 top-2.5 h-4 w-4 text-navy-400" />
                        <input
                          type="text"
                          required
                          placeholder="e.g. APEX101-COMP-TE-A"
                          value={classJoinCode}
                          onChange={(e) => setClassJoinCode(e.target.value.toUpperCase())}
                          className="w-full pl-9 pr-3 py-2.5 border border-warm-300 rounded-lg text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary bg-surface"
                        />
                      </div>
                    </div>

                    {resolvedInvite?.kind === 'student' && (
                      <div className="p-3 rounded-xl bg-primary-light border border-teal-200 text-xs text-teal-950 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-primary-dark">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>
                            Class Verified: {resolvedInvite.division.departmentName} &bull;{' '}
                            {resolvedInvite.division.name}
                          </span>
                        </div>
                        <div className="text-[11px] text-teal-900">
                          Institute:{' '}
                          <strong>{resolvedInvite.division.organizationCode || 'APEX101'}</strong> &bull;
                          Year: <strong>{resolvedInvite.division.yearOfStudy}</strong> &bull; GFM:{' '}
                          <strong>
                            {resolvedInvite.division.classTeacherName || 'Pending HOD Assignment'}
                          </strong>
                        </div>
                      </div>
                    )}

                    {(resolvedInvite?.kind === 'hod' || resolvedInvite?.kind === 'faculty') && (
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center justify-between gap-2">
                        <span>This is an HOD / Faculty invite code.</span>
                        <button
                          type="button"
                          onClick={() => setJoinTab('staff')}
                          className="font-bold underline shrink-0"
                        >
                          Switch to Faculty / HOD tab
                        </button>
                      </div>
                    )}

                    {!resolvedInvite && (
                      <p className="text-[11px] text-navy-500">
                        Student Class Codes are created by your department Faculty or HOD after college setup.
                      </p>
                    )}
                  </div>
                )}

                {/* Registration Name & Auto ID */}
                {(mode === 'join_org' || mode === 'create_org') && (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-navy-700 mb-1">
                        {mode === 'create_org' ? 'Principal / Admin Full Name' : 'Full Name'}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder={
                          mode === 'create_org'
                            ? 'e.g. Dr. R. Kulkarni'
                            : joinTab === 'staff'
                              ? 'e.g. Dr. Alok Sharma'
                              : 'e.g. Aarav Patel'
                        }
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3 py-2.5 border border-warm-300 rounded-lg text-xs focus:outline-none focus:border-primary bg-surface"
                      />
                    </div>

                    {previewInstituteId && (
                      <div className="px-3 py-2.5 rounded-xl bg-warm-100 border border-warm-300 flex items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-navy-500 block font-semibold">
                            Auto-Assigned Institute ID
                          </span>
                          <span className="text-[11px] text-navy-600">
                            Generated automatically for your account
                          </span>
                        </div>
                        <span className="px-2.5 py-1 rounded-md bg-navy-900 text-white font-mono text-[11px] font-bold shrink-0">
                          {previewInstituteId}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {mode === 'create_org' && (
                  <div>
                    <label className="block text-xs font-semibold text-navy-700 mb-1">
                      Primary Department
                    </label>
                    <select
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2.5 border border-warm-300 rounded-lg text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary"
                    >
                      {availableDepartmentNames.map((name) => (
                        <option key={name} value={name}>
                          {name}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-navy-700 mb-1">
                    {mode === 'login' ? 'Email, Username (Faculty ID), or PRN' : 'Official College Email'}
                  </label>
                  <input
                    type={mode === 'login' ? 'text' : 'email'}
                    required
                    placeholder={
                      mode === 'login'
                        ? 'email@college.edu, Faculty ID, or PRN'
                        : 'your.email@college.edu'
                    }
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2.5 border border-warm-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:border-primary bg-surface"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-navy-700 mb-1">Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3 py-2.5 border border-warm-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:border-primary bg-surface"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-3 px-4 bg-primary hover:bg-primary-hover text-white rounded-xl text-sm font-bold transition-colors duration-150 shadow-subtle disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  <span>
                    {loading
                      ? 'Processing...'
                      : mode === 'login'
                        ? 'Sign In to Portal'
                        : mode === 'join_org'
                          ? joinTab === 'staff'
                            ? resolvedInvite?.kind === 'hod'
                              ? 'Create HOD Account & Open Console'
                              : 'Join Institute as Faculty'
                            : 'Join Class as Student'
                          : 'Create Institute & Admin Account'}
                  </span>
                  {!loading && <ArrowRight className="h-4 w-4" />}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
