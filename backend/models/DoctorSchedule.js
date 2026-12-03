const mongoose = require('mongoose');

const doctorScheduleSchema = new mongoose.Schema({
  doctor: { type: String, required: true, index: true },
  date: { type: String, required: true }, // D/M/YYYY
  startTime: { type: String, required: true }, // HH:mm
  endTime: { type: String, required: true }, // HH:mm
  interval: { type: Number, required: true, min: 5 }, // minutes
  slots: [{ type: String, required: true }],
}, { timestamps: true });

doctorScheduleSchema.index({ doctor: 1, date: 1 }, { unique: true });

module.exports = mongoose.model('DoctorSchedule', doctorScheduleSchema);
