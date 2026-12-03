import { useMemo, useState } from 'react';
import { toAppDate } from '../api';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const CalendarPicker = ({
  selectedDates = [],
  onSelectDate,
  highlightedDates = {},
  isDateDisabled,
}) => {
  const today = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  }, []);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());

  const selectedSet = useMemo(() => new Set(selectedDates), [selectedDates]);

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const items = [];
    for (let i = 0; i < firstDay; i++) {
      items.push(null);
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(viewYear, viewMonth, day);
      items.push({
        day,
        dateObj,
        dateStr: toAppDate(dateObj),
      });
    }
    return items;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  return (
    <div className="border border-gray-200 rounded-xl p-4 bg-white max-w-sm w-full">
      <div className="flex items-center justify-between mb-3">
        <button
          type="button"
          onClick={goPrevMonth}
          className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 text-sm"
        >
          ‹
        </button>
        <p className="font-semibold text-gray-800 text-sm">
          {MONTHS[viewMonth]} {viewYear}
        </p>
        <button
          type="button"
          onClick={goNextMonth}
          className="px-2.5 py-1 rounded-lg border border-gray-200 text-gray-600 hover:bg-gray-100 text-sm"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-gray-400 mb-2">
        {WEEKDAYS.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell) {
            return <div key={`empty-${idx}`} className="h-10" />;
          }
          const isPast = cell.dateObj < today;
          const customDisabled = isDateDisabled ? isDateDisabled(cell.dateStr, cell.dateObj) : false;
          const disabled = isPast || customDisabled;
          const isSelected = selectedSet.has(cell.dateStr);
          const highlight = highlightedDates[cell.dateStr];

          return (
            <button
              key={cell.dateStr}
              type="button"
              disabled={disabled}
              onClick={() => onSelectDate(cell.dateStr)}
              title={highlight?.title || cell.dateStr}
              className={`h-10 rounded-lg text-xs font-medium flex flex-col items-center justify-center relative transition-colors ${
                isSelected
                  ? 'bg-primary text-white'
                  : disabled
                  ? 'text-gray-300 cursor-not-allowed bg-gray-50'
                  : highlight
                  ? 'bg-indigo-50 text-primary border border-indigo-200 hover:bg-indigo-100'
                  : 'text-gray-700 hover:bg-gray-100 border border-transparent'
              }`}
            >
              <span>{cell.day}</span>
              {highlight && !isSelected && (
                <span className="w-1.5 h-1.5 rounded-full bg-green-500 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CalendarPicker;
