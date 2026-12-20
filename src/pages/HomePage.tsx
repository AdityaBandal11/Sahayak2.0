import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import QRCode from 'qrcode';
import {
  ShieldCheck,
  Smartphone,
  QrCode,
  MapPin,
  Clock,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Building,
  Calendar,
  Sparkles,
  Layers,
  RefreshCw,
  FileSpreadsheet,
  Terminal,
  Check,
  ChevronDown,
  Menu,
  X,
  Minus,
} from 'lucide-react';
import { UserRole } from '../types';

type ScenarioKey = 'legit' | 'whatsapp' | 'canteen' | 'device_mismatch';
type PersonaKey = 'faculty' | 'student' | 'hod' | 'principal';

const GEOFENCE_RADIUS_METERS = 35;

const DEMO_PERSONAS: Array<{
  role: UserRole;
  name: string;
  subtitle: string;
  badge: string;
  badgeClass: string;
}> = [
  {
    role: 'teacher',
    name: 'Prof. Ananya Sharma',
    subtitle: 'Teacher & Class Incharge',
    badge: 'Faculty',
    badgeClass: 'bg-warm-200 text-navy-700',
  },
  {
    role: 'student',
    name: 'Aarav Patel',
    subtitle: 'Third Year • Div A (22CS042)',
    badge: 'Student',
    badgeClass: 'bg-teal-50 text-teal-800',
  },
  {
    role: 'dept_admin',
    name: 'Dr. Rajesh Mehta',
    subtitle: 'HOD Computer Engineering',
    badge: 'HOD',
    badgeClass: 'bg-warm-200 text-navy-800',
  },
  {
    role: 'admin',
    name: 'Dr. Rajeshwari Kulkarni',
    subtitle: 'Principal / Institute Dean',
    badge: 'Dean',
    badgeClass: 'bg-amber-50 text-amber-900',
  },
];

const NAV_LINKS = [
  { href: '#triad-defense', label: 'Triad Defense' },
  { href: '#interactive-simulator', label: 'Simulator', highlight: true },
  { href: '#comparison', label: 'Comparison' },
  { href: '#workflows', label: 'Workflows' },
  { href: '#timetable-routine', label: 'Timetable' },
];

const COMPARISON_ROWS = [
  {
    vector: 'WhatsApp Photo Sharing',
    paper: { status: 'neutral', text: 'N/A (Physical sheet)' },
    staticQr: { status: 'bad', text: 'Vulnerable — 1 photo lets absent students mark from anywhere' },
    biometric: { status: 'neutral', text: 'N/A (Physical scanner)' },
    sahayak: { status: 'good', text: 'Thwarted — 5s rolling QR expires before upload' },
  },
  {
    vector: 'Buddy Punching (Proxy)',
    paper: { status: 'bad', text: 'Frequent — friends sign initials for absent peers' },
    staticQr: { status: 'bad', text: 'Frequent — friend submits roll number on their phone' },
    biometric: { status: 'good', text: 'Protected by fingerprint sensor' },
    sahayak: { status: 'good', text: 'Thwarted — 1-Student = 1-Device hardware lock' },
  },
  {
    vector: 'Remote Canteen / Hostel Scan',
    paper: { status: 'good', text: 'Must be physically in room' },
    staticQr: { status: 'bad', text: 'Open breach — anyone with link can submit' },
    biometric: { status: 'good', text: 'Must be at physical wall unit' },
    sahayak: { status: 'good', text: 'Thwarted — 35m Haversine GPS perimeter' },
  },
  {
    vector: 'Lecture Time Lost',
    paper: { status: 'bad', text: '12–15 mins of roll-call overhead' },
    staticQr: { status: 'neutral', text: '~2 mins' },
    biometric: { status: 'bad', text: '10+ mins of hallway queuing' },
    sahayak: { status: 'good', text: '< 30 seconds — whole class scans together' },
  },
  {
    vector: 'Hardware & Maintenance',
    paper: { status: 'neutral', text: 'Paper registers & manual entry' },
    staticQr: { status: 'neutral', text: 'Free, but zero integrity' },
    biometric: { status: 'bad', text: 'High hardware & sensor upkeep cost' },
    sahayak: { status: 'good', text: 'Zero new hardware — projector + phone browser' },
  },
] as const;

