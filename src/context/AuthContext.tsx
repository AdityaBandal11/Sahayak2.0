import React, { createContext, useContext, useState, useEffect } from 'react';
import { Organization, UserProfile, UserRole } from '../types';
import { INITIAL_ORGANIZATION } from '../data/initialData';
import { 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut, 
  onAuthStateChanged,
  sendPasswordResetEmail
} from 'firebase/auth';
import { 
  collection,
  doc, 
  getDoc,
  getDocs,
  query,
  setDoc, 
  updateDoc,
  where
} from 'firebase/firestore';
import { auth, db, isLiveFirebaseConfigured } from '../config/firebase';

interface AuthContextType {
  currentUser: UserProfile | null;
  currentOrg: Organization | null;
  loading: boolean;
  isLiveFirebase: boolean;
  loginWithEmail: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  registerUser: (
    email: string, 
    pass: string, 
    profileData: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
    orgCode?: string
  ) => Promise<{ success: boolean; error?: string }>;
  registerInstituteAndUser: (params: {
    instituteName: string;
    instituteCode: string;
    city?: string;
    email: string;
    password: string;
    fullName: string;
    role: UserRole;
    department: string;
    idNumber: string;
    semester?: string;
  }) => Promise<{ success: boolean; error?: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; error?: string }>;
  loginAsDemoUser: (role: UserRole) => void;
  logout: () => Promise<void>;
  updateProfile: (updates: Partial<UserProfile>) => Promise<void>;
  switchUserRole: (role: UserRole) => void;
}

export const DEMO_TEACHER: UserProfile = {
  uid: 'teacher_prof_sharma',
  fullName: 'Dr. Alok Sharma',
  email: 'alok.sharma@college.edu',
  role: 'teacher',
  organizationId: INITIAL_ORGANIZATION.id,
  organizationCode: INITIAL_ORGANIZATION.code,
  organizationName: INITIAL_ORGANIZATION.name,
  facultyId: 'FAC-CS-104',
  department: 'Computer Science & Engineering',
  createdAt: '2024-01-10T10:00:00Z',
  updatedAt: '2024-01-10T10:00:00Z'
};

export const DEMO_STUDENT: UserProfile = {
  uid: 'student_aarav_patel',
  fullName: 'Aarav Patel',
  email: 'aarav.cs22@college.edu',
  role: 'student',
  organizationId: INITIAL_ORGANIZATION.id,
  organizationCode: INITIAL_ORGANIZATION.code,
  organizationName: INITIAL_ORGANIZATION.name,
  studentId: '22CS042',
  department: 'Computer Science & Engineering',
  semester: '6th Semester',
  academicYear: '2024-2025',
  createdAt: '2024-01-15T11:30:00Z',
  updatedAt: '2024-01-15T11:30:00Z'
};

const getLocalOrganizations = (): Organization[] => {
  try {
    const saved = localStorage.getItem('smartattend_organizations');
    if (saved) {
      const parsed: Organization[] = JSON.parse(saved);
      if (!parsed.some(o => o.code === INITIAL_ORGANIZATION.code)) {
        return [INITIAL_ORGANIZATION, ...parsed];
      }
      return parsed;
    }
  } catch {}
  return [INITIAL_ORGANIZATION];
};

