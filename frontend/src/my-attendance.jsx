import React, { useState } from 'react';
import { api, messageFor } from './api';
import { Page, Result, Status, useNotice, useResource } from './ui';

export function MyAttendance() {
    const request = useResource('/attendance/me');
    const notify = useNotice();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function mark(action) {
        setBusy(true);
        setError('');
        try {
            await api.post('/attendance/me', { action });
            notify(action === 'clock_in' ? 'Clock-in recorded.' : 'Clock-out recorded.');
        } catch (failure) {
            setError(await messageFor(failure));
        } finally {
            request.reload();
            setBusy(false);
        }
    }

    return <Page title="My attendance" description="Clock in and out for today. Times are recorded in IST.">
        {error && <p className="error" role="alert">{error}</p>}
        <Result request={request}>{({ date, attendance }) => {
            const canMark = !attendance || ['present', 'half_day'].includes(attendance.status);
            const checkIn = attendance?.check_in_time;
            const checkOut = attendance?.check_out_time;
            return <section className="panel profile" aria-label="Today's attendance">
                <div className="profile-heading"><h2><time dateTime={date}>{date}</time></h2>
                    {attendance && <Status value={attendance.status} />}</div>
                <dl><div><dt>Clock-in</dt><dd>{checkIn || 'Not recorded'}</dd></div>
                    <div><dt>Clock-out</dt><dd>{checkOut || 'Not recorded'}</dd></div></dl>
                <div className="row-actions">
                    <button className="primary" disabled={busy || !canMark || Boolean(checkIn || checkOut)}
                        onClick={() => mark('clock_in')}>Clock in</button>
                    <button disabled={busy || !canMark || !checkIn || Boolean(checkOut)}
                        onClick={() => mark('clock_out')}>Clock out</button>
                </div>
                {!canMark && <p className="callout">Your attendance has already been marked for today.</p>}
            </section>;
        }}</Result>
    </Page>;
}