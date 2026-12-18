export type UserRole = 'teacher' | 'student' | 'admin' | 'dept_admin';

export type YearOfStudy = 'First Year' | 'Second Year' | 'Third Year' | 'Fourth Year';

export interface DepartmentInfo {
  id: string;
  name: string;
  code: string;
  headOfDepartment?: string;
}

export interface Department {
  id: string; // e.g. "dept_comp"
  organizationId: string;
  organizationCode?: string;
  name: string; // e.g. "Computer Engineering"
  code: string; // e.g. "COMP"
  hodJoinCode?: string; // e.g. "TCOER25-COMP-HOD" (grants HOD authority)
  facultyJoinCode?: string; // e.g. "TCOER25-COMP-FAC" (grants Faculty authority)
  hodId?: string; // Faculty UID
  hodName?: string;
  hodEmail?: string;
  createdAt?: string;
}

export interface Division {
  id: string; // e.g. "div_comp_te_a"
  organizationId: string;
  organizationCode?: string;
  departmentId: string;
  departmentCode: string;
  departmentName: string;
  yearOfStudy: YearOfStudy; // e.g. "Third Year"
  name: string; // e.g. "Division A"
  academicYear: string; // e.g. "2026–27"
  divisionCode?: string; // e.g. "COMP-TE-A"
  classTeacherId?: string;
  classTeacherName?: string;
  classTeacherEmail?: string;
  roomNumber?: string;
  capacity?: number;
  enrolledCount?: number;
  studentCount?: number;
  createdAt?: string;
}

export interface SubjectAllocation {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  departmentId?: string;
  departmentName?: string;
  academicYear?: string;
  yearOfStudy?: YearOfStudy;
  semester?: string;
  divisionId: string;
  divisionName?: string;
  batch?: string; // e.g. "All", "Batch 1", "Batch 2", etc.
  courseId: string;
  courseCode: string;
  courseName: string;
  teacherId: string;
  teacherName: string;
  teacherEmail?: string;
  weeklyHours?: number;
  assignedBy?: string;
  assignedAt?: string;
  status?: 'active' | 'archived';
}

export interface Organization {
  id: string; // e.g. "org_tcoer25"
  code: string; // e.g. "TCOER25" or "APEX101" (unique uppercase join code)
  name: string; // e.g. "Trinity College Of Engineering And Research"
  city?: string;
  address?: string;
  contactPhone?: string;
  adminEmail: string;
  adminName?: string;
  currentAcademicYear?: string; // e.g. "2026–27"
  departments?: string[]; // list of department names for legacy compatibility
  onboardingCompleted?: boolean;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  role: UserRole;
  organizationId?: string; // Links user to their institution
  organizationCode?: string; // Easy human-readable code
  organizationName?: string;
  studentId?: string; // Roll number for students
  facultyId?: string; // ID for teachers
  department: string;
  departmentId?: string;
  yearOfStudy?: YearOfStudy; // e.g. "Third Year"
  divisionId?: string; // Division mapping
  divisionName?: string; // e.g. "Division A"
  rollNo?: string; // e.g. "42" or "22CS042"
  designation?: string; // e.g. "Assistant Professor"
  isHOD?: boolean;
  isClassTeacher?: boolean;
  gfmTeacherId?: string; // Assigned Guardian Faculty Mentor UID
  gfmTeacherName?: string; // Assigned Guardian Faculty Mentor Name
  gfmAssignedAt?: string; // ISO timestamp when claimed into mentor batch
  phone?: string;
  semester?: string;
  academicYear?: string;
  avatarUrl?: string;
  profilePhoto?: string;
  // Single-Device Binding (1 Student = 1 Device)
  boundDeviceId?: string; // Persistent cryptographic client device token
  boundDeviceName?: string; // e.g. "Google Chrome on Android"
  boundDevicePlatform?: string; // e.g. "Android"
  boundAt?: string; // ISO string when device was linked
  deviceStatus?: 'active' | 'change_pending' | 'unlinked';
  createdAt: string;
  updatedAt: string;
}

export interface DeviceChangeRequest {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  studentUid: string;
  studentName: string;
  studentRollNo: string;
  studentEmail: string;
  department: string;
  departmentId?: string;
  divisionId?: string;
  divisionName?: string;
  batch?: string;
  yearOfStudy?: YearOfStudy;
  oldDeviceId?: string;
  oldDeviceName?: string;
  newDeviceId: string;
  newDeviceName: string;
  newDevicePlatform?: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedByTeacherId?: string;
  reviewedByTeacherName?: string;
  reviewedAt?: string;
  rejectionReason?: string;
}