export const HomePage: React.FC = () => {
  const { currentUser, loginAsDemoUser } = useAuth();
  const navigate = useNavigate();

  // Interactive Anti-Proxy Simulator State
  const [activeScenario, setActiveScenario] = useState<ScenarioKey>('legit');
  const [customDistance, setCustomDistance] = useState<number>(14);
  const [simulatedTokenAge, setSimulatedTokenAge] = useState<number>(2);
  const [deviceMismatchState, setDeviceMismatchState] = useState<boolean>(false);
  const [liveQrDataUrl, setLiveQrDataUrl] = useState<string>('');
  const [tokenCountdown, setTokenCountdown] = useState<number>(5);
  const [liveTokenId, setLiveTokenId] = useState<string>(
    () => `sec_hmac_${Math.random().toString(36).substring(2, 9)}`
  );

  // UI Navigation & Tabs State
  const [activePersonaTab, setActivePersonaTab] = useState<PersonaKey>('faculty');
  const [demoMenuOpen, setDemoMenuOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const demoMenuRef = useRef<HTMLDivElement>(null);

  // Close demo dropdown on outside click or Escape key
  useEffect(() => {
    if (!demoMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (demoMenuRef.current && !demoMenuRef.current.contains(event.target as Node)) {
        setDemoMenuOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDemoMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [demoMenuOpen]);

  // Real-time Dynamic QR code regeneration simulating live classroom projection
  useEffect(() => {
    const timer = setInterval(() => {
      setTokenCountdown((prev) => {
        if (prev <= 1) {
          setLiveTokenId(`sec_hmac_${Math.random().toString(36).substring(2, 9)}`);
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
      hallCoords: { lat: 18.52043, lng: 73.85674 },
    });

    QRCode.toDataURL(payload, {
      width: 240,
      margin: 1,
      color: {
        dark: '#0F172A',
        light: '#FFFFFF',
      },
    })
      .then((url) => setLiveQrDataUrl(url))
      .catch(() => {});
  }, [liveTokenId, tokenCountdown]);

  const applyScenario = (key: ScenarioKey) => {
    setActiveScenario(key);
    switch (key) {
      case 'legit':
        setCustomDistance(14);
        setSimulatedTokenAge(2);
        setDeviceMismatchState(false);
        break;
      case 'whatsapp':
        setCustomDistance(14);
        setSimulatedTokenAge(18);
        setDeviceMismatchState(false);
        break;
      case 'canteen':
        setCustomDistance(195);
        setSimulatedTokenAge(2);
        setDeviceMismatchState(false);
        break;
      case 'device_mismatch':
        setCustomDistance(11);
        setSimulatedTokenAge(2);
        setDeviceMismatchState(true);
        break;
    }
  };

  const isQrValid = simulatedTokenAge <= 5;
  const isGeofenceValid = customDistance <= GEOFENCE_RADIUS_METERS;
  const isDeviceValid = !deviceMismatchState;
  const isAttendanceGranted = isQrValid && isGeofenceValid && isDeviceValid;

  const handleLaunchDemo = (role: UserRole) => {
    loginAsDemoUser(role);
    setDemoMenuOpen(false);
    setMobileNavOpen(false);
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
      {/* Sticky Navigation Header */}
      <header className="sticky top-0 z-40 bg-slate-100/95 md:bg-slate-100/90 md:backdrop-blur-sm border-b border-slate-300">
        {currentUser && (
          <div className="bg-navy-900 text-warm-100 text-xs py-2 px-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 border-b border-navy-800">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
            <span>
              Signed in as <strong>{currentUser.fullName}</strong> ({currentUser.role.toUpperCase()})
            </span>
            <button
              type="button"
              onClick={() => navigate(getDashboardPath())}
              className="font-semibold text-teal-300 hover:text-teal-200 hover:underline inline-flex items-center gap-1"
            >
              <span>Go to Console</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <img
              src="/sahayak-logo.svg"
              alt="Sahayak"
              className="h-8 w-auto object-contain"
            />
            <span className="hidden lg:inline-block text-[10px] font-mono uppercase bg-slate-200 text-navy-700 px-1.5 py-0.5 rounded border border-slate-300 font-semibold">
              SmartAttend
            </span>
          </Link>

          {/* Desktop Section Anchors */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-7 text-xs font-semibold text-navy-700">
            {NAV_LINKS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="hover:text-primary transition-colors duration-150 inline-flex items-center gap-1.5 py-1"
              >
                <span>{item.label}</span>
                {item.highlight && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
              </a>
            ))}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2">
            {/* 1-Click Demo Dropdown */}
            <div className="relative" ref={demoMenuRef}>
              <button
                type="button"
                onClick={() => setDemoMenuOpen((prev) => !prev)}
                className="px-2.5 sm:px-3 py-2 rounded-lg border border-warm-400 bg-surface hover:bg-warm-100 text-navy-800 text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-colors duration-150"
                aria-expanded={demoMenuOpen}
                aria-haspopup="menu"
              >
                <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                <span className="hidden sm:inline">1-Click Demos</span>
                <span className="sm:hidden">Demos</span>
                <ChevronDown
                  className={`h-3 w-3 text-navy-500 transition-transform duration-150 ${
                    demoMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {demoMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-64 bg-surface rounded-xl border border-warm-300 shadow-elevated p-2 z-50 text-left"
                >
                  <div className="px-2.5 py-1.5 text-[10px] font-mono uppercase text-navy-500 font-bold border-b border-warm-200 mb-1">
                    Select Test Persona
                  </div>
                  {DEMO_PERSONAS.map((persona) => (
                    <button
                      key={persona.role}
                      type="button"
                      role="menuitem"
                      onClick={() => handleLaunchDemo(persona.role)}
                      className="w-full px-2.5 py-2 text-xs rounded-lg hover:bg-warm-100 text-navy-800 flex items-center justify-between text-left transition-colors duration-150"
                    >
                      <div className="pr-2">
                        <div className="font-semibold text-navy-900">{persona.name}</div>
                        <div className="text-[11px] text-navy-500">{persona.subtitle}</div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 font-medium ${persona.badgeClass}`}
                      >
                        {persona.badge}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {currentUser ? (
              <button
                type="button"
                onClick={() => navigate(getDashboardPath())}
                className="px-3.5 py-2 rounded-lg bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-colors duration-150"
              >
                <span>Console</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to="/login"
                  className="px-3 py-2 rounded-lg hover:bg-warm-200 text-navy-800 text-xs font-semibold transition-colors duration-150"
                >
                  Sign In
                </Link>
                <Link
                  to="/onboarding"
                  className="px-3.5 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-xs font-semibold shadow-subtle inline-flex items-center gap-1.5 transition-colors duration-150"
                >
                  <span>College Setup</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {/* Mobile Menu Toggle */}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden p-2 rounded-lg border border-warm-300 bg-surface hover:bg-warm-100 text-navy-800 transition-colors duration-150"
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileNavOpen && (
          <div className="md:hidden border-t border-warm-300 bg-surface px-4 py-4 space-y-3">
            <nav className="grid grid-cols-2 gap-2">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileNavOpen(false)}
                  className="px-3 py-2.5 rounded-lg bg-warm-100 hover:bg-warm-200 text-xs font-semibold text-navy-800 flex items-center justify-between transition-colors duration-150"
                >
                  <span>{item.label}</span>
                  {item.highlight && <span className="h-1.5 w-1.5 rounded-full bg-primary" />}
                </a>
              ))}
            </nav>

            {!currentUser && (
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-warm-200">
                <Link
                  to="/login"
                  onClick={() => setMobileNavOpen(false)}
                  className="py-2.5 px-3 rounded-lg border border-warm-300 bg-surface text-center text-xs font-semibold text-navy-900"
                >
                  Sign In
                </Link>
                <Link
                  to="/onboarding"
                  onClick={() => setMobileNavOpen(false)}
                  className="py-2.5 px-3 rounded-lg bg-primary text-center text-xs font-semibold text-white inline-flex items-center justify-center gap-1"
                >
                  <span>College Setup</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section className="bg-slate-100 border-b border-slate-300 pt-10 sm:pt-16 lg:pt-20 pb-12 sm:pb-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto">
          <div className="text-center max-w-3xl mx-auto space-y-5">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface border border-slate-300 text-navy-700 text-[11px] sm:text-xs font-mono font-medium shadow-subtle">
              <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
              <span>ACADEMIC ATTENDANCE &amp; TIMETABLE PLATFORM</span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[54px] font-extrabold text-navy-900 tracking-tight leading-[1.12]">
              Zero-Proxy Classroom Attendance.
              <span className="block text-primary mt-1.5 font-serif font-normal italic">
                Verified by Physical Triad Defense.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-navy-600 max-w-2xl mx-auto leading-relaxed">
              Sahayak replaces paper roll calls and static QR links with rotating 5-second QR tokens, 35m GPS geofencing, and single-device binding—connected directly to division timetables, HOD oversight, and browser check-in.
            </p>

            <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <a
                href="#interactive-simulator"
                className="px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-subtle inline-flex items-center justify-center gap-2 transition-colors duration-150"
              >
                <Terminal className="h-4 w-4 text-teal-100 shrink-0" />
                <span>Test Anti-Proxy Sandbox</span>
                <ArrowRight className="h-4 w-4 shrink-0" />
              </a>

              <Link
                to="/onboarding"
                className="px-5 py-3 rounded-xl bg-surface hover:bg-slate-200/70 text-navy-900 text-sm font-bold border border-slate-300 shadow-subtle inline-flex items-center justify-center gap-2 transition-colors duration-150"
              >
                <Building className="h-4 w-4 text-primary shrink-0" />
                <span>Deploy College Roster</span>
              </Link>
            </div>

            {/* Core Protocol Specs */}
            <div className="pt-6 sm:pt-8 grid grid-cols-2 lg:grid-cols-4 gap-3 max-w-4xl mx-auto text-left">
              <div className="p-3.5 bg-surface rounded-xl border border-slate-300 border-t-2 border-t-primary shadow-subtle">
                <span className="text-[11px] font-mono text-navy-500 uppercase block font-semibold">
                  QR Window
                </span>
                <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-1 flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-primary shrink-0" />
                  <span>5s TTL</span>
                </div>
                <span className="text-xs text-navy-500 mt-0.5 block">Blocks photo sharing</span>
              </div>

              <div className="p-3.5 bg-surface rounded-xl border border-slate-300 border-t-2 border-t-primary shadow-subtle">
                <span className="text-[11px] font-mono text-navy-500 uppercase block font-semibold">
                  Geofence
                </span>
                <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-1 flex items-center gap-1.5">
                  <MapPin className="h-4 w-4 text-primary shrink-0" />
                  <span>35m Radius</span>
                </div>
                <span className="text-xs text-navy-500 mt-0.5 block">Haversine room check</span>
              </div>

              <div className="p-3.5 bg-surface rounded-xl border border-slate-300 border-t-2 border-t-primary shadow-subtle">
                <span className="text-[11px] font-mono text-navy-500 uppercase block font-semibold">
                  Device Lock
                </span>
                <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-1 flex items-center gap-1.5">
                  <Smartphone className="h-4 w-4 text-primary shrink-0" />
                  <span>1-Device</span>
                </div>
                <span className="text-xs text-navy-500 mt-0.5 block">Stops buddy punching</span>
              </div>

              <div className="p-3.5 bg-surface rounded-xl border border-slate-300 border-t-2 border-t-emerald-600 shadow-subtle">
                <span className="text-[11px] font-mono text-navy-500 uppercase block font-semibold">
                  Access
                </span>
                <div className="text-sm sm:text-base font-bold font-mono text-navy-900 mt-1 flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>Zero Installs</span>
                </div>
                <span className="text-xs text-navy-500 mt-0.5 block">Runs in mobile browser</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Anti-Proxy Sandbox */}
      <section id="interactive-simulator" className="py-12 sm:py-16 bg-background border-b border-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-primary font-mono text-xs font-bold uppercase tracking-wider mb-1">
                <Terminal className="h-3.5 w-3.5" />
                <span>Live Verification Sandbox</span>
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
                Simulate Real-World Attendance Attacks
              </h2>
              <p className="text-xs sm:text-sm text-navy-600 max-w-xl mt-1">
                Test how the 3-layer engine evaluates each scan against room perimeter, token freshness, and student hardware binding.
              </p>
            </div>

            {/* Scenario Presets */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2">
              {(
                [
                  ['legit', '1. Legitimate Scan'],
                  ['whatsapp', '2. WhatsApp Photo'],
                  ['canteen', '3. Remote Canteen'],
                  ['device_mismatch', "4. Classmate's Phone"],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyScenario(key)}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors duration-150 text-center ${
                    activeScenario === key
                      ? 'bg-navy-900 text-white border-navy-900 shadow-subtle'
                      : 'bg-surface text-navy-700 border-warm-300 hover:bg-warm-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 bg-surface rounded-2xl border border-warm-300 shadow-elevated overflow-hidden">
            {/* Left: Projector Screen */}
            <div className="lg:col-span-5 bg-navy-900 p-5 sm:p-8 flex flex-col justify-between text-white">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shrink-0" />
                    <span className="font-mono text-xs font-bold text-warm-200 uppercase tracking-wider">
                      Hall 304 Projector
                    </span>
                  </div>
                  <span className="text-[11px] font-mono bg-navy-800 text-teal-300 px-2 py-0.5 rounded border border-navy-700">
                    COMP TE-A • LECTURE 03
                  </span>
                </div>
                <p className="text-xs text-warm-400">
                  Rotating cryptographic token projected in the lecture hall.
                </p>
              </div>

              <div className="my-6 flex flex-col items-center justify-center">
                <div className="p-3 bg-surface rounded-xl relative border-2 border-navy-700 shadow-elevated">
                  {liveQrDataUrl ? (
                    <img
                      src={liveQrDataUrl}
                      alt="Classroom Rotating QR"
                      className="w-40 h-40 sm:w-48 sm:h-48 block"
                    />
                  ) : (
                    <div className="w-40 h-40 sm:w-48 sm:h-48 flex items-center justify-center">
                      <QrCode className="h-12 w-12 text-navy-500" />
                    </div>
                  )}

                  <div className="absolute top-1.5 left-1.5 w-3 h-3 border-t-2 border-l-2 border-primary" />
                  <div className="absolute top-1.5 right-1.5 w-3 h-3 border-t-2 border-r-2 border-primary" />
                  <div className="absolute bottom-1.5 left-1.5 w-3 h-3 border-b-2 border-l-2 border-primary" />
                  <div className="absolute bottom-1.5 right-1.5 w-3 h-3 border-b-2 border-r-2 border-primary" />
                </div>

                <div className="mt-4 w-full max-w-[220px] space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono text-warm-300">
                    <span className="flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5 text-teal-300" />
                      <span>Next Rotation</span>
                    </span>
                    <strong className="text-teal-300 font-bold">{tokenCountdown}s</strong>
                  </div>
                  <div className="w-full bg-navy-800 rounded-full h-1.5 overflow-hidden">
                    <div
                      className="bg-primary h-full transition-all duration-700 ease-linear rounded-full"
                      style={{ width: `${(tokenCountdown / 5) * 100}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-lg bg-navy-800/80 border border-navy-700 font-mono text-[11px] space-y-1 text-warm-300">
                <div className="flex justify-between gap-2">
                  <span className="text-warm-400">ACTIVE_TOKEN</span>
                  <span className="text-warm-100 truncate">{liveTokenId}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-warm-400">LECTERN_COORDS</span>
                  <span className="text-warm-100">18.5204° N, 73.8567° E</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-warm-400">MAX_RADIUS</span>
                  <span className="text-warm-100">35.0 Meters</span>
                </div>
              </div>
            </div>

            {/* Right: Client Inspection */}
            <div className="lg:col-span-7 p-5 sm:p-8 flex flex-col justify-between space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-warm-200 pb-4">
                <div>
                  <span className="text-[11px] font-mono uppercase text-navy-500 font-bold">
                    Incoming Check-in Analysis
                  </span>
                  <h3 className="text-lg font-bold text-navy-900 mt-0.5">
                    Student Client Inspection
                  </h3>
                </div>

                <div>
                  {isAttendanceGranted ? (
                    <span className="px-3 py-1.5 rounded-lg bg-emerald-100 text-emerald-900 font-mono font-bold text-xs border border-emerald-300 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>VERIFIED • PRESENT</span>
                    </span>
                  ) : (
                    <span className="px-3 py-1.5 rounded-lg bg-rose-100 text-rose-900 font-mono font-bold text-xs border border-rose-300 inline-flex items-center gap-1.5">
                      <XCircle className="h-4 w-4 text-rose-600 shrink-0" />
                      <span>REJECTED • PROXY</span>
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-4">
                {/* 1. Geofence Slider */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <MapPin className="h-4 w-4 text-primary shrink-0" />
                      <span>1. GPS Distance to Lectern</span>
                    </div>
                    <span
                      className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                        isGeofenceValid
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {customDistance}m ({isGeofenceValid ? 'Inside <= 35m' : 'BREACH > 35m'})
                    </span>
                  </div>

                  <input
                    type="range"
                    min="2"
                    max="220"
                    value={customDistance}
                    aria-label="GPS Distance to Classroom Lectern in meters"
                    onChange={(e) => {
                      setCustomDistance(Number(e.target.value));
                      setActiveScenario('legit');
                    }}
                    className="w-full accent-primary h-2 bg-warm-300 rounded-lg cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-navy-500">
                    <span>Podium (0m)</span>
                    <span className="text-emerald-700 font-bold">Limit (35m)</span>
                    <span className="hidden sm:inline">Corridor (80m)</span>
                    <span>Canteen (200m)</span>
                  </div>
                </div>

                {/* 2. Token Age */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <Clock className="h-4 w-4 text-primary shrink-0" />
                      <span>2. QR Token Age (Screenshot Guard)</span>
                    </div>
                    <span
                      className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                        isQrValid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {simulatedTokenAge}s ({isQrValid ? 'Fresh' : 'EXPIRED'})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSimulatedTokenAge(2)}
                      className={`py-2 px-3 text-xs rounded-lg border text-left transition-colors duration-150 ${
                        simulatedTokenAge <= 5
                          ? 'bg-surface border-primary text-navy-900 shadow-subtle'
                          : 'bg-warm-100 border-warm-300 text-navy-600 hover:bg-warm-200'
                      }`}
                    >
                      <div className="font-bold">Live Projector Scan</div>
                      <div className="text-[11px] text-navy-500">Age: 2s (Valid &le; 5s)</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSimulatedTokenAge(24)}
                      className={`py-2 px-3 text-xs rounded-lg border text-left transition-colors duration-150 ${
                        simulatedTokenAge > 5
                          ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-subtle'
                          : 'bg-warm-100 border-warm-300 text-navy-600 hover:bg-warm-200'
                      }`}
                    >
                      <div className="font-bold">WhatsApp Shared Photo</div>
                      <div className="text-[11px] text-navy-500">Age: 24s (Stale Token)</div>
                    </button>
                  </div>
                </div>

                {/* 3. Device Binding */}
                <div className="p-4 rounded-xl bg-warm-50 border border-warm-300 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-bold text-navy-900">
                      <Smartphone className="h-4 w-4 text-primary shrink-0" />
                      <span>3. Student Hardware Binding</span>
                    </div>
                    <span
                      className={`font-mono font-bold text-xs px-2 py-0.5 rounded ${
                        isDeviceValid
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {isDeviceValid ? 'Authorized Device' : 'MISMATCH'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeviceMismatchState(false)}
                      className={`py-2 px-3 text-xs rounded-lg border text-left transition-colors duration-150 ${
                        !deviceMismatchState
                          ? 'bg-surface border-primary text-navy-900 shadow-subtle'
                          : 'bg-warm-100 border-warm-300 text-navy-600 hover:bg-warm-200'
                      }`}
                    >
                      <div className="font-bold">Registered Student Phone</div>
                      <div className="text-[11px] text-navy-500 font-mono">
                        Bound: OnePlus 12
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeviceMismatchState(true)}
                      className={`py-2 px-3 text-xs rounded-lg border text-left transition-colors duration-150 ${
                        deviceMismatchState
                          ? 'bg-rose-50 border-rose-400 text-rose-900 shadow-subtle'
                          : 'bg-warm-100 border-warm-300 text-navy-600 hover:bg-warm-200'
                      }`}
                    >
                      <div className="font-bold">Friend&apos;s Phone (Proxy)</div>
                      <div className="text-[11px] text-navy-500 font-mono">
                        Unrecognized Device
                      </div>
                    </button>
                  </div>
                </div>
              </div>

              {/* Verdict Log */}
              <div
                className={`p-3.5 rounded-xl border text-xs font-mono space-y-1 ${
                  isAttendanceGranted
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : 'bg-rose-50 border-rose-300 text-rose-950'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                  <span>SECURITY_VERDICT</span>
                  <span>{isAttendanceGranted ? '200 OK • RECORDED' : '403 FORBIDDEN • REJECTED'}</span>
                </div>
                <p className="text-xs leading-relaxed font-sans">
                  {isAttendanceGranted
                    ? 'Physical presence confirmed. Distance is within lectern radius (<= 35m), HMAC QR token is fresh, and device fingerprint matches the student’s bound phone.'
                    : !isGeofenceValid
                      ? `Geofence breach: Student is ${customDistance}m from the lectern (exceeds 35m limit). Attendance mark blocked.`
                      : !isQrValid
                        ? `Stale token rejected: QR token is ${simulatedTokenAge}s old (5s TTL expired). Forwarded screenshot blocked.`
                        : 'Device fingerprint mismatch: 1-Student = 1-Device policy active. Attendance cannot be marked from another student’s phone.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Layer Physical Triad Defense */}
      <section id="triad-defense" className="py-14 sm:py-20 bg-slate-100 border-b border-slate-300 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2.5">
          <div className="text-xs font-mono uppercase text-primary font-bold tracking-wider">
            Architecture Blueprint
          </div>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
            The 3-Layer Physical Triad Defense
          </h2>
          <p className="text-xs sm:text-sm text-navy-600">
            Unlike basic QR forms or paper sheets, Sahayak verifies that the student is physically in the lecture hall during the active session.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-6">
          {/* Layer 1 */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 md:hover:-translate-y-0.5 transition-all duration-150">
            <div className="h-11 w-11 rounded-xl bg-primary-light text-primary border border-teal-200 flex items-center justify-center">
              <QrCode className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase font-semibold">
                Layer 01 • Optical Security
              </span>
              <h3 className="text-base font-bold text-navy-900">5-Second Rotating QR</h3>
            </div>
            <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
              Teachers project an ephemeral QR code that refreshes every 5 seconds. Forwarded photos expire before an absent student can scan them.
            </p>
            <ul className="text-xs space-y-2 pt-3 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Zero WhatsApp screenshot forwarding</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>High-contrast projector display mode</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Pause, resume &amp; privacy controls</span>
              </li>
            </ul>
          </div>

          {/* Layer 2 */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 md:hover:-translate-y-0.5 transition-all duration-150">
            <div className="h-11 w-11 rounded-xl bg-primary-light text-primary border border-teal-200 flex items-center justify-center">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase font-semibold">
                Layer 02 • Geospatial Boundary
              </span>
              <h3 className="text-base font-bold text-navy-900">35m Haversine Perimeter</h3>
            </div>
            <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
              At scan time, the browser checks Haversine GPS distance between the student&apos;s device and the teacher&apos;s classroom coordinates.
            </p>
            <ul className="text-xs space-y-2 pt-3 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Rejects canteen &amp; hostel check-ins</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Checked only at the instant of scan</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>No background battery drain</span>
              </li>
            </ul>
          </div>

          {/* Layer 3 */}
          <div className="p-6 bg-surface rounded-2xl border border-warm-300 shadow-subtle space-y-4 hover:border-warm-400 md:hover:-translate-y-0.5 transition-all duration-150">
            <div className="h-11 w-11 rounded-xl bg-primary-light text-primary border border-teal-200 flex items-center justify-center">
              <Smartphone className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <span className="text-[11px] font-mono text-navy-500 uppercase font-semibold">
                Layer 03 • Hardware Locking
              </span>
              <h3 className="text-base font-bold text-navy-900">1-Student = 1-Device</h3>
            </div>
            <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
              Each student account binds to one primary phone. Account switching on a classmate&apos;s device is blocked without faculty approval.
            </p>
            <ul className="text-xs space-y-2 pt-3 border-t border-warm-200 text-navy-700">
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Eliminates friend buddy-punching</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Guided device transfer request flow</span>
              </li>
              <li className="flex items-center gap-2">
                <Check className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>Teacher / HOD approval queue</span>
              </li>
            </ul>
          </div>
        </div>
        </div>
      </section>

      {/* Comparative Vulnerability Matrix */}
      <section id="comparison" className="py-12 sm:py-16 bg-background border-b border-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono uppercase text-navy-500 font-bold">
              Vulnerability Analysis
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              Why Traditional Attendance Breaks Down
            </h2>
            <p className="text-xs sm:text-sm text-navy-600">
              Comparing paper roll sheets, static QR forms, biometric scanners, and the Sahayak Triad.
            </p>
          </div>

          {/* Mobile Stacked Cards (< md) */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {COMPARISON_ROWS.map((row) => (
              <div
                key={row.vector}
                className="bg-surface rounded-xl border border-warm-300 p-4 shadow-subtle space-y-3"
              >
                <div className="font-bold text-sm text-navy-900 border-b border-warm-200 pb-2">
                  {row.vector}
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-primary-light border border-teal-200">
                    <span className="font-mono text-[10px] uppercase font-bold text-primary-dark block mb-0.5">
                      Sahayak Triad
                    </span>
                    <span className="font-semibold text-navy-900 flex items-start gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{row.sahayak.text}</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-1.5 text-navy-700">
                    <div>
                      <span className="font-semibold text-navy-900">Paper Roll: </span>
                      <span>{row.paper.text}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-navy-900">Static QR: </span>
                      <span>{row.staticQr.text}</span>
                    </div>
                    <div>
                      <span className="font-semibold text-navy-900">Biometrics: </span>
                      <span>{row.biometric.text}</span>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop / Tablet Comparison Table (>= md) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left bg-surface rounded-xl border border-slate-300 shadow-card text-xs overflow-hidden">
              <thead className="bg-slate-200 font-mono text-navy-800 uppercase border-b border-slate-300 text-[11px]">
                <tr>
                  <th className="p-4 font-bold">Exploit Vector</th>
                  <th className="p-4 text-navy-700">Paper Roll Sheets</th>
                  <th className="p-4 text-navy-700">Static QR / Forms</th>
                  <th className="p-4 text-navy-700">Fingerprint Scanners</th>
                  <th className="p-4 text-primary-dark bg-primary-light font-bold">Sahayak Triad</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-warm-200 text-navy-700">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.vector} className="hover:bg-warm-50/70 transition-colors">
                    <td className="p-4 font-bold text-navy-900">{row.vector}</td>
                    {[row.paper, row.staticQr, row.biometric].map((cell, idx) => (
                      <td key={idx} className="p-4">
                        <span className="inline-flex items-start gap-1.5">
                          {cell.status === 'bad' ? (
                            <XCircle className="h-3.5 w-3.5 text-rose-600 shrink-0 mt-0.5" />
                          ) : cell.status === 'good' ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          ) : (
                            <Minus className="h-3.5 w-3.5 text-navy-400 shrink-0 mt-0.5" />
                          )}
                          <span>{cell.text}</span>
                        </span>
                      </td>
                    ))}
                    <td className="p-4 bg-primary-light/60 font-semibold text-emerald-900">
                      <span className="inline-flex items-start gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{row.sahayak.text}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Role Workflows */}
      <section id="workflows" className="py-14 sm:py-20 bg-slate-100 border-b border-slate-300 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto space-y-8 sm:space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="text-xs font-mono uppercase text-primary font-bold">
            Purpose-Built Consoles
          </span>
          <h2 className="text-2xl sm:text-4xl font-extrabold text-navy-900 tracking-tight">
            Tailored For Every Campus Role
          </h2>
          <p className="text-xs sm:text-sm text-navy-600">
            Dedicated interfaces for Faculty, Students, Department HODs, and Institute Principals.
          </p>
        </div>

        {/* Role Tabs */}
        <div className="flex justify-center">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 bg-warm-200 rounded-xl border border-warm-300 max-w-2xl w-full">
            {(
              [
                ['faculty', '1. Faculty'],
                ['student', '2. Student'],
                ['hod', '3. Dept HOD'],
                ['principal', '4. Principal'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActivePersonaTab(key)}
                className={`py-2 px-3 text-xs font-bold rounded-lg transition-colors duration-150 ${
                  activePersonaTab === key
                    ? 'bg-surface text-navy-900 shadow-subtle'
                    : 'text-navy-600 hover:text-navy-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Persona Showcase */}
        <div className="bg-surface rounded-2xl border border-warm-300 shadow-elevated p-5 sm:p-10 max-w-5xl mx-auto">
          {activePersonaTab === 'faculty' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-primary-light text-primary-dark px-2 py-0.5 rounded border border-teal-200 font-bold">
                  Faculty Console
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                  Launch Attendance in 1 Click From Today&apos;s Routine
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Sahayak loads your active lecture slot, division, and student roster straight from the timetable.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Full-Screen Projector Mode:</strong> High-contrast rotating QR readable from the back row.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Live Roster Counter:</strong> Watch verified check-ins stream in real time.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Manual Overrides &amp; Device Queue:</strong> Handle late arrivals and device transfer approvals.
                    </span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchDemo('teacher')}
                    className="w-full sm:w-auto px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-subtle transition-colors duration-150"
                  >
                    <span>Test Drive Faculty Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <div className="font-bold text-navy-900">Today&apos;s Lecture Schedule</div>
                  <span className="font-mono text-[10px] text-teal-800 bg-teal-100 px-1.5 py-0.5 rounded">
                    MONDAY
                  </span>
                </div>
                <div className="p-3 bg-surface rounded-lg border border-teal-300 shadow-subtle space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                    <span className="font-bold text-navy-900">Database Management Systems</span>
                    <span className="font-mono text-[10px] bg-primary text-white px-2 py-0.5 rounded font-bold">
                      10:00 – 11:00 AM
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-navy-500 font-mono">
                    <span>Third Year • Div A (Room 304)</span>
                    <span className="text-emerald-700 font-bold">48 / 62 Scanned (77%)</span>
                  </div>
                  <div className="w-full bg-warm-200 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-primary h-full w-[77%]" />
                  </div>
                </div>
                <div className="p-3 bg-surface rounded-lg border border-warm-200 text-xs flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-navy-800">Advanced Computer Networks</div>
                    <div className="text-[11px] text-navy-500 font-mono">Final Year • Div B • 02:00 PM</div>
                  </div>
                  <span className="font-mono text-[10px] bg-warm-200 px-2 py-0.5 rounded text-navy-700 shrink-0">
                    Scheduled
                  </span>
                </div>
              </div>
            </div>
          )}

          {activePersonaTab === 'student' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-primary-light text-primary-dark px-2 py-0.5 rounded border border-teal-200 font-bold">
                  Student Portal
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                  Zero App Installs. Instant Browser Check-in.
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Open Sahayak in Chrome or Safari, tap &ldquo;Scan QR&rdquo;, and mark attendance in seconds while tracking your standing.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>75% Threshold Monitor:</strong> Subject-wise attendance progress and early defaulter alerts.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Course Registration &amp; Leave/OD:</strong> Join division courses and submit leave requests online.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Bound Device Protection:</strong> Prevents unauthorized logins from another phone.
                    </span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchDemo('student')}
                    className="w-full sm:w-auto px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-subtle transition-colors duration-150"
                  >
                    <span>Test Drive Student Portal</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 space-y-3">
                <div className="p-3.5 bg-surface rounded-xl border border-warm-200 shadow-subtle space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-navy-900">Aarav Patel</div>
                      <div className="text-[11px] font-mono text-navy-500">
                        22CS042 • Computer Engg Div A
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-mono font-bold">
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
                      <span className="font-semibold text-navy-700">Operating Systems</span>
                      <span className="font-mono font-bold text-amber-700">72% • Below 75%</span>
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-warm-200 text-navy-800 px-2 py-0.5 rounded border border-warm-300 font-bold">
                  Department Head (HOD)
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                  Full Oversight of Department Routines &amp; Faculty
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Organize FE–BE divisions, assign faculty &amp; class teachers, import PRN student rosters, and monitor daily lecture conduct.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Division &amp; Batch Setup:</strong> Map year-wise subjects, faculty allocations, and join codes.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Excel PRN Import &amp; Faculty Credentials:</strong> Bulk onboard students and export faculty sheets.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Device Transfer Queue:</strong> Review student device-change requests with audit trails.
                    </span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchDemo('dept_admin')}
                    className="w-full sm:w-auto px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-subtle transition-colors duration-150"
                  >
                    <span>Test Drive HOD Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <span className="font-bold text-navy-900">Department Routine Health</span>
                  <span className="text-[10px] font-mono bg-warm-200 text-navy-800 px-2 py-0.5 rounded font-bold">
                    COMP DEPT
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-3 rounded-lg bg-surface border border-warm-200">
                    <div className="text-[11px] text-navy-500 font-mono">Today&apos;s Lectures</div>
                    <div className="text-base font-bold text-navy-900 mt-0.5">18 Scheduled</div>
                    <span className="text-[11px] text-emerald-700 font-semibold">14 Conducted (78%)</span>
                  </div>
                  <div className="p-3 rounded-lg bg-surface border border-warm-200">
                    <div className="text-[11px] text-navy-500 font-mono">Device Transfers</div>
                    <div className="text-base font-bold text-amber-900 mt-0.5">2 Pending</div>
                    <span className="text-[11px] text-navy-500">Awaiting review</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activePersonaTab === 'principal' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 sm:gap-8 items-center">
              <div className="space-y-4">
                <span className="text-[10px] font-mono uppercase bg-amber-50 text-amber-900 px-2 py-0.5 rounded border border-amber-300 font-bold">
                  Principal / Institute Dean
                </span>
                <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
                  Campus-Wide Compliance &amp; Accreditation View
                </h3>
                <p className="text-xs sm:text-sm text-navy-600 leading-relaxed">
                  Institute leaders get macro analytics across all departments, defaulter summaries, and fast college-wide onboarding.
                </p>
                <div className="space-y-2.5 text-xs text-navy-700">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Department Benchmarking:</strong> Compare attendance compliance across every branch.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Guided Onboarding Wizard:</strong> Set up departments, HODs, and divisions in minutes.
                    </span>
                  </div>
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
                    <span>
                      <strong>Audit-Ready Exports:</strong> Generate clean compliance reports for NAAC/NBA reviews.
                    </span>
                  </div>
                </div>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => handleLaunchDemo('admin')}
                    className="w-full sm:w-auto px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 shadow-subtle transition-colors duration-150"
                  >
                    <span>Test Drive Principal Console</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-4 bg-warm-50 rounded-xl border border-warm-300 space-y-3">
                <div className="flex items-center justify-between text-xs border-b border-warm-200 pb-2">
                  <span className="font-bold text-navy-900">Executive Summary</span>
                  <span className="text-[10px] font-mono bg-amber-100 text-amber-900 px-2 py-0.5 rounded font-bold">
                    INSTITUTE
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-bold text-navy-900">Computer Engineering</div>
                      <div className="text-[11px] text-navy-500">6 Divisions • 420 Students</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded shrink-0">
                      87.4%
                    </span>
                  </div>
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-bold text-navy-900">Information Technology</div>
                      <div className="text-[11px] text-navy-500">4 Divisions • 280 Students</div>
                    </div>
                    <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded shrink-0">
                      85.1%
                    </span>
                  </div>
                  <div className="p-2.5 bg-surface rounded-lg border border-warm-200 flex justify-between items-center gap-2">
                    <div>
                      <div className="font-bold text-navy-900">Mechanical Engineering</div>
                      <div className="text-[11px] text-navy-500">4 Divisions • 240 Students</div>
                    </div>
                    <span className="font-mono font-bold text-amber-800 bg-amber-50 px-2 py-0.5 rounded shrink-0">
                      74.2%
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
        </div>
      </section>

      {/* Timetable & Academic Routine Engine */}
      <section id="timetable-routine" className="py-12 sm:py-16 bg-background border-b border-slate-300">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <span className="text-xs font-mono uppercase text-primary font-bold">
              Integrated Schedule
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-navy-900 tracking-tight">
              Attendance Tied to Real Timetables
            </h2>
            <p className="text-xs sm:text-sm text-navy-600">
              Sessions launch directly from the college&apos;s master weekly routine—supporting theory divisions, lab batches, and makeup lectures.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-primary-light text-primary w-fit">
                <Calendar className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">1-Click Slot Launch</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Start QR attendance directly from the active timetable slot with subject, hall, and roster preloaded.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-primary-light text-primary w-fit">
                <Layers className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Division &amp; Batch Scope</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Supports full theory divisions as well as practical lab batches (B1, B2) with separate attendance logs.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-primary-light text-primary w-fit">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Extra &amp; Makeup Classes</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Schedule compensatory lectures outside regular hours without altering the master timetable template.
              </p>
            </div>

            <div className="p-5 bg-surface rounded-xl border border-warm-300 shadow-subtle space-y-2">
              <div className="p-2 rounded-lg bg-primary-light text-primary w-fit">
                <FileSpreadsheet className="h-5 w-5" />
              </div>
              <h3 className="text-sm font-bold text-navy-900">Instant Excel Exports</h3>
              <p className="text-xs text-navy-600 leading-relaxed">
                Download monthly attendance sheets formatted with roll numbers, totals, and percentages in 1 click.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="py-14 sm:py-20 bg-slate-100 px-4 sm:px-6 lg:px-8 text-center">
        <div className="max-w-5xl mx-auto p-6 sm:p-12 rounded-2xl sm:rounded-3xl bg-slate-200/80 text-navy-900 shadow-card space-y-6 border border-slate-300">
          <div className="space-y-3 max-w-2xl mx-auto">
            <span className="text-[11px] font-mono uppercase text-primary-dark font-bold tracking-widest">
              Ready in Minutes
            </span>
            <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-navy-900">
              Upgrade Your College to Zero-Proxy Attendance
            </h2>
            <p className="text-xs sm:text-sm text-navy-700 leading-relaxed">
              Replace paper registers with rotating QR tokens, GPS geofencing, and device binding—with zero extra hardware.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
            <Link
              to="/onboarding"
              className="px-6 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-sm font-bold shadow-subtle inline-flex items-center justify-center gap-2 transition-colors duration-150"
            >
              <Building className="h-4 w-4 shrink-0" />
              <span>Launch College Setup Wizard</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </Link>

            <Link
              to="/login"
              className="px-6 py-3 rounded-xl bg-surface hover:bg-slate-100 text-navy-900 text-sm font-bold border border-slate-300 shadow-subtle inline-flex items-center justify-center gap-2 transition-colors duration-150"
            >
              <span>Faculty &amp; Student Sign In</span>
            </Link>
          </div>

          <div className="pt-5 border-t border-slate-300 text-[11px] font-mono text-navy-600 flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
            <span>• Free for University Departments</span>
            <span>• Firebase Real-Time Sync</span>
            <span>• Works on Any Mobile Browser</span>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-slate-200/70 border-t border-slate-300 py-8 px-4 sm:px-6 lg:px-8 text-xs text-navy-700">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/sahayak-logo.svg"
              alt="Sahayak"
              className="h-6 w-auto object-contain"
            />
            <span className="text-slate-400">/</span>
            <span className="text-navy-600 font-mono text-[11px]">Academic Attendance Platform</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono text-navy-600">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Security Engine Operational</span>
            </span>
            <Link to="/onboarding" className="hover:text-primary transition-colors">
              Onboarding Wizard
            </Link>
            <Link to="/login" className="hover:text-primary transition-colors">
              Sign In Portal
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