const saveLocalOrganization = (org: Organization) => {
  const list = getLocalOrganizations();
  const next = [org, ...list.filter(o => o.id !== org.id && o.code !== org.code)];
  localStorage.setItem('smartattend_organizations', JSON.stringify(next));
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(() => {
    if (isLiveFirebaseConfigured) {
      const saved = localStorage.getItem('smartattend_current_user');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (!parsed.uid.startsWith('teacher_prof_') && !parsed.uid.startsWith('student_aarav_')) {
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
      } catch {}
    }
    return INITIAL_ORGANIZATION;
  });

  const [loading, setLoading] = useState<boolean>(isLiveFirebaseConfigured);

  useEffect(() => {
    if (!isLiveFirebaseConfigured) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userDoc = await getDoc(doc(db, 'users', firebaseUser.uid));
          if (userDoc.exists()) {
            const profile = userDoc.data() as UserProfile;
            setCurrentUser(profile);
            localStorage.setItem('smartattend_current_user', JSON.stringify(profile));
            if (profile.organizationId) {
              const orgDoc = await getDoc(doc(db, 'organizations', profile.organizationId));
              if (orgDoc.exists()) {
                const org = orgDoc.data() as Organization;
                setCurrentOrg(org);
                localStorage.setItem('smartattend_current_org', JSON.stringify(org));
              }
            }
          }
        } catch (e) {
          console.error('Failed to fetch Firestore user profile:', e);
        }
      } else {
        const saved = localStorage.getItem('smartattend_current_user');
        if (saved && !saved.includes('teacher_prof_') && !saved.includes('student_aarav_')) {
          setCurrentUser(null);
          localStorage.removeItem('smartattend_current_user');
        }
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const findOrganizationByCode = async (code: string): Promise<Organization | null> => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return null;

    const localMatch = getLocalOrganizations().find(o => o.code.toUpperCase() === cleanCode);
    if (isLiveFirebaseConfigured) {
      try {
        const q = query(collection(db, 'organizations'), where('code', '==', cleanCode));
        const snap = await getDocs(q);
        if (!snap.empty) {
          const org = snap.docs[0].data() as Organization;
          saveLocalOrganization(org);
          return org;
        }
      } catch (err) {
        console.warn('Firestore organization lookup notice:', err);
      }
    }
    return localMatch || null;
  };

  const loginWithEmail = async (email: string, pass: string) => {
    if (!isLiveFirebaseConfigured) {
      return { success: false, error: 'Live Firebase is not configured. Use demo login or configure .env.' };
    }
    try {
      setLoading(true);
      const cred = await signInWithEmailAndPassword(auth, email, pass);
      const userDoc = await getDoc(doc(db, 'users', cred.user.uid));
      if (userDoc.exists()) {
        const profile = userDoc.data() as UserProfile;
        setCurrentUser(profile);
        localStorage.setItem('smartattend_current_user', JSON.stringify(profile));

        if (profile.organizationId) {
          try {
            const orgDoc = await getDoc(doc(db, 'organizations', profile.organizationId));
            if (orgDoc.exists()) {
              const org = orgDoc.data() as Organization;
              setCurrentOrg(org);
              localStorage.setItem('smartattend_current_org', JSON.stringify(org));
            }
          } catch {}
        }
        return { success: true };
      }
      return { success: false, error: 'User authenticated, but no profile document found in Firestore.' };
    } catch (err: any) {
      return { success: false, error: err.message || 'Login failed.' };
    } finally {
      setLoading(false);
    }
  };

  const registerUser = async (
    email: string, 
    pass: string, 
    profileData: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>,
    orgCode?: string
  ) => {
    try {
      setLoading(true);
      let resolvedOrg: Organization = INITIAL_ORGANIZATION;
      if (orgCode && orgCode.trim()) {
        const found = await findOrganizationByCode(orgCode);
        if (!found) {
          return { success: false, error: `Institute code "${orgCode.trim().toUpperCase()}" not found. Please verify the code or register a new institute.` };
        }
        resolvedOrg = found;
      }

      let uid = `user_${Date.now()}`;
      if (isLiveFirebaseConfigured) {
        const cred = await createUserWithEmailAndPassword(auth, email, pass);
        uid = cred.user.uid;
      }

      const newProfile: UserProfile = {
        ...profileData,
        uid,
        email,
        organizationId: resolvedOrg.id,
        organizationCode: resolvedOrg.code,
        organizationName: resolvedOrg.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'users', uid), newProfile);
      }

      setCurrentUser(newProfile);
      setCurrentOrg(resolvedOrg);
      localStorage.setItem('smartattend_current_user', JSON.stringify(newProfile));
      localStorage.setItem('smartattend_current_org', JSON.stringify(resolvedOrg));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Registration failed.' };
    } finally {
      setLoading(false);
    }
  };

  const registerInstituteAndUser = async ({
    instituteName,
    instituteCode,
    city,
    email,
    password,
    fullName,
    role,
    department,
    idNumber,
    semester
  }: {
    instituteName: string;
    instituteCode: string;
    city?: string;
    email: string;
    password: string;
    fullName: string;
    role: UserRole;
    department: string;
    idNumber: string;
    semester?: string;
  }) => {
    try {
      setLoading(true);
      const cleanCode = instituteCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
      if (!cleanCode) {
        return { success: false, error: 'Please provide a valid alphanumeric institute code.' };
      }

      const existing = await findOrganizationByCode(cleanCode);
      if (existing) {
        return { success: false, error: `Institute code "${cleanCode}" is already registered. Use "Join Institute" instead.` };
      }

      let uid = `user_${Date.now()}`;
      if (isLiveFirebaseConfigured) {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        uid = cred.user.uid;
      }

      const orgId = `org_${cleanCode.toLowerCase()}_${Date.now()}`;
      const newOrg: Organization = {
        id: orgId,
        code: cleanCode,
        name: instituteName.trim(),
        ...(city?.trim() ? { city: city.trim() } : {}),
        createdAt: new Date().toISOString()
      };

      const newProfile: UserProfile = {
        uid,
        fullName: fullName.trim(),
        email: email.trim(),
        role,
        organizationId: newOrg.id,
        organizationCode: newOrg.code,
        organizationName: newOrg.name,
        department: department.trim(),
        ...(role === 'student'
          ? { studentId: idNumber.trim().toUpperCase(), semester: semester || '6th Semester' }
          : { facultyId: idNumber.trim().toUpperCase() }),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      if (isLiveFirebaseConfigured) {
        await setDoc(doc(db, 'organizations', orgId), newOrg);
        await setDoc(doc(db, 'users', uid), newProfile);
      }

      saveLocalOrganization(newOrg);
      setCurrentOrg(newOrg);
      setCurrentUser(newProfile);
      localStorage.setItem('smartattend_current_org', JSON.stringify(newOrg));
      localStorage.setItem('smartattend_current_user', JSON.stringify(newProfile));
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err.message || 'Institute registration failed.' };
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
    const user = role === 'teacher' ? DEMO_TEACHER : DEMO_STUDENT;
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
        registerInstituteAndUser,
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
