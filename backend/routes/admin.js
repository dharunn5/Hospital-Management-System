const express = require('express');
const jwt = require('jsonwebtoken');
const Doctor = require('../models/Doctor');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { authAdmin } = require('../middleware/auth');
const { uploadDoctorImage } = require('../middleware/upload');
const { createDoctorRecord } = require('../utils/doctorHelper');
const { sendMail } = require('../utils/mailer');

const router = express.Router();

// Admin login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ msg: 'Email and password are required' });
    }

    const adminEmail = (process.env.ADMIN_EMAIL || 'admin@hospital.com').trim().toLowerCase();
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';

    if (email.trim().toLowerCase() !== adminEmail || password !== adminPassword) {
      return res.status(401).json({ msg: 'Invalid admin credentials' });
    }

    const token = jwt.sign({ email: adminEmail, role: 'admin' }, process.env.JWT_SECRET, { expiresIn: '1d' });
    res.json({ msg: 'Admin login successful', token, admin: { email: adminEmail } });
  } catch (err) {
    res.status(500).json({ msg: 'Admin login error', error: err.message });
  }
});

// Admin dashboard summary
router.get('/dashboard', authAdmin, async (req, res) => {
  try {
    const [doctors, appointmentsCount, patientsCount] = await Promise.all([
      Doctor.find().select('status'),
      Appointment.countDocuments(),
      User.countDocuments(),
    ]);

    const approvedDoctors = doctors.filter((d) => !d.status || d.status === 'approved').length;
    const pendingDoctors = doctors.filter((d) => d.status === 'pending').length;
    const rejectedDoctors = doctors.filter((d) => d.status === 'rejected').length;

    res.json({
      totalDoctors: doctors.length,
      approvedDoctors,
      pendingDoctors,
      rejectedDoctors,
      totalAppointments: appointmentsCount,
      totalPatients: patientsCount,
    });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to load dashboard stats', error: err.message });
  }
});

// List all doctors (pending, approved, rejected)
router.get('/doctors', authAdmin, async (req, res) => {
  try {
    const doctors = await Doctor.find().select('-password').sort({ createdAt: -1 });
    res.json(doctors);
  } catch (err) {
    res.status(500).json({ msg: 'Failed to fetch doctors', error: err.message });
  }
});

// Admin adds a doctor directly (auto-approved)
router.post('/doctors', authAdmin, uploadDoctorImage.single('image'), async (req, res) => {
  try {
    const doctor = await createDoctorRecord({
      body: req.body,
      file: req.file,
      status: 'approved',
    });
    res.status(201).json({ msg: 'Doctor added successfully', doctor });
  } catch (err) {
    res.status(err.statusCode || 500).json({ msg: err.message || 'Failed to add doctor' });
  }
});

// Approve or reject a signed-up doctor
router.patch('/doctors/:id/status', authAdmin, async (req, res) => {
  try {
    const { status } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ msg: 'Status must be approved or rejected' });
    }

    const doctor = await Doctor.findByIdAndUpdate(
      req.params.id,
      { status, available: status === 'approved' },
      { new: true }
    ).select('-password');

    if (!doctor) {
      return res.status(404).json({ msg: 'Doctor not found' });
    }

    if (doctor.email && process.env.SMTP_USER && process.env.SMTP_PASS) {
      const subject = status === 'approved'
        ? 'Doctor Account Approved'
        : 'Doctor Registration Update';
      const html = status === 'approved'
        ? `<p>Dear ${doctor.name},</p><p>Your doctor account has been <b>approved</b> by the hospital admin. You can now sign in to the Doctor Panel.</p>`
        : `<p>Dear ${doctor.name},</p><p>Your doctor registration request was not approved at this time. Please contact hospital administration for details.</p>`;
      sendMail({ to: doctor.email, subject, html }).catch((mailErr) => {
        console.error('Failed to send doctor status email:', mailErr.message);
      });
    }

    res.json({ msg: `Doctor ${status}`, doctor });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to update doctor status', error: err.message });
  }
});

// Toggle doctor availability
router.patch('/doctors/:id/availability', authAdmin, async (req, res) => {
  try {
    const doctor = await Doctor.findById(req.params.id).select('-password');
    if (!doctor) {
      return res.status(404).json({ msg: 'Doctor not found' });
    }
    doctor.available = !doctor.available;
    await doctor.save();
    res.json({ msg: 'Availability updated', doctor });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to update availability', error: err.message });
  }
});

// Delete a doctor
router.delete('/doctors/:id', authAdmin, async (req, res) => {
  try {
    const doctor = await Doctor.findByIdAndDelete(req.params.id);
    if (!doctor) {
      return res.status(404).json({ msg: 'Doctor not found' });
    }
    res.json({ msg: 'Doctor removed' });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to delete doctor', error: err.message });
  }
});

// List all hospital appointments
router.get('/appointments', authAdmin, async (req, res) => {
  try {
    const [appointments, doctors] = await Promise.all([
      Appointment.find().populate('user', 'name email phone').sort({ createdAt: -1 }),
      Doctor.find().select('_id name speciality image'),
    ]);

    const doctorMap = new Map();
    for (const d of doctors) {
      doctorMap.set(d._id, d);
      doctorMap.set(d.name, d);
    }

    const enriched = appointments.map((appt) => {
      const obj = appt.toObject();
      const doc = doctorMap.get(obj.doctor);
      return {
        ...obj,
        doctorInfo: doc || { _id: obj.doctor, name: obj.doctor, speciality: '', image: '' },
      };
    });

    res.json(enriched);
  } catch (err) {
    res.status(500).json({ msg: 'Failed to fetch appointments', error: err.message });
  }
});

// Admin cancels an appointment
router.put('/appointments/:id/cancel', authAdmin, async (req, res) => {
  try {
    const appt = await Appointment.findById(req.params.id);
    if (!appt) {
      return res.status(404).json({ msg: 'Appointment not found' });
    }
    appt.status = 'cancelled';
    await appt.save();
    res.json({ msg: 'Appointment cancelled', appointment: appt });
  } catch (err) {
    res.status(500).json({ msg: 'Failed to cancel appointment', error: err.message });
  }
});

module.exports = router;
