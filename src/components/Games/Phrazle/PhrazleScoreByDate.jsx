import React, { useState, forwardRef, useEffect, useRef } from 'react';
import axios from 'axios';
import { Button, Alert } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment-timezone';
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import dayjs from "dayjs";
import { consumeGracePeriodJump, isTaggedPeriodGraceExpired, savePersistedGoToDate, getPersistedGoToDate, savePersistedGoToPeriod, getPersistedGoToPeriod } from '../../../utils/gracePeriod';
import { formatPhrazleHeader } from '../../../utils/gameShareFormat';

// The latest period "Go To Date" may ever show right now - the one
// source of truth both the initial default AND the forward-navigation
// ceiling check against, so they can never disagree the way they used
// to: forward navigation used to block based on whether the VIEWED date
// was "today," not whether the TARGET period was today's still-in-
// progress one, which let it reach into the currently-active period a
// step early whenever the viewed period was from a prior day.
function getLatestReachablePhrazlePeriod(now = new Date()) {
    let period = 'AM';
    const date = new Date(now);
    if (now.getHours() < 12) {
        period = 'PM';
        date.setDate(date.getDate() - 1);
    }
    return { date, period };
}

function phrazlePeriodTimestamp(date, period) {
    return moment(date).startOf('day').add(period === 'PM' ? 12 : 0, 'hours').valueOf();
}

