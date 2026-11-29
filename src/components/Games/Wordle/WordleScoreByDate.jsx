import React, { useState, forwardRef, useEffect, useRef  } from 'react';
import axios from 'axios';
import { Button, Alert } from 'react-bootstrap';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import moment from 'moment-timezone';
import { FaArrowLeft, FaArrowRight } from "react-icons/fa";
import dayjs from "dayjs";
import { consumeGracePeriodJump } from '../../../utils/gracePeriod';

function WordleScoreByDate() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA.email;
    const [selectedDate, setSelectedDate] = useState(null);
    const [statsChart, setStatsChart] = useState([]);
    const [dataFetched, setDataFetched] = useState(false);
    const [dataFetchedError, setFetchedError] = useState(false);
    const [startDate, setStartDate] = useState(new Date(new Date().setDate(new Date().getDate() - 1)));
    // The date of this user's first-ever Wordle result - stays blank until
    // they've played, and bounds how far back "Go To Date" can go so it
    // never shows "No Play" for a date before they started.
    const [firstPlayedDate, setFirstPlayedDate] = useState(null);
    // The real answer for the displayed date, once entered by the admin -
    // stays null (and nothing extra is shown) for any date without one.
    const [answer, setAnswer] = useState(null);
    const containerRef = useRef(null);
    // Measures the actual result grid's rendered width so the answer below
    // it can be stretched, letter by letter, to match it exactly - the
    // grid is the same fixed size on every date for this game, so once
    // measured (on any date that has one to measure), the value is kept
    // and reused on dates with no grid of their own (a No Play day).
    const gridRef = useRef(null);
    const [gridWidth, setGridWidth] = useState(null);
    useEffect(() => {
        if (gridRef.current) {
            const measured = gridRef.current.getBoundingClientRect().width;
            if (measured > 0) setGridWidth(measured);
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
                            statsChart.map(item => {
                                const gamleScore = item.gamlescore;
                                const cleanedScore = item.wordlescore.replace(/[🟩🟨⬜⬛]/g, "");
                                const lettersAndNumbersRemoved = item.wordlescore.replace(/[a-zA-Z0-9,/\\]/g, "");
                                const removespace = lettersAndNumbersRemoved.replace(/\s+/g, '');
                                const wordleScores = splitIntoRows(removespace, 5);
                                const gamePlayed = item.gamePlayed;

                                return (
                                    <li key={item.createdat}>
                                        <div className='text-center'>
                                            <h6 className='text-center pt-3'>Gamle Score: {gamleScore}</h6>
                                            {gamePlayed === 'no' ? (
                                                <p className='text-muted'>No Play</p>
                                            ) : (
                                                <>
                                                    <p className='m-0'><strong>{item.username}</strong></p>
                                                    <p className='m-1'>{cleanedScore}</p>
                                                    <p className='my-1'>{formatCreatedAt(item.createdat)}</p>
                                                    {wordleScores.map((row, rowIndex) => (
                                                        // getBoundingClientRect() on an element never
                                                        // includes that element's OWN margin (only a
                                                        // block child's would), so measuring the row
                                                        // itself - rather than a wrapper around it -
                                                        // gives the visible squares' true width, not
                                                        // that plus this row's own m-1 margin.
                                                        <p className='m-1' key={rowIndex} ref={rowIndex === 0 ? gridRef : null}>{row}</p>
                                                    ))}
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

                        {/* Shown for every period on/after the Gamler's own Start
                            Date - Win, Loss or No Play - once an answer has been
                            entered for it, regardless of which of the branches
                            above rendered. Stretched, letter by letter, to
                            exactly match the result grid's own measured width
                            (gridWidth) - a fixed letter-spacing value can't do
                            that consistently on its own, since different
                            letters (W/O vs E/N/S/T) have different natural
                            widths, so two same-length words would otherwise
                            come out different total widths. */}
                        {answer && (
                            <div
                                className='m-2 fw-bold mx-auto'
                                style={{
                                    color: '#330072',
                                    fontSize: '1.5rem',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    width: gridWidth ? `${gridWidth}px` : 'auto',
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
