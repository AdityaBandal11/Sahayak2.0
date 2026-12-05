import React, { useState, useEffect } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { 
  Play, 
  MapPin, 
  Navigation, 
  AlertCircle,
  AlertTriangle,
  Loader2,
  ArrowLeft
} from 'lucide-react';
import { GeoLocationConfig } from '../../types';

export const TakeAttendance: React.FC = () => {
  const [searchParams] = useSearchParams();
  const preselectedCourseId = searchParams.get('courseId');
  const preselectedTopic = searchParams.get('topic');
  const navigate = useNavigate();

  const { currentUser } = useAuth();
  const { 
    courses, 
    subjectAllocations, 
    divisions, 
    startAttendanceSession
  } = useData();

  const todayDateStr = new Date().toISOString().slice(0, 10);

  // Resolve courses taught by this faculty member
  const myAllocations = subjectAllocations.filter(a => 
    a.teacherId === currentUser?.uid || 
    (currentUser?.email && a.teacherEmail === currentUser.email)
  );
  const allocatedCourseIds = new Set(myAllocations.map(a => a.courseId));

  const authorizedCourses = courses.filter(c => 
    c.teacherId === currentUser?.uid || 
    (currentUser?.fullName && c.teacherName === currentUser.fullName) ||
    allocatedCourseIds.has(c.id)
  );

  const initialCourseId = (preselectedCourseId && authorizedCourses.some(c => c.id === preselectedCourseId))
    ? preselectedCourseId 
    : (authorizedCourses[0]?.id || '');

  const [selectedCourseId, setSelectedCourseId] = useState<string>(initialCourseId);
  const [selectedDivisionId, setSelectedDivisionId] = useState<string>('');
  const [selectedBatch, setSelectedBatch] = useState<string>('All');
  const [lectureTopic, setLectureTopic] = useState<string>(preselectedTopic || '');
  const [refreshInterval, setRefreshInterval] = useState<3 | 5>(3);

  // Keep selectedCourseId in sync once authorized courses load
  useEffect(() => {
    if (!selectedCourseId && authorizedCourses.length > 0) {
      setSelectedCourseId(authorizedCourses[0].id);
    }
  }, [authorizedCourses, selectedCourseId]);

  // Geofencing state
  const [enableGeofence, setEnableGeofence] = useState<boolean>(false);
  const [geoRadius, setGeoRadius] = useState<number>(50);
  const [locationName, setLocationName] = useState<string>('Main Classroom / Hall');
  const [currentCoords, setCurrentCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [detectingLocation, setDetectingLocation] = useState<boolean>(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  // Execution state
  const [isStarting, setIsStarting] = useState<boolean>(false);
  const [startError, setStartError] = useState<string | null>(null);

  const detectLocation = () => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }

    setDetectingLocation(true);
    setGeoError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCurrentCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
        setDetectingLocation(false);
      },
      (err) => {
        setGeoError(`Unable to retrieve location: ${err.message}. Please allow location access in your browser.`);
        setDetectingLocation(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      setStartError('Please log in before starting an attendance session.');
      return;
    }

    const courseToStart = selectedCourseId || authorizedCourses[0]?.id;
    if (!courseToStart) {
      setStartError('No courses found. Please create a course first before starting attendance.');
      return;
    }

    if (enableGeofence && !currentCoords) {
      setGeoError('Classroom GPS coordinates are required when Geofencing is enabled. Tap "Refresh GPS" to acquire location, or toggle off geofencing.');
      return;
    }

    setIsStarting(true);
    setStartError(null);

    try {
      let geofenceConfig: GeoLocationConfig | undefined;
      if (enableGeofence && currentCoords) {
        geofenceConfig = {
          enabled: true,
          latitude: currentCoords.lat,
          longitude: currentCoords.lng,
          radiusMeters: geoRadius,
          locationName: locationName.trim() || 'Classroom Hall'
        };
      }

      const selectedCourse = authorizedCourses.find(c => c.id === courseToStart);
      const newSession = await startAttendanceSession(
        courseToStart,
        currentUser.uid,
        lectureTopic.trim() || selectedCourse?.courseName || 'Lecture Session',
        refreshInterval,
        geofenceConfig,
        selectedDivisionId || undefined,
        selectedBatch || 'All',
        {
          sessionCategory: 'regular',
          lectureDate: todayDateStr
        }
      );

      navigate(`/teacher/live-session?sessionId=${newSession.id}`);
    } catch (err: any) {
      console.error('Failed to start attendance session:', err);
      setStartError(err.message || 'Unable to start session. Please try again.');
      setIsStarting(false);
    }
  };

  if (authorizedCourses.length === 0) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4 text-center space-y-5">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-100 flex items-center justify-center text-amber-700 border border-amber-200">
          <AlertTriangle className="h-8 w-8" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-navy-900">
            No Courses Found
          </h1>
          <p className="text-xs text-navy-600 max-w-md mx-auto leading-relaxed">
            You do not currently have any courses in your roster. Create a course first to launch a live QR attendance session.
          </p>
        </div>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/teacher/courses"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold transition-colors"
          >
            <span>Go to My Courses</span>
          </Link>
          <Link
            to="/teacher"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-surface border border-warm-300 text-navy-800 text-xs font-semibold hover:bg-warm-100 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* 1. Header */}
      <div className="border-b border-warm-300 pb-4">
        <div className="flex items-center justify-between gap-3 mb-2">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-primary font-semibold">
              ATTENDANCE DISPATCH
            </span>
            <span className="text-xs text-navy-400">&bull;</span>
            <span className="text-[11px] font-mono text-teal-800 font-medium">
              Live QR &amp; Geofencing
            </span>
          </div>

          <Link
            to="/teacher"
            className="text-xs text-navy-600 hover:text-navy-900 inline-flex items-center gap-1 font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-navy-900">
          Launch Live Attendance Session
        </h1>
        <p className="text-xs text-navy-600 mt-1">
          Generate dynamic rotating QR codes and optional GPS geofencing for your lecture session.
        </p>
      </div>

      {startError && (
        <div className="p-3.5 rounded-lg bg-red-50 border border-red-300 text-red-900 text-xs flex items-center gap-2">
          <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          <span>{startError}</span>
        </div>
      )}

      {/* 2. Configuration Form */}
      <div className="bg-surface rounded-xl border border-warm-300 p-6 shadow-subtle">
        <form onSubmit={handleStart} className="space-y-5">
          {/* Course Selector */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-navy-700 block">
                Select Course <span className="text-red-500">*</span>
              </label>
              <span className="text-[10px] font-mono text-teal-700 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                {authorizedCourses.length} Courses
              </span>
            </div>
            <select
              value={selectedCourseId}
              onChange={e => setSelectedCourseId(e.target.value)}
              className="w-full px-3 py-2.5 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary font-medium"
              required
            >
              {authorizedCourses.map(c => (
                <option key={c.id} value={c.id}>
                  {c.courseCode} — {c.courseName}
                </option>
              ))}
            </select>
          </div>

          {/* Division & Batch Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-navy-700 block mb-1">
                Target Division (Optional)
              </label>
              <select
                value={selectedDivisionId}
                onChange={e => setSelectedDivisionId(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary"
              >
                <option value="">All Divisions / General</option>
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
                value={selectedBatch}
                onChange={e => setSelectedBatch(e.target.value)}
                className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs bg-surface text-navy-900 focus:outline-none focus:border-primary"
              >
                <option value="All">Full Class (All Students)</option>
                <option value="Batch 1">Batch 1</option>
                <option value="Batch 2">Batch 2</option>
                <option value="Batch 3">Batch 3</option>
                <option value="Batch 4">Batch 4</option>
              </select>
            </div>
          </div>

          {/* Lecture Topic */}
          <div>
            <label className="text-xs font-semibold text-navy-700 block mb-1.5">
              Lecture Topic or Unit Description (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Distributed Consensus & Paxos Protocol Overview"
              value={lectureTopic}
              onChange={e => setLectureTopic(e.target.value)}
              className="w-full px-3 py-2 min-h-[44px] rounded-lg border border-warm-300 text-xs text-navy-900 focus:outline-none focus:border-primary"
            />
          </div>

          {/* QR Refresh Configuration */}
          <div>
            <label className="text-xs font-semibold text-navy-700 block mb-1.5">
              Anti-Proxy QR Refresh Interval
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label 
                className={`p-3 min-h-[46px] rounded-lg border flex items-center justify-between cursor-pointer transition-all ${
                  refreshInterval === 3 
                    ? 'border-primary bg-teal-50/50 text-navy-900 font-semibold ring-1 ring-primary/20' 
                    : 'border-warm-300 bg-surface text-navy-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="interval"
                    checked={refreshInterval === 3}
                    onChange={() => setRefreshInterval(3)}
                    className="accent-primary"
                  />
                  <span className="text-xs">3 Seconds (Standard)</span>
                </div>
                <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-warm-200">High Security</span>
              </label>

              <label 
                className={`p-3 min-h-[46px] rounded-lg border flex items-center justify-between cursor-pointer transition-all ${
                  refreshInterval === 5 
                    ? 'border-primary bg-teal-50/50 text-navy-900 font-semibold ring-1 ring-primary/20' 
                    : 'border-warm-300 bg-surface text-navy-600'
                }`}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="interval"
                    checked={refreshInterval === 5}
                    onChange={() => setRefreshInterval(5)}
                    className="accent-primary"
                  />
                  <span className="text-xs">5 Seconds</span>
                </div>
                <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-warm-200">Large Hall</span>
              </label>
            </div>
          </div>

          {/* Geofencing Configuration Section */}
          <div className="p-4 rounded-lg bg-warm-100/70 border border-warm-300 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary" />
                <span className="text-xs font-semibold text-navy-900">
                  GPS Classroom Geofencing
                </span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableGeofence}
                  onChange={e => {
                    setEnableGeofence(e.target.checked);
                    if (e.target.checked && !currentCoords) {
                      detectLocation();
                    }
                  }}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-warm-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-warm-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
              </label>
            </div>

            {enableGeofence ? (
              <div className="space-y-3 pt-2 border-t border-warm-200">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-navy-700 block mb-1">
                      Hall / Room Name
                    </label>
                    <input
                      type="text"
                      value={locationName}
                      onChange={e => setLocationName(e.target.value)}
                      placeholder="e.g. Lab 402 or Main Auditorium"
                      className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs text-navy-900 bg-surface focus:outline-none focus:border-primary"
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-semibold text-navy-700 block mb-1">
                      Allowed Radius
                    </label>
                    <select
                      value={geoRadius}
                      onChange={e => setGeoRadius(Number(e.target.value))}
                      className="w-full px-2.5 py-1.5 rounded border border-warm-300 text-xs text-navy-900 bg-surface focus:outline-none focus:border-primary"
                    >
                      <option value={30}>30 meters (Strict Classroom)</option>
                      <option value={50}>50 meters (Standard Hall)</option>
                      <option value={100}>100 meters (Auditorium / Building)</option>
                      <option value={200}>200 meters (Campus Wing)</option>
                    </select>
                  </div>
                </div>

                <div className="p-2.5 rounded bg-surface border border-warm-200 flex items-center justify-between text-xs">
                  <div>
                    {currentCoords ? (
                      <div className="font-mono text-xs text-teal-800">
                        <span className="font-bold">✓ Coordinates Locked:</span> {currentCoords.lat.toFixed(5)}, {currentCoords.lng.toFixed(5)}
                      </div>
                    ) : (
                      <span className="text-navy-500 text-xs italic">Coordinates not yet acquired</span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={detectLocation}
                    disabled={detectingLocation}
                    className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[36px] rounded bg-warm-200 hover:bg-warm-300 text-navy-800 text-xs font-semibold transition-colors"
                  >
                    <Navigation className="h-3 w-3 text-primary" />
                    <span>{detectingLocation ? 'Locating...' : 'Refresh GPS'}</span>
                  </button>
                </div>

                {geoError && (
                  <div className="p-2 bg-rose-50 border border-rose-200 rounded text-rose-800 text-xs flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                    <span>{geoError}</span>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-navy-500">
                Disabled. Attendance can be marked from any location within the QR rotation window.
              </p>
            )}
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={isStarting || (!selectedCourseId && authorizedCourses.length === 0)}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 min-h-[44px] rounded-lg bg-primary hover:bg-primary-hover active:bg-primary-dark text-white text-xs font-bold shadow-subtle transition-all active:scale-95 disabled:opacity-50"
            >
              {isStarting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Initializing Live QR Session...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Attendance &amp; Project QR</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
