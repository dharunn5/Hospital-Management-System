const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Doctor = require('../models/Doctor');
const DoctorSchedule = require('../models/DoctorSchedule');
const Appointment = require('../models/Appointment');
const { authDoctor } = require('../middleware/auth');
const { uploadDoctorImage } = require('../middleware/upload');
const { createDoctorRecord, generateTimeSlots, parseAppointmentDateTime } = require('../utils/doctorHelper');
const { sendMail } = require('../utils/mailer');

const router = express.Router();

// Doctor signup (requires admin approval before login)
router.post('/signup', uploadDoctorImage.single('image'), async (req, res) => {
  try {
    const doctor = await createDoctorRecord({
      body: req.body,
      file: req.file,
      status: 'pending',
    });
    res.status(201).json({
      msg: 'Signup submitted! Your account is awaiting admin approval.',
      doctor,
    });
  } catch (err) {
    res.status(err.statusCode || 500).json({ msg: err.message || 'Doctor signup failed' });
  }
});

// Doctor login (only allowed once admin approves)
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ msg: 'Email and password are required' });
    }

    const doctor = await Doctor.findOne({ email: email.trim().toLowerCase() });
    if (!doctor || !doctor.password) {
      return res.status(400).json({ msg: 'Invalid credentials' });
    }

    const match = await bcrypt.compare(password, doctor.password);
    if (!match) {
      return res.status(400).json({ msg: 'Invalid credentials' });
    }

    if (doctor.status === 'pending') {
      return res.status(403).json({ msg: 'Your account is pending admin approval.' });
    }
    if (doctor.status === 'rejected') {
      return res.status(403).json({ msg: 'Your doctor registration was rejected by admin.' });
    }

    const token = jwt.sign({ id: doctor._id, role: 'doctor' }, process.env.JWT_SECRET, { expiresIn: '1d' });
    const safeDoctor = doctor.toObject();
    delete safeDoctor.password;

    res.json({ msg: 'Login successful', token, doctor: safeDoctor });
  } catch (err) {
    res.status(500).json({ msg: 'Doctor login error', error: err.message });
  }
});

// Get logged-in doctor's profile
router.get('/me', authDoctor, async (req, res) => {
  res.json(req.doctor);
});

// Update logged-in doctor's profile/availability
router.put('/profile', authDoctor, async (req, res) => {
  try {
    const { fees, about, available, address, experience } = req.body;
    const doctor = await Doctor.findById(req.doctor._id);
    if (!doctor) {
      return res.status(404).json({ msg: 'Doctor not found' });
    }
    if (fees !== undefined) {
      const parsedFees = Number(fees);
      if (Number.isFinite(parsedFees) && parsedFees >= 0) doctor.fees = parsedFees;
    }
    if (about !== undefined) doctor.about = about;
    if (available !== undefined) doctor.available = Boolean(available);
    if (experience !== undefined) doctor.experience = experience;
    if (address !== undefined) doctor.address = address;

    await doctor.save();
    const safeDoctor = doctor.toObject();
    delete safeDoctor.password;
    res.json({ msg: 'Profile updated', doctor: safeDoctor });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to update profile', error: err.message });
  }
});

// Get appointments for the logged-in doctor
router.get('/appointments', authDoctor, async (req, res) => {
  try {
    const query = {
      doctor: { $in: [req.doctor._id, req.doctor.name] },
    };
    if (req.query.date) {
      query.date = req.query.date;
    }

    const appointments = await Appointment.find(query)
      .populate('user', 'name email phone')
      .sort({ createdAt: -1 });

    res.json(appointments);
  } catch (err) {
    res.status(500).json({ msg: 'Failed to fetch doctor appointments', error: err.message });
  }
});

