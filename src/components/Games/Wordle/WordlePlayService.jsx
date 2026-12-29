import React, { useState, useEffect } from 'react';
import { Button } from 'react-bootstrap';
import Axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import LoginModal from './Modals/LoginModal';
import WordleModal from './Modals/WordleScoreModal';
import { isPastePending, markPastePending, clearPastePending } from '../../../utils/pendingPaste';
import { getWordleGameNumber, isDailyGraceActive, getPreviousDailyPeriodEnd, formatLocalDateTime, formatDateOnly, markGracePeriodJump, textHasGameNumber } from '../../../utils/gracePeriod';
import { usePushSoftAsk } from '../../../context/PushSoftAskContext';
import { checkMigrationSoftAsk } from '../../../utils/pushNotifications';

function WordlePlayService({ updateStatsChart, groupId, gameName  }) {
    const { triggerFirstScore, triggerMigration } = usePushSoftAsk();
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
    const { username: loginUsername, email: loginUserEmail } = USER_AUTH_DATA;
    const userId = USER_AUTH_DATA?.id;
    const [showForm, setShowForm] = useState(() => isPastePending('wordle'));
    const [showLoginPrompt, setShowLoginPrompt] = useState(false);
    const [score, setScore] = useState('');
    const [guessDistribution, setGuessDistribution] = useState([0, 0, 0, 0, 0, 0]);
    const [gameIsWin, setGameIsWin] = useState(false);
    const [allGroup, setAllGroup] = useState([]);
    const [lastGroup, setLastGroup] = useState(null);
    const navigate = useNavigate();

    const handleFormClose = () => {
        clearPastePending('wordle');
        setShowForm(false);
        setScore('');
    };

    const handleLoginPromptClose = () => {
        setShowLoginPrompt(false);
    };

    const handleShow = (url) => {
        if (!loginUsername || !loginUserEmail) {
            setShowLoginPrompt(true);
            return;
        }
        window.open(url, '_blank');
        markPastePending('wordle');
        setShowForm(true);
    };

    //get latest group intraction
    useEffect(() => {
      const fetchLastGroup = async () => {
        try {
          const response = await Axios.get(
            `${baseURL}/games/wordle/get-last-group.php`,
            { params: { user_id: userId } }
          );
          setLastGroup(response.data);
        } catch (error) {
          console.error("Error fetching last group:", error);
        }
      };
    
      if (userId) {
        fetchLastGroup();
      }
    }, [userId]);

    //get all group id
    useEffect(() => {
    const fetchUserGroups = async () => {
        try {
        const response = await Axios.get(`${baseURL}/groups/get-user-groups-data.php`, {
            params: { user_id: userId },
        });
        setAllGroup(response.data);
       
        } catch (error) {
        console.error("Error fetching user joined groups:", error);
        }
    };

    if (userId) fetchUserGroups();
    }, [userId]);

    const onSubmit = async (event) => {
        event.preventDefault();
        setShowForm(false);
        if (typeof updateStatsChart === 'function') {
            updateStatsChart();
        }
        setShowForm(false);
        
        const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    
        const localDate = new Date();
    
        // Get time zone offset in minutes
        const offsetMinutes = localDate.getTimezoneOffset();  // Offset in minutes (positive for behind UTC, negative for ahead)
    
        // Now adjust the time by adding the time zone offset (this does not affect UTC, it gives the correct local time)
        const adjustedDate = new Date(localDate.getTime() - offsetMinutes * 60 * 1000); // Adjust time by the offset in milliseconds
    
        // Get the adjusted time in 24-hour format, e.g., "2024-12-02T15:10:29.476"
        const adjustedCreatedAt = adjustedDate.toISOString().slice(0, -1);  // "2024-12-02T15:10:29.476" (24-hour format)
    
        const period = adjustedDate.getHours() < 12 ? "AM" : "PM";
    
    
    
        const wordleScore = score.replace(/[🟩🟨⬜⬛]/g, "");
        const match = wordleScore.match(/(\d+|X)\/(\d+)/);

        // If this paste is actually for the previous game (accepted by the
        // modal because we're still within the 3-hour grace window), file
        // it under that period's date instead of "now" - otherwise it
        // would show up as today's result rather than the day it was
        // actually for.
        const todaysGameNumber = getWordleGameNumber(localDate);
        const isGracePeriodResult = isDailyGraceActive(localDate) &&
            !textHasGameNumber(score, todaysGameNumber) &&
            textHasGameNumber(score, todaysGameNumber - 1);
        const finalCreatedAt = isGracePeriodResult
            ? formatLocalDateTime(getPreviousDailyPeriodEnd(localDate))
            : adjustedCreatedAt;

        // A real Wordle result is always out of 6, and a win is 1-6 guesses
        // - reject anything else (an out-of-range or garbled number) rather
        // than silently storing an impossible score.
        const totalGuesses = match ? parseInt(match[2], 10) : null;
        const guessesUsed = match ? (match[1] === "X" ? 7 : parseInt(match[1], 10)) : null;
        const isValidResult = match && totalGuesses === 6 &&
            (match[1] === "X" || (guessesUsed >= 1 && guessesUsed <= 6));

        if (isValidResult) {
            try {
                const isWin = match[1] !== "X" && guessesUsed <= totalGuesses;

                setGameIsWin(isWin);
                const updatedGuessDistribution = [...guessDistribution];
                if (isWin && guessesUsed <= 6) {
                    updatedGuessDistribution[guessesUsed - 1] += 1;
                }
                setGuessDistribution(updatedGuessDistribution);
                const groupGameMap = (allGroup || []).map(group => ({
                  groupId: group.id,
                  selectedGame: group.selected_games,
                  groupName: group.group_name
                }));

                const wordleObject = {
                    baseURL,
                    username: loginUsername,
                    useremail: loginUserEmail,
                    wordlescore: score,
                    guessDistribution: updatedGuessDistribution,
                    isWin,
                    gamleScore: guessesUsed,
                    createdAt: finalCreatedAt,
                    currentUserTime: finalCreatedAt,
                    currentPeriod: period,
                    timeZone,
                    // groupId:lastGroup?.group_id,
                    groups: groupGameMap,
                    gameName:"wordle",
                    userId
                };

                const res = await Axios.post(`${baseURL}/games/wordle/create-score.php`, wordleObject);

                if (res.data.status === 'success') {
                    if (res.data.totalScoreCount === 1) {
                        triggerFirstScore();
                    } else {
                        checkMigrationSoftAsk(baseURL, userId).then((show) => {
                            if (show) triggerMigration();
                        });
                    }
                    if (typeof updateStatsChart === 'function') {
                        updateStatsChart();
                    }
                    const currentStats = await Axios.get(`${baseURL}/games/wordle/create-statistics.php/${loginUserEmail}`);
                    const currentStreak = currentStats.data.currentStreak || 0;
                    const streak = isWin ? currentStreak + 1 : 0;
                    const TotalGameObject = {
                        username: loginUsername,
                        useremail: loginUserEmail,
                        totalWinGames: isWin ? (currentStats.data.totalWinGames || 0) + 1 : currentStats.data.totalWinGames || 0,
                        lastgameisWin: isWin,
                        currentStreak: streak,
                        guessDistribution: updatedGuessDistribution,
                        updatedDate: adjustedCreatedAt
                    };

                    await updateTotalGamesPlayed(TotalGameObject);
                    clearPastePending('wordle');
                    setScore('');
                    if (isGracePeriodResult) {
                        markGracePeriodJump('wordle', formatDateOnly(getPreviousDailyPeriodEnd(localDate)));
                    }
                    navigate("/wordlestats");
                    // const latest_group_id = lastGroup?.group_id;
                    // if(latest_group_id){
                    // navigate(`/group/${latest_group_id}/stats/wordle`);
                    // }
                    // else{
                    // navigate("/wordlestats");
                    // }
                }
                else{
                    toast.error(res.data.message,{ autoClose: 3000 });
                }
            } catch (err) {
                toast.error(err.response?.data?.message || 'An unexpected error occurred. Please try submitting again.',{ autoClose: 5000 });
            }
        } else {
            toast.error('Could not read that result. Please make sure you copied the full Wordle share text, then try again.', { autoClose: 5000 });
        }
    };
    
    const updateTotalGamesPlayed = async (TotalGameObject) => {
        try {
            await Axios.post(`${baseURL}/games/wordle/update-statistics.php`, TotalGameObject);
        } catch (err) {
            toast.error('Failed to update total games played',{ autoClose: 3000 });
        }
    };

    return (
        <>
            <div className="my-3">
                <Button className="wordle-btn px-5" onClick={() => handleShow('https://www.nytimes.com/games/wordle/index.html')}>
                    Play
                </Button>
            </div>

            <LoginModal showLoginPrompt={showLoginPrompt} handleLoginPromptClose={handleLoginPromptClose} />

            <WordleModal
                showForm={showForm}
                handleFormClose={handleFormClose}
                onSubmit={onSubmit}
                score={score}
                setScore={setScore}
                loginUsername={loginUsername}
            />
        </>
    );
}

export default WordlePlayService;
