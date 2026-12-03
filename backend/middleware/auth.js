const jwt = require('jsonwebtoken');
const Doctor = require('../models/Doctor');

const extractToken = (req) => req.headers.authorization?.split(' ')[1];

const authAdmin = (req, res, next) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ msg: 'Admin authentication required' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role !== 'admin') {
      return res.status(403).json({ msg: 'Admin access denied' });
    }
    req.admin = decoded;
    next();
  } catch {
    res.status(401).json({ msg: 'Invalid or expired admin token' });
  }
};

const authDoctor = async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return res.status(401).json({ msg: 'Doctor authentication required' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.role !== 'doctor') {
      return res.status(403).json({ msg: 'Doctor access denied' });
    }
    const doctor = await Doctor.findById(decoded.id).select('-password');
    if (!doctor) {
      return res.status(404).json({ msg: 'Doctor account not found' });
    }
    if (doctor.status !== 'approved') {
      return res.status(403).json({ msg: 'Doctor account is not approved by admin' });
    }
    req.doctor = doctor;
    next();
  } catch {
    res.status(401).json({ msg: 'Invalid or expired doctor token' });
  }
};

module.exports = { authAdmin, authDoctor };
