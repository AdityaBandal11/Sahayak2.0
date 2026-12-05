import React, { useState, useMemo } from 'react';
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
import { useNavigate } from 'react-router-dom';
import { UserRole, YearOfStudy } from '../types';

export const Login: React.FC = () => {
  const { 
    loginAsDemoUser, 
    loginWithEmail, 
    registerUser, 
    createOrganizationAndRegisterAdmin, 
    isLiveFirebase 
  } = useAuth();
  const { divisions, departments } = useData();
  
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'join_org'>('login');
  const [role, setRole] = useState<'teacher' | 'student'>('student');

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('Computer Engineering');
  const [studentId, setStudentId] = useState('');
  const [rollNo, setRollNo] = useState('');
  const [yearOfStudy, setYearOfStudy] = useState<YearOfStudy>('Third Year');
  const [divisionName, setDivisionName] = useState('Division A');
  const [facultyId, setFacultyId] = useState('');
  const [semester, setSemester] = useState('6th Semester');
  
  // Guided Join Code (Division Code for students, Dept Code for faculty)
  const [classJoinCode, setClassJoinCode] = useState('');
  const [showManualClassPicker, setShowManualClassPicker] = useState(false);

  // Organization Join / Create Fields
  const [orgCode, setOrgCode] = useState('');
  const [newOrgName, setNewOrgName] = useState('');
  const [newOrgCode, setNewOrgCode] = useState('');
  const [newOrgCity, setNewOrgCity] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Real-time resolution of Division Code for students
  const matchedDivision = useMemo(() => {
    if (role !== 'student' || !classJoinCode.trim()) return null;
    const clean = classJoinCode.trim().toUpperCase();
    return divisions.find(d => {
      const yrShort = d.yearOfStudy === 'First Year' ? 'FE' : d.yearOfStudy === 'Second Year' ? 'SE' : d.yearOfStudy === 'Third Year' ? 'TE' : 'BE';
      const divLetter = d.name.replace(/Division\s*/i, '').trim().toUpperCase() || 'A';
      const autoCode = `${(d.departmentCode || '').toUpperCase()}-${yrShort}-${divLetter}`;
      return d.divisionCode?.toUpperCase() === clean || autoCode === clean || d.id.toUpperCase() === clean;
    });
  }, [role, classJoinCode, divisions]);

  // Real-time resolution of Department Code for faculty
  const matchedDepartment = useMemo(() => {
    if (role !== 'teacher' || !classJoinCode.trim()) return null;
    const clean = classJoinCode.trim().toUpperCase();
    return departments.find(d => {
      return d.code?.toUpperCase() === clean || `${orgCode}-${d.code}`.toUpperCase() === clean || (d.name && d.name.toUpperCase().includes(clean));
    });
  }, [role, classJoinCode, departments, orgCode]);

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
    setOrgCode('APEX101');
    setRole('student');
    setClassJoinCode('COMP-TE-A');
    setFullName('Rohan Verma');
    setStudentId('22CS088');
    setRollNo('88');
    setSemester('6th Semester');
    setDepartment('Computer Engineering');
    setEmail('rohan.cs22@college.edu');
    setPassword('Password@123');
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);

    if (mode === 'login') {
      if (isLiveFirebase) {
        const res = await loginWithEmail(email, password);
        if (res.success) {
          navigate(role === 'teacher' ? '/teacher' : '/student');
        } else {
          setErrorMsg(res.error || 'Invalid credentials or user not found.');
        }
      } else {
        loginAsDemoUser(role);
        navigate(role === 'teacher' ? '/teacher' : '/student');
      }
    } else if (mode === 'join_org') {
      // Register Professor or Student joining an existing institute
      const targetDept = matchedDivision?.departmentName || (matchedDepartment ? matchedDepartment.name : department.trim());
      const targetDeptId = matchedDivision?.departmentId || matchedDepartment?.id;
      const targetYear = matchedDivision?.yearOfStudy || yearOfStudy;
      const targetDiv = matchedDivision?.name || divisionName;
      const targetDivId = matchedDivision?.id;
      const targetDivCode = matchedDivision?.divisionCode || classJoinCode.trim().toUpperCase();

      const profileData = {
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        department: targetDept,
        ...(targetDeptId ? { departmentId: targetDeptId } : {}),
        ...(role === 'student' 
          ? { 
              studentId: (rollNo || studentId).trim().toUpperCase(), 
              rollNo: (rollNo || studentId).trim(),
              semester,
              yearOfStudy: targetYear,
              divisionName: targetDiv,
              divisionId: targetDivId,
              divisionCode: targetDivCode
            } 
          : { 
              facultyId: facultyId.trim().toUpperCase() 
            })
      };
      const res = await registerUser(email, password, profileData, orgCode);
      if (res.success) {
        navigate(role === 'teacher' ? '/teacher' : '/student');
      } else {
        setErrorMsg(res.error || 'Registration failed.');
      }
    }

    setLoading(false);
  };

  const handleQuickDemo = (demoRole: UserRole) => {
    loginAsDemoUser(demoRole);
    navigate(demoRole === 'student' ? '/student' : '/teacher');
  };

  return (
    <div className="min-h-screen bg-background flex flex-col justify-center py-10 sm:px-6 lg:px-8">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center space-y-2">
        <div className="h-12 w-12 rounded-lg bg-navy-900 mx-auto flex items-center justify-center text-primary shadow-subtle">
          <QrCode className="h-7 w-7 text-primary" strokeWidth={2.2} />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-navy-900">SmartAttend</h2>
        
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

          {/* Mode Tabs: Sign In / Register */}
          <div className="grid grid-cols-2 gap-1 bg-warm-100 p-1 rounded-lg border border-warm-300 text-xs font-semibold">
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
              Register / Join
            </button>
          </div>

          {/* Role Tabs for Sign In and Join */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-warm-100 rounded-lg border border-warm-300">
            <button
              type="button"
              onClick={() => setRole('student')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                role === 'student' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              Student
            </button>
            <button
              type="button"
              onClick={() => setRole('teacher')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-all ${
                role === 'teacher' ? 'bg-surface text-navy-900 shadow-subtle' : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              Professor / Faculty
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">

            {/* JOIN EXISTING ORGANIZATION VIA CODE */}
            {mode === 'join_org' && (
              <div>
                <label className="block text-xs font-semibold text-navy-800 mb-1 flex items-center justify-between">
                  <span>College Organization Code</span>
                  <button
                    type="button"
                    onClick={fillSampleJoinStudent}
                    className="text-[10px] text-primary hover:underline font-normal"
                  >
                    Auto-Fill Sample Student (APEX101)
                  </button>
                </label>
                <div className="relative">
                  <Building className="absolute left-3 top-2.5 h-3.5 w-3.5 text-navy-400" />
                  <input
                    type="text"
                    required
                    placeholder="Enter College Code (e.g. APEX101)"
                    value={orgCode}
                    onChange={e => setOrgCode(e.target.value.toUpperCase())}
                    className="w-full pl-9 pr-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary"
                  />
                </div>
              </div>
            )}

            {/* COMMON FIELDS FOR REGISTRATION */}
            {mode === 'join_org' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-navy-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    placeholder={role === 'teacher' ? 'e.g. Prof. Priya Iyer' : 'e.g. Aarav Patel'}
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-navy-700 mb-1">
                      {role === 'teacher' ? 'Faculty ID' : 'Roll Number / Student ID'}
                    </label>
                    <input
                      type="text"
                      required
                      placeholder={role === 'teacher' ? 'FAC-CS-101' : '22CS042'}
                      value={role === 'teacher' ? facultyId : rollNo || studentId}
                      onChange={e => {
                        if (role === 'teacher') {
                          setFacultyId(e.target.value);
                        } else {
                          setRollNo(e.target.value);
                          setStudentId(e.target.value);
                        }
                      }}
                      className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-navy-700 mb-1">Department</label>
                    <select
                      value={matchedDivision?.departmentName || (matchedDepartment ? matchedDepartment.name : department)}
                      onChange={e => setDepartment(e.target.value)}
                      disabled={!!matchedDivision || !!matchedDepartment}
                      className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs bg-surface text-navy-900 disabled:bg-warm-100"
                    >
                      <option value="Computer Engineering">Computer Engineering</option>
                      <option value="Information Technology">Information Technology</option>
                      <option value="Electronics & Telecommunication">Electronics & Telecommunication</option>
                      <option value="Mechanical Engineering">Mechanical Engineering</option>
                      <option value="Civil Engineering">Civil Engineering</option>
                    </select>
                  </div>
                </div>

                {/* GUIDED CLASS / DIVISION JOIN FOR STUDENTS */}
                {role === 'student' && mode === 'join_org' && (
                  <div className="space-y-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-navy-800 mb-1 flex items-center justify-between">
                        <span>Class / Division Join Code</span>
                        <button
                          type="button"
                          onClick={() => setShowManualClassPicker(!showManualClassPicker)}
                          className="text-[10px] text-primary hover:underline font-normal"
                        >
                          {showManualClassPicker ? 'Hide manual picker' : 'Or select class manually'}
                        </button>
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. COMP-TE-A (provided by Class Teacher)"
                        value={classJoinCode}
                        onChange={e => setClassJoinCode(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary shadow-subtle"
                      />
                    </div>

                    {matchedDivision && (
                      <div className="p-3 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 space-y-1">
                        <div className="flex items-center gap-1.5 font-bold text-teal-800">
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>Class Verified: {matchedDivision.departmentName} &bull; {matchedDivision.name}</span>
                        </div>
                        <div className="text-[11px] text-teal-900">
                          Year: <strong>{matchedDivision.yearOfStudy}</strong> &bull; Class Teacher: <strong>{matchedDivision.classTeacherName || 'Assigned by HOD'}</strong>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* GUIDED DEPARTMENT JOIN FOR FACULTY */}
                {role === 'teacher' && mode === 'join_org' && (
                  <div className="space-y-2">
                    <div>
                      <label className="block text-xs font-semibold text-navy-800 mb-1">
                        Department Join Code (from HOD)
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. TCOER-COMP or COMP"
                        value={classJoinCode}
                        onChange={e => setClassJoinCode(e.target.value.toUpperCase())}
                        className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs font-mono uppercase font-bold text-navy-900 focus:outline-none focus:border-primary shadow-subtle"
                      />
                    </div>

                    {matchedDepartment && (
                      <div className="p-2.5 rounded-lg bg-teal-50 border border-teal-200 text-xs text-teal-950 flex items-center gap-2">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                        <span>Department Verified: <strong>{matchedDepartment.name}</strong> (HOD: {matchedDepartment.hodName || 'Assigned'})</span>
                      </div>
                    )}
                  </div>
                )}

                {/* MANUAL YEAR & DIVISION FALLBACK FOR STUDENTS */}
                {role === 'student' && mode === 'join_org' && (!matchedDivision || showManualClassPicker) && (
                  <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-warm-50 border border-warm-200">
                    <div>
                      <label className="block text-xs font-semibold text-navy-700 mb-1">Academic Year</label>
                      <select
                        value={yearOfStudy}
                        onChange={e => setYearOfStudy(e.target.value as YearOfStudy)}
                        className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs bg-surface text-navy-900"
                      >
                        <option value="First Year">First Year (FE)</option>
                        <option value="Second Year">Second Year (SE)</option>
                        <option value="Third Year">Third Year (TE)</option>
                        <option value="Fourth Year">Fourth Year (BE)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-navy-700 mb-1">Division</label>
                      <select
                        value={divisionName}
                        onChange={e => setDivisionName(e.target.value)}
                        className="w-full px-3 py-2 border border-warm-300 rounded-md text-xs bg-surface text-navy-900"
                      >
                        <option value="Division A">Division A</option>
                        <option value="Division B">Division B</option>
                        <option value="Division C">Division C</option>
                        <option value="Division D">Division D</option>
                      </select>
                    </div>
                  </div>
                )}
              </>
            )}

            <div>
              <label className="block text-xs font-semibold text-navy-700 mb-1">Official College Email</label>
              <input
                type="email"
                required
                placeholder="your.email@college.edu"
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
                  ? `Sign In to Portal` 
                  : `Register as ${role === 'teacher' ? 'Professor' : 'Student'}`
              }
            </button>
          </form>

          {/* Quick Demo Shortcuts */}
          <div className="pt-3 border-t border-warm-200 space-y-2">
            <span className="text-[10px] uppercase font-mono tracking-wider text-navy-500 block text-center">
              Quick 1-Click Evaluation Accounts (Apex Tech - APEX101)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleQuickDemo('teacher')}
                className="p-2.5 rounded-md border border-warm-300 bg-warm-100 hover:bg-warm-200 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Prof. P. Iyer</p>
                <p className="text-[10px] text-primary font-mono font-bold">Faculty Demo &rarr;</p>
              </button>
              <button
                type="button"
                onClick={() => handleQuickDemo('student')}
                className="p-2.5 rounded-md border border-warm-300 bg-warm-100 hover:bg-warm-200 text-left text-xs transition-colors"
              >
                <p className="font-semibold text-navy-900 truncate">Aarav Patel</p>
                <p className="text-[10px] text-teal-800 font-mono font-bold">Student Demo &rarr;</p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
