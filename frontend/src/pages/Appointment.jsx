import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AppContext } from '../context/appContext';
import { assets } from '../assets/assets';
import RelatedDoctors from '../components/RelatedDoctors';
import CalendarPicker from '../components/CalendarPicker';
import API, {
  formatDoctorName,
  generateSlotLabels,
  getStoredToken,
  parseAppDate,
  parseTime12hToMinutes,
  resolveImageUrl,
  toAppDate,
  TOKEN_FEE,
} from '../api';

const Appointment = () => {
  const { docId } = useParams();
  const { doctors, currencySymbol } = useContext(AppContext);

  const [docInfo, setDocInfo] = useState(null);
  const [hasScheduleConfig, setHasScheduleConfig] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [bookedSlots, setBookedSlots] = useState([]);
  const [loadingAvailability, setLoadingAvailability] = useState(true);

  const todayStr = useMemo(() => toAppDate(new Date()), []);
  const [selectedDate, setSelectedDate] = useState('');
  const [slotTime, setSlotTime] = useState('');
  const [toast, setToast] = useState({ show: false, type: '', message: '' });
  const [isBooking, setIsBooking] = useState(false);

  const showToast = (type, message, duration = 3000) => {
    setToast({ show: true, type, message });
    setTimeout(() => setToast({ show: false, type: '', message: '' }), duration);
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [docId]);

  useEffect(() => {
    const doc = doctors.find((d) => d._id === docId);
    setDocInfo(doc || null);
  }, [doctors, docId]);

  const fetchAvailability = useCallback(async (doctorId) => {
    if (!doctorId) return;
    setLoadingAvailability(true);
    try {
      const res = await API.get(`/appointment/availability/${doctorId}`);
      const custom = Boolean(res.data.hasScheduleConfig);
      const docSchedules = Array.isArray(res.data.schedules) ? res.data.schedules : [];
      const booked = Array.isArray(res.data.bookedSlots) ? res.data.bookedSlots : [];

      setHasScheduleConfig(custom);
      setSchedules(docSchedules);
      setBookedSlots(booked);

      if (custom) {
        const todayMidnight = new Date();
        todayMidnight.setHours(0, 0, 0, 0);
        const upcoming = docSchedules
          .filter((s) => {
            const d = parseAppDate(s.date);
            return d && d >= todayMidnight && Array.isArray(s.slots) && s.slots.length > 0;
          })
          .sort((a, b) => (parseAppDate(a.date)?.getTime() || 0) - (parseAppDate(b.date)?.getTime() || 0));

        setSelectedDate(upcoming[0]?.date || '');
      } else {
        setSelectedDate(toAppDate(new Date()));
      }
      setSlotTime('');
    } catch {
      setHasScheduleConfig(false);
      setSchedules([]);
      setBookedSlots([]);
      setSelectedDate(toAppDate(new Date()));
      setSlotTime('');
    } finally {
      setLoadingAvailability(false);
    }
  }, []);

  useEffect(() => {
    if (!docInfo) return;
    fetchAvailability(docInfo._id || docInfo.name);
  }, [docInfo, fetchAvailability]);

  const scheduleMap = useMemo(() => {
    const map = new Map();
    schedules.forEach((s) => {
      map.set(s.date, s);
    });
    return map;
  }, [schedules]);

  const highlightedDates = useMemo(() => {
    if (!hasScheduleConfig) return {};
    const map = {};
    schedules.forEach((s) => {
      if (s.slots?.length > 0) {
        map[s.date] = { title: `${s.slots.length} slot(s) configured` };
      }
    });
    return map;
  }, [hasScheduleConfig, schedules]);

  const isDateDisabled = useCallback(
    (dateStr) => {
      if (!hasScheduleConfig) return false;
      const sched = scheduleMap.get(dateStr);
      return !sched || !Array.isArray(sched.slots) || sched.slots.length === 0;
    },
    [hasScheduleConfig, scheduleMap]
  );

  // Build time slots for the chosen calendar date
  const daySlots = useMemo(() => {
    if (!selectedDate) return [];

    let rawSlots = [];
    if (hasScheduleConfig) {
      const sched = scheduleMap.get(selectedDate);
      rawSlots = sched?.slots || [];
    } else {
      rawSlots = generateSlotLabels('10:00', '21:00', 30);
    }

    const now = new Date();
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const isToday = selectedDate === todayStr;

    return rawSlots.map((time) => {
      const normalized = time.trim().toLowerCase();
      const isBooked = bookedSlots.some(
        (b) => b.date === selectedDate && String(b.time || '').trim().toLowerCase() === normalized
      );
      const slotMinutes = parseTime12hToMinutes(time);
      const isPastToday = isToday && slotMinutes !== null && slotMinutes <= nowMinutes;
      return {
        time,
        booked: isBooked,
        past: isPastToday,
        disabled: isBooked || isPastToday,
      };
    });
  }, [selectedDate, hasScheduleConfig, scheduleMap, bookedSlots, todayStr]);

  const handlePayTokenAndBook = async () => {
    if (isBooking) return;
    if (!selectedDate || !slotTime || !docInfo) {
      showToast('error', 'Please pick a date and time slot first.');
      return;
    }

    const chosenSlot = daySlots.find((s) => s.time === slotTime);
    if (!chosenSlot || chosenSlot.disabled) {
      showToast('error', 'Selected slot is no longer available.');
      return;
    }

    const token = getStoredToken();
    if (!token) {
      showToast('error', 'Please login before paying token fee & booking.', 1500);
      setTimeout(() => {
        window.location.href = '/login';
      }, 1500);
      return;
    }

    setIsBooking(true);
    try {
      const res = await API.post(
        '/appointment',
        {
          doctor: docInfo._id,
          date: selectedDate,
          time: slotTime,
          tokenFeePaid: true,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );

      showToast('success', res.data.msg || `Token fee ₹${TOKEN_FEE} paid & appointment booked!`, 2000);
      setTimeout(() => {
        window.location.href = '/my-appointments';
      }, 2000);
    } catch (err) {
      console.error('Booking error:', err);
      const errorMessage = err?.response?.data?.msg || 'Booking failed. Please try again.';
      if (err?.response?.status === 401 || errorMessage === 'Invalid token') {
        localStorage.removeItem('token');
        showToast('error', 'Session expired. Please login again.', 1500);
        setTimeout(() => {
          window.location.href = '/login';
        }, 1500);
      } else {
        showToast('error', errorMessage);
      }
    } finally {
      setIsBooking(false);
    }
  };

  if (!doctors || !doctors.length) {
    return <div className='text-center text-lg py-10'>Loading doctors...</div>;
  }
  if (!docInfo) {
    return (
      <div className='text-center text-lg py-10 text-red-600'>
        No doctor found for this ID. Please check the URL or try again later.
      </div>
    );
  }

  return (
    <>
      <div>
        {/*------------------Doctor Details------------------*/}
        <div className='flex flex-col sm:flex-row gap-4'>
          <div>
            <img
              className='bg-primary w-full sm:max-w-72 rounded-lg aspect-square object-cover'
              src={resolveImageUrl(docInfo.image, assets.doctor_icon)}
              alt={formatDoctorName(docInfo.name)}
            />
          </div>

          <div className='flex-1 border border-gray-400 rounded-lg p-8 py-7 bg-white mx-2 sm:mx-0 mt-[-80px] sm:mt-0'>
            <p className='flex items-center gap-2 text-2xl font-medium text-gray-900'>
              {formatDoctorName(docInfo.name)} <img className='w-5' src={assets.verified_icon} alt='Verified' />
            </p>
            <div className='flex items-center gap-2 text-gray-600 text-sm mt-1'>
              <p>
                {docInfo.degree} - {docInfo.speciality}
              </p>
              <button type='button' className='py-0.5 px-2 border text-xs rounded-full'>
                {docInfo.experience}
              </button>
            </div>

            <div>
              <p className='flex items-center gap-1 text-sm font-medium text-gray-900 mt-3'>
                About <img src={assets.info_icon} alt='' />
              </p>
              <p className='text-sm text-gray-500 max-w-[700px] mt-1'>{docInfo.about}</p>
            </div>

            <div className='mt-4 p-3.5 rounded-lg bg-amber-50 border border-amber-200 max-w-md space-y-1'>
              <p className='text-gray-800 font-medium text-sm'>
                Consultation Fee:{' '}
                <span className='font-semibold'>
                  {currencySymbol} {docInfo.fees}
                </span>
              </p>
              <p className='text-gray-800 font-medium text-sm'>
                Booking Token Fee:{' '}
                <span className='font-semibold text-primary'>
                  {currencySymbol} {TOKEN_FEE}
                </span>
              </p>
              <p className='text-xs text-amber-800 font-medium'>
                Note: Token fee Rs. {TOKEN_FEE} is non-refundable and will not be returned back if cancelled.
              </p>
            </div>
          </div>
        </div>

        {/*------------------Calendar & Timing Slots------------------*/}
        <div className='sm:ml-72 sm:pl-4 mt-6 font-medium text-gray-700'>
          <p className='text-lg text-gray-800 font-semibold'>Select Date & Timing Slot</p>

          {loadingAvailability ? (
            <div className='py-6 text-sm text-gray-500'>Loading doctor schedule...</div>
          ) : (
            <div className='mt-4 flex flex-col lg:flex-row gap-6 items-start'>
              <div>
                <p className='text-xs text-gray-500 mb-2'>
                  {hasScheduleConfig
                    ? 'Highlighted dates have appointment slots created by the doctor.'
                    : 'Pick a date from the calendar to view available timing slots.'}
                </p>
                <CalendarPicker
                  selectedDates={selectedDate ? [selectedDate] : []}
                  onSelectDate={(dateStr) => {
                    setSelectedDate(dateStr);
                    setSlotTime('');
                  }}
                  highlightedDates={highlightedDates}
                  isDateDisabled={isDateDisabled}
                />
              </div>

              <div className='flex-1 w-full'>
                <p className='text-sm font-semibold text-gray-800 mb-2'>
                  {selectedDate ? `Available Timings for ${selectedDate}` : 'Select a date on the calendar'}
                </p>

                {!selectedDate ? (
                  <div className='p-4 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-500'>
                    {hasScheduleConfig && schedules.length === 0
                      ? 'This doctor has not created any appointment slots yet.'
                      : 'Please choose a date from the calendar.'}
                  </div>
                ) : daySlots.length === 0 ? (
                  <div className='p-4 rounded-xl border border-gray-200 bg-gray-50 text-sm text-gray-500'>
                    No timing slots available for {selectedDate}.
                  </div>
                ) : (
                  <div className='flex flex-wrap gap-3 py-2'>
                    {daySlots.map((slot) => (
                      <button
                        key={slot.time}
                        type='button'
                        disabled={slot.disabled}
                        onClick={() => !slot.disabled && setSlotTime(slot.time)}
                        title={
                          slot.booked
                            ? 'This slot is already booked'
                            : slot.past
                            ? 'This time has already passed'
                            : ''
                        }
                        className={`text-sm font-light px-5 py-2 rounded-full border transition-colors ${
                          slot.disabled
                            ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed line-through'
                            : slot.time === slotTime
                            ? 'bg-primary text-white border-primary cursor-pointer'
                            : 'text-gray-600 border-gray-300 hover:border-primary cursor-pointer'
                        }`}
                      >
                        {slot.time.toLowerCase()}
                      </button>
                    ))}
                  </div>
                )}

                <div className='mt-6 p-4 rounded-xl border border-indigo-200 bg-indigo-50/50 space-y-2 max-w-md'>
                  <p className='text-xs text-gray-700'>
                    To confirm your appointment, you must pay the booking token fee of{' '}
                    <b>Rs. {TOKEN_FEE}</b>. Clicking the button below pays the token fee and books your slot immediately.
                  </p>
                  <p className='text-xs text-amber-800 font-medium'>
                    Cancellation policy: Token fee Rs. {TOKEN_FEE} will not be returned back if cancelled.
                  </p>
                  <button
                    type='button'
                    className='bg-primary text-white text-sm font-medium px-8 py-3 rounded-full w-full sm:w-auto disabled:opacity-50 disabled:cursor-not-allowed'
                    disabled={isBooking || !selectedDate || !slotTime}
                    onClick={handlePayTokenAndBook}
                  >
                    {isBooking
                      ? 'Processing Payment & Booking...'
                      : `Pay Token Fee (₹${TOKEN_FEE}) & Book`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {toast.show && (
            <div
              className={`fixed left-1/2 top-20 transform -translate-x-1/2 z-50 px-6 py-3 rounded-lg shadow-lg text-white text-base font-semibold transition-all duration-300 ${
                toast.type === 'success' ? 'bg-green-600' : 'bg-red-500'
              }`}
              style={{ minWidth: 240, textAlign: 'center' }}
            >
              {toast.message}
            </div>
          )}
        </div>

        {/*------------------ Listing Related Doctors------------------*/}
        <RelatedDoctors docId={docId} speciality={docInfo.speciality} />
      </div>
    </>
  );
};

export default Appointment;
