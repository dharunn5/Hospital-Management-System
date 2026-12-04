const bcrypt = require('bcryptjs');
const Doctor = require('../models/Doctor');

function parseAddress(body) {
  if (body.address && typeof body.address === 'string') {
    try {
      const parsed = JSON.parse(body.address);
      return {
        line1: parsed.line1 || '',
        line2: parsed.line2 || '',
      };
    } catch {
      return { line1: body.address, line2: '' };
    }
  }
  if (body.address && typeof body.address === 'object') {
    return {
      line1: body.address.line1 || '',
      line2: body.address.line2 || '',
    };
  }
  return {
    line1: body.addressLine1 || '',
    line2: body.addressLine2 || '',
  };
}

function formatDoctorName(name) {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  if (/^dr\.\s*/i.test(trimmed)) {
    return trimmed.replace(/^dr\.\s*/i, 'Dr. ');
  }
  if (/^dr\s+/i.test(trimmed)) {
    return trimmed.replace(/^dr\s+/i, 'Dr. ');
  }
  return `Dr. ${trimmed}`;
}

async function createDoctorRecord({ body, file, status }) {
  const { name, email, password, speciality, degree, experience, about, fees } = body;
  if (!name || !email || !password || !speciality) {
    const err = new Error('Name, email, password, and speciality are required');
    err.statusCode = 400;
    throw err;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = await Doctor.findOne({ email: normalizedEmail });
  if (existing) {
    const err = new Error('A doctor with this email already exists');
    err.statusCode = 400;
    throw err;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  const parsedFees = Number(fees);
  const rawExp = experience !== undefined && experience !== '' ? String(experience).trim() : '0';
  if (!/^\d+$/.test(rawExp)) {
    const err = new Error('Experience must be a whole number starting from 0');
    err.statusCode = 400;
    throw err;
  }
  const expNum = Number(rawExp);
  const formattedExperience = `${expNum} ${expNum === 1 ? 'Year' : 'Years'}`;

  const doctor = await Doctor.create({
    name: formatDoctorName(name),
    email: normalizedEmail,
    password: hashedPassword,
    image: file ? `/uploads/${file.filename}` : (body.image || ''),
    speciality: speciality.trim(),
    degree: (degree || 'MBBS').trim(),
    experience: formattedExperience,
    about: (about || '').trim(),
    fees: Number.isFinite(parsedFees) && parsedFees >= 0 ? parsedFees : 50,
    address: parseAddress(body),
    status,
    available: true,
  });

  const safeDoctor = doctor.toObject();
  delete safeDoctor.password;
  return safeDoctor;
}

function parseTimeToMinutes(timeStr) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeStr || '').trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

function formatMinutes12h(totalMinutes) {
  const hours24 = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${String(hours12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

function generateTimeSlots(startTime, endTime, intervalMinutes) {
  const startMin = parseTimeToMinutes(startTime);
  const endMin = parseTimeToMinutes(endTime);
  const step = Number(intervalMinutes);

  if (startMin === null || endMin === null || !Number.isInteger(step) || step < 5 || step > 240) {
    return null;
  }
  if (endMin - startMin < step) {
    return [];
  }

  const slots = [];
  for (let t = startMin; t + step <= endMin; t += step) {
    slots.push(formatMinutes12h(t));
  }
  return slots;
}

function parseAppointmentDateTime(dateStr, timeStr) {
  const dateParts = String(dateStr || '').trim().split('/');
  if (dateParts.length !== 3) return null;
  const [day, month, year] = dateParts.map(Number);
  const timeMatch = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(timeStr || '').trim());
  if (!day || !month || !year || !timeMatch) return null;

  let hours = Number(timeMatch[1]);
  const mins = Number(timeMatch[2]);
  const period = timeMatch[3].toUpperCase();
  if (period === 'PM' && hours !== 12) hours += 12;
  if (period === 'AM' && hours === 12) hours = 0;

  return new Date(year, month - 1, day, hours, mins, 0, 0);
}

module.exports = {
  createDoctorRecord,
  formatDoctorName,
  generateTimeSlots,
  parseAppointmentDateTime,
};
