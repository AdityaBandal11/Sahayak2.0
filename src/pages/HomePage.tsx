import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import QRCode from 'qrcode';
import { 
  ShieldCheck, 
  ShieldAlert, 
  Smartphone, 
  QrCode, 
  MapPin, 
  Clock, 
  ArrowRight, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  Users, 
  Building, 
  GraduationCap, 
  Calendar, 
  Sparkles, 
  Layers, 
  Lock, 
  RefreshCw, 
  FileSpreadsheet, 
  Radio, 
  Terminal, 
  ChevronRight, 
  Sliders, 
  Check, 
  BookOpen, 
  UserCheck, 
  BarChart3, 
  ChevronDown,
  ExternalLink,
  Laptop
} from 'lucide-react';
import { calculateDistanceMeters } from '../lib/utils';
import { UserRole } from '../types';

export const HomePage: React.FC = () => {
  const { currentUser, loginAsDemoUser } = useAuth();
  const { courses, divisions, timetable, organizationUsers } = useData();
  const navigate = useNavigate();

  // -------------------------------------------------------------
  // Interactive Simulator State: Anti-Proxy Triad Engine
  // -------------------------------------------------------------
  const [activeScenario, setActiveScenario] = useState<'legit' | 'whatsapp' | 'canteen' | 'device_mismatch'>('legit');
  const [customDistance, setCustomDistance] = useState<number>(14);
  const [simulatedTokenAge, setSimulatedTokenAge] = useState<number>(2);
  const [deviceMismatchState, setDeviceMismatchState] = useState<boolean>(false);
  const [liveQrDataUrl, setLiveQrDataUrl] = useState<string>('');
  const [tokenCountdown, setTokenCountdown] = useState<number>(5);
  const [liveTokenId, setLiveTokenId] = useState<string>(() => `sec_hmac_${Math.random().toString(36).substring(2, 9)}`);
  const [activePersonaTab, setActivePersonaTab] = useState<'faculty' | 'student' | 'hod' | 'principal'>('faculty');
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);

  // Maximum allowed classroom boundary
  const GEOFENCE_RADIUS_METERS = 35;

  // Real-time Dynamic QR code regeneration simulating live classroom projection
  useEffect(() => {
    const timer = setInterval(() => {
      setTokenCountdown((prev) => {
        if (prev <= 1) {
          const nextId = `sec_hmac_${Math.random().toString(36).substring(2, 9)}`;
          setLiveTokenId(nextId);
          return 5;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Update dynamic QR preview image when token updates
  useEffect(() => {
    const payload = JSON.stringify({
      session: 'sess_live_demo_101',
      token: liveTokenId,
      expiresAt: Date.now() + tokenCountdown * 1000,
      hallCoords: { lat: 18.52043, lng: 73.85674 }
    });

    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF'
      }
    }).then(url => setLiveQrDataUrl(url)).catch(() => {});
  }, [liveTokenId, tokenCountdown]);

  // Adjust parameters when clicking a preset scenario
  const applyScenario = (key: 'legit' | 'whatsapp' | 'canteen' | 'device_mismatch') => {
    setActiveScenario(key);
    switch (key) {
      case 'legit':
        setCustomDistance(14);
        setSimulatedTokenAge(2);
        setDeviceMismatchState(false);
        break;
      case 'whatsapp':
        setCustomDistance(14);
        setSimulatedTokenAge(18); // Token expired (TTL is 5s)
        setDeviceMismatchState(false);
        break;
      case 'canteen':
        setCustomDistance(195); // 195m > 35m perimeter
        setSimulatedTokenAge(2);
        setDeviceMismatchState(false);
        break;
      case 'device_mismatch':
        setCustomDistance(11);
        setSimulatedTokenAge(2);
        setDeviceMismatchState(true); // Scanning from classmate's phone
        break;
    }
  };

  // Compute live verification checks for the sandbox
  const isQrValid = simulatedTokenAge <= 5;
  const isGeofenceValid = customDistance <= GEOFENCE_RADIUS_METERS;
  const isDeviceValid = !deviceMismatchState;
  const isAttendanceGranted = isQrValid && isGeofenceValid && isDeviceValid;

  const handleLaunchDemo = (role: UserRole) => {
    loginAsDemoUser(role);
    setDemoMenuOpen(false);
    if (role === 'admin') navigate('/admin');
    else if (role === 'dept_admin') navigate('/dept-admin');
    else if (role === 'teacher') navigate('/teacher');
    else navigate('/student');
  };

  const getDashboardPath = () => {
    if (!currentUser) return '/login';
    if (currentUser.role === 'admin') return '/admin';
    if (currentUser.role === 'dept_admin' || currentUser.isHOD) return '/dept-admin';
    if (currentUser.role === 'teacher') return '/teacher';
    return '/student';
  };

  return (
    <div className="min-h-screen bg-background text-navy-900 font-sans selection:bg-teal-100 selection:text-teal-900">
      
      {/* ------------------------------------------------------------- */}
      {/* Editorial Sticky Navigation Bar */}
      {/* ------------------------------------------------------------- */}
      <header className="sticky top-0 z-40 bg-surface/90 backdrop-blur-md border-b border-warm-300">
        {currentUser && (
          <div className="bg-navy-900 text-warm-100 text-xs py-1.5 px-4 text-center flex items-center justify-center gap-2 border-b border-navy-800">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Logged in as <strong>{currentUser.fullName}</strong> ({currentUser.role.toUpperCase()})</span>
            <button
              onClick={() => navigate(getDashboardPath())}
              className="ml-2 font-semibold text-primary hover:text-primary-light hover:underline inline-flex items-center gap-1"
            >
              <span>Go to Your Console</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Logo & Academic Edition Badge */}
          <div className="flex items-center gap-3">
            <Link to="/" className="flex items-center gap-2.5 group">
              <img
                src="/sahayak-logo.jpg"
                alt="Sahayak"
                className="h-9 w-9 rounded-lg object-contain bg-white p-0.5 border border-warm-200 shadow-subtle"
              />
              <div>
                <span className="font-extrabold text-base tracking-tight text-navy-900">SAHAYAK</span>
                <span className="hidden sm:inline-block ml-2 text-[10px] font-mono uppercase bg-warm-200 text-navy-600 px-1.5 py-0.5 rounded border border-warm-300 font-medium">
                  Anti-Proxy Runtime
                </span>
              </div>
            </Link>
          </div>

          {/* Desktop Navigation Anchors */}
          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-navy-700">
            <a href="#triad-defense" className="hover:text-primary transition-colors">Triad Defense</a>
            <a href="#interactive-simulator" className="hover:text-primary transition-colors flex items-center gap-1">
              <span>Interactive Simulator</span>
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            </a>
            <a href="#comparison" className="hover:text-primary transition-colors">Vulnerability Matrix</a>
            <a href="#workflows" className="hover:text-primary transition-colors">Role Workflows</a>
            <a href="#timetable-routine" className="hover:text-primary transition-colors">Routine Engine</a>
          </nav>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2.5">
            {/* Quick Demo Selector Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setDemoMenuOpen(!demoMenuOpen)}
                className="px-3 py-1.5 rounded-lg border border-warm-400 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all"
                aria-expanded={demoMenuOpen}
              >
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">1-Click Demos</span>
                <span className="sm:hidden">Demos</span>
                <ChevronDown className="h-3 w-3 text-navy-500" />
              </button>

              {demoMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-surface rounded-xl border border-warm-300 shadow-elevated p-2 z-50 animate-fade-in text-left">
                  <div className="px-2 py-1 text-[10px] font-mono uppercase text-navy-500 font-bold border-b border-warm-200 mb-1">
                    Select Test Persona
                  </div>
                  <button
                    onClick={() => handleLaunchDemo('teacher')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg hover:bg-warm-100 text-navy-800 flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="font-semibold text-navy-900">Prof. Ananya Sharma</div>
                      <div className="text-[10px] text-navy-500">Teacher & Class Incharge</div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-warm-200 text-navy-700">Faculty</span>
                  </button>
                  <button
                    onClick={() => handleLaunchDemo('student')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg hover:bg-warm-100 text-navy-800 flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="font-semibold text-navy-900">Aarav Patel</div>
                      <div className="text-[10px] text-navy-500">Third Year • Div A (22CS042)</div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-teal-50 text-teal-800">Student</span>
                  </button>
                  <button
                    onClick={() => handleLaunchDemo('dept_admin')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg hover:bg-warm-100 text-navy-800 flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="font-semibold text-navy-900">Dr. Rajesh Mehta</div>
                      <div className="text-[10px] text-navy-500">HOD Computer Engineering</div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-50 text-purple-800">HOD</span>
                  </button>
                  <button
                    onClick={() => handleLaunchDemo('admin')}
                    className="w-full px-2.5 py-2 text-xs rounded-lg hover:bg-warm-100 text-navy-800 flex items-center justify-between text-left"
                  >
                    <div>
                      <div className="font-semibold text-navy-900">Dr. Rajeshwari Kulkarni</div>
                      <div className="text-[10px] text-navy-500">Principal / Institute Dean</div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-50 text-amber-900">Dean</span>
                  </button>
                </div>
              )}
            </div>

            {currentUser ? (
              <button
                onClick={() => navigate(getDashboardPath())}
                className="px-3.5 py-1.5 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all"
              >
                <span>Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-1.5 rounded-lg hover:bg-warm-200 text-navy-800 text-xs font-semibold transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/onboarding"
                  className="px-3.5 py-1.5 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <span>College Setup</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------------------------------------- */}
      {/* Hero Section: Technical, Concrete & Uncluttered */}
      {/* ------------------------------------------------------------- */}
      <section className="pt-12 sm:pt-20 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto space-y-5">
          {/* Eyebrow Pill */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-warm-200 border border-warm-300 text-navy-700 text-xs font-mono font-medium">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span>ACADEMIC ATTENDANCE RUNTIME • BUILT FOR HIGHER EDUCATION</span>
          </div>

          {/* Main Headline */}
          <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold text-navy-900 tracking-tight leading-[1.12]">
            Zero-Proxy Classroom Attendance.
            <span className="block text-primary mt-1 font-serif font-normal italic">
              Guaranteed by Physical Triad Defense.
            </span>
          </h1>

          {/* Concise Subtitle */}
          <p className="text-sm sm:text-base text-navy-600 max-w-2xl mx-auto leading-relaxed">
            Eliminates forwarded WhatsApp QR screenshots, friend proxy roll calls, and 15 minutes of manual paper calling per lecture. Seamlessly integrated with division timetables, department HODs, and student mobile browsers.
          </p>

          {/* Primary Action Buttons */}
          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <a
              href="#interactive-simulator"
              className="px-5 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-warm-50 text-xs sm:text-sm font-bold shadow-subtle inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <Terminal className="h-4 w-4 text-primary" />
              <span>Test The Anti-Proxy Sandbox</span>
              <ArrowRight className="h-4 w-4" />
            </a>

            <Link
              to="/onboarding"
              className="px-5 py-3 rounded-xl bg-surface hover:bg-warm-100 text-navy-900 text-xs sm:text-sm font-bold border border-warm-300 shadow-subtle inline-flex items-center gap-2 transition-all"
            >
              <Building className="h-4 w-4 text-navy-500" />
              <span>Deploy College Roster Free</span>
            </Link>
          </div>

          {/* Core Hardware & Protocol Metric Badges */}
          <div className="pt-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-w-3xl mx-auto text-left">
            <div className="p-3 bg-surface rounded-xl border border-warm-300 shadow-subtle">
              <span className="text-[10px] font-mono text-navy-500 uppercase block font-semibold">QR Rolling Window</span>
              <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-0.5 flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-primary" />
                <span>5-Second TTL</span>
              </div>
              <span className="text-[10px] text-navy-500 mt-0.5 block">Zero screenshot forwarding</span>
            </div>

            <div className="p-3 bg-surface rounded-xl border border-warm-300 shadow-subtle">
              <span className="text-[10px] font-mono text-navy-500 uppercase block font-semibold">Classroom Geofence</span>
              <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-0.5 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary" />
                <span>35m Radius</span>
              </div>
              <span className="text-[10px] text-navy-500 mt-0.5 block">Sub-meter Haversine GPS</span>
            </div>

            <div className="p-3 bg-surface rounded-xl border border-warm-300 shadow-subtle">
              <span className="text-[10px] font-mono text-navy-500 uppercase block font-semibold">Device Identity</span>
              <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-0.5 flex items-center gap-1.5">
                <Smartphone className="h-3.5 w-3.5 text-primary" />
                <span>1-Device Lock</span>
              </div>
              <span className="text-[10px] text-navy-500 mt-0.5 block">Cryptographic hardware bind</span>
            </div>

            <div className="p-3 bg-surface rounded-xl border border-warm-300 shadow-subtle">
              <span className="text-[10px] font-mono text-navy-500 uppercase block font-semibold">App Store Dependency</span>
              <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-0.5 flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                <span>Zero Installs</span>
              </div>
              <span className="text-[10px] text-navy-500 mt-0.5 block">PWA runs in Mobile Browser</span>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* Interactive Anti-Proxy Sandbox: Prove It Live */}
      {/* ------------------------------------------------------------- */}
      <section id="interactive-simulator" className="py-16 bg-warm-100 border-y border-warm-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-primary font-mono text-xs font-bold uppercase tracking-wider mb-1">
                <Terminal className="h-3.5 w-3.5" />
                <span>Live Verification Sandbox</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
                Simulate Real-World Attendance Attacks
              </h2>
              <p className="text-xs sm:text-sm text-navy-600 max-w-xl mt-1">
                Test how the 3-layer security engine validates each check-in attempt against classroom perimeter, token freshness, and student hardware binding.
              </p>
            </div>

            {/* Quick Scenario Preset Buttons */}
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyScenario('legit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  activeScenario === 'legit'
                    ? 'bg-navy-900 text-white border-navy-900 shadow-subtle'
                    : 'bg-surface text-navy-700 border-warm-300 hover:bg-warm-200'
                }`}
              >
                1. Legitimate Scan
              </button>
              <button
                type="button"
                onClick={() => applyScenario('whatsapp')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  activeScenario === 'whatsapp'
                    ? 'bg-navy-900 text-white border-navy-900 shadow-subtle'
                    : 'bg-surface text-navy-700 border-warm-300 hover:bg-warm-200'
                }`}
              >
                2. WhatsApp Photo
              </button>
              <button
                type="button"
                onClick={() => applyScenario('canteen')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  activeScenario === 'canteen'
                    ? 'bg-navy-900 text-white border-navy-900 shadow-subtle'
                    : 'bg-surface text-navy-700 border-warm-300 hover:bg-warm-200'
                }`}
              >
                3. Remote Canteen
              </button>
              <button
                type="button"
                onClick={() => applyScenario('device_mismatch')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                  activeScenario === 'device_mismatch'
                    ? 'bg-navy-900 text-white border-navy-900 shadow-subtle'
                    : 'bg-surface text-navy-700 border-warm-300 hover:bg-warm-200'
                }`}
              >
                4. Classmate's Phone
              </button>
            </div>
          </div>

          {/* Interactive Split Simulator Console */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 bg-surface rounded-2xl border border-warm-300 shadow-elevated overflow-hidden">
            
            {/* Left Arena: Live Classroom Projector Screen */}
            <div className="lg:col-span-5 bg-navy-950 p-6 sm:p-8 flex flex-col justify-between text-white relative">
              <div className="space-y-2">
                <div className="flex items-center justify-between border-b border-navy-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
                    <span className="font-mono text-xs font-bold text-warm-200 uppercase tracking-wider">
                      Hall 304 Projector Screen
                    </span>
                  </div>
                  <span className="text-[10px] font-mono bg-navy-800 text-teal-300 px-2 py-0.5 rounded border border-navy-700">
                    COMP TE-A • LECTURE 03
                  </span>
                </div>
                <p className="text-[11px] text-navy-400">
                  Rotating cryptographic token broadcast on lecture hall projector.
                </p>
              </div>

              {/* Dynamic QR Display with Live Laser Sweep */}
              <div className="my-6 flex flex-col items-center justify-center">
                <div className="p-3 bg-white rounded-xl shadow-2xl relative border-2 border-navy-700">
                  {liveQrDataUrl ? (
                    <img 
                      src={liveQrDataUrl} 
                      alt="Classroom Rotating QR" 
                      className="w-44 h-44 sm:w-48 sm:h-48 block"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center">
                      <QrCode className="h-12 w-12 text-navy-400 animate-spin" />
                    </div>
                  )}

                  {/* Corner Target Reticles */}
                  <div className="absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 border-primary" />
                  <div className="absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 border-primary" />
                  <div className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 border-primary" />
                  <div className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 border-primary" />
                </div>

                {/* Rotating Countdown Bar */}
                <div className="mt-4 w-full max-w-[220px] space-y-1 text-center">
                  <div className="flex items-center justify-between text-[11px] font-mono text-warm-300">
                    <span className="flex items-center gap-1">
                      <RefreshCw className="h-3 w-3 text-primary animate-spin" />
                      <span>Next Rotation:</span>
                    </span>
                    <strong className="text-teal-300 font-bold">{tokenCountdown}s</strong>
                  </div>
                  <div className="w-full bg-navy-800 rounded-full h-1.5 overflow-hidden">
                    <div 
                      className="bg-primary h-full transition-all duration-1000 ease-linear rounded-full"
                      style={{ width: `${(tokenCountdown / 5) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Live Technical Diagnostic Footprint */}
              <div className="p-3 rounded-lg bg-navy-900 border border-navy-800 font-mono text-[10px] space-y-1 text-navy-400">
                <div className="flex justify-between">
                  <span>ACTIVE_TOKEN:</span>
                  <span className="text-warm-200">{liveTokenId}</span>
                </div>
                <div className="flex justify-between">
                  <span>LECTERN_COORDS:</span>
                  <span className="text-warm-200">18.5204° N, 73.8567° E</span>
                </div>
                <div className="flex justify-between">
                  <span>MAX_RADIUS:</span>
                  <span className="text-warm-200">35.0 Meters</span>
                </div>
              </div>
            </div>

            {/* Right Arena: Student Verification Inspection Panel */}
            <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between space-y-6">
              
              {/* Header with Evaluation Verdict */}
              <div className="flex items-start justify-between border-b border-warm-200 pb-4">
                <div>
                  <span className="text-[11px] font-mono uppercase text-navy-500 font-bold">
                    Incoming Check-in Payload Analysis
                  </span>
                  <h3 className="text-lg font-bold text-navy-900 mt-0.5">
                    Student Client Inspection
                  </h3>
                </div>

                <div className="text-right">
                  {isAttendanceGranted ? (
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 font-mono font-bold text-xs border border-emerald-300 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>VERIFIED &bull; PRESENT</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-900 font-mono font-bold text-xs border border-rose-300 inline-flex items-center gap-1.5">
                      <XCircle className="h-4 w-4 text-rose-600" />
                      <span>REJECTED &bull; PROXY ATTEMPT</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Interactive Inspector Controls */}
              <div className="space-y-4">
                
                {/* 1. Geofence Distance Slider */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <MapPin className="h-4 w-4 text-primary" />
                      <span>1. GPS Distance to Classroom Lectern:</span>
                    </div>
                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                      isGeofenceValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {customDistance} meters ({isGeofenceValid ? 'Inside < 35m' : 'BREACH > 35m'})
                    </span>
                  </div>

                  <input
                    type="range"
                    min="2"
                    max="220"
                    value={customDistance}
                    onChange={(e) => {
                      setCustomDistance(Number(e.target.value));
                      setActiveScenario('legit'); // Switch to manual
                    }}
                    className="w-full accent-primary h-2 bg-warm-300 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[10px] font-mono text-navy-500">
                    <span>Podium (0m)</span>
                    <span className="text-emerald-700 font-bold">Class Boundary (35m)</span>
                    <span>Corridor (80m)</span>
                    <span>Canteen (200m)</span>
                  </div>
                </div>

                {/* 2. Token Freshness Selector */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <Clock className="h-4 w-4 text-primary" />
                      <span>2. Scanned QR Token Age (Screenshot Protection):</span>
                    </div>
                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                      isQrValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {simulatedTokenAge}s old ({isQrValid ? 'Fresh' : 'EXPIRED STALE'})
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setSimulatedTokenAge(2)}
                      className={`py-1.5 px-3 text-xs rounded-lg font-medium border text-left transition-all ${
                        simulatedTokenAge <= 5 
                          ? 'bg-surface border-teal-500 text-navy-900 shadow-sm' 
                          : 'bg-warm-100 border-warm-300 text-navy-600'
                      }`}
                    >
                      <div className="font-bold">Scanned from Live Screen</div>
                      <div className="text-[10px] text-navy-500">Age: 2 seconds (Valid &le; 5s)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimulatedTokenAge(24)}
                      className={`py-1.5 px-3 text-xs rounded-lg font-medium border text-left transition-all ${
                        simulatedTokenAge > 5 
                          ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-sm' 
                          : 'bg-warm-100 border-warm-300 text-navy-600'
                      }`}
                    >
                      <div className="font-bold">WhatsApp Shared Image</div>
                      <div className="text-[10px] text-navy-500">Age: 24s (Expired / Stale Token)</div>
                    </button>
                  </div>
                </div>

                {/* 3. Physical Device Hardware Fingerprint */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <Smartphone className="h-4 w-4 text-primary" />
                      <span>3. Student Hardware Binding:</span>
                    </div>
                    <span className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                      isDeviceValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                    }`}>
                      {isDeviceValid ? 'Authorized Phone' : 'MISMATCH &bull; Classmate Phone'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDeviceMismatchState(false)}
                      className={`py-1.5 px-3 text-xs rounded-lg font-medium border text-left transition-all ${
                        !deviceMismatchState 
                          ? 'bg-surface border-teal-500 text-navy-900 shadow-sm' 
                          : 'bg-warm-100 border-warm-300 text-navy-600'
                      }`}
                    >
                      <div className="font-bold">Student's Registered Device</div>
                      <div className="text-[10px] text-navy-500 font-mono">Bound: OnePlus 12 (Android 14)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeviceMismatchState(true)}
                      className={`py-1.5 px-3 text-xs rounded-lg font-medium border text-left transition-all ${
                        deviceMismatchState 
                          ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-sm' 
                          : 'bg-warm-100 border-warm-300 text-navy-600'
                      }`}
                    >
                      <div className="font-bold">Friend's Phone (Proxy Attempt)</div>
                      <div className="text-[10px] text-navy-500 font-mono">Unknown Device Token</div>
                    </button>
                  </div>
                </div>

              </div>

              {/* Audit Diagnostic Output Message */}
              <div className={`p-3.5 rounded-xl border text-xs font-mono space-y-1 ${
                isAttendanceGranted 
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-950' 
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}>
                <div className="flex items-center justify-between font-bold">
                  <span>SECURITY_VERDICT:</span>
                  <span>{isAttendanceGranted ? '200 OK • RECORDED' : '403 FORBIDDEN • REJECTED'}</span>
                </div>
                <p className="text-[11px] leading-relaxed">
                  {isAttendanceGranted ? (
                    "✓ Physical in-presence confirmed. Haversine distance is within lectern radius (14m <= 35m). Cryptographic HMAC token is fresh (2s). Device fingerprint matches student Aarav Patel's registered primary smartphone."
                  ) : !isGeofenceValid ? (
                    `✕ GEOFENCE BREACH: Student location is ${customDistance}m away from the classroom lectern (exceeds 35m maximum threshold). Attendance mark blocked.`
                  ) : !isQrValid ? (
                    `✕ STALE TOKEN REJECTION: QR token is ${simulatedTokenAge}s old (5s TTL expired). Screenshot forwarding or photo transmission detected and thwarted.`
                  ) : (
                    "✕ DEVICE FINGERPRINT MISMATCH: Single-device binding policy active. Account is permanently linked to another phone. Students cannot mark attendance on a friend's phone."
                  )}
                </p>
              </div>

            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* The Anti-Proxy Triad: Deep Technical Breakdown */}
      {/* ------------------------------------------------------------- */}
      <section id="triad-defense" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="text-xs font-mono uppercase text-primary font-bold tracking-wider">
            Architecture Blueprint
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
            The 3-Layer Physical Triad Defense
          </h2>
          <p className="text-xs sm:text-sm text-navy-600">
            Unlike basic QR scanners or paper sheets, SmartAttend mathematically enforces that the student is physically present in the specific hall during the specific lecture slot.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Layer 1: Ephemeral Dynamic QR */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 transition-all">
            <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold">
              <QrCode className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-navy-500 uppercase font-semibold">Layer 01 &bull; Optical Security</span>
              <h3 className="text-base font-bold text-navy-900">
                5-Second Rotating HMAC QR
              </h3>
            </div>
            <p className="text-xs text-navy-600 leading-relaxed">
              The teacher projects an ephemeral QR code that re-hashes every 5 seconds. If a student takes a picture and texts it to an absent roommate on WhatsApp, the token expires before the picture finishes uploading.
            </p>
            <ul className="text-xs space-y-2 pt-2 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Zero WhatsApp screenshot forwarding</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Optimized contrast for large lecture projectors</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Offline cryptographic fallback algorithm</span>
              </li>
            </ul>
          </div>

          {/* Layer 2: Haversine Classroom Geofencing */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 transition-all">
            <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold">
              <MapPin className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-navy-500 uppercase font-semibold">Layer 02 &bull; Geospatial Boundary</span>
              <h3 className="text-base font-bold text-navy-900">
                35m Haversine Perimeter
              </h3>
            </div>
            <p className="text-xs text-navy-600 leading-relaxed">
              When the camera detects the QR code, the browser computes spherical trigonometric distance between the student's GPS chip and the teacher's lectern coordinates. Scans outside the room are rejected.
            </p>
            <ul className="text-xs space-y-2 pt-2 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Prevents cafeteria & hostel scanning</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Ephemeral GPS (only checked at instant of scan)</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Zero background battery drain or user tracking</span>
              </li>
            </ul>
          </div>

          {/* Layer 3: Hardware Device Binding */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 transition-all">
            <div className="h-12 w-12 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 flex items-center justify-center font-bold">
              <Smartphone className="h-6 w-6 text-primary" />
            </div>
            <div className="space-y-1">
              <span className="text-[10px] font-mono text-navy-500 uppercase font-semibold">Layer 03 &bull; Hardware Locking</span>
              <h3 className="text-base font-bold text-navy-900">
                1-Student = 1-Device Binding
              </h3>
            </div>
            <p className="text-xs text-navy-600 leading-relaxed">
              On the first login, each student account is cryptographically bound to their physical device token. A student cannot bring 3 phones or switch accounts on their friend's phone to check in absent classmates.
            </p>
            <ul className="text-xs space-y-2 pt-2 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Eliminates buddy-punching completely</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Official transfer workflow if student buys new phone</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Department faculty approval on device changes</span>
              </li>
            </ul>
          </div>

        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* Comparative Vulnerability Matrix (Honest Technical Table) */}
      {/* ------------------------------------------------------------- */}
      <section id="comparison" className="py-16 bg-warm-200/60 border-y border-warm-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono uppercase text-navy-500 font-bold">Vulnerability Analysis</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              Why Traditional Attendance Breaks Down
            </h2>
            <p className="text-xs sm:text-sm text-navy-600">
              An engineering audit comparing legacy paper sheets, static QR Google forms, biometric sensors, and the SmartAttend Triad.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left bg-surface rounded-xl border border-warm-300 shadow-subtle text-xs overflow-hidden">
              <thead className="bg-warm-100/80 font-mono text-navy-700 uppercase border-b border-warm-300 text-[11px]">
                <tr>
                  <th className="p-4 font-bold">Exploit Vector</th>
                  <th className="p-4 text-rose-800">Paper Roll Sheets</th>
                  <th className="p-4 text-rose-800">Static QR / Forms</th>
                  <th className="p-4 text-amber-800">Fingerprint Scanners</th>
                  <th className="p-4 text-teal-900 bg-teal-50/80 font-bold">SmartAttend Triad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200 text-navy-700">
                <tr>
                  <td className="p-4 font-bold text-navy-900">
                    WhatsApp Photo Sharing
                  </td>
                  <td className="p-4 text-navy-600">N/A (Physical)</td>
                  <td className="p-4 text-rose-700 font-medium">❌ 100% Vulnerable. 1 student shares photo, 50 check in from bed.</td>
                  <td className="p-4 text-navy-600">N/A (Physical)</td>
                  <td className="p-4 bg-teal-50/50 font-bold text-emerald-800">✓ Thwarted. 5-sec QR TTL expires before photo sends.</td>
                </tr>
                <tr>
                  <td className="p-4 font-bold text-navy-900">
                    Buddy Punching (Classmate Proxy)
                  </td>
                  <td className="p-4 text-rose-700 font-medium">❌ Frequent. Friend signs initials in empty roll box.</td>
                  <td className="p-4 text-rose-700 font-medium">❌ Frequent. Friend fills student ID on their phone.</td>
                  <td className="p-4 text-emerald-800 font-medium">✓ Protected by biometric fingerprint.</td>
                  <td className="p-4 bg-teal-50/50 font-bold text-emerald-800">✓ Thwarted. 1-Student = 1-Device hardware lock.</td>
                </tr>
                <tr>
                  <td className="p-4 font-bold text-navy-900">
                    Remote Scanning (Canteen / Hostel)
                  </td>
                  <td className="p-4 text-emerald-800">✓ Must be in room to sign.</td>
                  <td className="p-4 text-rose-700 font-medium">❌ Massive breach. Anyone with the URL marks present.</td>
                  <td className="p-4 text-emerald-800">✓ Must be at physical scanner.</td>
                  <td className="p-4 bg-teal-50/50 font-bold text-emerald-800">✓ Thwarted. 35m GPS perimeter rejects outside scans.</td>
                </tr>
                <tr>
                  <td className="p-4 font-bold text-navy-900">
                    Lecture Time Lost Per Hour
                  </td>
                  <td className="p-4 text-rose-700 font-medium">❌ 12 to 15 minutes of teacher lecture time lost.</td>
                  <td className="p-4 text-navy-600">~ 2 minutes</td>
                  <td className="p-4 text-rose-700 font-medium">❌ 10 mins of student hallway queuing bottlenecks.</td>
                  <td className="p-4 bg-teal-50/50 font-bold text-emerald-800">✓ &lt; 30 seconds total. Entire class scans simultaneously.</td>
                </tr>
                <tr>
                  <td className="p-4 font-bold text-navy-900">
                    Hardware & Maintenance Cost
                  </td>
                  <td className="p-4 text-navy-600">Paper registers & printing costs.</td>
                  <td className="p-4 text-navy-600">Free, but zero integrity.</td>
                  <td className="p-4 text-rose-700 font-medium">❌ High capital expense ($1,000s/hall) + broken sensors.</td>
                  <td className="p-4 bg-teal-50/50 font-bold text-emerald-800">✓ Zero new hardware. Uses hall projector + phone browsers.</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* Role Workflows: Full Product Capability Matrix */}
      {/* ------------------------------------------------------------- */}
      <section id="workflows" className="py-20 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto space-y-12">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-mono uppercase text-primary font-bold">Purpose-Built Experiences</span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
            Tailored For Every Campus Stakeholder
          </h2>
          <p className="text-xs sm:text-sm text-navy-600">
            SmartAttend provides dedicated, purpose-built interfaces for the 4 core tiers of academic operations.
          </p>
        </div>

        {/* Tab Selection */}
        <div className="flex justify-center">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 p-1 bg-warm-200 rounded-xl border border-warm-300 max-w-2xl w-full">
            <button
              type="button"
              onClick={() => setActivePersonaTab('faculty')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all ${
                activePersonaTab === 'faculty'
                  ? 'bg-surface text-navy-900 shadow-subtle'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              1. Professor / Faculty
            </button>
            <button
              type="button"
              onClick={() => setActivePersonaTab('student')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all ${
                activePersonaTab === 'student'
                  ? 'bg-surface text-navy-900 shadow-subtle'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              2. Student
            </button>
            <button
              type="button"
              onClick={() => setActivePersonaTab('hod')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all ${
                activePersonaTab === 'hod'
                  ? 'bg-surface text-navy-900 shadow-subtle'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              3. Department HOD
            </button>
            <button
              type="button"
              onClick={() => setActivePersonaTab('principal')}
              className={`py-2 px-3 text-xs font-bold rounded-lg transition-all ${
                activePersonaTab === 'principal'
                  ? 'bg-surface text-navy-900 shadow-subtle'
                  : 'text-navy-600 hover:text-navy-900'
              }`}
            >
              4. Institute Principal
            </button>
          </div>
        </div>

        {/* Persona Active Showcase Card */}
        <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated p-6 sm:p-10 max-w-5xl mx-auto">
          {activePersonaTab === 'faculty' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-teal-50 text-teal-800 px-2 py-0.5 rounded border border-teal-200 font-bold">
                  Faculty Console Overview
                </span>
                <h3 className="text-2xl font-bold text-navy-900">
                  Launch Attendance in 1 Click From Today's Routine
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  No need to manually enter course titles or rosters. SmartAttend automatically detects your active lecture slot from the master division timetable.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>Full-Screen Projector Mode:</strong> Big, crisp rotating QR visible from the back row of a 120-seat hall.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>Live Roster Counter:</strong> Watch live head-count update in real-time as students scan.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>Immediate Manual Overrides:</strong> Mark late arrivals, medical leaves, or lab duties with audit logs.</span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => handleLaunchDemo('teacher')}
                    className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-subtle"
                  >
                    <span>Test Drive Professor Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Realistic Mockup UI */}
              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 font-sans space-y-3 shadow-sm">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <div className="font-bold text-navy-900">Today's Lecture Schedule</div>
                  <span className="font-mono text-[10px] text-teal-800 bg-teal-100 px-1.5 py-0.5 rounded">MONDAY ROUTINE</span>
                </div>
                <div className="p-3 bg-surface rounded-lg border border-teal-300 shadow-subtle space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-navy-900">Database Management Systems</span>
                    <span className="font-mono text-[10px] bg-primary text-white px-2 py-0.5 rounded font-bold">10:00 - 11:00 AM</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-navy-500 font-mono">
                    <span>Third Year &bull; Div A (Room 304)</span>
                    <span className="text-emerald-700 font-bold">48 / 62 Scanned (77%)</span>
                  </div>
                  <div className="w-full bg-warm-200 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-primary h-full w-[77%]" />
                  </div>
                </div>
                <div className="p-3 bg-surface rounded-lg border border-warm-200 text-xs flex items-center justify-between opacity-80">
                  <div>
                    <div className="font-semibold text-navy-800">Advanced Computer Networks</div>
                    <div className="text-[10px] text-navy-500 font-mono">Final Year &bull; Div B &bull; 02:00 PM</div>
                  </div>
                  <span className="font-mono text-[10px] bg-warm-200 px-2 py-0.5 rounded text-navy-700">Scheduled</span>
                </div>
              </div>
            </div>
          )}

          {activePersonaTab === 'student' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-teal-50 text-teal-800 px-2 py-0.5 rounded border border-teal-200 font-bold">
                  Student Portal Overview
                </span>
                <h3 className="text-2xl font-bold text-navy-900">
                  Zero App Installs. Instant Browser QR Check-in.
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Students simply navigate to the campus portal URL on Chrome or Safari, tap "Scan QR", and check into their assigned division period in under 2 seconds.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>75% Mandatory Threshold Monitor:</strong> Real-time progress bar alerting students before they become defaulters.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>Tamper-Proof Absence Ledger:</strong> Complete chronological log of attended, absent, and excused sessions.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span><strong>Single-Device Security Screen:</strong> Clear notification if student attempts to log in from someone else's phone.</span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => handleLaunchDemo('student')}
                    className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-subtle"
                  >
                    <span>Test Drive Student Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Realistic Student UI Mockup */}
              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 font-sans space-y-3 shadow-sm">
                <div className="p-3.5 bg-surface rounded-xl border border-warm-200 shadow-subtle space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-navy-900">Aarav Patel</div>
                      <div className="text-[10px] font-mono text-navy-500">Roll: 22CS042 &bull; Computer Engg Div A</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-mono font-bold">
                      Overall: 84.6%
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-navy-700">Database Management Systems</span>
                      <span className="font-mono font-bold text-emerald-700">88% (22/25)</span>
                    </div>
                    <div className="w-full bg-warm-200 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-emerald-600 h-full w-[88%]" />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-semibold text-navy-700">Operating Systems & Kernels</span>
                      <span className="font-mono font-bold text-amber-700">72% &bull; Defaulter Warning</span>
                    </div>
                    <div className="w-full bg-warm-200 h-1.5 rounded-full overflow-hidden">
                      <div className="bg-amber-500 h-full w-[72%]" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePersonaTab === 'hod' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-purple-50 text-purple-800 px-2 py-0.5 rounded border border-purple-200 font-bold">
                  Department Head (HOD) Authority
                </span>
                <h3 className="text-2xl font-bold text-navy-900">
                  Full Oversight of Department Routines & Integrity
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  The HOD dashboard allows department leaders to organize academic divisions, assign faculty class teachers, supervise daily lecture conduct rates, and review student device change requests.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
                    <span><strong>FE / SE / TE / BE Division Management:</strong> Map courses and faculty allocations across divisions.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
                    <span><strong>Device Binding Authorization Queue:</strong> Approve or reject student phone change requests with audit logs.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-purple-700 shrink-0 mt-0.5" />
                    <span><strong>Department Routine Health:</strong> See which scheduled lectures were conducted vs missed in real-time.</span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => handleLaunchDemo('dept_admin')}
                    className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-subtle"
                  >
                    <span>Test Drive HOD Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Realistic HOD Mockup */}
              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 font-sans space-y-3 shadow-sm">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <span className="font-bold text-navy-900">Department Routine Monitoring</span>
                  <span className="text-[10px] font-mono bg-purple-100 text-purple-900 px-2 py-0.5 rounded font-bold">COMP DEPT</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-surface border border-warm-200">
                    <div className="text-[10px] text-navy-500 font-mono">Today's Lectures</div>
                    <div className="text-base font-bold text-navy-900">18 Scheduled</div>
                    <span className="text-[10px] text-emerald-700 font-semibold">14 Conducted (78%)</span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface border border-warm-200">
                    <div className="text-[10px] text-navy-500 font-mono">Device Transfer Queue</div>
                    <div className="text-base font-bold text-amber-900">2 Pending</div>
                    <span className="text-[10px] text-navy-500">Requires Teacher Review</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePersonaTab === 'principal' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-amber-50 text-amber-900 px-2 py-0.5 rounded border border-amber-300 font-bold">
                  Executive Dean / Principal View
                </span>
                <h3 className="text-2xl font-bold text-navy-900">
                  Campus-Wide Compliance & Accreditation Readiness
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Institutional leaders get macro-level analytics across all academic departments, faculty punctuality metrics, student attendance defaulter lists, and NAAC/NBA compliance exports.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span><strong>Department Benchmarking:</strong> Compare attendance compliance across Engineering, Science, and Arts.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span><strong>6-Step Onboarding Wizard:</strong> Set up an entire 4,000-student university with divisions and faculty in minutes.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                    <span><strong>Automated Default Notifications:</strong> Trigger official warning notices for students falling below criteria.</span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    onClick={() => handleLaunchDemo('admin')}
                    className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center gap-1.5 shadow-subtle"
                  >
                    <span>Test Drive Principal Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Realistic Principal Mockup */}
              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 font-sans space-y-3 shadow-sm">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <span className="font-bold text-navy-900">Institutional Executive Summary</span>
                  <span className="text-[10px] font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold">APEX INSTITUTE</span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-navy-900">Computer Engineering</div>
                      <div className="text-[10px] text-navy-500">6 Divisions &bull; 420 Students</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">87.4% Avg</span>
                  </div>
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-navy-900">Information Technology</div>
                      <div className="text-[10px] text-navy-500">4 Divisions &bull; 280 Students</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">85.1% Avg</span>
                  </div>
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center">
                    <div>
                      <div className="font-bold text-navy-900">Mechanical Engineering</div>
                      <div className="text-[10px] text-navy-500">4 Divisions &bull; 240 Students</div>
                    </div>
                    <span className="font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded">74.2% (Review)</span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* Timetable & Academic Routine Engine */}
      {/* ------------------------------------------------------------- */}
      <section id="timetable-routine" className="py-16 bg-warm-100 border-y border-warm-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono uppercase text-primary font-bold">Integrated Schedule</span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              Classroom Attendance Tied to Real Timetables
            </h2>
            <p className="text-xs sm:text-sm text-navy-600">
              Attendance does not happen in isolation. SmartAttend structures sessions directly from the college's master weekly routine.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit">
                <Calendar className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">1-Click Slot Initiation</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                When lecture starts at 10:00 AM, the teacher simply clicks "Launch QR" on their timetable slot. Subject, division, hall number, and roster load automatically.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Division & Batch Scoping</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Supports full theory lectures (Division A: 60 students) as well as practical laboratory batches (Batch B1, B2: 20 students) with independent attendance records.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit">
                <Sparkles className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Extra & Compensatory Lectures</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Schedule makeup classes outside regular routine hours. Automatically updates student notifications and records without overwriting standard timetable templates.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-warm-100 text-primary w-fit">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Instant Excel / CSV Exports</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Download university-ready monthly attendance sheets formatted with roll numbers, total lectures conducted, and percentage calculations in 1 click.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* 1-Click Launchpad & Bottom Call-to-Action */}
      {/* ------------------------------------------------------------- */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center space-y-8">
        <div className="p-8 sm:p-12 rounded-3xl bg-navy-900 text-white shadow-2xl space-y-6 relative overflow-hidden border border-navy-800">
          
          <div className="space-y-3 relative z-10 max-w-2xl mx-auto">
            <span className="text-[11px] font-mono uppercase text-teal-400 font-bold tracking-widest">
              Ready in 3 Minutes
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-warm-50">
              Upgrade Your College to Zero-Proxy Attendance Today
            </h2>
            <p className="text-xs sm:text-sm text-navy-300 leading-relaxed">
              Join dozens of university departments replacing paper registers with the SmartAttend physical triad runtime. Zero hardware investment required.
            </p>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-center gap-3 relative z-10">
            <Link
              to="/onboarding"
              className="px-6 py-3.5 rounded-xl bg-primary hover:bg-primary-hover text-white text-xs sm:text-sm font-bold shadow-subtle inline-flex items-center gap-2 transition-all active:scale-95"
            >
              <Building className="h-4 w-4" />
              <span>Launch College Setup Wizard</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              to="/login"
              className="px-6 py-3.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-warm-100 text-xs sm:text-sm font-bold border border-navy-700 shadow-subtle inline-flex items-center gap-2 transition-all"
            >
              <span>Faculty & Student Sign In</span>
            </Link>
          </div>

          <div className="pt-6 border-t border-navy-800 text-[11px] font-mono text-navy-400 flex flex-wrap items-center justify-center gap-6 relative z-10">
            <span>&bull; Free for University Departments</span>
            <span>&bull; Offline Firebase & LocalStorage Sync</span>
            <span>&bull; Works on Any Smartphone Browser</span>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------- */}
      {/* Editorial Footer */}
      {/* ------------------------------------------------------------- */}
      <footer className="bg-surface border-t border-warm-300 py-10 px-4 sm:px-6 lg:px-8 text-xs text-navy-600">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/sahayak-logo.jpg"
              alt="Sahayak"
              className="h-7 w-7 rounded object-contain bg-white p-0.5 border border-warm-200"
            />
            <span className="font-extrabold text-navy-900">SAHAYAK</span>
            <span className="text-warm-400">/</span>
            <span className="text-navy-500 font-mono text-[11px]">Sahayak Academic Project Platform</span>
          </div>

          <div className="flex items-center gap-4 text-[11px] font-mono text-navy-500">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Security Engine Operational</span>
            </span>
            <span>&bull;</span>
            <Link to="/onboarding" className="hover:text-primary transition-colors">Onboarding Wizard</Link>
            <span>&bull;</span>
            <Link to="/login" className="hover:text-primary transition-colors">Sign In Portal</Link>
          </div>
        </div>
      </footer>

    </div>
  );
};
