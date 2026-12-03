import { SPECIALITIES } from '../api';

const DoctorFormFields = ({ form, setForm, imagePreview, onImageChange }) => {
  const updateField = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <label className="cursor-pointer flex items-center gap-3">
          {imagePreview ? (
            <img
              src={imagePreview}
              alt="Doctor preview"
              className="w-16 h-16 rounded-full object-cover border border-gray-300"
            />
          ) : (
            <div className="w-16 h-16 rounded-full bg-indigo-50 border border-dashed border-primary flex items-center justify-center text-xs text-primary font-medium">
              Photo
            </div>
          )}
          <span className="text-sm text-gray-600 underline">Upload doctor photo (optional)</span>
          <input type="file" accept="image/*" onChange={onImageChange} className="hidden" />
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm text-gray-600 mb-1">Full Name *</label>
          <input
            type="text"
            value={form.name}
            onChange={updateField('name')}
            placeholder="Dr. John Doe"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Email *</label>
          <input
            type="email"
            value={form.email}
            onChange={updateField('email')}
            placeholder="doctor@hospital.com"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Password *</label>
          <input
            type="password"
            value={form.password}
            onChange={updateField('password')}
            placeholder="Minimum 6 characters"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Speciality *</label>
          <select
            value={form.speciality}
            onChange={updateField('speciality')}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white"
          >
            {SPECIALITIES.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Degree</label>
          <input
            type="text"
            value={form.degree}
            onChange={updateField('degree')}
            placeholder="MBBS, MD"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Experience (Years) *</label>
          <input
            type="number"
            min="0"
            step="1"
            value={form.experience}
            onKeyDown={(e) => {
              if (['-', '+', 'e', 'E', '.'].includes(e.key)) {
                e.preventDefault();
              }
            }}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '' || (/^\d+$/.test(val) && Number(val) >= 0)) {
                setForm((prev) => ({ ...prev, experience: val }));
              }
            }}
            placeholder="0"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
            required
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Consultation Fees</label>
          <input
            type="number"
            min="0"
            value={form.fees}
            onChange={updateField('fees')}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-sm text-gray-600 mb-1">Address Line 1</label>
          <input
            type="text"
            value={form.addressLine1}
            onChange={updateField('addressLine1')}
            placeholder="Clinic / Hospital Wing"
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          />
        </div>
      </div>

      <div>
        <label className="block text-sm text-gray-600 mb-1">Address Line 2</label>
        <input
          type="text"
          value={form.addressLine2}
          onChange={updateField('addressLine2')}
          placeholder="City, State"
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
        />
      </div>

      <div>
        <label className="block text-sm text-gray-600 mb-1">About Doctor</label>
        <textarea
          rows={3}
          value={form.about}
          onChange={updateField('about')}
          placeholder="Specialization, clinical background, and patient care focus..."
          className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
        />
      </div>
    </div>
  );
};

export default DoctorFormFields;
