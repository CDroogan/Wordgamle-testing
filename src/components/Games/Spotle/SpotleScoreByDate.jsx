import React, { useState, forwardRef, useEffect, useRef } from 'react';
import axios from 'axios';
import { Button } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment-timezone';
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import dayjs from "dayjs";
import { consumeGracePeriodJump, savePersistedGoToDate, getPersistedGoToDate, isSpotleGraceExpired } from '../../../utils/gracePeriod';
import { formatSpotleHeader } from '../../../utils/gameShareFormat';

function SpotleScoreByDate() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA.email;
    const [statsChart, setStatsChart] = useState([]);
    const [dataFetched, setDataFetched] = useState(false);
    const [dataFetchedError, setFetchedError] = useState(false);
    // Spotle's own day boundary is Eastern midnight, not this viewer's own
    // local midnight - "yesterday" here means the most recently COMPLETE
    // Eastern day, matching games/spotle/create-score.php's own bucketing.
    const [startDate, setStartDate] = useState(() => getPersistedGoToDate('spotle') || moment().tz('America/New_York').subtract(1, 'day').toDate());
    const [firstPlayedDate, setFirstPlayedDate] = useState(null);
    // The real answer for the displayed date, once entered by the admin -
    // same fetch/reveal-gating pattern as every other game's ScoreByDate,
    // styled like Phrazle's plain-paragraph display (a person's name, not
    // a word to tile out letter-by-letter the way Wordle's is).
    const [answer, setAnswer] = useState(null);
    const containerRef = useRef(null);

    const formatDateForBackend = (date) => moment(date).format('YYYY-MM-DD');

    const handleDateChange = (date) => {
        setStartDate(date);
        const formattedDate = formatDateForBackend(date);
        fetchDataByDate(formattedDate);
    };

    useEffect(() => {
        savePersistedGoToDate('spotle', startDate);
    }, [startDate]);

    useEffect(() => {
        // A grace-period submission just made from the Paste Result modal
        // gets filed under the *previous* Eastern day, so "Today's Result"
        // has nothing new to show - jump straight to that date instead of
        // the default and scroll down so the Gamler actually sees the
        // result they just pasted.
        const graceDate = consumeGracePeriodJump('spotle');
        const initialDate = graceDate ? moment(graceDate, 'YYYY-MM-DD').toDate() : startDate;
        if (graceDate) {
            setStartDate(initialDate);
        }
        const formattedDate = formatDateForBackend(initialDate);
        fetchDataByDate(formattedDate);

        if (graceDate && containerRef.current) {
            setTimeout(() => {
                containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 300);
        }

        axios.get(`${baseURL}/games/spotle/get-statistics.php`, { params: { useremail: loginuserEmail } })
            .then((response) => {
                const firstDate = response.data?.statistics?.firstPlayedDate;
                if (firstDate) {
                    const firstDateObj = moment(firstDate, 'YYYY-MM-DD').toDate();
                    setFirstPlayedDate(firstDateObj);
                    // The default "yesterday" (or a persisted date from an
                    // earlier visit) can land before this Gamler's very
                    // first Spotle entry - e.g. on day one, when "yesterday"
                    // necessarily precedes the only day that's ever existed
                    // for them. Snap forward to the real start date instead
                    // of showing a "No Play" result for a day before they
                    // could possibly have played.
                    if (dayjs(initialDate).isBefore(dayjs(firstDateObj), 'day')) {
                        setStartDate(firstDateObj);
                        fetchDataByDate(formatDateForBackend(firstDateObj));
                    }
                }
            })
            .catch(() => {
                // No stats yet (e.g. brand new account) - firstPlayedDate
                // just stays null, matching "not played yet".
            });
    }, []);

    const fetchAnswerForDate = (dateOnly) => {
        axios.get(`${baseURL}/games/get-answer.php`, { params: { game: 'spotle', date: dateOnly } })
            .then((response) => {
                setAnswer(response.data.status === 'success' ? response.data.answer : null);
            })
            .catch(() => setAnswer(null));
    };

    const fetchDataByDate = (date) => {
        fetchAnswerForDate(date);
        axios.get(`${baseURL}/games/spotle/get-score.php`, {
            params: { useremail: loginuserEmail, today: date }
        })
        .then((response) => {
            if (response.data.status === "success") {
                setStatsChart(response.data.spotlescore);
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

    const goToPreviousDay = () => {
        if (firstPlayedDate && !dayjs(startDate).isAfter(dayjs(firstPlayedDate), 'day')) return;
        const prevDate = dayjs(startDate).subtract(1, 'day').toDate();
        handleDateChange(prevDate);
    };

    const goToNextDay = () => {
        const nextDate = dayjs(startDate).add(1, 'day');
        // Eastern-anchored "today", same boundary games/spotle/create-score.php uses.
        const easternToday = dayjs(moment().tz('America/New_York').startOf('day').toDate());
        if (!nextDate.isBefore(easternToday)) return;
        handleDateChange(nextDate.toDate());
    };

    // No auto-submit "No Play" placeholder row exists for Spotle (unlike
    // Wordle), so a missing row IS the only "didn't play" signal here.
    const isNoPlay = statsChart.length === 0;
    const canRevealAnswer = !isNoPlay || isSpotleGraceExpired(formatDateForBackend(startDate));

    const ExampleCustomInput = forwardRef(({ value, onClick }, ref) => {
        return (
            <Button className="example-custom-input px-5 btn btn-primary spotle-btn" onClick={onClick} ref={ref}>
                Go To Date
            </Button>
        );
    });

    // Guess rows are lines made up only of ⬜/🟩/🟨 squares - the fixed
    // category-icon legend row and the "Spotle.io #N" header are neither.
    const extractGuessRows = (text) =>
        (text || '')
            .split("\n")
            .map(l => l.trim())
            .filter(l => l && /^[⬜🟩🟨]+$/u.test(l))
            .join("\n");

    return (
        <>
            <div className='text-center'>
                <DatePicker
                    onChange={handleDateChange}
                    customInput={<ExampleCustomInput />}
                    maxDate={moment().tz('America/New_York').subtract(1, 'day').toDate()}
                    minDate={firstPlayedDate}
                />
            </div>
            <ul className='score-by-date p-2' ref={containerRef}>
                {dataFetched && (
                <>
                    <div className="d-flex align-items-center justify-content-center gap-3 cursor-pointer text-lg font-medium py-4">
                        <button onClick={(e) => { e.stopPropagation(); goToPreviousDay(); }} className="bg-dark text-white px-3 py-1 rounded">
                            <FaArrowLeft />
                        </button>
                        <div>
                            {dayjs(startDate).format("MMM D, YYYY")}
                        </div>
                        <button onClick={(e) => { e.stopPropagation(); goToNextDay(); }} className="bg-dark text-white px-3 py-1 rounded">
                            <FaArrowRight />
                        </button>
                    </div>

                    {statsChart.length > 0 ? (
                        statsChart.map((item, index) => {
                            const cleanedScore = formatSpotleHeader(item.spotlescore) || item.spotlescore
                                .split("\n")
                                .map(line => line.trim())
                                .find(line => line.startsWith("Spotle.io")) || "";

                            const spotleScore = extractGuessRows(item.spotlescore);
                            const createDate = item.createdat;
                            const date = new Date(createDate);
                            const todayDate = date.toLocaleDateString('en-US', {
                                            year: 'numeric',
                                            month: 'long',
                                            day: 'numeric',
                                            });
                            const gamleScore = item.gamlescore;
                            return (

                                <div key={index}>
                                    <h5 className='text-center'>Gamle Score: {gamleScore}</h5>
                                    <div className={`wordle-score-board-text my-3 fs-5 text-center`}>{cleanedScore}</div>
                                    <div className='today text-center fs-6 my-2 fw-bold'>{todayDate}</div>
                                    <pre className='text-center'>
                                       {spotleScore}
                                    </pre>
                                </div>
                            );
                        })
                    ) : (
                        <div>
                            <h6 className='text-center'>Gamle Score: 12</h6>
                            <p className='text-muted text-center'>No Play</p>
                        </div>
                    )}

                    {/* Shown once an answer has been entered for this date and
                        either the Gamler played or the grace period has
                        closed - same reveal rule as every other game,
                        styled like Phrazle's plain-paragraph answer since
                        Spotle's answer is a name, not a word to tile out. */}
                    {answer && canRevealAnswer && (
                        <p className='text-center fw-bold my-3' style={{ color: '#330072', fontSize: '1.3rem' }}>{answer}</p>
                    )}

                    {firstPlayedDate && (
                        <p className="text-center mt-5">
                            Start Date: {moment(firstPlayedDate).format('MMMM D, YYYY')}
                        </p>
                    )}
                </>
            )}

            </ul>
        </>
    );
}
export default SpotleScoreByDate;
