import React, { useState, forwardRef, useEffect, useRef  } from 'react';
import axios from 'axios';
import { Button, Alert } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment-timezone';
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import dayjs from "dayjs";
import { consumeGracePeriodJump, isTaggedPeriodGraceExpired, savePersistedGoToDate, getPersistedGoToDate } from '../../../utils/gracePeriod';
import { formatWordleHeader } from '../../../utils/gameShareFormat';

function WordleScoreByDate() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA.email;
    const [selectedDate, setSelectedDate] = useState(null);
    const [statsChart, setStatsChart] = useState([]);
    const [dataFetched, setDataFetched] = useState(false);
    const [dataFetchedError, setFetchedError] = useState(false);
    const [startDate, setStartDate] = useState(() => getPersistedGoToDate('wordle') || new Date(new Date().setDate(new Date().getDate() - 1)));
    // The date of this user's first-ever Wordle result - stays blank until
    // they've played, and bounds how far back "Go To Date" can go so it
    // never shows "No Play" for a date before they started.
    const [firstPlayedDate, setFirstPlayedDate] = useState(null);
    // The real answer for the displayed date, once entered by the admin -
    // stays null (and nothing extra is shown) for any date without one.
    const [answer, setAnswer] = useState(null);
    const containerRef = useRef(null);
    // Measures a result grid's rendered width so the answer below it can
    // be stretched, letter by letter, to match it exactly - the grid is
    // the same fixed size on every date for this game, so one measurement
    // is good for all of them. There's no CSS sizing to read this from
    // directly (the squares are just default-font emoji text, whose
    // rendered width varies by device/OS/font), so it has to be measured
    // from something actually on the page.
    //
    // That "something" is a dedicated hidden reference row (below), not
    // the real grid for whatever date happens to be showing - a real grid
    // is only there on a Win/Loss date, and if the very first date a
    // browser ever lands on is a No Play day (nothing unusual - most days
    // are), there'd be nothing to measure and the answer would fall back
    // to an unmatched style, with no guarantee it's ever fixed later. The
    // hidden row is always present, so a correct measurement happens on
    // every single load.
    //
    // Plain component state alone isn't enough even with that: it resets
    // to null on every fresh mount, which happens on every login -
    // switching between accounts in the same browser (not a separate
    // device, just logging into a different Gamler) hits this constantly.
    // Seeding from (and saving to) localStorage means the value only
    // needs to be measured once per browser - every account after that,
    // even on first load, starts with the right value already.
    const GRID_WIDTH_STORAGE_KEY = 'wordleGridWidthPx';
    const gridRef = useRef(null);
    const [gridWidth, setGridWidth] = useState(() => {
        try {
            const stored = Number(localStorage.getItem(GRID_WIDTH_STORAGE_KEY));
            return stored > 0 ? stored : null;
        } catch {
            return null;
        }
    });
    useEffect(() => {
        if (gridRef.current) {
            // The wrapper shrinks to fit its row(s), but each row keeps its
            // own "m-1" margin (0.25rem/4px each side = 8px) - that margin
            // is still part of the wrapper's own measured width even though
            // it's not part of the visible squares, so it's subtracted back
            // out here.
            const measured = gridRef.current.getBoundingClientRect().width - 8;
            if (measured > 0) {
                setGridWidth(measured);
                try {
                    localStorage.setItem(GRID_WIDTH_STORAGE_KEY, String(measured));
                } catch {
                    // Private window, blocked storage, etc. - fine, it just
                    // won't persist past this page view.
                }
            }
        }
    });

    // Function to format the selected date in YYYY-MM-DD format for backend
    const formatDateForBackend = (date) => moment(date).format('YYYY-MM-DD');

    // Handle date selection
    const handleDateChange = (date) => {
        setStartDate(date);
        const formattedDate = formatDateForBackend(date);
        fetchDataByDate(formattedDate);  // Trigger data fetching after date selection
    };

    useEffect(() => {
        savePersistedGoToDate('wordle', startDate);
    }, [startDate]);

    useEffect(() => {
        // A grace-period submission just made from the Paste Result modal
        // gets filed under the *previous* day, so "Today's Result" has
        // nothing new to show - jump straight to that date instead of the
        // default (yesterday) and scroll down so the Gamler actually sees
        // the result they just pasted.
        const graceDate = consumeGracePeriodJump('wordle');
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

        axios.get(`${baseURL}/games/wordle/get-statistics.php`, { params: { useremail: loginuserEmail } })
            .then((response) => {
                const firstDate = response.data?.statistics?.firstPlayedDate;
                if (firstDate) {
                    setFirstPlayedDate(moment(firstDate, 'YYYY-MM-DD').toDate());
                }
            })
            .catch(() => {
                // No stats yet (e.g. brand new account) - firstPlayedDate
                // just stays null, matching "not played yet".
            });
    }, []);
    
    const fetchAnswerForDate = (date) => {
        axios.get(`${baseURL}/games/get-answer.php`, { params: { game: 'wordle', date } })
            .then((response) => {
                setAnswer(response.data.status === 'success' ? response.data.answer : null);
            })
            .catch(() => setAnswer(null));
    };

    const fetchDataByDate = (date) => {
        const timeZone = moment.tz.guess(); // Automatically get the user's local time zone
        fetchAnswerForDate(date);

        // Make the API request to the endpoint with date and timeZone as query parameters
        axios.get(`${baseURL}/games/wordle/get-score.php`, {
            params: {
                useremail: loginuserEmail,
                today: date,
                timeZone: timeZone
            }
        })
        .then((response) => {
            if (response.data.status === "success") {
                setStatsChart(response.data.wordlescore);
                setDataFetched(true);
                setFetchedError(false);
            } else {
                setStatsChart([]);
                setDataFetched(true);
                setFetchedError(true);
            }
        })
        .catch((error) => {
            setStatsChart([]);
            setDataFetched(true);
            setFetchedError(true);
        });
    };

    // Function to slice the string into rows of a specified length
    const splitIntoRows = (inputString, rowLength) => {
        const rows = [];
        const charArray = Array.from(inputString);
        for (let i = 0; i < charArray.length; i += rowLength) {
            rows.push(charArray.slice(i, i + rowLength).join(''));
        }
        return rows;
    };

    // Format createdAt to display as DD-MM-YYYY
    const formatCreatedAt = (createdat) => moment(createdat).format('MMM D, YYYY');

    // A real Win/Loss result reveals the answer as soon as it's visible
    // here, same as always - but a No Play date (nothing returned at all,
    // or an explicit No Play row) still has a live grace window: the
    // Gamler could submit a genuine late result up to 3 hours after this
    // period ended, and the answer shouldn't be sitting there spoiling
    // that for them in the meantime. isTaggedPeriodGraceExpired is the
    // same check the GameFeed Spoiler Alert feature uses for exactly this
    // "has this period's grace window fully closed" question.
    const isNoPlay = statsChart.length === 0 || statsChart.some((item) => item.gamePlayed === 'no');
    const canRevealAnswer = !isNoPlay || isTaggedPeriodGraceExpired('wordle', formatDateForBackend(startDate), null);

    // const ExampleCustomInput = forwardRef(({ value, onClick }, ref) => (
    //     <Button className="example-custom-input wordle-btn px-5 btn btn-primary" onClick={onClick} ref={ref}>
    //         Go To Date
    //     </Button>
    // ));
    const goToPreviousDay = () => {
            if (firstPlayedDate && !dayjs(startDate).isAfter(dayjs(firstPlayedDate), 'day')) return; // already at the first-played date
            const prevDate = dayjs(startDate).subtract(1, 'day').toDate();
            handleDateChange(prevDate);
        };
        
    const goToNextDay = () => {
        const nextDate = dayjs(startDate).add(1, 'day');
        const today = dayjs().startOf('day');
        if (!nextDate.isBefore(today)) return; // stop if nextDate is today or after
        handleDateChange(nextDate.toDate());
    };
    const ExampleCustomInput = forwardRef(({ value, onClick }, ref) => {
            const parsedDate = dayjs(value, "DD-MM-YYYY");
    
        return (
            <>
                <Button className={`example-custom-input px-5 btn btn-primary wordle-btn`} onClick={onClick} ref={ref}>
            Go To Date
        </Button>
            
        
            </>
        );
    });

    return (
        <>
            <div className='text-center'>
                {/* <DatePicker
                    selected={startDate}
                    onChange={handleDateChange}
                    customInput={<ExampleCustomInput />}
                    dateFormat="dd-MM-yyyy"
                    maxDate={new Date()}
                /> */}
                <DatePicker
                     selected={startDate}
                    onChange={handleDateChange}
                    customInput={<ExampleCustomInput />}
                    maxDate={new Date(new Date().setDate(new Date().getDate() - 1))}
                    minDate={firstPlayedDate}
                />
            </div>
            {/* Purely for measurement (see gridWidth above) - never visible,
                never affects layout, but always present so there's always
                something correctly-sized to measure. */}
            <div aria-hidden='true' style={{ position: 'absolute', visibility: 'hidden', height: 0, overflow: 'hidden', pointerEvents: 'none' }}>
                <div className='d-inline-block' ref={gridRef}>
                    <p className='m-1'>⬜⬜⬜⬜⬜</p>
                </div>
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

                        {/* Keyed by position in the array, not item.createdat - if two
                            rows for the same date ever share that exact value (a real
                            duplicate submission), React treats them as the same list
                            item and its reconciliation for this list can get stuck on
                            later date changes, not just mis-render the duplicate itself. */}
                        {statsChart.length > 0 ? (
                            statsChart.map((item, itemIndex) => {
                                const gamleScore = item.gamlescore;
                                // Parsed-and-templated, not the raw pasted text - so any extra
                                // text the source site added that day (e.g. NYT's Archive
                                // "5-for-5 Challenge Complete" banner) never leaks into the
                                // display. Falls back to the old strip-emoji behavior only if
                                // parsing can't find a recognizable score line at all.
                                const cleanedScore = formatWordleHeader(item.wordlescore) || item.wordlescore.replace(/[🟩🟨⬜⬛]/g, "");
                                const lettersAndNumbersRemoved = item.wordlescore.replace(/[a-zA-Z0-9,/\\]/g, "");
                                const removespace = lettersAndNumbersRemoved.replace(/\s+/g, '');
                                const wordleScores = splitIntoRows(removespace, 5);
                                const gamePlayed = item.gamePlayed;

                                return (
                                    <li key={itemIndex}>
                                        <div className='text-center'>
                                            <h6 className='text-center pt-3'>Gamle Score: {gamleScore}</h6>
                                            {gamePlayed === 'no' ? (
                                                <p className='text-muted'>No Play</p>
                                            ) : (
                                                <>
                                                    <p className='m-0'><strong>{item.username}</strong></p>
                                                    <p className='m-1'>{cleanedScore}</p>
                                                    <p className='my-1'>{formatCreatedAt(item.createdat)}</p>
                                                    <div className='d-inline-block'>
                                                        {wordleScores.map((row, rowIndex) => (
                                                            <p className='m-1' key={rowIndex}>{row}</p>
                                                        ))}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    </li>
                                );
                            })
                        ) : (
                            <div>
                                <h6 className='text-center'>Gamle Score: 8</h6>
                                <p className='text-muted text-center'>No Play</p>
                            </div>
                        )}

                        {/* Shown once an answer has been entered, for every period
                            on/after the Gamler's own Start Date - immediately for
                            a Win/Loss, but only once this period's 3-hour grace
                            window has fully closed for a No Play (canRevealAnswer
                            above), since a genuine late result could still land
                            there until then. Stretched, letter by letter, to
                            exactly match the result grid's own measured width
                            (gridWidth) - a fixed letter-spacing value can't do
                            that consistently on its own, since different
                            letters (W/O vs E/N/S/T) have different natural
                            widths, so two same-length words would otherwise
                            come out different total widths. */}
                        {answer && canRevealAnswer && (
                            // Without a measured gridWidth yet (this session's
                            // first date happened to be one with no grid to
                            // measure, e.g. a No Play day), a block-level flex
                            // container at width: auto fills the ENTIRE page
                            // width, not just its content - space-between then
                            // scattered the letters out to the page's edges.
                            // inline-flex with a plain gap shrinks to its own
                            // content instead, so the fallback is merely "not
                            // grid-width-matched yet" rather than broken; it's
                            // replaced by the precise stretched version the
                            // moment any grid in this session gets measured.
                            <div
                                className='m-2 fw-bold mx-auto'
                                style={gridWidth ? {
                                    color: '#330072',
                                    fontSize: '1.5rem',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    width: `${gridWidth}px`,
                                } : {
                                    color: '#330072',
                                    fontSize: '1.5rem',
                                    display: 'inline-flex',
                                    gap: '8px',
                                }}
                            >
                                {answer.split('').map((letter, i) => (
                                    <span key={i}>{letter}</span>
                                ))}
                            </div>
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

export default WordleScoreByDate;
