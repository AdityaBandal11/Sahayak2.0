import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserProfile, UserRole, Organization } from '../types';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  sendPasswordResetEmail
} from 'firebase/auth';
import { 
  doc, 
  getDoc, 
  setDoc, 
  updateDoc,
  collection,
  query,
  where,
  getDocs,
  onSnapshot
} from 'firebase/firestore';
import { auth, db, isLiveFirebaseConfigured } from '../config/firebase';
import { INITIAL_ORGANIZATION } from '../data/initialData';
import { stripUndefined } from '../lib/utils';
import { generateInstituteUserId } from '../lib/joinCodes';

interface AuthContextType {
  currentUser: UserProfile | null;
  currentOrg: Organization | null;
  loading: boolean;
  isLiveFirebase: boolean;
  loginWithEmail: (email: string, pass: string) => Promise<{ success: boolean; user?: UserProfile; error?: string }>;
  registerUser: (
    email: string, 
    pass: string, 
    profileData: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
    orgCode: string
  ) => Promise<{ success: boolean; user?: UserProfile; error?: string }>;
  createOrganizationAndRegisterAdmin: (
    orgName: string,
    orgCode: string,
    city: string,
    adminEmail: string,
    adminPass: string,
    adminName: string,
    department: string,
    facultyId?: string,
    departmentNames?: string[]
  ) => Promise<{ success: boolean; user?: UserProfile; error?: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  loginAsDemoUser: (role: UserRole) => void;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  switchUserRole: (role: UserRole) => void;
}

export const DEMO_ADMIN: UserProfile = {
  uid: 'admin_dr_kulkarni',
  fullName: 'Dr. Rajeshwari Kulkarni',
  email: 'dean.apex@college.edu',
  role: 'admin',
  organizationId: 'org_apex_tech',
  organizationCode: 'APEX101',
  organizationName: 'Apex Institute of Technology',
  facultyId: 'DIR-001',
  department: 'Academic Administration',
  createdAt: '2024-01-01T08:00:00Z',
  updatedAt: '2024-01-01T08:00:00Z'
};

export const DEMO_DEPT_ADMIN: UserProfile = {
  uid: 'teacher_prof_sharma',
  fullName: 'Dr. Alok Sharma (HOD)',
  email: 'alok.sharma@college.edu',
  role: 'dept_admin',
  organizationId: 'org_apex_tech',
  organizationCode: 'APEX101',
  organizationName: 'Apex Institute of Technology',
  facultyId: 'HOD-COMP-01',
  department: 'Computer Engineering',
  departmentId: 'dept_comp',
  divisionId: 'div_comp_te_a',
  divisionName: 'Division A',
  isClassTeacher: true,
  isHOD: true,
  createdAt: '2024-01-10T10:00:00Z',
  updatedAt: '2024-01-10T10:00:00Z'
};

export const DEMO_TEACHER: UserProfile = {
  uid: 'teacher_prof_iyer',
  fullName: 'Prof. Priya Iyer',
  email: 'priya.i@college.edu',
  role: 'teacher',
  organizationId: 'org_apex_tech',
  organizationCode: 'APEX101',
  organizationName: 'Apex Institute of Technology',
  facultyId: 'FAC-COMP-02',
  department: 'Computer Engineering',
  departmentId: 'dept_comp',
  divisionId: 'div_comp_te_b',
  divisionName: 'Division B',
  isClassTeacher: true,
  isHOD: false,
  createdAt: '2024-01-10T10:00:00Z',
  updatedAt: '2024-01-10T10:00:00Z'
};

export const DEMO_STUDENT: UserProfile = {
  uid: 'student_aarav_patel',
  fullName: 'Aarav Patel',
  email: 'aarav.cs22@college.edu',
  role: 'student',
  organizationId: 'org_apex_tech',
  organizationCode: 'APEX101',
  organizationName: 'Apex Institute of Technology',
  studentId: '22CS042',
  rollNo: '42',
  department: 'Computer Engineering',
  departmentId: 'dept_comp',
  yearOfStudy: 'Third Year',
  divisionId: 'div_comp_te_a',
  divisionName: 'Division A',
  semester: '6th Semester',
  academicYear: '2026–27',
  createdAt: '2024-01-15T11:30:00Z',
  updatedAt: '2024-01-15T11:30:00Z'
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (isLiveFirebaseConfigured) {
      const saved = localStorage.getItem('smartattend_current_user');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (!parsed.uid.startsWith('teacher_prof_') && !parsed.uid.startsWith('student_aarav_') && !parsed.uid.startsWith('dept_admin_')) {
            return parsed;
          }
        } catch {
          return null;
        }
      }
      return null;
    }
    return DEMO_TEACHER;
  });

  const [currentOrg, setCurrentOrg] = useState<Organization | null>(() => {
    const saved = localStorage.getItem('smartattend_current_org');
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch {
        return INITIAL_ORGANIZATION;
      }
    }
    return INITIAL_ORGANIZATION;
  });

  const [loading, setLoading] = useState<boolean>(isLiveFirebaseConfigured);

  // Sync with actual Firebase Auth state and real-time profile listeners
  useEffect(() => {
    // Cross-tab / cross-window sync for currentUser
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'smartattend_current_user' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          setCurrentUser(prev => JSON.stringify(prev) === e.newValue ? prev : parsed);
        } catch {}
      }
    };
    window.addEventListener('storage', handleStorageChange);

    if (!isLiveFirebaseConfigured) {
      setLoading(false);
      return () => {
        window.removeEventListener('storage', handleStorageChange);
      };
    }

    let unsubUserDoc: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubUserDoc) {
        unsubUserDoc();
        unsubUserDoc = null;
      }

      if (firebaseUser) {
        // Real-time Firestore document listener for currentUser profile updates (e.g. device approval by teacher)
        unsubUserDoc = onSnapshot(doc(db, 'users', firebaseUser.uid), async (userDoc) => {
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
            setCurrentUser(profile);
            localStorage.setItem('smartattend_current_user', JSON.stringify(profile));

            // Fetch organization details if available
            if (profile.organizationId) {
              try {
                const orgDoc = await getDoc(doc(db, 'organizations', profile.organizationId));
                if (orgDoc.exists()) {
                  const orgData = orgDoc.data() as Organization;
                  setCurrentOrg(orgData);
                  localStorage.setItem('smartattend_current_org', JSON.stringify(orgData));
                }
              } catch (orgErr) {
                console.warn('Failed to fetch org details:', orgErr);
              }
            }
          }
          setLoading(false);
        }, (err) => {
          console.warn('Failed to listen to Firestore user profile:', err);
          setLoading(false);
        });
      } else {
        const saved = localStorage.getItem('smartattend_current_user');
        if (saved && !saved.includes('teacher_prof_') && !saved.includes('student_aarav_')) {
          setCurrentUser(null);
          localStorage.removeItem('smartattend_current_user');
        }
        setLoading(false);
      }
    });

    return () => {
      window.removeEventListener('storage', handleStorageChange);
      if (unsubUserDoc) unsubUserDoc();
      unsubscribe();
    };
  }, []);

  const loginWithEmail = async (email: string, pass: string): Promise<{ success: boolean; user?: UserProfile; error?: string }> => {
    const rawIdentifier = email.trim();
    const isIdentifierLogin = !rawIdentifier.includes('@');
    let cleanEmail = rawIdentifier.toLowerCase();

    if (isIdentifierLogin) {
      const idUpper = rawIdentifier.toUpperCase();
      try {
        const savedUsers: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        const idMatch = savedUsers.find(
          u =>
            u.studentId?.toUpperCase() === idUpper ||
            u.rollNo?.toUpperCase() === idUpper ||
            u.facultyId?.toUpperCase() === idUpper
        );
        if (idMatch?.email) {
          cleanEmail = idMatch.email.toLowerCase();
        }
      } catch {}

      if (cleanEmail === rawIdentifier.toLowerCase() && isLiveFirebaseConfigured) {
        for (const colName of ['loginDirectory', 'prnDirectory'] as const) {
          try {
            const snap = await getDoc(doc(db, colName, idUpper));
            if (snap.exists()) {
              const data = snap.data() as { email?: string };
              if (data?.email) {
                cleanEmail = data.email.toLowerCase();
                break;
              }
            }
          } catch {
            // ignore lookup errors and continue fallback chain
          }
        }
      }

      if (!cleanEmail.includes('@')) {
        return {
          success: false,
          error: `Username / PRN "${idUpper}" was not found. Please check your ID or sign in with your official email.`
        };
      }
    }

    if (!isLiveFirebaseConfigured) {
      try {
        const savedUsers: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        const allCandidates = [...savedUsers, DEMO_ADMIN, DEMO_DEPT_ADMIN, DEMO_TEACHER, DEMO_STUDENT];
        const found = allCandidates.find(u => u.email.toLowerCase() === cleanEmail);
        if (found) {
          setCurrentUser(found);
          localStorage.setItem('smartattend_current_user', JSON.stringify(found));
          return { success: true, user: found };
        }
      } catch {}
      return { success: false, error: 'Account not found in local session. Please register first or use a Demo account.' };
    }
    try {
      setLoading(true);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, pass);
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        const profile = userDoc.data() as UserProfile;
        setCurrentUser(profile);
        localStorage.setItem('smartattend_current_user', JSON.stringify(profile));

        if (profile.organizationId) {
          const orgDoc = await getDoc(doc(db, 'organizations', profile.organizationId));
          if (orgDoc.exists()) {
            const orgData = orgDoc.data() as Organization;
            setCurrentOrg(orgData);
            localStorage.setItem('smartattend_current_org', JSON.stringify(orgData));
          }
        }
        return { success: true, user: profile };
      }
      return { success: false, error: 'User authenticated, but no profile document found in Firestore.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login failed.' };
    } finally {
      setLoading(false);
    }
  };

  // Register HOD, Faculty, or Student joining via verified Invite Code
  const registerUser = async (
    email: string, 
    pass: string, 
    profileData: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
    orgCode: string
  ): Promise<{ success: boolean; user?: UserProfile; error?: string }> => {
    const cleanOrgCode = (orgCode || profileData.organizationCode || 'APEX101').trim().toUpperCase();

    // Helper to bind newly registered HOD to the department document
    const bindHodToDepartmentCacheAndCloud = async (profile: UserProfile) => {
      if ((profile.role === 'dept_admin' || profile.isHOD) && profile.departmentId) {
        const hodUpdates = {
          hodId: profile.uid,
          hodName: profile.fullName,
          hodEmail: profile.email
        };
        try {
          const savedDepts = JSON.parse(localStorage.getItem('smartattend_departments') || '[]');
          const nextDepts = savedDepts.map((d: any) =>
            d.id === profile.departmentId ? { ...d, ...hodUpdates } : d
          );
          localStorage.setItem('smartattend_departments', JSON.stringify(nextDepts));
        } catch {}

        if (isLiveFirebaseConfigured) {
          try {
            await updateDoc(doc(db, 'departments', profile.departmentId), hodUpdates);
          } catch (e) {
            console.warn('Department HOD auto-bind notice:', e);
          }
        }
      }
    };

    // Load existing cached institute users & department code for sequential unique ID generation
    let existingAllCache: UserProfile[] = [];
    let resolvedDeptCode: string | undefined;
    try {
      existingAllCache = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
      const savedDepts: Array<{ id?: string; name?: string; code?: string }> = JSON.parse(
        localStorage.getItem('smartattend_departments') || '[]'
      );
      resolvedDeptCode = savedDepts.find(
        d => (profileData.departmentId && d.id === profileData.departmentId) || d.name === profileData.department
      )?.code;
    } catch {}

    // Check if an HOD/GFM already pre-aligned this email via Bulk CSV Upload (students only)
    let preAlignedRecord: Partial<UserProfile> = {};
    if (profileData.role === 'student') {
      const found = existingAllCache.find(u => u.email.toLowerCase() === email.trim().toLowerCase() && u.role === 'student');
      if (found) {
        preAlignedRecord = {
          department: found.department || profileData.department,
          departmentId: found.departmentId || profileData.departmentId,
          divisionId: found.divisionId || profileData.divisionId,
          divisionName: found.divisionName || profileData.divisionName,
          yearOfStudy: found.yearOfStudy || profileData.yearOfStudy,
          rollNo: found.rollNo || profileData.rollNo,
          studentId: found.studentId || profileData.studentId,
          organizationId: found.organizationId || profileData.organizationId,
          organizationCode: found.organizationCode || profileData.organizationCode
        };
      }
    }

    const orgScopedUsers = existingAllCache.filter(
      u => (u.organizationCode || '').toUpperCase() === cleanOrgCode
    );
    const autoGeneratedStudentId =
      profileData.role === 'student'
        ? (
            profileData.studentId?.trim() ||
            profileData.rollNo?.trim() ||
            preAlignedRecord.studentId ||
            preAlignedRecord.rollNo ||
            generateInstituteUserId({
              organizationCode: cleanOrgCode,
              departmentCode: resolvedDeptCode,
              departmentName: profileData.department,
              role: 'student',
              yearOfStudy: profileData.yearOfStudy || preAlignedRecord.yearOfStudy,
              existingUsers: orgScopedUsers
            })
          ).toUpperCase()
        : undefined;
    const autoGeneratedFacultyId =
      profileData.role !== 'student'
        ? (
            profileData.facultyId?.trim() ||
            generateInstituteUserId({
              organizationCode: cleanOrgCode,
              departmentCode: resolvedDeptCode,
              departmentName: profileData.department,
              role: profileData.role,
              existingUsers: orgScopedUsers
            })
          ).toUpperCase()
        : undefined;

    const mergedProfileData = stripUndefined({
      ...preAlignedRecord,
      ...profileData,
      role: profileData.role,
      isHOD: profileData.role === 'dept_admin' || Boolean(profileData.isHOD),
      department: profileData.department || preAlignedRecord.department || 'General',
      ...(profileData.role === 'student'
        ? {
            studentId: autoGeneratedStudentId,
            rollNo: (profileData.rollNo?.trim() || preAlignedRecord.rollNo || autoGeneratedStudentId)
          }
        : {
            facultyId: autoGeneratedFacultyId
          })
    });

    if (!isLiveFirebaseConfigured) {
      // Mock / Offline support
      const resolvedOrgId =
        mergedProfileData.organizationId ||
        (cleanOrgCode === 'APEX101' ? 'org_apex_tech' : `org_${cleanOrgCode.toLowerCase()}`);
      const mockProfile: UserProfile = stripUndefined({
        ...mergedProfileData,
        uid: `user_${Date.now()}`,
        organizationId: resolvedOrgId,
        organizationCode: cleanOrgCode,
        organizationName:
          mergedProfileData.organizationName ||
          (cleanOrgCode === 'APEX101' ? 'Apex Institute of Technology' : `Institute (${cleanOrgCode})`),
        email: email.trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
      try {
        const existingAll: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        const updatedAll = [mockProfile, ...existingAll.filter(u => u.email.toLowerCase() !== email.trim().toLowerCase())];
        localStorage.setItem('smartattend_all_users', JSON.stringify(updatedAll));
      } catch {}
      await bindHodToDepartmentCacheAndCloud(mockProfile);
      setCurrentUser(mockProfile);
      localStorage.setItem('smartattend_current_user', JSON.stringify(mockProfile));
      return { success: true, user: mockProfile };
    }

    try {
      setLoading(true);

      let orgDocId =
        mergedProfileData.organizationId ||
        (cleanOrgCode === 'APEX101' ? 'org_apex_tech' : `org_${cleanOrgCode.toLowerCase()}`);
      let orgName =
        mergedProfileData.organizationName ||
        (cleanOrgCode === 'APEX101' ? 'Apex Institute of Technology' : `Institute (${cleanOrgCode})`);
      let orgData: Organization = {
        id: orgDocId,
        code: cleanOrgCode,
        name: orgName,
        adminEmail: email,
        createdAt: new Date().toISOString()
      };

      // Verify organization code in Firestore (if permitted)
      try {
        const orgQuery = query(collection(db, 'organizations'), where('code', '==', cleanOrgCode));
        const orgSnap = await getDocs(orgQuery);
        if (!orgSnap.empty) {
          const orgDoc = orgSnap.docs[0];
          orgData = orgDoc.data() as Organization;
          orgDocId = orgDoc.id;
          orgName = orgData.name;
        } else if (cleanOrgCode !== 'APEX101' && !mergedProfileData.organizationId) {
          return { 
            success: false, 
            error: `Organization Code "${cleanOrgCode}" not found. Please verify your invite code.` 
          };
        }
      } catch (permErr: any) {
        console.warn('Firestore query notice (permissions or offline). Proceeding with code:', cleanOrgCode, permErr);
      }

      let userUid = `user_${Date.now()}`;
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
        userUid = cred.user.uid;
      } catch (authErr: any) {
        if (authErr.code === 'auth/email-already-in-use') {
          try {
            const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
            userUid = cred.user.uid;
          } catch {
            return { success: false, error: 'Email already registered. Please sign in or use another email.' };
          }
        } else {
          console.warn('Firebase auth notice:', authErr);
        }
      }

      const newProfile: UserProfile = stripUndefined({
        ...mergedProfileData,
        uid: userUid,
        organizationId: orgDocId,
        organizationCode: cleanOrgCode,
        organizationName: orgName,
        email: email.trim(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      try {
        await setDoc(doc(db, 'users', userUid), newProfile);
      } catch (dbErr: any) {
        console.warn('Firestore user doc write notice:', dbErr);
      }

      await bindHodToDepartmentCacheAndCloud(newProfile);

      // Store in all users cache for directory & admin visibility
      try {
        const existingAll: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        const updatedAll = [newProfile, ...existingAll.filter(u => u.uid !== newProfile.uid && u.email.toLowerCase() !== newProfile.email.toLowerCase())];
        localStorage.setItem('smartattend_all_users', JSON.stringify(updatedAll));
      } catch {}

      setCurrentUser(newProfile);
      setCurrentOrg(orgData);
      localStorage.setItem('smartattend_current_user', JSON.stringify(newProfile));
      localStorage.setItem('smartattend_current_org', JSON.stringify(orgData));
      return { success: true, user: newProfile };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed.' };
    } finally {
      setLoading(false);
    }
  };

  // Create brand new Organization (for any college / institute) and register the Principal/Admin
  const createOrganizationAndRegisterAdmin = async (
    orgName: string,
    orgCode: string,
    city: string,
    adminEmail: string,
    adminPass: string,
    adminName: string,
    department: string,
    facultyId?: string,
    departmentNames?: string[]
  ): Promise<{ success: boolean; user?: UserProfile; error?: string }> => {
    const cleanCode = orgCode.trim().toUpperCase();
    const cleanName = orgName.trim();
    const initialDeptNames = departmentNames && departmentNames.length > 0 ? departmentNames : [department.trim()];

    if (!isLiveFirebaseConfigured) {
      const mockOrg: Organization = {
        id: cleanCode === 'APEX101' ? 'org_apex_tech' : `org_${cleanCode.toLowerCase()}`,
        code: cleanCode,
        name: cleanName,
        city: city.trim(),
        adminEmail: adminEmail.trim(),
        adminName: adminName.trim(),
        departments: initialDeptNames,
        createdAt: new Date().toISOString()
      };
      const mockProfile: UserProfile = {
        uid: `admin_${Date.now()}`,
        fullName: adminName.trim(),
        email: adminEmail.trim(),
        role: 'admin',
        facultyId:
          facultyId?.trim().toUpperCase() ||
          generateInstituteUserId({
            organizationCode: cleanCode,
            departmentName: department,
            role: 'admin'
          }),
        department: department.trim(),
        organizationId: mockOrg.id,
        organizationCode: mockOrg.code,
        organizationName: mockOrg.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      try {
        const existingAll: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        localStorage.setItem('smartattend_all_users', JSON.stringify([mockProfile, ...existingAll.filter(u => u.email.toLowerCase() !== mockProfile.email.toLowerCase())]));
      } catch {}
      setCurrentOrg(mockOrg);
      setCurrentUser(mockProfile);
      localStorage.setItem('smartattend_current_org', JSON.stringify(mockOrg));
      localStorage.setItem('smartattend_current_user', JSON.stringify(mockProfile));
      return { success: true, user: mockProfile };
    }

    try {
      setLoading(true);

      // Check if code is already taken (safely)
      try {
        const existingQuery = query(collection(db, 'organizations'), where('code', '==', cleanCode));
        const existingSnap = await getDocs(existingQuery);
        if (!existingSnap.empty) {
          return { success: false, error: `Organization Code "${cleanCode}" is already taken. Please choose another unique code.` };
        }
      } catch (checkErr: any) {
        console.warn('Could not query organizations collection (permissions or offline mode):', checkErr);
      }

      // Create new Auth account
      let userUid = `admin_${Date.now()}`;
      try {
        const cred = await createUserWithEmailAndPassword(auth, adminEmail.trim(), adminPass);
        userUid = cred.user.uid;
      } catch (authErr: any) {
        if (authErr.code === 'auth/email-already-in-use') {
          try {
            const cred = await signInWithEmailAndPassword(auth, adminEmail.trim(), adminPass);
            userUid = cred.user.uid;
          } catch {
            return { success: false, error: 'Email already registered. Please sign in or use another email.' };
          }
        } else {
          console.warn('Firebase auth notice:', authErr);
        }
      }

      const orgId = cleanCode === 'APEX101' ? 'org_apex_tech' : `org_${cleanCode.toLowerCase()}`;
      const newOrg: Organization = {
        id: orgId,
        code: cleanCode,
        name: cleanName,
        city: city.trim(),
        adminEmail: adminEmail.trim(),
        adminName: adminName.trim(),
        departments: initialDeptNames,
        createdAt: new Date().toISOString()
      };

      const adminProfile: UserProfile = {
        uid: userUid,
        fullName: adminName.trim(),
        email: adminEmail.trim(),
        role: 'admin',
        facultyId:
          facultyId?.trim().toUpperCase() ||
          generateInstituteUserId({
            organizationCode: cleanCode,
            departmentName: department,
            role: 'admin'
          }),
        department: department.trim(),
        organizationId: orgId,
        organizationCode: cleanCode,
        organizationName: cleanName,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      // Attempt saving to Firestore
      try {
        await setDoc(doc(db, 'organizations', orgId), newOrg);
        await setDoc(doc(db, 'users', userUid), adminProfile);
      } catch (dbErr: any) {
        console.warn('Firestore write permission notice. Proceeding with active session:', dbErr);
      }

      // Store in all users cache for directory & admin visibility
      try {
        const existingAll: UserProfile[] = JSON.parse(localStorage.getItem('smartattend_all_users') || '[]');
        const updatedAll = [adminProfile, ...existingAll.filter(u => u.uid !== adminProfile.uid && u.email.toLowerCase() !== adminProfile.email.toLowerCase())];
        localStorage.setItem('smartattend_all_users', JSON.stringify(updatedAll));
      } catch {}

      // Always set active session so user is never blocked by rules!
      setCurrentOrg(newOrg);
      setCurrentUser(adminProfile);
      localStorage.setItem('smartattend_current_org', JSON.stringify(newOrg));
      localStorage.setItem('smartattend_current_user', JSON.stringify(adminProfile));

      return { success: true, user: adminProfile };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to create organization.' };
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to send password reset.' };
    }
  };

  const loginAsDemoUser = (role: UserRole) => {
    let user = DEMO_TEACHER;
    if (role === 'student') user = DEMO_STUDENT;
    if (role === 'admin') user = DEMO_ADMIN;
    if (role === 'dept_admin') user = DEMO_DEPT_ADMIN;
    setCurrentUser(user);
    setCurrentOrg(INITIAL_ORGANIZATION);
    localStorage.setItem('smartattend_current_user', JSON.stringify(user));
    localStorage.setItem('smartattend_current_org', JSON.stringify(INITIAL_ORGANIZATION));
  };

  const switchUserRole = (role: UserRole) => {
    loginAsDemoUser(role);
  };

  const logout = async () => {
    if (isLiveFirebaseConfigured && auth.currentUser) {
      await signOut(auth);
    }
    setCurrentUser(null);
    localStorage.removeItem('smartattend_current_user');
  };

  const updateProfile = async (updates: Partial<UserProfile>) => {
    if (!currentUser) return;
    const updated = { ...currentUser, ...updates, updatedAt: new Date().toISOString() };
    setCurrentUser(updated);
    localStorage.setItem('smartattend_current_user', JSON.stringify(updated));

    if (isLiveFirebaseConfigured && auth.currentUser) {
      try {
        await updateDoc(doc(db, 'users', currentUser.uid), updates);
      } catch (e) {
        console.error('Failed to sync profile update to Firestore:', e);
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        currentOrg,
        loading,
        isLiveFirebase: isLiveFirebaseConfigured,
        loginWithEmail,
        registerUser,
        createOrganizationAndRegisterAdmin,
        resetPassword,
        loginAsDemoUser,
        logout,
        updateProfile,
        switchUserRole
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