export interface Course {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  courseCode: string;
  courseName: string;
  department: string;
  departmentId?: string;
  departmentCode?: string;
  yearOfStudy?: YearOfStudy;
  divisionId?: string;
  divisionName?: string;
  semester: string;
  academicYear: string;
  teacherId: string;
  teacherName: string;
  description: string;
  createdAt: string;
  status: 'active' | 'archived';
  enrolledCount?: number;
}

export interface EnrollmentRequest {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  studentId: string; // student's auth UID
  studentRollNo: string;
  studentName: string;
  studentEmail: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  teacherId: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedAt?: string;
  decisionReason?: string;
}

export interface CourseEnrollment {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  courseId: string;
  studentUid: string;
  studentName: string;
  studentRollNo: string;
  studentEmail: string;
  enrolledAt: string;
  status: 'active' | 'suspended';
}

export interface GeoLocationConfig {
  enabled: boolean;
  latitude: number;
  longitude: number;
  radiusMeters: number; // e.g. 50m, 100m, 200m
  locationName?: string;
}

export type LectureConductStatus = 
  | 'SCHEDULED' 
  | 'IN_PROGRESS' 
  | 'COMPLETED' 
  | 'NOT_CONDUCTED' 
  | 'CANCELLED' 
  | 'RESCHEDULED';

export type LectureSessionCategory = 'regular' | 'extra';

export interface AttendanceSession {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  departmentId?: string;
  departmentName?: string;
  academicYear?: string;
  yearOfStudy?: YearOfStudy;
  semester?: string;
  divisionId?: string;
  divisionName?: string;
  batch?: string;
  courseId: string;
  courseCode: string;
  courseName: string;
  teacherId: string;
  teacherName?: string;
  lectureTopic: string;
  startedAt: string;
  endedAt?: string;
  status: 'active' | 'paused' | 'ended';
  conductStatus?: LectureConductStatus;
  sessionCategory?: LectureSessionCategory;
  isExtraLecture?: boolean;
  timetableSlotId?: string;
  lectureDate?: string; // Format: YYYY-MM-DD
  scheduledStartTime?: string; // e.g. "09:15"
  scheduledEndTime?: string;   // e.g. "10:15"
  room?: string;
  cancellationReason?: string;
  rescheduledTo?: {
    date: string;
    startTime: string;
    endTime: string;
    room?: string;
    reason?: string;
  };
  qrRefreshIntervalSeconds: 3 | 5;
  currentQrToken?: string;
  tokenExpiresAt?: number;
  totalPresent?: number;
  createdAt: string;
  // Geofencing additions
  geofence?: GeoLocationConfig;
}

export interface AttendanceRecord {
  id: string; // usually session_{sessionId}_student_{studentUid}
  organizationId?: string;
  organizationCode?: string;
  sessionId: string;
  courseId: string;
  studentUid: string;
  studentName: string;
  studentRollNo: string;
  markedAt: string;
  status: 'present' | 'absent' | 'late' | 'excused';
  source: 'qr_scan' | 'manual_teacher';
  verified: boolean;
  studentCoordinates?: {
    latitude: number;
    longitude: number;
    distanceMeters?: number;
  };
  deviceId?: string;
  devicePlatform?: string;
}

export type DayOfWeek = 'Monday' | 'Tuesday' | 'Wednesday' | 'Thursday' | 'Friday' | 'Saturday';

export type SessionType = 'lecture' | 'practical' | 'break';

export interface DayScheduleConfig {
  dayOfWeek: DayOfWeek;
  isWorkingDay: boolean;
  holidayReason?: string;
}

export interface TimetableSlot {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  courseId?: string;
  courseCode?: string;
  courseName?: string;
  teacherId?: string;
  teacherName?: string;
  additionalTeacherIds?: string[]; // for practicals with multiple lab teachers
  additionalTeacherNames?: string[];
  dayOfWeek: DayOfWeek;
  sessionType: SessionType;
  startTime: string; // e.g. "09:15"
  endTime: string;   // e.g. "10:15"
  room?: string;      // e.g. "Hall 302" or "Lab 4"
  semester?: string;
  department: string;
  departmentId?: string;
  divisionId?: string;
  divisionName?: string;
  batch?: string;
  yearOfStudy?: YearOfStudy;
  academicYear?: string;
  status?: 'draft' | 'published';
  notes?: string;
}