// Mark appointment as consulted (visited) or not visited with optional notes after appointment time has passed
router.patch('/appointments/:id/consultation', authDoctor, async (req, res) => {
  try {
    const { consultationStatus, consultationNotes } = req.body;
    if (!['consulted', 'not_visited'].includes(consultationStatus)) {
      return res.status(400).json({ msg: 'consultationStatus must be consulted or not_visited' });
    }

    const appt = await Appointment.findOne({
      _id: req.params.id,
      doctor: { $in: [req.doctor._id, req.doctor.name] },
    }).populate('user', 'name email phone');

    if (!appt) {
      return res.status(404).json({ msg: 'Appointment not found' });
    }
    if (appt.status === 'cancelled') {
      return res.status(400).json({ msg: 'Cannot update consultation status for a cancelled appointment' });
    }

    const apptDate = parseAppointmentDateTime(appt.date, appt.time);
    if (apptDate && apptDate > new Date()) {
      return res.status(400).json({
        msg: 'Consultation status can only be updated after the appointment time has passed.',
      });
    }

    appt.consultationStatus = consultationStatus;
    appt.consultationNotes = String(consultationNotes || '').trim();
    appt.consultedAt = new Date();
    await appt.save();

    res.json({
      msg: consultationStatus === 'consulted' ? 'Marked as consulted.' : 'Marked as not visited.',
      appointment: appt,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to update consultation status', error: err.message });
  }
});

// Get saved appointment schedules for the logged-in doctor
router.get('/schedules', authDoctor, async (req, res) => {
  try {
    const schedules = await DoctorSchedule.find({ doctor: req.doctor._id }).sort({ createdAt: -1 });
    res.json(schedules);
  } catch (err) {
    res.status(500).json({ msg: 'Failed to fetch schedules', error: err.message });
  }
});

// Create or update flexible appointment schedules for selected calendar days
router.post('/schedules', authDoctor, async (req, res) => {
  try {
    const { dates, startTime, endTime, interval, customSlots } = req.body;
    if (!Array.isArray(dates) || dates.length === 0) {
      return res.status(400).json({ msg: 'Please select at least one date from the calendar' });
    }

    const generated = generateTimeSlots(startTime, endTime, interval);
    if (generated === null) {
      return res.status(400).json({ msg: 'Invalid start time, end time, or interval (5–240 minutes)' });
    }
    if (generated.length === 0) {
      return res.status(400).json({ msg: 'Last appointment ending time must allow at least one slot' });
    }

    let finalSlots = generated;
    if (Array.isArray(customSlots) && customSlots.length > 0) {
      const allowedSet = new Set(generated);
      finalSlots = customSlots.filter((s) => allowedSet.has(s));
      if (finalSlots.length === 0) {
        return res.status(400).json({ msg: 'Please keep at least one time slot enabled' });
      }
    }

    const uniqueDates = Array.from(
      new Set(dates.map((d) => String(d || '').trim()).filter((d) => /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(d)))
    );
    if (uniqueDates.length === 0) {
      return res.status(400).json({ msg: 'No valid calendar dates provided' });
    }

    const saved = await Promise.all(
      uniqueDates.map((date) =>
        DoctorSchedule.findOneAndUpdate(
          { doctor: req.doctor._id, date },
          {
            doctor: req.doctor._id,
            date,
            startTime,
            endTime,
            interval: Number(interval),
            slots: finalSlots,
          },
          { upsert: true, new: true }
        )
      )
    );

    res.status(201).json({
      msg: `Created appointments for ${saved.length} day(s) (${finalSlots.length} slots per day).`,
      schedules: saved,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to save schedules', error: err.message });
  }
});

// Delete a scheduled day
router.delete('/schedules/:id', authDoctor, async (req, res) => {
  try {
    const removed = await DoctorSchedule.findOneAndDelete({
      _id: req.params.id,
      doctor: req.doctor._id,
    });
    if (!removed) {
      return res.status(404).json({ msg: 'Schedule not found' });
    }
    res.json({ msg: 'Schedule removed' });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to delete schedule', error: err.message });
  }
});

// Send emergency consultation email to all patients with booked appointments on the selected day
router.post('/emergency-mail', authDoctor, async (req, res) => {
  try {
    const { date, subject, message } = req.body;
    if (!date || !message || !message.trim()) {
      return res.status(400).json({ msg: 'Date and message content are required' });
    }

    const appointments = await Appointment.find({
      doctor: { $in: [req.doctor._id, req.doctor.name] },
      date,
      status: 'booked',
    }).populate('user', 'name email');

    if (appointments.length === 0) {
      return res.status(404).json({ msg: `No booked appointments found for ${date}` });
    }

    // Group appointment times per patient email so each patient gets one clear notification
    const recipientsMap = new Map();
    for (const appt of appointments) {
      if (!appt.user || !appt.user.email) continue;
      const email = appt.user.email;
      if (!recipientsMap.has(email)) {
        recipientsMap.set(email, {
          name: appt.user.name || 'Patient',
          email,
          times: [],
        });
      }
      recipientsMap.get(email).times.push(appt.time);
    }

    const recipients = Array.from(recipientsMap.values());
    if (recipients.length === 0) {
      return res.status(404).json({ msg: 'No patient email addresses found for these appointments' });
    }

    const mailSubject = (subject && subject.trim()) || `Emergency Consultation Notice - ${req.doctor.name}`;
    const safeMessageHtml = message
      .trim()
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\n/g, '<br />');

    const results = await Promise.allSettled(
      recipients.map((recipient) => {
        const html = `
          <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:20px;border:1px solid #e5e7eb;border-radius:12px;background:#ffffff;">
            <h2 style="color:#5f6FFF;margin-top:0;">Emergency Consultation Update</h2>
            <p>Dear ${recipient.name},</p>
            <p>This is an important notice from <b>${req.doctor.name}</b> (${req.doctor.speciality}) regarding your appointment on <b>${date}</b> (${recipient.times.join(', ')}):</p>
            <div style="margin:16px 0;padding:14px;background:#f8fafc;border-left:4px solid #5f6FFF;border-radius:6px;color:#1f2937;">
              ${safeMessageHtml}
            </div>
            <p style="color:#6b7280;font-size:13px;">We apologize for any inconvenience and appreciate your understanding.</p>
          </div>
        `;
        return sendMail({
          to: recipient.email,
          subject: mailSubject,
          html,
          text: `Dear ${recipient.name},\n\nNotice from ${req.doctor.name} regarding your appointment on ${date} (${recipient.times.join(', ')}):\n\n${message.trim()}`,
        });
      })
    );

    const sent = [];
    const failed = [];
    results.forEach((result, idx) => {
      const recipient = recipients[idx];
      if (result.status === 'fulfilled') {
        sent.push(recipient);
      } else {
        failed.push({ ...recipient, error: result.reason?.message || 'Failed to send email' });
      }
    });

    if (sent.length === 0) {
      return res.status(500).json({
        msg: `Failed to send emails: ${failed[0]?.error || 'SMTP error'}`,
        sentCount: 0,
        failedCount: failed.length,
        failed,
      });
    }

    res.json({
      msg: `Emergency mail sent to ${sent.length} patient(s)${failed.length ? ` (${failed.length} failed)` : ''}.`,
      totalAppointments: appointments.length,
      recipientsCount: recipients.length,
      sentCount: sent.length,
      failedCount: failed.length,
      sent,
      failed,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to send emergency mail', error: err.message });
  }
});

module.exports = router;
