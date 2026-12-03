import { useEffect, useRef, useState } from 'react'
import { assets } from '../assets/assets'
import { NavLink, useNavigate } from 'react-router-dom'
import API, { getStoredToken, resolveImageUrl } from '../api'

const Navbar = () => {

    const navigate = useNavigate();
    const [token, setToken] = useState(() => !!getStoredToken());
    const [profilePic, setProfilePic] = useState(assets.profile_pic);
    const [menuOpen, setMenuOpen] = useState(false);
    const dropdownRef = useRef(null);

    // Sync token state with localStorage changes
    useEffect(() => {
        const syncToken = () => setToken(!!getStoredToken());
        window.addEventListener('storage', syncToken);
        return () => window.removeEventListener('storage', syncToken);
    }, []);

    // Close dropdown on outside click
    useEffect(() => {
        const handleOutsideClick = (e) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
                setMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', handleOutsideClick);
        return () => document.removeEventListener('mousedown', handleOutsideClick);
    }, []);

    // Fetch user profile image when token changes
    useEffect(() => {
        const fetchProfile = async () => {
            const activeToken = getStoredToken();
            if (!activeToken) {
                setToken(false);
                setProfilePic(assets.profile_pic);
                return;
            }
            try {
                const res = await API.get('/profile', { headers: { Authorization: `Bearer ${activeToken}` } });
                setProfilePic(resolveImageUrl(res.data.image, assets.profile_pic));
            } catch (err) {
                if (err?.response?.status === 401) {
                    localStorage.removeItem('token');
                    setToken(false);
                }
                setProfilePic(assets.profile_pic);
            }
        };
        fetchProfile();
        // Listen for profile update event
        window.addEventListener('profile-updated', fetchProfile);
        return () => window.removeEventListener('profile-updated', fetchProfile);
    }, [token]);

    const handleLogout = () => {
        localStorage.removeItem('token');
        setToken(false);
        setMenuOpen(false);
        window.location.href = '/login';
    };

    const goTo = (path) => {
        setMenuOpen(false);
        navigate(path);
    };

    return (
        <>
            <div className='flex items-center justify-between text-sm py-4 mb-5 border-b border-b-gray-400'>
                <img onClick={() => navigate('/')} className='w-44 cursor-pointer' src={assets.logo} alt="logo" />
                <ul className='hidden md:flex items-start gap-5 font-medium'>
                    <NavLink to='/'>
                        <li className='py-1'>HOME</li>
                        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden' />
                    </NavLink>
                    <NavLink to='/doctors'>
                        <li className='py-1'>ALL DOCTORS</li>
                        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden' />
                    </NavLink>
                    <NavLink to='/about'>
                        <li className='py-1'>ABOUT</li>
                        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden' />
                    </NavLink>
                    <NavLink to='/contact'>
                        <li className='py-1'>CONTACT</li>
                        <hr className='border-none outline-none h-0.5 bg-primary w-3/5 m-auto hidden' />
                    </NavLink>
                </ul>
                <div className='flex items-center gap-3 relative' ref={dropdownRef}>
                    {token ? (
                        <button
                            type="button"
                            onClick={() => setMenuOpen((prev) => !prev)}
                            className='flex items-center gap-2 cursor-pointer'
                        >
                            <img className='w-8 h-8 rounded-full object-cover' src={profilePic} alt="userpicture" />
                            <img className='w-2.5' src={assets.dropdown_icon} alt="menu" />
                        </button>
                    ) : (
                        <>
                            <button
                                type="button"
                                className='bg-primary text-white px-6 sm:px-8 py-2.5 sm:py-3 rounded-full font-light'
                                onClick={() => navigate('/login')}
                            >
                                Login
                            </button>
                            <button
                                type="button"
                                onClick={() => setMenuOpen((prev) => !prev)}
                                className='flex items-center gap-1.5 px-3 py-2.5 rounded-full border border-gray-300 text-gray-700 hover:bg-gray-50'
                                aria-label="Open portals menu"
                            >
                                <img className='w-2.5' src={assets.dropdown_icon} alt="dropdown" />
                            </button>
                        </>
                    )}

                    {menuOpen && (
                        <div className='absolute top-12 right-0 text-base font-medium text-gray-600 z-30'>
                            <div className='min-w-48 bg-stone-100 rounded-lg shadow-lg border border-gray-200 flex flex-col gap-3 p-4'>
                                {token && (
                                    <>
                                        <p onClick={() => goTo('/my-profile')} className='hover:text-black cursor-pointer'>My Profile</p>
                                        <p onClick={() => goTo('/my-appointments')} className='hover:text-black cursor-pointer'>My Appointments</p>
                                        <hr className='border-gray-300' />
                                    </>
                                )}
                                <p onClick={() => goTo('/doctor')} className='hover:text-black cursor-pointer'>Doctor Panel</p>
                                <p onClick={() => goTo('/admin')} className='hover:text-black cursor-pointer'>Admin Panel</p>
                                {token && (
                                    <>
                                        <hr className='border-gray-300' />
                                        <p onClick={handleLogout} className='hover:text-red-600 cursor-pointer'>Logout</p>
                                    </>
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    )
}

export default Navbar
