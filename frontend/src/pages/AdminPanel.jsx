import { useCallback, useContext, useEffect, useState } from 'react';
import API, { authHeaders, formatDoctorName, getStoredToken, INITIAL_DOCTOR_FORM, resolveImageUrl } from '../api';
import { assets } from '../assets/assets';
import { AppContext } from '../context/appContext';
import DoctorFormFields from '../components/DoctorFormFields';

const STATUS_BADGE = {
  approved: 'bg-green-100 text-green-700',
  pending: 'bg-amber-100 text-amber-700',
  rejected: 'bg-red-100 text-red-700',
};

const AdminPanel = () => {
  const { refreshDoctors } = useContext(AppContext);
  const [adminToken, setAdminToken] = useState(() => getStoredToken('adminToken'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [activeTab, setActiveTab] = useState('dashboard');
  const [stats, setStats] = useState(null);
  const [doctors, setDoctors] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(false);

  const [doctorForm, setDoctorForm] = useState(INITIAL_DOCTOR_FORM);
  const [doctorImage, setDoctorImage] = useState(null);
  const [imagePreview, setImagePreview] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const showFeedback = (type, text) => {
    setFeedback({ type, text });
  };

  useEffect(() => {
    if (!feedback.text) return;
    const timer = setTimeout(() => setFeedback({ type: '', text: '' }), 5000);
    return () => clearTimeout(timer);
  }, [feedback]);

  const handleLogout = useCallback(() => {
    localStorage.removeItem('adminToken');
    setAdminToken(null);
    setStats(null);
    setDoctors([]);
    setAppointments([]);
  }, []);

  const loadAdminData = useCallback(async (token) => {
    if (!token) return;
    setLoading(true);
    try {
      const headers = authHeaders(token);
      const [dashRes, docsRes, apptsRes] = await Promise.all([
        API.get('/admin/dashboard', { headers }),
        API.get('/admin/doctors', { headers }),
        API.get('/admin/appointments', { headers }),
      ]);
      setStats(dashRes.data);
      setDoctors(docsRes.data);
      setAppointments(apptsRes.data);
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        handleLogout();
      }
      showFeedback('error', err?.response?.data?.msg || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  }, [handleLogout]);

  useEffect(() => {
    if (adminToken) {
      loadAdminData(adminToken);
    }
  }, [adminToken, loadAdminData]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setFeedback({ type: '', text: '' });
    try {
      const res = await API.post('/admin/login', { email, password });
      localStorage.setItem('adminToken', res.data.token);
      setAdminToken(res.data.token);
      showFeedback('success', 'Logged in as Hospital Admin');
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || err.message || 'Admin login failed');
    }
  };

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDoctorImage(file);
    const reader = new FileReader();
    reader.onload = (ev) => setImagePreview(ev.target.result);
    reader.readAsDataURL(file);
  };

  const handleAddDoctor = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const formData = new FormData();
      Object.entries(doctorForm).forEach(([key, value]) => {
        formData.append(key, value);
      });
      if (doctorImage) {
        formData.append('image', doctorImage);
      }

      await API.post('/admin/doctors', formData, {
        headers: {
          ...authHeaders(adminToken),
          'Content-Type': 'multipart/form-data',
        },
      });

      setDoctorForm(INITIAL_DOCTOR_FORM);
      setDoctorImage(null);
      setImagePreview('');
      showFeedback('success', 'Doctor added and approved successfully!');
      await Promise.all([loadAdminData(adminToken), refreshDoctors?.()]);
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || 'Failed to add doctor');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproval = async (id, status) => {
    try {
      await API.patch(`/admin/doctors/${id}/status`, { status }, { headers: authHeaders(adminToken) });
      showFeedback('success', `Doctor ${status} successfully.`);
      await Promise.all([loadAdminData(adminToken), refreshDoctors?.()]);
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || 'Failed to update doctor status');
    }
  };

  const handleToggleAvailability = async (id) => {
    try {
      await API.patch(`/admin/doctors/${id}/availability`, {}, { headers: authHeaders(adminToken) });
      await Promise.all([loadAdminData(adminToken), refreshDoctors?.()]);
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || 'Failed to toggle availability');
    }
  };

  const handleDeleteDoctor = async (id) => {
    try {
      await API.delete(`/admin/doctors/${id}`, { headers: authHeaders(adminToken) });
      showFeedback('success', 'Doctor removed.');
      await Promise.all([loadAdminData(adminToken), refreshDoctors?.()]);
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || 'Failed to remove doctor');
    }
  };

  const handleCancelAppointment = async (id) => {
    try {
      await API.put(`/admin/appointments/${id}/cancel`, {}, { headers: authHeaders(adminToken) });
      showFeedback('success', 'Appointment cancelled.');
      await loadAdminData(adminToken);
    } catch (err) {
      showFeedback('error', err?.response?.data?.msg || 'Failed to cancel appointment');
    }
  };

  if (!adminToken) {
    return (
      <form onSubmit={handleAdminLogin} className="min-h-[75vh] flex items-center justify-center">
        <div className="flex flex-col gap-4 p-8 min-w-[340px] sm:min-w-96 border rounded-xl text-zinc-600 text-sm shadow-lg bg-white">
          {feedback.text && (
            <div className={`w-full text-center py-2 px-3 rounded font-medium ${feedback.type === 'success' ? 'bg-green-100 text-green-700 border border-green-300' : 'bg-red-100 text-red-700 border border-red-300'}`}>
              {feedback.text}
            </div>
          )}
          <div>
            <p className="text-2xl font-semibold text-gray-800">Admin Panel Login</p>
            <p className="text-gray-500 mt-1">Sign in to manage doctors, approvals, and appointments</p>
          </div>
          <div className="w-full">
            <label className="block mb-1">Admin Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@hospital.com"
              className="border border-zinc-300 rounded w-full p-2"
              required
            />
          </div>
          <div className="w-full">
            <label className="block mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              className="border border-zinc-300 rounded w-full p-2"
              required
            />
          </div>
          <button type="submit" className="bg-primary text-white w-full py-2.5 rounded-full text-base font-medium">
            Login to Admin Panel
          </button>
        </div>
      </form>
    );
  }

  const pendingDoctors = doctors.filter((d) => d.status === 'pending');

  return (
    <div className="py-6 min-h-[75vh]">
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-gray-200 mb-6">
        <div>
          <h1 className="text-2xl font-semibold text-gray-800">Hospital Admin Panel</h1>
          <p className="text-sm text-gray-500">Approve doctor registrations, add doctors, and monitor appointments</p>
        </div>
        <button
          onClick={handleLogout}
          className="px-5 py-2 rounded-full border border-gray-300 text-sm text-gray-700 hover:bg-gray-100"
        >
          Logout Admin
        </button>
      </div>

      {feedback.text && (
        <div className={`mb-5 px-4 py-3 rounded-lg text-sm font-medium ${feedback.type === 'success' ? 'bg-green-100 text-green-700 border border-green-300' : 'bg-red-100 text-red-700 border border-red-300'}`}>
          {feedback.text}
        </div>
      )}

      <div className="flex flex-col md:flex-row gap-6">
        {/* Sidebar Navigation */}
        <div className="md:w-56 flex md:flex-col gap-2 overflow-x-auto pb-2 md:pb-0">
          {[
            { id: 'dashboard', label: 'Dashboard' },
            { id: 'approvals', label: `Pending Approvals (${pendingDoctors.length})` },
            { id: 'add-doctor', label: 'Add Doctor' },
            { id: 'doctors', label: `All Doctors (${doctors.length})` },
            { id: 'appointments', label: `Appointments (${appointments.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`text-left px-4 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
                activeTab === tab.id
                  ? 'bg-primary text-white'
                  : 'bg-gray-50 text-gray-700 hover:bg-gray-100 border border-gray-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Main Content */}
        <div className="flex-1 bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          {loading && !stats ? (
            <div className="py-10 text-center text-gray-500">Loading admin dashboard...</div>
          ) : (
            <>
              {activeTab === 'dashboard' && stats && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 rounded-xl border border-gray-200 bg-indigo-50/50">
                      <p className="text-sm text-gray-500">Approved Doctors</p>
                      <p className="text-3xl font-semibold text-gray-800 mt-1">{stats.approvedDoctors}</p>
                    </div>
                    <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70">
                      <p className="text-sm text-amber-700">Pending Approvals</p>
                      <p className="text-3xl font-semibold text-amber-800 mt-1">{stats.pendingDoctors}</p>
                    </div>
                    <div className="p-4 rounded-xl border border-gray-200 bg-blue-50/50">
                      <p className="text-sm text-gray-500">Total Appointments</p>
                      <p className="text-3xl font-semibold text-gray-800 mt-1">{stats.totalAppointments}</p>
                    </div>
                    <div className="p-4 rounded-xl border border-gray-200 bg-green-50/50">
                      <p className="text-sm text-gray-500">Registered Patients</p>
                      <p className="text-3xl font-semibold text-gray-800 mt-1">{stats.totalPatients}</p>
                    </div>
                  </div>

                  {pendingDoctors.length > 0 && (
                    <div className="p-4 rounded-xl border border-amber-300 bg-amber-50 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-sm text-amber-900 font-medium">
                        {pendingDoctors.length} doctor signup request(s) waiting for your approval.
                      </p>
                      <button
                        onClick={() => setActiveTab('approvals')}
                        className="px-4 py-2 rounded-full bg-primary text-white text-sm font-medium"
                      >
                        Review Pending Requests
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => setActiveTab('add-doctor')}
                      className="px-5 py-2.5 rounded-full bg-primary text-white text-sm font-medium"
                    >
                      + Add New Doctor
                    </button>
                    <button
                      onClick={() => setActiveTab('appointments')}
                      className="px-5 py-2.5 rounded-full border border-gray-300 text-sm text-gray-700 hover:bg-gray-50"
                    >
                      View Appointments
                    </button>
                  </div>
                </div>
              )}

              {activeTab === 'approvals' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-gray-800">Doctor Signup Approval Queue</h2>
                  {pendingDoctors.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6">No pending doctor signup requests.</p>
                  ) : (
                    pendingDoctors.map((doc) => (
                      <div
                        key={doc._id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 border border-gray-200 rounded-xl"
                      >
                        <div className="flex items-start gap-4">
                          <img
                            src={resolveImageUrl(doc.image, assets.doctor_icon)}
                            alt={doc.name}
                            className="w-16 h-16 rounded-lg object-cover bg-blue-50"
                          />
                          <div className="text-sm">
                            <p className="font-semibold text-base text-gray-800">{formatDoctorName(doc.name)}</p>
                            <p className="text-gray-600">{doc.email}</p>
                            <p className="text-primary font-medium mt-0.5">
                              {doc.speciality} • {doc.degree} • {doc.experience} • Fee: ₹{doc.fees}
                            </p>
                            {doc.about && <p className="text-gray-500 mt-1 max-w-xl">{doc.about}</p>}
                          </div>
                        </div>
                        <div className="flex gap-2 shrink-0">
                          <button
                            onClick={() => handleApproval(doc._id, 'approved')}
                            className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => handleApproval(doc._id, 'rejected')}
                            className="px-4 py-2 rounded-lg bg-red-500 text-white text-sm font-medium hover:bg-red-600"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {activeTab === 'add-doctor' && (
                <form onSubmit={handleAddDoctor} className="space-y-5">
                  <div>
                    <h2 className="text-lg font-semibold text-gray-800">Add Doctor Directly</h2>
                    <p className="text-sm text-gray-500">
                      Doctors added by admin are automatically approved and can immediately sign in to the Doctor Panel.
                    </p>
                  </div>
                  <DoctorFormFields
                    form={doctorForm}
                    setForm={setDoctorForm}
                    imagePreview={imagePreview}
                    onImageChange={handleImageChange}
                  />
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-full bg-primary text-white text-sm font-medium disabled:opacity-60"
                  >
                    {submitting ? 'Adding Doctor...' : 'Add Doctor'}
                  </button>
                </form>
              )}

              {activeTab === 'doctors' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-gray-800">All Doctors</h2>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {doctors.map((doc) => {
                      const status = doc.status || 'approved';
                      return (
                        <div
                          key={doc._id}
                          className="flex items-start justify-between gap-3 p-4 border border-gray-200 rounded-xl"
                        >
                          <div className="flex items-start gap-3">
                            <img
                              src={resolveImageUrl(doc.image, assets.doctor_icon)}
                              alt={doc.name}
                              className="w-14 h-14 rounded-lg object-cover bg-blue-50"
                            />
                            <div className="text-sm">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-gray-800">{formatDoctorName(doc.name)}</p>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${STATUS_BADGE[status] || STATUS_BADGE.approved}`}>
                                  {status}
                                </span>
                              </div>
                              <p className="text-gray-600">{doc.speciality} • {doc.degree}</p>
                              {doc.email && <p className="text-gray-500 text-xs">{doc.email}</p>}
                              <label className="inline-flex items-center gap-2 mt-2 text-xs text-gray-600 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={doc.available !== false}
                                  onChange={() => handleToggleAvailability(doc._id)}
                                />
                                Available for booking
                              </label>
                            </div>
                          </div>
                          <div className="flex flex-col gap-1.5 shrink-0">
                            {status !== 'approved' && (
                              <button
                                onClick={() => handleApproval(doc._id, 'approved')}
                                className="px-3 py-1 rounded bg-green-600 text-white text-xs"
                              >
                                Approve
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteDoctor(doc._id)}
                              className="px-3 py-1 rounded border border-red-300 text-red-600 text-xs hover:bg-red-50"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'appointments' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-semibold text-gray-800">All Appointments</h2>
                  {appointments.length === 0 ? (
                    <p className="text-sm text-gray-500 py-6">No appointments found.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm text-left border-collapse">
                        <thead>
                          <tr className="border-b border-gray-200 text-gray-500">
                            <th className="py-2.5 pr-4">Patient</th>
                            <th className="py-2.5 pr-4">Doctor</th>
                            <th className="py-2.5 pr-4">Date & Time</th>
                            <th className="py-2.5 pr-4">Status</th>
                            <th className="py-2.5">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {appointments.map((appt) => (
                            <tr key={appt._id} className="border-b border-gray-100">
                              <td className="py-3 pr-4">
                                <p className="font-medium text-gray-800">{appt.user?.name || 'Unknown'}</p>
                                <p className="text-xs text-gray-500">{appt.user?.email || ''}</p>
                              </td>
                              <td className="py-3 pr-4">
                                <p className="font-medium text-gray-800">{formatDoctorName(appt.doctorInfo?.name || appt.doctor)}</p>
                                <p className="text-xs text-gray-500">{appt.doctorInfo?.speciality || ''}</p>
                              </td>
                              <td className="py-3 pr-4">
                                {appt.date} • {appt.time}
                              </td>
                              <td className="py-3 pr-4">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${appt.status === 'cancelled' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                                  {appt.status}
                                </span>
                              </td>
                              <td className="py-3">
                                {appt.status === 'booked' && (
                                  <button
                                    onClick={() => handleCancelAppointment(appt._id)}
                                    className="px-3 py-1 rounded bg-red-500 text-white text-xs hover:bg-red-600"
                                  >
                                    Cancel
                                  </button>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;
