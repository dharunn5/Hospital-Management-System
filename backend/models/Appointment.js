const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  doctor: { type: String, required: true }, // doctor name or id
  date: { type: String, required: true },
  time: { type: String, required: true },
  tokenFee: { type: Number, default: 75 },
  tokenFeePaid: { type: Boolean, default: false },
  status: { type: String, enum: ['booked', 'cancelled'], default: 'booked' },
  consultationStatus: {
    type: String,
    enum: ['pending', 'consulted', 'not_visited'],
    default: 'pending',
  },
  consultationNotes: { type: String, default: '' },
  consultedAt: { type: Date },
}, { timestamps: true });

module.exports = mongoose.model('Appointment', appointmentSchema);
