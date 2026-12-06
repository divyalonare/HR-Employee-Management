import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Result, today, useResource } from './ui';
import './calendar.css';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthLabel = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateLabel = new Intl.DateTimeFormat('en-IN', { dateStyle: 'full', timeZone: 'UTC' });
const dateKey = date => date.toISOString().slice(0, 10);

export function AttendanceCalendar() {
    const current = today();
    const [month, setMonth] = useState(() => new Date(current.slice(0, 7) + '-01T00:00:00Z'));
    const year = month.getUTCFullYear();
    const index = month.getUTCMonth();
    const last = new Date(Date.UTC(year, index + 1, 0));
    const weekCount = Math.ceil((month.getUTCDay() + last.getUTCDate()) / 7);
    const report = useResource('/reports/summary', { from: dateKey(month), to: dateKey(last) });
    const counts = new Map();
    for (const row of report.data?.daily_attendance ?? []) {
        counts.set(row.attendance_date, (counts.get(row.attendance_date) ?? 0) + row.count);
    }

    function changeMonth(offset) {
        setMonth(new Date(Date.UTC(year, index + offset, 1)));
    }

    function renderDay(week, weekday) {
        const day = week * 7 + weekday - month.getUTCDay() + 1;
        if (day < 1 || day > last.getUTCDate()) return <td className="calendar-empty" key={weekday} />;
        const date = new Date(Date.UTC(year, index, day));
        const iso = dateKey(date);
        const count = counts.get(iso) ?? 0;
        return <td key={weekday}><Link className="calendar-day" to={'/attendance?date=' + iso}
            aria-current={iso === current ? 'date' : undefined}
            aria-label={dateLabel.format(date) + (count ? ', ' + count + ' attendance ' + (count === 1 ? 'record' : 'records') : '')}>
            <span>{day}</span>
            {count > 0 && <small>{count} <span className="calendar-count-label">{count === 1 ? 'record' : 'records'}</span></small>}
        </Link></td>;
    }

    return <section className="panel attendance-calendar" aria-label="Attendance calendar">
        <div className="section-head calendar-header">
            <div><h2 id="attendance-month" aria-live="polite">{monthLabel.format(month)}</h2><p>Attendance calendar</p></div>
            <div className="row-actions">
                <button onClick={() => changeMonth(-1)} aria-label="Previous month">‹</button>
                <button onClick={() => changeMonth(1)} aria-label="Next month">›</button>
            </div>
        </div>
        <Result request={report}>{() => null}</Result>
        <table className="calendar-grid" aria-labelledby="attendance-month">
            <thead><tr>{weekdays.map(day => <th scope="col" key={day}>{day}</th>)}</tr></thead>
            <tbody>{Array.from({ length: weekCount }, (_, week) => <tr key={week}>
                {weekdays.map((_, weekday) => renderDay(week, weekday))}
            </tr>)}</tbody>
        </table>
    </section>;
}