// ============================================================================
// GFM (Guardian Faculty Member / Mentor) & Agentic AI Module Types
// ============================================================================

export type LeaveOdCategory = 'medical' | 'hackathon_od' | 'placement_od' | 'nss_ncc_sports' | 'family_emergency' | 'other';

export interface LeaveOdRequest {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  studentUid: string;
  studentName: string;
  studentRollNo: string;
  studentEmail: string;
  department?: string;
  departmentId?: string;
  divisionId?: string;
  divisionName?: string;
  category: LeaveOdCategory;
  fromDate: string; // YYYY-MM-DD
  toDate: string;   // YYYY-MM-DD
  reason: string;
  proofSummary?: string;
  affectedSlotIds?: string[];
  affectedLectureCount?: number;
  credibilityScore?: number; // 0-100 computed by agent
  credibilityNotes?: string[];
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedByTeacherId?: string;
  reviewedByTeacherName?: string;
  reviewedAt?: string;
  reviewerNotes?: string;
}

export type CounselingIssueCategory =
  | 'attendance_drop'
  | 'medical'
  | 'academic'
  | 'device_anomaly'
  | 'personal'
  | 'placement_od'
  | 'other';

export interface GfmCounselingLog {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  gfmTeacherId: string;
  gfmTeacherName: string;
  studentUid: string;
  studentName: string;
  studentRollNo: string;
  divisionId?: string;
  divisionName?: string;
  sessionDate: string; // YYYY-MM-DD
  startTime?: string;  // HH:MM
  endTime?: string;    // HH:MM
  issueCategory: CounselingIssueCategory;
  summaryNotes: string;
  actionAgreed: string;
  followUpDate?: string; // YYYY-MM-DD
  status: 'scheduled' | 'completed' | 'cancelled';
  createdByAgent?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export type AgentActionType =
  | 'parent_notice'
  | 'counseling_invite'
  | 'od_leave_approval'
  | 'hod_escalation'
  | 'device_risk_flag'
  | 'onboarding_nudge';

export type AgentActionStatus = 'pending_approval' | 'approved' | 'executed' | 'dismissed';

export type AgentSeverity = 'critical' | 'warning' | 'info';

export interface AgentActionDraftPayload {
  subject?: string;
  messageBody?: string;
  recipientEmail?: string;
  recipientLabel?: string; // e.g. "Parent / Guardian of Aarav Patel"
  suggestedDate?: string;  // YYYY-MM-DD
  suggestedStartTime?: string; // HH:MM
  suggestedEndTime?: string;   // HH:MM
  leaveRequestId?: string;
  deviceRequestId?: string;
  issueCategory?: CounselingIssueCategory;
  metricsSnapshot?: {
    currentPercentage?: number;
    maxAchievablePercentage?: number;
    lecturesNeededFor75?: number;
    velocityDropPct?: number;
    riskScore?: number;
  };
}

export interface AgentActionItem {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  gfmTeacherId: string;
  divisionId?: string;
  divisionName?: string;
  actionType: AgentActionType;
  severity: AgentSeverity;
  title: string;
  rationale: string; // Transparent reasoning shown to GFM
  targetStudentUid: string;
  targetStudentName: string;
  targetStudentRollNo: string;
  draftPayload: AgentActionDraftPayload;
  status: AgentActionStatus;
  executionResult?: string;
  createdAt: string;
  reviewedAt?: string;
  reviewedByTeacherId?: string;
  reviewedByTeacherName?: string;
}

export type OutreachDeliveryChannel = 'webhook' | 'emailjs' | 'mail_client';
export type OutreachDeliveryStatus = 'sent' | 'queued_for_client' | 'failed_fallback';

export interface GfmOutreachDispatch {
  id: string;
  organizationId?: string;
  organizationCode?: string;
  actionId?: string;
  actionType: AgentActionType;
  targetStudentUid: string;
  targetStudentName: string;
  targetStudentRollNo: string;
  recipientLabel: string;
  recipientEmail?: string;
  subject: string;
  messageBody: string;
  channel: OutreachDeliveryChannel;
  deliveryStatus: OutreachDeliveryStatus;
  deliveryNote?: string;
  sentByTeacherId: string;
  sentByTeacherName: string;
  sentAt: string;
}


