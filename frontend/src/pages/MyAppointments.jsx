import { useEffect, useState, useContext } from "react";
import API, { formatDoctorName, getStoredToken, resolveImageUrl, TOKEN_FEE } from "../api";
import { AppContext } from "../context/appContext";
import { assets } from "../assets/assets";

const MyAppointments = () => {
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const { doctors } = useContext(AppContext);

  useEffect(() => {
    const fetchAppointments = async () => {     
      try {
        const token = getStoredToken();
        if (!token) {
          window.location.href = '/login';
          return;
        }
        const res = await API.get('/appointment', { headers: { Authorization: `Bearer ${token}` } });
        setAppointments(res.data);
      } catch (err) {
        if (err?.response?.status === 401) {
          localStorage.removeItem('token');
          window.location.href = '/login';
          return;
        }
        setMessage('Failed to load appointments');
      } finally {
        setLoading(false);
      }
    };
    fetchAppointments();
  }, []);

  const handleCancel = async (id) => {
    try {
      const token = getStoredToken();
      if (!token) {
        window.location.href = '/login';
        return;
      }
      const res = await API.put(`/appointment/${id}/cancel`, {}, { headers: { Authorization: `Bearer ${token}` } });
      setAppointments(appts => appts.map(a => a._id === id ? { ...a, status: 'cancelled' } : a));
      setMessage(res.data?.msg || `Appointment cancelled. Token fee Rs. ${TOKEN_FEE} is non-refundable.`);
    } catch {
      setMessage('Cancel failed');
    }
  };

  if (loading) return <div className="text-center py-10">Loading appointments...</div>;

  return (
    <div>
      {/* <p className="pb-3 mt-12 font-medium text-zinc-700 border-b">My Appointments</p>   */}
      {message && <div className="mb-4 text-green-600 font-semibold">{message}</div>}
      <div>
        {appointments.length === 0 && <p>No appointments found.</p>}
        {appointments.map((item) => {
          // Find doctor by id or name
          let doc = doctors.find(d => d._id === item.doctor || d.name === item.doctor);
          return (
            <div key={item._id}>
              <div className="grid grid-cols-[1fr_2fr] gap-4 sm:flex sm:gap-6 py-2 border-b items-center">
                <div>
                  <img className="w-32 bg-indigo-50" src={resolveImageUrl(doc?.image, assets.doctor_icon)} alt={formatDoctorName(doc?.name || item.doctor)} />
                </div>
                <div>
                  <p className="font-semibold text-lg">{formatDoctorName(doc?.name || item.doctor)}</p>
                  <p className="text-gray-600">{doc?.speciality || ""}</p>
                  <p>Date: {item.date}</p>
                  <p>Time: {item.time}</p>
                  <p className="text-xs text-gray-600">
                    Token Fee Paid: Rs. {item.tokenFee || TOKEN_FEE}{" "}
                    <span className="text-amber-700">(non-refundable if cancelled)</span>
                  </p>
                  <p>Status: <span className={item.status === 'cancelled' ? 'text-red-500' : 'text-green-600'}>{item.status}</span></p>
                  {item.consultationStatus && item.consultationStatus !== 'pending' && (
                    <p className="text-xs mt-1">
                      Visit Status:{" "}
                      <span className={item.consultationStatus === 'consulted' ? 'text-green-700 font-medium' : 'text-amber-700 font-medium'}>
                        {item.consultationStatus === 'consulted' ? 'Consulted' : 'Not Visited'}
                      </span>
                    </p>
                  )}
                  {item.consultationNotes && (
                    <p className="text-xs text-gray-600 mt-0.5">
                      Doctor Notes: {item.consultationNotes}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <button
                    className="bg-red-500 text-white px-3 py-1 rounded disabled:opacity-50"
                    disabled={item.status === 'cancelled'}
                    onClick={() => handleCancel(item._id)}
                  >
                    Cancel Appointment
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MyAppointments;

