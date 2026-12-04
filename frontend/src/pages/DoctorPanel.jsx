import { useCallback, useEffect, useMemo, useState } from 'react';
import API, {
  appDateToInput,
  authHeaders,
  formatDoctorName,
  generateSlotLabels,
  getStoredToken,
  INITIAL_DOCTOR_FORM,
  inputToAppDate,
  parseAppDate,
  parseTime12hToMinutes,
  resolveImageUrl,
  toAppDate,
} from '../api';
import { assets } from '../assets/assets';
import CalendarPicker from '../components/CalendarPicker';
import DoctorFormFields from '../components/DoctorFormFields';

const INTERVAL_PRESETS = [10, 15, 20, 30, 45, 60];

const isAppointmentTimeCrossed = (dateStr, timeStr) => {
  const dateObj = parseAppDate(dateStr);
  const mins = parseTime12hToMinutes(timeStr);
  if (!dateObj || mins === null) return false;
  dateObj.setHours(Math.floor(mins / 60), mins % 60, 0, 0);
  return dateObj <= new Date();
};

const DoctorPanel = () => {
  const [doctorToken, setDoctorToken] = useState(() => getStoredToken('doctorToken'));
  const [authMode, setAuthMode] = useState('Login');

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [signupForm, setSignupForm] = useState(INITIAL_DOCTOR_FORM);
  const [signupImage, setSignupImage] = useState(null);
  const [signupPreview, setSignupPreview] = useState('');

  const [doctor, setDoctor] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(false);

  const [activeTab, setActiveTab] = useState('create-appointments');

  // Create Appointments state
  const todayStr = useMemo(() => toAppDate(new Date()), []);
  const [scheduleDates, setScheduleDates] = useState([todayStr]);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('17:00');
  const [interval, setInterval] = useState('30');
  const [excludedSlots, setExcludedSlots] = useState([]);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Appointments & Emergency mail state
  const [selectedMailDate, setSelectedMailDate] = useState(todayStr);
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptFilter, setApptFilter] = useState('all');
  const [notesDrafts, setNotesDrafts] = useState({});
  const [editingConsultId, setEditingConsultId] = useState(null);
  const [savingConsultId, setSavingConsultId] = useState(null);
  const [mailSubject, setMailSubject] = useState('');
  const [mailMessage, setMailMessage] = useState('');
  const [sendingMail, setSendingMail] = useState(false);
  const [mailResult, setMailResult] = useState(null);

  const [feedback, setFeedback] = useState(() => {
    const flash = sessionStorage.getItem('doctorFlash');
    if (flash) {
      sessionStorage.removeItem('doctorFlash');
      return { type: 'success', text: flash };
    }
    return { type: '', text: '' };
  });

  useEffect(() => {
    if (!feedback.text) return;
    const timer = setTimeout(() => setFeedback({ type: '', text: '' }), 6000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('doctorToken');
    setDoctorToken(null);
    setDoctor(null);
    setAppointments([]);
    setSchedules([]);
    setMailResult(null);
  }, []);

  const loadDoctorData = useCallback(async (token) => {
    if (!token) return;
    setLoading(true);
    try {
      const headers = authHeaders(token);
      const [meRes, apptsRes, schedRes] = await Promise.all([
        API.get('/doctor-panel/me', { headers }),
        API.get('/doctor-panel/appointments', { headers }),
        API.get('/doctor-panel/schedules', { headers }),
      ]);
      setDoctor(meRes.data);
      setAppointments(apptsRes.data);
      setSchedules(schedRes.data);
      setMailSubject((prev) => prev || `Emergency Consultation Notice - ${formatDoctorName(meRes.data.name)}`);
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        handleLogout();
      }
      setFeedback({ type: 'error', text: err?.response?.data?.msg || 'Failed to load doctor dashboard' });
    } finally {
      setLoading(false);
    }
  }, [handleLogout]);

  useEffect(() => {
    if (doctorToken) {
      loadDoctorData(doctorToken);
    }
  }, [doctorToken, loadDoctorData]);

  const handleDoctorLogin = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const res = await API.post('/doctor-panel/login', {
        email: loginEmail,
        password: loginPassword,
      });
      localStorage.setItem('doctorToken', res.data.token);
      setDoctorToken(res.data.token);
      setActiveTab('create-appointments');
      setFeedback({ type: 'success', text: 'Signed in! Create your appointment schedule below.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.msg || err.message || 'Doctor login failed' });
    }
  };

  const handleSignupImage = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSignupImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => setSignupPreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleDoctorSignup = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const formData = new FormData();
      Object.entries(signupForm).forEach(([key, value]) => {
        formData.append(key, value);
      });
      if (signupImage) {
        formData.append('image', signupImage);
      }

      const res = await API.post('/doctor-panel/signup', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setSignupForm(INITIAL_DOCTOR_FORM);
      setSignupImage(null);
      setSignupPreview('');
      setAuthMode('Login');
      setFeedback({
        type: 'success',
        text: res.data.msg || 'Registration submitted! Please wait for admin approval before logging in.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.msg || err.message || 'Doctor signup failed' });
    }
  };

  // Calendar selection handlers for Create Appointments
  const toggleScheduleDate = (dateStr) => {
    setScheduleDates((prev) =>
      prev.includes(dateStr) ? prev.filter((d) => d !== dateStr) : [...prev, dateStr]
    );
  };

  const selectNextDays = (count, weekdaysOnly = false) => {
    const picked = [];
    const base = new Date();
    for (let i = 0; i < count; i++) {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      const dayOfWeek = d.getDay();
      if (weekdaysOnly && (dayOfWeek === 0 || dayOfWeek === 6)) continue;
      picked.push(toAppDate(d));
    }
    setScheduleDates(picked);
  };

  const generatedPreviewSlots = useMemo(
    () => generateSlotLabels(startTime, endTime, interval),
    [startTime, endTime, interval]
  );

  const activePreviewSlots = useMemo(
    () => generatedPreviewSlots.filter((slot) => !excludedSlots.includes(slot)),
    [generatedPreviewSlots, excludedSlots]
  );

  const toggleSlotIncluded = (slot) => {
    setExcludedSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot]
    );
  };

  const handleSaveSchedule = async (e) => {
    e.preventDefault();
    if (scheduleDates.length === 0) {
      setFeedback({ type: 'error', text: 'Please select at least one day from the calendar.' });
      return;
    }
    if (activePreviewSlots.length === 0) {
      setFeedback({ type: 'error', text: 'Please ensure start time, end time, and interval produce at least 1 slot.' });
      return;
    }

    setSavingSchedule(true);
    try {
      const res = await API.post(
        '/doctor-panel/schedules',
        {
          dates: scheduleDates,
          startTime,
          endTime,
          interval: Number(interval),
          customSlots: activePreviewSlots,
        },
        { headers: authHeaders(doctorToken) }
      );
      sessionStorage.setItem('doctorFlash', res.data.msg);
      window.location.reload();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.msg || 'Failed to save schedule' });
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDeleteSchedule = async (id) => {
    try {
      await API.delete(`/doctor-panel/schedules/${id}`, { headers: authHeaders(doctorToken) });
      setSchedules((prev) => prev.filter((s) => s._id !== id));
      setFeedback({ type: 'success', text: 'Schedule removed.' });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.response?.data?.msg || 'Failed to remove schedule' });
    }
  };

  const loadScheduleIntoEditor = (sched) => {
    setScheduleDates([sched.date]);
    setStartTime(sched.startTime);
    setEndTime(sched.endTime);
    setInterval(String(sched.interval));
    const full = generateSlotLabels(sched.startTime, sched.endTime, sched.interval);
    setExcludedSlots(full.filter((s) => !sched.slots.includes(s)));
  };

  const highlightedScheduleDates = useMemo(() => {
    const map = {};
    schedules.forEach((s) => {
      map[s.date] = { title: `${s.slots.length} slots (${s.startTime}–${s.endTime})` };
    });
    return map;
  }, [schedules]);

  const sortedSchedules = useMemo(() => {
    return [...schedules].sort((a, b) => {
      const da = parseAppDate(a.date)?.getTime() || 0;
      const db = parseAppDate(b.date)?.getTime() || 0;
      return da - db;
    });
  }, [schedules]);

  const handleSendEmergencyMail = async (e) => {
    e.preventDefault();
    if (!mailMessage.trim()) {
      setFeedback({ type: 'error', text: 'Please type the message you want to send to patients.' });
      return;
    }
    setSendingMail(true);
    setMailResult(null);
    setFeedback({ type: '', text: '' });
    try {
      const res = await API.post(
        '/doctor-panel/emergency-mail',
        {
          date: selectedMailDate,
          subject: mailSubject,
          message: mailMessage,
        },
        { headers: authHeaders(doctorToken) }
      );
      setMailResult(res.data);
      setFeedback({ type: 'success', text: res.data.msg });
      setMailMessage('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.msg || err.message || 'Failed to send emergency consultation email',
      });
    } finally {
      setSendingMail(false);
    }
  };

  const bookedDates = useMemo(() => {
    const unique = new Set([todayStr]);
    appointments.forEach((a) => {
      if (a.status === 'booked' && a.date) unique.add(a.date);
    });
    return Array.from(unique);
  }, [appointments, todayStr]);

  const affectedAppointments = useMemo(
    () => appointments.filter((a) => a.status === 'booked' && a.date === selectedMailDate),
    [appointments, selectedMailDate]
  );

  const handleUpdateConsultation = async (apptId, consultationStatus) => {
    setSavingConsultId(apptId);
    try {
      const notes = notesDrafts[apptId] ?? '';
      const res = await API.patch(
        `/doctor-panel/appointments/${apptId}/consultation`,
        { consultationStatus, consultationNotes: notes },
        { headers: authHeaders(doctorToken) }
      );
      setAppointments((prev) =>
        prev.map((a) => (a._id === apptId ? res.data.appointment : a))
      );
      setEditingConsultId(null);
      setFeedback({ type: 'success', text: res.data.msg });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.msg || 'Failed to update consultation status',
      });
    } finally {
      setSavingConsultId(null);
    }
  };

  const appointmentDatesList = useMemo(() => {
    const unique = new Set();
    appointments.forEach((a) => {
      if (a.date) unique.add(a.date);
    });
    return Array.from(unique).sort((a, b) => {
      const da = parseAppDate(a)?.getTime() || 0;
      const db = parseAppDate(b)?.getTime() || 0;
      return da - db;
    });
  }, [appointments]);

  const visibleAppointments = useMemo(() => {
    return appointments.filter((a) => {
      if (apptDateFilter && a.date !== apptDateFilter) return false;
      if (apptFilter === 'visited') return a.consultationStatus === 'consulted';
      if (apptFilter === 'not_visited') return a.consultationStatus === 'not_visited';
      if (apptFilter === 'pending') {
        return a.status === 'booked' && (!a.consultationStatus || a.consultationStatus === 'pending');
      }
      if (apptFilter === 'cancelled') return a.status === 'cancelled';
      return true;
    });
  }, [appointments, apptDateFilter, apptFilter]);

  if (!doctorToken) {
    return (
      <div className="min-h-[75vh] flex items-center justify-center py-8">
        <div className="w-full max-w-2xl border rounded-xl p-8 text-zinc-600 text-sm shadow-lg bg-white">
          {feedback.text && (
            <div className={`w-full mb-4 text-center py-2.5 px-4 rounded font-medium ${feedback.type === 'success' ? 'bg-green-100 text-green-700 border border-green-300' : 'bg-red-100 text-red-700 border border-red-300'}`}>
              {feedback.text}
            </div>
          )}

          <div className="flex items-center justify-between gap-4 mb-6 border-b pb-4">
            <div>
              <h1 className="text-2xl font-semibold text-gray-800">
                {authMode === 'Login' ? 'Doctor Panel Login' : 'Doctor Registration'}
              </h1>
              <p className="text-gray-500 mt-1">
                {authMode === 'Login'
                  ? 'Sign in with your approved doctor account'
                  : 'Register your profile — hospital admin must approve before login'}
              </p>
            </div>
            <div className="flex rounded-full border border-gray-300 p-1 bg-gray-50">
              {['Login', 'Sign Up'].map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setAuthMode(mode)}
                  className={`px-4 py-1.5 rounded-full text-xs font-medium ${
                    authMode === mode ? 'bg-primary text-white' : 'text-gray-600'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {authMode === 'Login' ? (
            <form onSubmit={handleDoctorLogin} className="flex flex-col gap-4 max-w-md mx-auto">
              <div>
                <label className="block mb-1">Email</label>
                <input
                  type="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="doctor@hospital.com"
                  className="border border-zinc-300 rounded w-full p-2.5"
                  required
                />
              </div>
              <div>
                <label className="block mb-1">Password</label>
                <input
                  type="password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter password"
                  className="border border-zinc-300 rounded w-full p-2.5"
                  required
                />
              </div>
              <button type="submit" className="bg-primary text-white w-full py-2.5 rounded-full text-base font-medium mt-2">
                Login to Doctor Panel
              </button>
            </form>
          ) : (
            <form onSubmit={handleDoctorSignup} className="space-y-5">
              <DoctorFormFields
                form={signupForm}
                setForm={setSignupForm}
                imagePreview={signupPreview}
                onImageChange={handleSignupImage}
              />
              <button type="submit" className="bg-primary text-white w-full py-2.5 rounded-full text-base font-medium">
                Submit Doctor Signup for Approval
              </button>
            </form>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="py-6 min-h-[75vh] space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-4">
          <img
            src={resolveImageUrl(doctor?.image, assets.doctor_icon)}
            alt={doctor ? formatDoctorName(doctor.name) : 'Doctor'}
            className="w-16 h-16 rounded-full object-cover bg-blue-50 border border-gray-200"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-semibold text-gray-800">
                {doctor ? formatDoctorName(doctor.name) : 'Doctor Panel'}
              </h1>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                Approved
              </span>
            </div>
            <p className="text-sm text-gray-500">
              {doctor?.speciality} • {doctor?.degree} • {doctor?.email}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleLogout}
            className="px-5 py-2 rounded-full border border-gray-300 text-sm text-gray-700 hover:bg-gray-100"
          >
            Logout
          </button>
        </div>
      </div>

      {/* Onboarding prompt asking doctor to create appointments */}
      {!loading && schedules.length === 0 && (
        <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-semibold text-gray-800 text-sm">Create Appointments</p>
            <p className="text-xs text-gray-600">
              You haven&apos;t configured any appointment dates yet. Select days on the calendar and set your start time, end time, and slot interval so patients can book with you.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('create-appointments')}
            className="px-4 py-2 rounded-full bg-primary text-white text-xs font-medium"
          >
            Create Appointments
          </button>
        </div>
      )}

      {feedback.text && (
        <div className={`px-4 py-3 rounded-lg text-sm font-medium ${feedback.type === 'success' ? 'bg-green-100 text-green-700 border border-green-300' : 'bg-red-100 text-red-700 border border-red-300'}`}>
          {feedback.text}
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'create-appointments', label: 'Create Appointments' },
          { id: 'appointments', label: `My Appointments (${appointments.length})` },
          { id: 'emergency-mail', label: 'Emergency Consultation Mail' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-5 py-2 rounded-full text-sm font-medium transition-colors ${
              activeTab === tab.id
                ? 'bg-primary text-white'
                : 'bg-gray-50 text-gray-700 border border-gray-200 hover:bg-gray-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading && !doctor ? (
        <div className="py-10 text-center text-gray-500">Loading doctor panel...</div>
      ) : (
        <>
          {activeTab === 'create-appointments' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Calendar + Timing Form */}
              <form
                onSubmit={handleSaveSchedule}
                className="lg:col-span-7 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-5"
              >
                <div>
                  <h2 className="text-lg font-semibold text-gray-800">Create Appointments</h2>
                  <p className="text-sm text-gray-500">
                    Pick one or more days from the calendar, then configure your start time, ending time, and appointment interval.
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    1. Select Available Day(s)
                  </label>
                  <div className="flex flex-wrap gap-2 mb-3">
                    <button
                      type="button"
                      onClick={() => setScheduleDates([todayStr])}
                      className="px-3 py-1 rounded-full text-xs border border-gray-300 hover:bg-gray-100"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNextDays(7, false)}
                      className="px-3 py-1 rounded-full text-xs border border-gray-300 hover:bg-gray-100"
                    >
                      Next 7 Days
                    </button>
                    <button
                      type="button"
                      onClick={() => selectNextDays(14, true)}
                      className="px-3 py-1 rounded-full text-xs border border-gray-300 hover:bg-gray-100"
                    >
                      Weekdays (2 Weeks)
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleDates([])}
                      className="px-3 py-1 rounded-full text-xs border border-red-200 text-red-600 hover:bg-red-50"
                    >
                      Clear
                    </button>
                  </div>

                  <CalendarPicker
                    selectedDates={scheduleDates}
                    onSelectDate={toggleScheduleDate}
                    highlightedDates={highlightedScheduleDates}
                  />

                  <p className="text-xs text-gray-500 mt-2">
                    Selected ({scheduleDates.length}):{' '}
                    {scheduleDates.length > 0 ? scheduleDates.join(', ') : 'None'}
                  </p>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    2. Set Timing & Slot Interval
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        First Appointment Starting Time
                      </label>
                      <input
                        type="time"
                        value={startTime}
                        onChange={(e) => {
                          setStartTime(e.target.value);
                          setExcludedSlots([]);
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        Last Appointment Ending Time
                      </label>
                      <input
                        type="time"
                        value={endTime}
                        onChange={(e) => {
                          setEndTime(e.target.value);
                          setExcludedSlots([]);
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-gray-500 mb-1">
                        Interval per Appointment (mins)
                      </label>
                      <input
                        type="number"
                        min="5"
                        max="240"
                        step="1"
                        value={interval}
                        onChange={(e) => {
                          setInterval(e.target.value);
                          setExcludedSlots([]);
                        }}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 mt-2">
                    {INTERVAL_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setInterval(String(preset));
                          setExcludedSlots([]);
                        }}
                        className={`px-3 py-1 rounded-full text-xs border ${
                          Number(interval) === preset
                            ? 'bg-primary text-white border-primary'
                            : 'bg-gray-50 text-gray-700 border-gray-300'
                        }`}
                      >
                        {preset} min
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <label className="text-sm font-medium text-gray-700">
                      3. Preview Slots ({activePreviewSlots.length} active)
                    </label>
                    {excludedSlots.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setExcludedSlots([])}
                        className="text-xs text-primary underline"
                      >
                        Restore all slots
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-gray-500 mb-2">
                    Click any slot below to exclude/include it (e.g. for a lunch break).
                  </p>
                  {generatedPreviewSlots.length === 0 ? (
                    <p className="text-xs text-red-500">
                      End time must allow at least one {interval || 0}-minute slot after start time.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-3 border border-gray-200 rounded-lg bg-gray-50">
                      {generatedPreviewSlots.map((slot) => {
                        const excluded = excludedSlots.includes(slot);
                        return (
                          <button
                            key={slot}
                            type="button"
                            onClick={() => toggleSlotIncluded(slot)}
                            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                              excluded
                                ? 'bg-gray-200 text-gray-400 border-gray-300 line-through'
                                : 'bg-white text-gray-700 border-gray-300 hover:border-primary'
                            }`}
                          >
                            {slot.toLowerCase()}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingSchedule || scheduleDates.length === 0 || activePreviewSlots.length === 0}
                  className="w-full py-2.5 rounded-full bg-primary text-white text-sm font-medium disabled:opacity-50"
                >
                  {savingSchedule
                    ? 'Saving Schedule...'
                    : `Save Appointments for ${scheduleDates.length} Selected Day(s)`}
                </button>
              </form>

              {/* Saved Schedules */}
              <div className="lg:col-span-5 bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
                <h2 className="text-lg font-semibold text-gray-800">
                  Saved Appointment Days ({sortedSchedules.length})
                </h2>
                {sortedSchedules.length === 0 ? (
                  <p className="text-sm text-gray-500 py-8 text-center">
                    No schedules created yet. Select days and save your timings on the left.
                  </p>
                ) : (
                  <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                    {sortedSchedules.map((sched) => (
                      <div key={sched._id} className="p-3.5 border border-gray-200 rounded-lg space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-sm text-gray-800">{sched.date}</p>
                            <p className="text-xs text-gray-500">
                              {sched.startTime} – {sched.endTime} • {sched.interval} min interval •{' '}
                              {sched.slots.length} slots
                            </p>
                          </div>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => loadScheduleIntoEditor(sched)}
                              className="px-2.5 py-1 rounded border border-gray-300 text-xs text-gray-700 hover:bg-gray-50"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSchedule(sched._id)}
                              className="px-2.5 py-1 rounded border border-red-200 text-xs text-red-600 hover:bg-red-50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {sched.slots.slice(0, 8).map((s) => (
                            <span
                              key={s}
                              className="px-2 py-0.5 rounded bg-indigo-50 text-primary text-[11px]"
                            >
                              {s.toLowerCase()}
                            </span>
                          ))}
                          {sched.slots.length > 8 && (
                            <span className="text-[11px] text-gray-500 px-1">
                              +{sched.slots.length - 8} more
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'emergency-mail' && (
            <div className="max-w-2xl bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-gray-800">Emergency Consultation Mail</h2>
                <p className="text-sm text-gray-500">
                  Send an email notice to all patients who have a booked appointment on the selected day.
                </p>
              </div>

              <form onSubmit={handleSendEmergencyMail} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Appointment Date</label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="date"
                      value={appDateToInput(selectedMailDate)}
                      onChange={(e) => {
                        const converted = inputToAppDate(e.target.value);
                        if (converted) setSelectedMailDate(converted);
                      }}
                      className="border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    />
                    <span className="text-xs text-gray-500">Selected: <b>{selectedMailDate}</b></span>
                  </div>
                  <div className="flex flex-wrap gap-2 mt-2">
                    {bookedDates.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedMailDate(d)}
                        className={`px-3 py-1 rounded-full text-xs border ${
                          selectedMailDate === d
                            ? 'bg-primary text-white border-primary'
                            : 'bg-gray-50 text-gray-700 border-gray-300 hover:bg-gray-100'
                        }`}
                      >
                        {d === todayStr ? `Today (${d})` : d}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-indigo-50/70 border border-indigo-100 text-sm">
                  <p className="font-medium text-gray-800">
                    Booked patients on {selectedMailDate}: {affectedAppointments.length} appointment(s)
                  </p>
                  {affectedAppointments.length === 0 ? (
                    <p className="text-xs text-gray-500 mt-1">
                      No booked patients on this date. Pick another date or wait for bookings.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1 text-xs text-gray-700 max-h-28 overflow-y-auto">
                      {affectedAppointments.map((appt) => (
                        <li key={appt._id}>
                          • <b>{appt.user?.name || 'Patient'}</b> ({appt.user?.email || 'No email'}) — {appt.time}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Email Subject</label>
                  <input
                    type="text"
                    value={mailSubject}
                    onChange={(e) => setMailSubject(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Message Content</label>
                  <textarea
                    rows={5}
                    value={mailMessage}
                    onChange={(e) => setMailMessage(e.target.value)}
                    placeholder="Type your emergency consultation update here..."
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={sendingMail || affectedAppointments.length === 0}
                  className="w-full py-2.5 rounded-full bg-primary text-white text-sm font-medium disabled:opacity-50"
                >
                  {sendingMail
                    ? 'Sending Emails...'
                    : `Send Email to Patients on ${selectedMailDate}`}
                </button>
              </form>

              {mailResult && (
                <div className="p-3 rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-700 space-y-1">
                  <p className="font-semibold">{mailResult.msg}</p>
                  {mailResult.sent?.length > 0 && (
                    <p>Sent to: {mailResult.sent.map((r) => r.email).join(', ')}</p>
                  )}
                  {mailResult.failed?.length > 0 && (
                    <p className="text-red-600">
                      Failed: {mailResult.failed.map((r) => `${r.email} (${r.error})`).join(', ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'appointments' && (
            <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-gray-800">My Appointments</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs text-gray-500">Filter by Date:</label>
                  <input
                    type="date"
                    value={apptDateFilter ? appDateToInput(apptDateFilter) : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      setApptDateFilter(val ? inputToAppDate(val) : '');
                    }}
                    className="border border-gray-300 rounded-lg px-2.5 py-1 text-xs"
                  />
                  {apptDateFilter && (
                    <button
                      type="button"
                      onClick={() => setApptDateFilter('')}
                      className="text-xs text-primary underline"
                    >
                      All Dates
                    </button>
                  )}
                </div>
              </div>

              {appointmentDatesList.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setApptDateFilter('')}
                    className={`px-3 py-1 rounded-full text-xs border ${
                      apptDateFilter === ''
                        ? 'bg-primary text-white border-primary'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                    }`}
                  >
                    All Dates
                  </button>
                  {appointmentDatesList.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setApptDateFilter(d)}
                      className={`px-3 py-1 rounded-full text-xs border ${
                        apptDateFilter === d
                          ? 'bg-primary text-white border-primary'
                          : 'bg-gray-50 text-gray-700 border-gray-200'
                      }`}
                    >
                      {d === todayStr ? `Today (${d})` : d}
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'all', label: 'All' },
                  { id: 'visited', label: 'Visited' },
                  { id: 'not_visited', label: 'Not Visited' },
                  { id: 'pending', label: 'Pending' },
                  { id: 'cancelled', label: 'Cancelled' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setApptFilter(f.id)}
                    className={`px-3 py-1 rounded-full text-xs font-medium border ${
                      apptFilter === f.id
                        ? 'bg-primary text-white border-primary'
                        : 'bg-gray-50 text-gray-700 border-gray-200'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {visibleAppointments.length === 0 ? (
                <p className="text-sm text-gray-500 py-8 text-center">No appointments found for the selected date/filter.</p>
              ) : (
                <div className="space-y-3 max-h-[560px] overflow-y-auto pr-1">
                  {visibleAppointments.map((appt) => {
                    const timeCrossed =
                      appt.status === 'booked' && isAppointmentTimeCrossed(appt.date, appt.time);
                    const consultState = appt.consultationStatus || 'pending';
                    const isMarked = consultState === 'consulted' || consultState === 'not_visited';
                    const showEditor = timeCrossed && (!isMarked || editingConsultId === appt._id);
                    const draftNote =
                      notesDrafts[appt._id] !== undefined
                        ? notesDrafts[appt._id]
                        : appt.consultationNotes || '';

                    return (
                      <div
                        key={appt._id}
                        className="p-4 border border-gray-200 rounded-lg space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="text-sm">
                            <p className="font-semibold text-gray-800">{appt.user?.name || 'Patient'}</p>
                            <p className="text-xs text-gray-500">
                              {appt.user?.email || 'No email'} {appt.user?.phone ? `• ${appt.user.phone}` : ''}
                            </p>
                            <p className="text-xs text-gray-600 mt-1">
                              Date: <b>{appt.date}</b> • Time: <b>{appt.time}</b>
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {consultState === 'consulted' && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-green-100 text-green-700">
                                Visited / Consulted
                              </span>
                            )}
                            {consultState === 'not_visited' && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800">
                                Not Visited
                              </span>
                            )}
                            {appt.status === 'booked' && !timeCrossed && (
                              <span className="px-2.5 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                                Upcoming
                              </span>
                            )}
                            <span
                              className={`px-2.5 py-1 rounded-full text-xs font-medium capitalize ${
                                appt.status === 'cancelled'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-green-100 text-green-700'
                              }`}
                            >
                              {appt.status}
                            </span>
                          </div>
                        </div>

                        {isMarked && editingConsultId !== appt._id && (
                          <div className="p-3 rounded-lg bg-gray-50 border border-gray-200 text-xs text-gray-700 flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <span className="font-semibold">Consultation Notes: </span>
                              {appt.consultationNotes ? appt.consultationNotes : 'No notes added.'}
                            </div>
                            {timeCrossed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setNotesDrafts((prev) => ({
                                    ...prev,
                                    [appt._id]: appt.consultationNotes || '',
                                  }));
                                  setEditingConsultId(appt._id);
                                }}
                                className="text-primary underline shrink-0"
                              >
                                Edit Status / Notes
                              </button>
                            )}
                          </div>
                        )}

                        {showEditor && (
                          <div className="p-3 rounded-lg bg-indigo-50/50 border border-indigo-100 space-y-2">
                            <textarea
                              rows={2}
                              value={draftNote}
                              onChange={(e) =>
                                setNotesDrafts((prev) => ({ ...prev, [appt._id]: e.target.value }))
                              }
                              placeholder="Type consultation notes (optional)..."
                              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-xs bg-white"
                            />
                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                disabled={savingConsultId === appt._id}
                                onClick={() => handleUpdateConsultation(appt._id, 'consulted')}
                                className="px-3.5 py-1.5 rounded-lg bg-green-600 text-white text-xs font-medium hover:bg-green-700 disabled:opacity-50"
                              >
                                {draftNote.trim() ? 'Consulted with Notes' : 'Consulted'}
                              </button>
                              <button
                                type="button"
                                disabled={savingConsultId === appt._id}
                                onClick={() => handleUpdateConsultation(appt._id, 'not_visited')}
                                className="px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50"
                              >
                                Not Visited
                              </button>
                              {editingConsultId === appt._id && (
                                <button
                                  type="button"
                                  onClick={() => setEditingConsultId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-600"
                                >
                                  Cancel
                                </button>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default DoctorPanel;
