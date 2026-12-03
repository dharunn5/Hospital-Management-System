import { useCallback, useState, useEffect } from "react";
import API from '../api';
import { doctors as staticDoctors } from '../assets/assets';
import { AppContext } from "./appContext";

const AppContextProvider = (props) => {

    const currencySymbol = "₹";
    const [doctors, setDoctors] = useState(staticDoctors);

    const refreshDoctors = useCallback(async () => {
        try {
            const { data } = await API.get('/doctor');
            if (Array.isArray(data) && data.length > 0) {
                setDoctors(data);
            } else {
                setDoctors(staticDoctors);
            }
        } catch (err) {
            console.error('Error fetching doctors, using static fallback:', err);
            setDoctors(staticDoctors);
        }
    }, []);

    useEffect(() => {
        refreshDoctors();
    }, [refreshDoctors]);

    const value = {
        doctors, currencySymbol, refreshDoctors
    };
    return (
        <AppContext.Provider value={value}>
            {props.children}
        </AppContext.Provider>
    )
} 

export default AppContextProvider
