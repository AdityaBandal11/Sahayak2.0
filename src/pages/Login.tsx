import React, { useState, useMemo, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { 
  QrCode, 
  Shield, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  Database,
  Building, 
  Plus, 
  KeyRound, 
  GraduationCap,
  Sparkles,
  GitBranch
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
    isLiveFirebase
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

  // Auto-generated unique Institute ID (so no registering user needs to enter an ID manually)
  const previewInstituteId = useMemo(() => {
    if (mode === 'create_org') {
      return generateInstituteUserId({
        organizationCode: newOrgCode || 'ORG',
        departmentName: department,
        role: 'admin',
        existingUsers: organizationUsers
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
        existingUsers: organizationUsers.filter(u => (u.organizationCode || '').toUpperCase() === orgCode)
      });
    }
    const orgCode = (resolvedInvite.department.organizationCode || 'APEX101').toUpperCase();
    return generateInstituteUserId({
      organizationCode: orgCode,
      departmentCode: resolvedInvite.department.code,
      departmentName: resolvedInvite.department.name,
      role: resolvedInvite.kind === 'hod' ? 'dept_admin' : 'teacher',
      existingUsers: organizationUsers.filter(u => (u.organizationCode || '').toUpperCase() === orgCode)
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
    const names = Array.from(new Set(departments.map(d => d.name).filter(Boolean)));
    return names.length > 0
      ? names
      : [
          'Computer Engineering',
          'Information Technology',
          'Electronics & Telecommunication',
          'Mechanical Engineering',
          'Civil Engineering'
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
        setErrorMsg('That is an HOD / Faculty invite code. Please switch to the "Faculty / HOD (Invite Code)" tab.');
        setLoading(false);
        return;
      }

      const isStudentInvite = resolvedInvite.kind === 'student';
      const isHodInvite = resolvedInvite.kind === 'hod';
      const assignedRole: UserRole = isStudentInvite ? 'student' : isHodInvite ? 'dept_admin' : 'teacher';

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
              divisionCode: resolvedInvite.code
            }
          : {
              facultyId: (facultyId || previewInstituteId).trim().toUpperCase()
            })
      };

      const res = await registerUser(email, password, profileData, targetOrgCode);
      if (res.success) {
        navigateByProfile(res.user, assignedRole);
      } else {
        setErrorMsg(res.error || 'Registration failed.');
      }
    } else if (mode === 'create_org') {
      // Create brand new Organization / College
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
    <div className="min-h-screen bg-background flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <div className="mb-1">
          <Link 
            to="/" 
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy-500 hover:text-primary transition-colors"
          >
            <span>&larr;</span>
            <span>Return to Product Homepage</span>
          </Link>
        </div>
        <div className="inline-flex items-center justify-center gap-3 mx-auto">
          <img
            src="/sahayak-logo.jpg"
            alt="Sahayak"
            className="h-12 w-12 rounded-xl object-contain bg-white p-1 border border-warm-200 shadow-subtle"
          />
          <h2 className="text-2xl font-extrabold tracking-tight text-navy-900">Sahayak</h2>
        </div>
        
        {/* Backend Indicator Badge */}
        <div className="flex items-center justify-center gap-1.5 pt-1">
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-medium ${
            isLiveFirebase ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : 'bg-warm-200 text-navy-700 border border-warm-300'
          }`}>
            <Database className="h-3 w-3" />
            {isLiveFirebase ? 'CONNECTED TO CLOUD FIRESTORE' : 'OFFLINE DEMO MODE (APEX101)'}
          </span>
        </div>
      </div>

      <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-surface py-7 px-6 shadow-card rounded-xl border border-warm-300 sm:px-9 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Mode Tabs: Sign In / Join Institute / Create Institute */}
          <div className="grid grid-cols-3 gap-1 bg-warm-100 p-1 rounded-lg border border-warm-300 text-xs font-semibold">
            <button
              type="button"
              onClick={() => { setMode('login'); setErrorMsg(null); }}
              className={`py-1.5 rounded-md transition-all ${
                mode === 'login' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => { setMode('join_org'); setErrorMsg(null); }}
              className={`py-1.5 rounded-md transition-all ${
                mode === 'join_org' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              Join Institute
            </button>
            <button
              type="button"
              onClick={() => { setMode('create_org'); setErrorMsg(null); }}
              className={`py-1.5 rounded-md transition-all ${
                mode === 'create_org' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              New Institute
            </button>
          </div>

          {/* Sign In Role Notice OR Join Tab Selector */}
          {mode === 'login' && (
            <div className="px-3 py-2 rounded-lg bg-warm-50 border border-warm-200 text-[11px] text-navy-600 flex items-center gap-2">
              <Shield className="h-3.5 w-3.5 text-primary shrink-0" />
              <span>Sign in with your account email. You will be routed automatically to your Principal, HOD, Faculty, or Student console.</span>
            </div>
          )}

          {mode === 'join_org' && (
            <div className="grid grid-cols-2 gap-2 p-1 bg-warm-100 rounded-lg border border-warm-300">
              <button
                type="button"
                onClick={() => { setJoinTab('staff'); setErrorMsg(null); }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                  joinTab === 'staff' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
                }`}
              >
                Faculty / HOD (Invite Code)
              </button>
              <button
                type="button"
                onClick={() => { setJoinTab('student'); setErrorMsg(null); }}
                className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                  joinTab === 'student' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
                }`}
              >
                Student (Class Code)
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {/* NEW ORGANIZATION CREATION FORM */}
            {mode === 'create_org' && (
              <div className="space-y-3">
                {/* Highlighted Launch Wizard Card */}
                <div className="p-3.5 bg-gradient-to-br from-warm-100 via-surface to-warm-200 border border-warm-300 rounded-lg shadow-sm">
                  <div className="flex items-start gap-2.5">
                    <div className="p-1.5 bg-navy-900 text-warm-100 rounded-md shrink-0 mt-0.5">
                      <Sparkles className="h-4 w-4 text-primary" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
                        Interactive 6-Step Onboarding Wizard
                        <span className="text-[10px] bg-primary/10 text-primary font-mono px-1.5 py-0.2 rounded border border-primary/20">Recommended</span>
                      </h4>
                      <p className="text-[11px] text-navy-600 leading-snug">
                        Setup complete institute hierarchy: Departments, FE/SE/TE/BE Divisions, Faculty Class Teachers, and bulk student roster.
                      </p>
                      <button
                        type="button"
                        onClick={() => navigate('/onboarding')}
                        className="mt-2 w-full py-1.5 px-3 bg-navy-900 hover:bg-navy-800 text-warm-50 text-xs font-bold rounded flex items-center justify-center gap-1.5 transition-all shadow-subtle"
                      >
                        <span>Start College Setup Wizard</span>
                        <ArrowRight className="h-3.5 w-3.5 text-primary" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-warm-300"></div>
                  <span className="flex-shrink mx-2 text-[10px] font-mono text-navy-400 uppercase">Or quick single-step setup</span>
                  <div className="flex-grow border-t border-warm-300"></div>
                </div>

                <div className="space-y-3 p-3 rounded-lg bg-warm-50 border border-warm-300">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-navy-900">
                      <Building className="h-4 w-4 text-primary" />
                      <span>Express Institute Setup</span>
                    </div>
                    <button
                      type="button"
                      onClick={fillSampleInstitute}
                      className="text-[10px] font-semibold text-primary hover:underline bg-white px-2 py-0.5 rounded border border-warm-300"
                    >
                      Auto-Fill Sample Data
                    </button>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-navy-700 mb-0.5">Institute / College Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Apex Institute of Technology"
                      value={newOrgName}
                      onChange={e => setNewOrgName(e.target.value)}
                      className="w-full px-2.5 py-1.5 border border-warm-300 rounded text-xs focus:outline-none focus:border-primary bg-white"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-navy-700 mb-0.5">Unique Join Code</label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. APEX24"
                        value={newOrgCode}
                        onChange={e => setNewOrgCode(e.target.value.toUpperCase())}
                        className="w-full px-2.5 py-1.5 border border-warm-300 rounded text-xs font-mono uppercase font-bold focus:outline-none focus:border-primary bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-navy-700 mb-0.5">City / Campus</label>
                      <input
                        type="text"
                        placeholder="e.g. Pune"
                        value={newOrgCity}
                        onChange={e => setNewOrgCity(e.target.value)}
                        className="w-full px-2.5 py-1.5 border border-warm-300 rounded text-xs focus:outline-none focus:border-primary bg-white"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* JOIN WITH INVITE CODE (STRICT CODE VERIFICATION) */}
            {mode === 'join_org' && joinTab === 'staff' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-navy-800 mb-1">
                    HOD or Faculty Invite Code (from Principal / HOD)
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-2.5 h-3.5 w-3.5 text-navy-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. ORG-COMP-HOD or ORG-COMP-FAC"
                      value={classJoinCode}
                      onChange={e => setClassJoinCode(e.target.value.toUpperCase())}
                      className="w-full pl-9 pr-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary shadow-subtle"
                    />
                  </div>
                </div>

                {resolvedInvite?.kind === 'hod' && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-amber-900">
                      <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0" />
                      <span>HOD Access Code Verified: {resolvedInvite.department.name}</span>
                    </div>
                    <p className="text-[11px] text-amber-900">
                      Institute: <strong>{resolvedInvite.department.organizationCode || 'APEX101'}</strong> &bull; Creates a{' '}
                      <strong>Department HOD</strong> account with Department Admin Console access.
                    </p>
                  </div>
                )}

                {resolvedInvite?.kind === 'faculty' && (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-teal-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>Faculty Join Code Verified: {resolvedInvite.department.name}</span>
                    </div>
                    <p className="text-[11px] text-teal-900">
                      Institute: <strong>{resolvedInvite.department.organizationCode || 'APEX101'}</strong> &bull; Creates a{' '}
                      <strong>Faculty</strong> account linked to this department.
                    </p>
                  </div>
                )}

                {resolvedInvite?.kind === 'student' && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 flex items-center justify-between gap-2">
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
                    No matching HOD (<code>-HOD</code>) or Faculty (<code>-FAC</code>) code found. Check the exact code from your Principal or HOD.
                  </p>
                )}
              </div>
            )}

            {mode === 'join_org' && joinTab === 'student' && (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-xs font-semibold text-navy-800 mb-1 flex items-center justify-between">
                    <span>Student Class Code (generated by Faculty / HOD)</span>
                    <button
                      type="button"
                      onClick={fillSampleJoinStudent}
                      className="text-[10px] text-primary hover:underline font-normal"
                    >
                      Try Sample (APEX101-COMP-TE-A)
                    </button>
                  </label>
                  <div className="relative">
                    <KeyRound className="absolute left-3 top-2.5 h-3.5 w-3.5 text-navy-400" />
                    <input
                      type="text"
                      required
                      placeholder="e.g. APEX101-COMP-TE-A"
                      value={classJoinCode}
                      onChange={e => setClassJoinCode(e.target.value.toUpperCase())}
                      className="w-full pl-9 pr-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary shadow-subtle"
                    />
                  </div>
                </div>

                {resolvedInvite?.kind === 'student' && (
                  <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-teal-800">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>Class Verified: {resolvedInvite.division.departmentName} &bull; {resolvedInvite.division.name}</span>
                    </div>
                    <div className="text-[11px] text-teal-900">
                      Institute: <strong>{resolvedInvite.division.organizationCode || 'APEX101'}</strong> &bull;{' '}
                      Year: <strong>{resolvedInvite.division.yearOfStudy}</strong> &bull;{' '}
                      GFM: <strong>{resolvedInvite.division.classTeacherName || 'Pending HOD Assignment'}</strong>
                    </div>
                  </div>
                )}

                {(resolvedInvite?.kind === 'hod' || resolvedInvite?.kind === 'faculty') && (
                  <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-[11px] text-red-700 flex items-center justify-between gap-2">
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
                    Student Class Codes are created by your department Faculty or HOD inside the portal after college setup.
                  </p>
                )}
              </div>
            )}

            {/* COMMON FIELDS FOR REGISTRATION / CREATION (AUTO-GENERATED UNIQUE ID) */}
            {(mode === 'join_org' || mode === 'create_org') && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-navy-700 mb-1">
                    {mode === 'create_org' ? 'Principal / Admin Full Name' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={mode === 'create_org' ? 'e.g. Dr. R. Kulkarni' : joinTab === 'staff' ? 'e.g. Dr. Alok Sharma' : 'e.g. Aarav Patel'}
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs focus:outline-none focus:border-primary"
                  />
                </div>

                {previewInstituteId && (
                  <div className="px-3 py-2 rounded-md bg-warm-50 border border-warm-300 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-wider text-navy-500 block">
                        Auto-Assigned Unique Institute ID
                      </span>
                      <span className="text-[11px] text-navy-600">
                        Generated automatically for your account (no manual entry needed)
                      </span>
                    </div>
                    <span className="px-2 py-1 rounded bg-navy-900 text-white font-mono text-[11px] font-bold shrink-0">
                      {previewInstituteId}
                    </span>
                  </div>
                )}
              </div>
            )}

            {mode === 'create_org' && (
              <div>
                <label className="block text-xs font-semibold text-navy-700 mb-1">Primary Department</label>
                <select
                  value={department}
                  onChange={e => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs bg-surface text-navy-900"
                >
                  {availableDepartmentNames.map(name => (
                    <option key={name} value={name}>{name}</option>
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
                placeholder={mode === 'login' ? 'email@college.edu, Faculty ID, or PRN' : 'your.email@college.edu'}
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs focus:outline-none focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-navy-700 mb-1">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={password}
                onChange={e => setPassword(e.target.value)}
                className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 bg-navy-900 hover:bg-navy-800 text-white rounded-md text-xs font-semibold transition-all shadow-subtle disabled:opacity-50"
            >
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
                    : 'Create Institute & Admin Account'
              }
            </button>
          </form>

          {/* Quick Demo Shortcuts */}
          <div className="pt-3 border-t border-warm-200 space-y-2">
            <span className="text-[10px] uppercase font-mono tracking-wider text-navy-500 block text-center">
              Quick 1-Click Evaluation Accounts (Apex Tech - APEX101)
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => handleQuickDemo('admin')}
                className="p-2 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Dr. R. Kulkarni</p>
                <p className="text-[10px] text-amber-800 font-mono font-bold">Principal &rarr;</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('dept_admin')}
                className="p-2 rounded-md border border-purple-300 bg-purple-50 hover:bg-purple-100 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Dr. A. Sharma</p>
                <p className="text-[10px] text-purple-800 font-mono font-bold">HOD (Comp) &rarr;</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('teacher')}
                className="p-2 rounded-md border border-warm-300 bg-warm-100 hover:bg-warm-200 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Prof. P. Iyer</p>
                <p className="text-[10px] text-primary font-mono font-bold">Faculty &rarr;</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('student')}
                className="p-2 rounded-md border border-warm-300 bg-warm-100 hover:bg-warm-200 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Aarav Patel</p>
                <p className="text-[10px] text-teal-800 font-mono font-bold">Student &rarr;</p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
