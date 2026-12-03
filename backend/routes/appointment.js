const express = require('express');
const router = express.Router();
const Appointment = require('../models/Appointment');
const Doctor = require('../models/Doctor');
const DoctorSchedule = require('../models/DoctorSchedule');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendMail } = require('../utils/mailer');

const TOKEN_FEE = 75;

// Auth middleware
const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ msg: 'No token' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ msg: 'Invalid token' });
  }
};

// Book appointment (only after paying Rs. 75 token fee)
router.post('/', auth, async (req, res) => {
  try {
    const { doctor, date, time, tokenFeePaid } = req.body;
    if (!doctor || !date || !time) {
      return res.status(400).json({ msg: 'Doctor, date, and time are required.' });
    }
    if (tokenFeePaid !== true) {
      return res.status(400).json({
        msg: `Please pay the token fee of Rs. ${TOKEN_FEE} to confirm your appointment.`,
      });
    }

    const docRecord = await Doctor.findOne({ $or: [{ _id: doctor }, { name: doctor }] });
    const doctorKeys = [doctor, docRecord?._id, docRecord?.name].filter(Boolean);

    const doctorSchedules = await DoctorSchedule.find({ doctor: { $in: doctorKeys } });
    const hasCustomConfig = doctorSchedules.length > 0 || Boolean(docRecord?.email);

    if (hasCustomConfig) {
      const daySchedule = doctorSchedules.find((s) => s.date === date);
      if (!daySchedule) {
        return res.status(400).json({ msg: 'Doctor has no open schedule on the selected date.' });
      }
      const normalizedTime = String(time).trim().toLowerCase();
      const slotExists = daySchedule.slots.some((s) => s.trim().toLowerCase() === normalizedTime);
      if (!slotExists) {
        return res.status(400).json({ msg: 'Selected time slot is not available in doctor schedule.' });
      }
    }

    // Prevent double booking for the same doctor/date/time globally
    const existingBooked = await Appointment.find({
      doctor: { $in: doctorKeys },
      date,
      status: 'booked',
    });
    const normalizedReqTime = String(time).trim().toLowerCase();
    const slotTaken = existingBooked.some(
      (b) => String(b.time || '').trim().toLowerCase() === normalizedReqTime
    );
    if (slotTaken) {
      return res.status(400).json({ msg: 'This slot is already booked. Please choose another.' });
    }

    const appt = new Appointment({
      user: req.user.id,
      doctor,
      date,
      time,
      tokenFee: TOKEN_FEE,
      tokenFeePaid: true,
    });
    await appt.save();

    // Send confirmation email to user
    try {
      const user = await User.findById(req.user.id);
      if (user) {
        const doc = docRecord || { name: doctor };
        const doctorImgUrl = doc.image ? `${process.env.BASE_URL || 'http://localhost:5000'}${doc.image}` : '';
        const html = `
          <div style="font-family:Arial,sans-serif;max-width:440px;margin:auto;padding:16px;border-radius:12px;background:#f9f9f9;">
            <h2 style="color:#2d7be5;">Appointment Booked</h2>
            <p>Dear ${user.name},</p>
            <p>Your appointment has been <b>booked</b>.</p>
            <div style="margin:16px 0;text-align:center;">
              ${doctorImgUrl ? `<img src='${doctorImgUrl}' alt='Doctor' style='width:100px;height:100px;border-radius:50%;object-fit:cover;margin-bottom:8px;' />` : ''}
              <p style="margin:0;font-size:18px;"><b>${doc.name}</b></p>
              <p style="margin:0 0 8px 0;color:#888;">${doc.speciality || ''}</p>
              <p>Date: <b>${date}</b></p>
              <p>Time: <b>${time}</b></p>
              <p>Token Fee Paid: <b>Rs. ${TOKEN_FEE}</b></p>
            </div>
            <p style="color:#b45309;font-size:13px;">Note: The Rs. ${TOKEN_FEE} token fee is non-refundable if the appointment is cancelled.</p>
            <p style="color:#555;">Thank you for using our hospital appointment system.</p>
          </div>
        `;
        await sendMail({
          to: user.email,
          subject: 'Appointment Booked',
          html
        });
      }
    } catch (e) {
      console.error('Failed to send appointment email:', e.message);
    }

    res.json({ msg: `Appointment booked! Token fee Rs. ${TOKEN_FEE} paid.`, appointment: appt });
  } catch (err) {
    res.status(500).json({ msg: 'Booking error', error: err.message });
  }
});

// List user's appointments
router.get('/', auth, async (req, res) => {
  try {
    const appts = await Appointment.find({ user: req.user.id }).sort({ createdAt: -1 });
    res.json(appts);
  } catch (err) {
    res.status(500).json({ msg: 'List error', error: err.message });
  }
});

// Cancel appointment
router.put('/:id/cancel', auth, async (req, res) => {
  try {
    const appt = await Appointment.findOne({ _id: req.params.id, user: req.user.id });
    if (!appt) return res.status(404).json({ msg: 'Appointment not found' });
    appt.status = 'cancelled';
    await appt.save();
    res.json({
      msg: `Appointment cancelled. Note: Token fee Rs. ${appt.tokenFee || TOKEN_FEE} is non-refundable.`,
      appointment: appt,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Cancel error', error: err.message });
  }
});

// Get full doctor availability (custom calendar schedules + booked slots)
router.get('/availability/:doctor', async (req, res) => {
  try {
    const doctorParam = req.params.doctor;
    const docRecord = await Doctor.findOne({ $or: [{ _id: doctorParam }, { name: doctorParam }] });
    const doctorKeys = Array.from(new Set([doctorParam, docRecord?._id, docRecord?.name].filter(Boolean)));

    const [schedules, appts] = await Promise.all([
      DoctorSchedule.find({ doctor: { $in: doctorKeys } }),
      Appointment.find({ doctor: { $in: doctorKeys }, status: 'booked' }),
    ]);

    res.json({
      hasScheduleConfig: schedules.length > 0 || Boolean(docRecord?.email),
      schedules: schedules.map((s) => ({
        date: s.date,
        startTime: s.startTime,
        endTime: s.endTime,
        interval: s.interval,
        slots: s.slots,
      })),
      bookedSlots: appts.map((a) => ({ date: a.date, time: a.time })),
    });
  } catch (err) {
    res.status(500).json({ msg: 'Availability error', error: err.message });
  }
});

// Get all booked slots for a doctor (legacy endpoint)
router.get('/slots/:doctor', async (req, res) => {
  try {
    const { doctor } = req.params;
    const appts = await Appointment.find({ doctor, status: 'booked' });
    const slots = appts.map(a => ({ date: a.date, time: a.time }));
    res.json(slots);
  } catch (err) {
    res.status(500).json({ msg: 'Slot error', error: err.message });
  }
});

module.exports = router;
