const mongoose = require('mongoose');

const doctorSchema = new mongoose.Schema({
  _id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
  name: { type: String, required: true, trim: true },
  email: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
  password: { type: String },
  image: { type: String, default: '' },
  speciality: { type: String, required: true },
  degree: { type: String, default: 'MBBS' },
  experience: { type: String, default: '0 Years' },
  about: { type: String, default: '' },
  fees: { type: Number, default: 50 },
  address: {
    line1: { type: String, default: '' },
    line2: { type: String, default: '' }
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'approved'
  },
  available: { type: Boolean, default: true }
}, { timestamps: true });

module.exports = mongoose.model('Doctor', doctorSchema);
