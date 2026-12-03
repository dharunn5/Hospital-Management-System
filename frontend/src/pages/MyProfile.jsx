import { useEffect, useState, useRef } from "react";
import API, { getStoredToken, resolveImageUrl } from "../api";
import { assets } from "../assets/assets";

const defaultProfile = {
  name: "",
  image: "",
  email: "",
  phone: "",
  address: { line1: "", line2: "" },
  gender: "Male",
  dob: "",
};

const normalizeProfile = (data) => ({
  ...defaultProfile,
  ...data,
  phone: data?.phone || "",
  gender: data?.gender || "Male",
  dob: data?.dob || "",
  address: {
    line1: data?.address?.line1 || "",
    line2: data?.address?.line2 || "",
  },
  image: data?.image ? resolveImageUrl(data.image) : "",
});

const MyProfile = () => {
  const [userData, setUserData] = useState(defaultProfile);
  const [savedProfile, setSavedProfile] = useState(defaultProfile);
  const [isEdit, setIsEdit] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [imgFile, setImgFile] = useState(null);
  const [imgPreview, setImgPreview] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("success");
  const fileInputRef = useRef();

  // Fetch user profile on mount
  useEffect(() => {
    const fetchProfile = async () => {
      try {
        const token = getStoredToken();
        if (!token) {
          window.location.href = "/login";
          return;
        }
        const res = await API.get("/profile", {
          headers: { Authorization: `Bearer ${token}` },
        });
        const profile = normalizeProfile(res.data);
        setUserData(profile);
        setSavedProfile(profile);
      } catch (err) {
        if (err?.response?.status === 401) {
          localStorage.removeItem("token");
          window.location.href = "/login";
          return;
        }
        setMessageType("error");
        setMessage("Failed to load profile");
      } finally {
        setLoading(false);
      }
    };
    fetchProfile();
  }, []);

  // Handle image preview
  useEffect(() => {
    if (imgFile) {
      const reader = new FileReader();
      reader.onload = (e) => setImgPreview(e.target.result);
      reader.readAsDataURL(imgFile);
    } else {
      setImgPreview("");
    }
  }, [imgFile]);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) setImgFile(file);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      setMessage("");
      const token = getStoredToken();
      if (!token) {
        window.location.href = "/login";
        return;
      }

      let imageUrl = userData.image;
      if (imgFile) {
        const formData = new FormData();
        formData.append("image", imgFile);
        const imgRes = await API.post("/profile/image", formData, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "multipart/form-data",
          },
        });
        imageUrl = resolveImageUrl(imgRes.data.image);
      }

      const res = await API.put(
        "/profile",
        {
          name: userData.name,
          phone: userData.phone,
          address: userData.address,
          gender: userData.gender,
          dob: userData.dob,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const updatedProfile = normalizeProfile({
        ...res.data.user,
        image: imageUrl || res.data.user?.image || "",
      });

      setUserData(updatedProfile);
      setSavedProfile(updatedProfile);
      setIsEdit(false);
      setImgFile(null);
      setImgPreview("");
      setMessageType("success");
      setMessage("Profile updated!");
      window.dispatchEvent(new Event("profile-updated"));
    } catch (err) {
      console.error(err);
      setMessageType("error");
      setMessage(err?.response?.data?.msg || "Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    setUserData(savedProfile);
    setIsEdit(false);
    setImgFile(null);
    setImgPreview("");
    setMessage("");
  };

  if (loading) return <div className="text-center py-10">Loading profile...</div>;

  const displayedImage = isEdit
    ? imgPreview || userData.image || assets.upload_area
    : userData.image || assets.profile_pic;

  return (
    <div className="max-w-2xl mx-auto bg-white rounded-xl shadow-lg p-8 mt-8 flex flex-col items-center">
      <div className="relative mb-6">
        <img
          onClick={() => isEdit && fileInputRef.current?.click()}
          className={`w-32 h-32 rounded-full object-cover border-4 border-primary ${
            isEdit ? "cursor-pointer" : ""
          }`}
          src={displayedImage}
          alt={userData.name || "profile"}
        />
        {isEdit && (
          <button
            type="button"
            className="absolute bottom-2 right-2 bg-primary text-white px-2.5 py-1 rounded-full text-xs shadow hover:bg-blue-700"
            onClick={() => fileInputRef.current?.click()}
          >
            {userData.image || imgPreview ? "Change" : "Upload"}
          </button>
        )}
        <input
          type="file"
          ref={fileInputRef}
          style={{ display: "none" }}
          accept="image/*"
          onChange={handleImageChange}
        />
      </div>

      {message && (
        <div
          className={`mb-4 font-semibold ${
            messageType === "error" ? "text-red-600" : "text-green-600"
          }`}
        >
          {message}
        </div>
      )}

      <div className="w-full flex flex-col gap-4">
        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Name:</label>
          {isEdit ? (
            <input
              className="bg-gray-100 rounded px-2 py-1 flex-1"
              type="text"
              value={userData.name}
              onChange={(e) => setUserData((u) => ({ ...u, name: e.target.value }))}
            />
          ) : (
            <span className="text-lg">{userData.name}</span>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Email:</label>
          <input
            className="bg-gray-100 rounded px-2 py-1 flex-1 text-blue-500"
            type="email"
            value={userData.email}
            disabled
          />
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Phone:</label>
          {isEdit ? (
            <input
              className="bg-gray-100 rounded px-2 py-1 flex-1"
              type="tel"
              placeholder="Enter phone number"
              value={userData.phone}
              onChange={(e) => setUserData((u) => ({ ...u, phone: e.target.value }))}
            />
          ) : (
            <span>{userData.phone || "Not set"}</span>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Address:</label>
          {isEdit ? (
            <div className="flex-1 flex flex-col gap-1.5">
              <input
                className="bg-gray-100 rounded px-2 py-1"
                type="text"
                value={userData.address.line1}
                onChange={(e) =>
                  setUserData((u) => ({
                    ...u,
                    address: { ...u.address, line1: e.target.value },
                  }))
                }
                placeholder="Line 1"
              />
              <input
                className="bg-gray-100 rounded px-2 py-1"
                type="text"
                value={userData.address.line2}
                onChange={(e) =>
                  setUserData((u) => ({
                    ...u,
                    address: { ...u.address, line2: e.target.value },
                  }))
                }
                placeholder="Line 2"
              />
            </div>
          ) : (
            <span>
              {userData.address.line1 || userData.address.line2 ? (
                <>
                  {userData.address.line1}
                  {userData.address.line1 && userData.address.line2 && <br />}
                  {userData.address.line2}
                </>
              ) : (
                "Not set"
              )}
            </span>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Gender:</label>
          {isEdit ? (
            <select
              className="bg-gray-100 rounded px-2 py-1 flex-1"
              value={userData.gender}
              onChange={(e) => setUserData((u) => ({ ...u, gender: e.target.value }))}
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
            </select>
          ) : (
            <span>{userData.gender || "Not set"}</span>
          )}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-2">
          <label className="w-28 font-semibold">Birthday:</label>
          {isEdit ? (
            <input
              className="bg-gray-100 rounded px-2 py-1 flex-1"
              type="date"
              value={userData.dob}
              onChange={(e) => setUserData((u) => ({ ...u, dob: e.target.value }))}
            />
          ) : (
            <span>{userData.dob || "Not set"}</span>
          )}
        </div>
      </div>

      <div className="flex gap-4 mt-8">
        {isEdit ? (
          <>
            <button
              className="bg-primary text-white px-6 py-2 rounded-full font-semibold hover:bg-blue-700 disabled:opacity-60"
              onClick={handleSave}
              disabled={saving}
              type="button"
            >
              {saving ? "Saving..." : "Save"}
            </button>
            <button
              className="bg-gray-200 text-gray-700 px-6 py-2 rounded-full font-semibold hover:bg-gray-300"
              onClick={handleCancel}
              type="button"
            >
              Cancel
            </button>
          </>
        ) : (
          <button
            className="bg-primary text-white px-6 py-2 rounded-full font-semibold hover:bg-blue-700"
            onClick={() => setIsEdit(true)}
            type="button"
          >
            Edit
          </button>
        )}
      </div>
    </div>
  );
};

export default MyProfile;