function PhrazleScoreByDate() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA?.email;
    const [startDate, setStartDate] = useState(new Date(new Date().setDate(new Date().getDate() - 1)));
    const [period, setPeriod] = useState('');
    const [statsChart, setStatsChart] = useState([]);
    const [dataFetched, setDataFetched] = useState(false);
    const [dataFetchedError, setFetchedError] = useState(false);
    // The date/period of this user's first-ever Phrazle result - stays blank
    // until they've played, and bounds how far back "Go To Date" can go so
    // it never shows "No Play" for a period before they started.
    const [firstPlayedDate, setFirstPlayedDate] = useState(null);
    const [firstPlayedPeriod, setFirstPlayedPeriod] = useState(null);
    // The real answer for the displayed date+period, once entered by the
    // admin - stays null (and nothing extra is shown) for any period
    // without one. Stored under game_name "phrazle-am"/"phrazle-pm" - two
    // independent periods under one calendar date, not one combined
    // per-day answer, same as every other period-keyed thing in this app.
    const [answer, setAnswer] = useState(null);
    const containerRef = useRef(null);

    const formatDateForBackend = (date) => moment(date).format('YYYY-MM-DD hh:mm A');

    useEffect(() => {
        // A grace-period submission just made from the Paste Result modal
        // gets filed under the *previous* period, so "Today's Result" has
        // nothing new to show - jump straight to that date/period instead
        // of the default and scroll down so the Gamler actually sees the
        // result they just pasted. Stored as "YYYY-MM-DD_AM"/"..._PM".
        const graceJump = consumeGracePeriodJump('phrazle');

        // The correct "prior period" default, computed fresh every time -
        // needed up front now as the yardstick a persisted position gets
        // checked against below, not just as a last-resort fallback.
        const freshDefault = getLatestReachablePhrazlePeriod();
        let priorPeriod = freshDefault.period;
        let defaultDate = freshDefault.date;

        if (graceJump) {
            const [datePart, periodPart] = graceJump.split('_');
            defaultDate = moment(datePart, 'YYYY-MM-DD').toDate();
            priorPeriod = periodPart;
        } else {
            // A surprise reload (mobile browsers can discard a
            // backgrounded tab, independent of anything this app does)
            // would otherwise always land back on the fresh default above
            // - restore whatever date/period was actually being browsed
            // instead, but ONLY if that's at or before the fresh default,
            // never ahead of it. Without that check, a stale "today's
            // still-in-progress period" left over from an earlier visit
            // this same browser session (e.g. once forward-navigated to
            // late last night, before midnight rolled over) would keep
            // overriding the correct prior-period default from then on,
            // which is exactly the bug this guards against.
            const persistedDate = getPersistedGoToDate('phrazle');
            const persistedPeriod = getPersistedGoToPeriod('phrazle');
            if (persistedDate && persistedPeriod) {
                if (phrazlePeriodTimestamp(persistedDate, persistedPeriod) <= phrazlePeriodTimestamp(defaultDate, priorPeriod)) {
                    defaultDate = persistedDate;
                    priorPeriod = persistedPeriod;
                }
            }
        }

        setPeriod(priorPeriod);
        setStartDate(defaultDate); // update the UI's startDate picker

        const formattedDate = formatDateForBackend(defaultDate); // your helper function
        fetchDataByDate(formattedDate, priorPeriod);

        if (graceJump && containerRef.current) {
            setTimeout(() => {
                containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 300);
        }

        axios.get(`${baseURL}/games/phrazle/get-statistics.php`, { params: { useremail: loginuserEmail } })
            .then((response) => {
                const stats = response.data?.statistics;
                const firstDate = stats?.firstPlayedDate;
                if (firstDate) {
                    setFirstPlayedDate(moment(firstDate, 'YYYY-MM-DD').toDate());
                    setFirstPlayedPeriod(stats?.firstPlayedPeriod || null);
                }
            })
            .catch(() => {
                // No stats yet (e.g. brand new account) - firstPlayedDate
                // just stays null, matching "not played yet".
            });
    }, []);

    const fetchAnswerForDate = (dateOnly, periodValue) => {
        axios.get(`${baseURL}/games/get-answer.php`, {
            params: { game: `phrazle-${periodValue.toLowerCase()}`, date: dateOnly },
        })
            .then((response) => {
                setAnswer(response.data.status === 'success' ? response.data.answer : null);
            })
            .catch(() => setAnswer(null));
    };

    const fetchDataByDate = (date, periodValue) => {
        const timeZone = moment.tz.guess();
        const originalDate = moment.tz(date, "YYYY-MM-DD hh:mm A", timeZone);
        const formattedDate = originalDate.format("YYYY-MM-DDTHH:mm:ss");
        fetchAnswerForDate(originalDate.format("YYYY-MM-DD"), periodValue);

        axios.get(`${baseURL}/games/phrazle/get-score.php`, {
            params: {
                useremail: loginuserEmail,
                today: formattedDate,
                timeZone: timeZone,
                period: periodValue
            }
        })
        .then((response) => {
            if (response.data.status === "success") {
                setStatsChart(response.data.phrazlescore);
                setDataFetched(true);
                setFetchedError(false);
            } else {
                setStatsChart([]);
                setDataFetched(true);
                setFetchedError(true);
            }
        })
        .catch(() => {
            setStatsChart([]);
            setDataFetched(true);
            setFetchedError(true);
        });
    };

    // useEffect(() => {
    //     const formattedDate = formatDateForBackend(startDate);
    //     fetchDataByDate(formattedDate, period);
    // }, [startDate, period]);

    useEffect(() => {
        savePersistedGoToDate('phrazle', startDate);
    }, [startDate]);

    useEffect(() => {
        if (period) savePersistedGoToPeriod('phrazle', period);
    }, [period]);

    const handleDateChange = (date) => {
        const newPeriod = 'AM';
        const formattedDate = formatDateForBackend(date); // Use selected date, not startDate
        fetchDataByDate(formattedDate, newPeriod);
        setStartDate(date);
        setPeriod(newPeriod);
    };
    
    // True when the currently viewed date/period is the user's first-ever
    // played period, so there's nothing earlier to navigate back to.
    const isAtFirstPlayedPeriod = () => {
        if (!firstPlayedDate) return false;
        if (!dayjs(startDate).isSame(dayjs(firstPlayedDate), 'day')) return false;
        return firstPlayedPeriod === 'AM' || period === 'PM';
    };

    const goToPreviousPeriod = () => {
        if (isAtFirstPlayedPeriod()) return; // already at the first-played period

        if (period === 'PM') {
            const newPeriod = 'AM';
            const formattedDate = formatDateForBackend(startDate);
            fetchDataByDate(formattedDate, newPeriod);
            setPeriod(newPeriod);
        } else {
            const prevDate = dayjs(startDate).subtract(1, 'day').toDate();
            const newPeriod = 'PM';
            const formattedDate = formatDateForBackend(prevDate);
            fetchDataByDate(formattedDate, newPeriod);
            setStartDate(prevDate);
            setPeriod(newPeriod);
        }
    };
    
   const goToNextPeriod = () => {
       // Figure out the target period first, then check it against the
       // one ceiling both this and the mount default agree on - rather
       // than two separately-coded branches each guessing their own
       // "is this too far forward" condition, which is exactly how this
       // used to let a step from yesterday PM reach into today's still-
       // in-progress AM (it only checked whether the VIEWED date was
       // today, not whether the TARGET period was today's active one).
       const nextPeriod = period === 'AM' ? 'PM' : 'AM';
       const nextDate = period === 'AM' ? startDate : dayjs(startDate).add(1, 'day').toDate();

       const ceiling = getLatestReachablePhrazlePeriod();
       if (phrazlePeriodTimestamp(nextDate, nextPeriod) > phrazlePeriodTimestamp(ceiling.date, ceiling.period)) {
           return; // would move into the currently-active (or a future) period
       }

       const formattedDate = formatDateForBackend(nextDate);
       fetchDataByDate(formattedDate, nextPeriod);
       setStartDate(nextDate);
       setPeriod(nextPeriod);
   };

    const splitIntoRows = (text) => {
        const cleanedData = text.trim();
        const rows = cleanedData.split(/\n+/);
        return rows.map(row => row.replace(/\s+/g, ' ').trim());
    };

    const ExampleCustomInput = forwardRef(({ value, onClick }, ref) => (
        <Button className="example-custom-input px-5 btn btn-primary phrazle-btn" onClick={onClick} ref={ref}>
            Go To Date
        </Button>
    ));

    // A real result reveals the answer as soon as it's visible here, same
    // as Wordle/Connections - but a No Play period still has a live
    // 3-hour grace window of its own (AM's closes same-day at 3pm, PM's
    // closes next-day at 3am - isTaggedPeriodGraceExpired already knows
    // Phrazle's own AM/PM shape), so the answer is withheld until that
    // specific period's window is fully closed, not just "the calendar
    // day is over."
    const isNoPlay = statsChart.length === 0 || statsChart.some((item) => item.gamePlayed === 'no');
    const canRevealAnswer = period && (!isNoPlay || isTaggedPeriodGraceExpired('phrazle', moment(startDate).format('YYYY-MM-DD'), period));

    const now = new Date();
    const isAfternoon = now.getHours() >= 12;

    const maxSelectableDate = isAfternoon
    ? new Date() // allow today
    : new Date(now.setDate(now.getDate() - 1));

    const latest = dayjs(now);
    const latestDateOnly = latest.startOf('day');

    const isMinPhrazleDate =
        (period === 'AM' && dayjs(startDate).isSame(latestDateOnly, 'day') && latest.hour() < 12) ||  // Earliest is AM & join was AM
        (period === 'PM' && dayjs(startDate).isSame(latestDateOnly, 'day'));                           // Earliest is PM

    const isMaxPhrazleDate = (period === 'AM' && dayjs(startDate).isSame(dayjs(), 'day'));
    return (
        <>
            <div className='text-center'>
                <DatePicker
                    
                    onChange={handleDateChange}
                    customInput={<ExampleCustomInput />}
                    dateFormat="dd-MM-yyyy"
                    timeFormat="hh:mm aa"
                    timeIntervals={720}
                    maxDate={maxSelectableDate}
                    minDate={firstPlayedDate}
                    timeCaption="AM/PM"
                />
            </div>
            <ul className='score-by-date p-2' ref={containerRef}>
                
            {dataFetched && (
            <>
                <div className="d-flex align-items-center justify-content-center gap-3 cursor-pointer text-lg font-medium py-4">
                    <button onClick={(e) => { e.stopPropagation(); goToPreviousPeriod(); }} className="bg-dark text-white px-3 py-1 rounded">
                        <FaArrowLeft />
                    </button>
                    <div>
                        {dayjs(startDate).format("MMM D, YYYY")} - {period}
                    </div>
                    <button disabled={isMaxPhrazleDate} onClick={(e) => { e.stopPropagation(); goToNextPeriod(); }} className="bg-dark text-white px-3 py-1 rounded">
                        <FaArrowRight />
                    </button>
                </div>

                {statsChart.length > 0 ? (
                    statsChart.map((char, index) => {
                        const cleanedScore = char.phrazlescore.replace(/[🟨,🟩,🟦,🟪,⬜]/g, "");
                        const phrasle_score_text = formatPhrazleHeader(char.phrazlescore) || cleanedScore.replace(/#phrazle|https:\/\/solitaired.com\/phrazle/g, '');
                        const lettersAndNumbersRemoved = char.phrazlescore.replace(/[a-zA-Z0-9,#:./\\]/g, "");
                        const phrazleScore = splitIntoRows(lettersAndNumbersRemoved);
                        const date = new Date(char.createdat);
                        const todayDate = date.toLocaleDateString('en-US', {
                        year: 'numeric',
                        month: 'long',
                        day: 'numeric',
                        });
                        const gamleScore = char.gamlescore;
                        const gamePlayed = char.gamePlayed;

                        return (
                            <div key={index}>
                            <h6 className='text-center'>Gamle Score: {gamleScore}</h6>
                            <div className='phrazle-score-board-text my-3 fs-5 text-center'>{phrasle_score_text}</div>
                            <div className='today text-center fs-6 my-2 fw-bold'>{todayDate}</div>
                            <div className='text-center'>
                                {phrazleScore.map((row, rowIndex) => {
                                    if (!row.trim()) return null;
                                    const symbols = row.split(' ');
                                    return (
                                        <div className="phrasle-row-score" key={rowIndex}>
                                            {symbols.map((part, partIndex) => (
                                                <div className="items" key={partIndex}>
                                                    {part}
                                                </div>
                                            ))}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        );
                    })
                ) : (
                    <div>
                        <h6 className='text-center'>Gamle Score: 8</h6>
                        <p className='text-muted text-center'>No Play</p>
                    </div>
                )}

                {/* Shown once an answer has been entered for this specific period,
                    immediately for a real result but only once that period's own
                    3-hour grace window has fully closed for a No Play. */}
                {answer && canRevealAnswer && (
                    <p className='text-center fw-bold my-3' style={{ color: '#330072', fontSize: '1.3rem' }}>{answer}</p>
                )}

                {firstPlayedDate && (
                    <p className="text-center mt-5">
                        Start Date: {moment(firstPlayedDate).format('MMMM D, YYYY')} - {firstPlayedPeriod}
                    </p>
                )}
            </>
        )}

            </ul>
        </>
    );
}

export default PhrazleScoreByDate;