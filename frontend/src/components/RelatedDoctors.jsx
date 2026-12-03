import { AppContext } from '../context/appContext';
import { useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatDoctorName, resolveImageUrl, TOKEN_FEE } from '../api';
import { assets } from '../assets/assets';

const RelatedDoctors = ({ docId, speciality }) => {

    const {doctors, currencySymbol} = useContext(AppContext);
    const navigate = useNavigate();

    const [relDoc,setRelDoc] = useState([]);

    useEffect(() => {
        if(doctors.length > 0 && speciality){
            const doctorsData = doctors.filter((doc) => doc.speciality === speciality && doc._id !== docId);
            setRelDoc(doctorsData);
        }
    },[doctors,speciality,docId]);

  return (
    <>
    <div className='flex flex-col items-center gap-4 my-16 text-gray-900 md:mx-10'>
        <h1 className='text-3xl font-medium'>Related Doctors</h1>
        <p className='sm:w-1/3 text-center text-sm'>Simply browse through our extensive list of trusted doctors.</p>
        <div className='w-full grid grid-cols-auto gap-4 pt-5 gap-y-6 px-3 sm:px-0'>
            {relDoc.slice(0,5).map((item,index)=>( 
                <div onClick={() => {navigate(`/appointment/${item._id}`); scrollTo(0,0)}} key={index} className='border border-blue-200 rounded-xl overflow-hidden cursor-pointer hover:-translate-y-2 transition-all duration-500'>
                    <img className='bg-blue-50 w-full aspect-square object-cover' src={resolveImageUrl(item.image, assets.doctor_icon)} alt={formatDoctorName(item.name)} />
                    <div className='p-4'>
                        <div className='flex items-center gap-2 text-sm text-center text-green-500'>
                            <p className='w-2 h-2 bg-green-500 rounded-full'></p> <p>Available</p>
                        </div>
                        <p className='text-green-900 text-lg font-medium'>{formatDoctorName(item.name)}</p>
                        <p className='text-gray-600 text-sm'>{item.speciality}</p>
                        <p className='text-gray-700 text-xs font-medium mt-2'>Fee: {currencySymbol}{item.fees}</p>
                        <p className='text-amber-700 text-[11px] mt-0.5'>
                          Token Fee: {currencySymbol}{TOKEN_FEE} (non-refundable if cancelled)
                        </p>
                    </div>
                </div>
            ))}
        </div>
        <button onClick={()=>{navigate('/doctors'); scrollTo(0,0)} } className='bg-blue-50 text-gray-600 px-12 py-3 rounded-full mt-10'>More</button>
    </div>
    </>
  )
}

export default RelatedDoctors
