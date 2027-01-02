import { useState, useEffect } from 'react';
import Axios from 'axios';
import { ProgressBar } from "react-bootstrap";
import moment from 'moment';
import AwardDatesModal from '../AwardDatesModal';

function phrazleStatistics({statschart}) {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA.email;
    const [totalGame, setTotalGame] = useState('');
    const [totalWin, setTotalWin] = useState('');
    const [phrazleStatsData, setphrazleStatsData] = useState();
    const [currentStreak, setcurrentStreak] = useState();
    const [maxStreak, setmaxStreak] = useState();
     const [guessDistribution, setguessDistribution] = useState();
    const [last7Streak, setLast7Streak] = useState();
    const [last7Average, setLast7Average] = useState();
    const [cumulativeAvgEntered, setCumulativeAvgEntered] = useState();
    const [cumulativeAvgInclNoPlay, setCumulativeAvgInclNoPlay] = useState();
    const [deucesAward, setDeucesAward] = useState();
    const [oneHitAward, setOneHitAward] = useState();
    const [deucesDates, setDeucesDates] = useState([]);
    const [oneHitDates, setOneHitDates] = useState([]);
    const [showDeucesDates, setShowDeucesDates] = useState(false);
    const [showOneHitDates, setShowOneHitDates] = useState(false);

    useEffect(() => {
        getStatsValue();
    }, [statschart]); // Update stats when updateStatsStatistics changes

    function getStatsValue() {
       
        Axios.get(`${baseURL}/games/phrazle/get-statistics.php?useremail=${loginuserEmail}`)
            .then((response) => {
                if (typeof updateStatistics === 'function') {
                    updateStatistics();
                }
                const statistics = response.data.statistics;
                
                setphrazleStatsData(statistics);
                setTotalGame(statistics.totalGamesPlayed);
                setTotalWin(statistics.winPercentage);
                setcurrentStreak(statistics.currentStreak);
                setmaxStreak(statistics.maxStreak);
                setguessDistribution(statistics.guessDistribution);
                setLast7Streak(statistics.last7Streak);
                setLast7Average(statistics.last7Average);
                setCumulativeAvgEntered(statistics.cumulativeAvgEntered);
                setCumulativeAvgInclNoPlay(statistics.cumulativeAvgInclNoPlay);
                setDeucesAward(statistics.deucesAward);
                setOneHitAward(statistics.oneHitAward);
                setDeucesDates(statistics.deucesDates || []);
                setOneHitDates(statistics.oneHitDates || []);
            })
            .catch((error) => {
                console.error("Error fetching data: ", error);
                
            });
    }

    const WinningPercent = Math.round((totalWin / totalGame) * 100);
    const isValidNumber = !isNaN(WinningPercent);
    return (
        <div className="statistics">
            <h2 className='text-uppercase'>Statistics</h2>
    
            {phrazleStatsData ? (
                <>
                    <ul>
                        <li>
                            <div className='value'>{totalGame}</div>
                            <div className='bottom-text'>Games Played</div>
                        </li>
                        <li>
                            <div className='value'>{totalWin}</div>
                            <div className='bottom-text'>Win %</div>
                        </li>
                        <li>
                            <div className='value'>{currentStreak}</div>
                            <div className='bottom-text'>Current Streak</div>
                        </li>
                        <li>
                            <div className='value'>{maxStreak}</div>
                            <div className='bottom-text'>Max Streak</div>
                        </li>
                    </ul>

                    <ul>
                        <li>
                            <div className='value'>{last7Streak}</div>
                            <div className='bottom-text'>Last 7 Streak</div>
                        </li>
                        <li>
                            <div className='value'>{last7Average}</div>
                            <div className='bottom-text'>Last 7 Average</div>
                        </li>
                        <li>
                            <div className='value'>{cumulativeAvgEntered}</div>
                            <div className='bottom-text'>Cumulative Avg. Entered</div>
                        </li>
                        <li>
                            <div className='value'>{cumulativeAvgInclNoPlay}</div>
                            <div className='bottom-text'>Cumulative Avg. (incl. No Play)</div>
                        </li>
                    </ul>

                    <ul className="justify-content-center">
                        <li style={{ cursor: 'pointer' }} onClick={() => setShowDeucesDates(true)}>
                            <div className='value' style={{ color: '#0d6efd' }}>{deucesAward}</div>
                            <div className='bottom-text' style={{ color: '#0d6efd' }}>Deuces Awards</div>
                        </li>
                        {/* Only shown once a Gamler has at least one
                            hole-in-one in their history - a "0" here would
                            read as a taunt, not an achievement. */}
                        {oneHitAward > 0 && (
                            <li style={{ cursor: 'pointer' }} onClick={() => setShowOneHitDates(true)}>
                                <div className='value' style={{ color: '#0d6efd' }}>{oneHitAward}</div>
                                <div className='bottom-text' style={{ color: '#0d6efd' }}>One Hit Phrazler Award</div>
                            </li>
                        )}
                    </ul>

                    <AwardDatesModal
                        show={showDeucesDates}
                        onHide={() => setShowDeucesDates(false)}
                        title="Deuces Awards"
                        items={[...deucesDates]
                            .sort((a, b) => (a < b ? 1 : -1))
                            .map((date) => moment(date, 'YYYY-MM-DD').format('MMMM D, YYYY'))}
                    />
                    <AwardDatesModal
                        show={showOneHitDates}
                        onHide={() => setShowOneHitDates(false)}
                        title="One Hit Phrazler Award"
                        items={[...oneHitDates]
                            .sort((a, b) => (a.date === b.date ? (a.period < b.period ? 1 : -1) : (a.date < b.date ? 1 : -1)))
                            .map((d) => `${moment(d.date, 'YYYY-MM-DD').format('MMMM D, YYYY')} (${d.period})`)}
                    />

                    <div className="guess-distribution my-4">
                        <h2 className="text-uppercase">Distribution</h2>
                        {Object.entries(guessDistribution).map(([guess, count]) => {
                            const total = Object.values(guessDistribution).reduce((a, b) => a + b, 0);
                            const percent = total > 0 ? (count / total) * 100 : 0;

                            return (
                                <div key={guess} className="mb-2">
                                <div className="d-flex align-items-center">
                                  {/* Guess Number */}
                                  <div className='text-end' style={{ width: "15%", textAlign: "center", fontWeight: "bold" }}>
                                    {guess}
                                  </div>
                              
                                  {/* Progress Bar */}
                                  <div style={{ width: "75%", margin: "0 10px", position: "relative" }}>
                                    <ProgressBar
                                        className="phrazle-progress-bar"
                                        now={percent}
                                        label=""
                                    />
                                    <span className="progress-label">{count > 0 ? count : ''}</span>
                                    </div>
                              
                                  {/* Percentage */}
                                  <div style={{ width: "5%", textAlign: "right", fontSize: "0.9rem" }}>
                                    {`${percent.toFixed(0)}%`}
                                  </div>
                                </div>
                              </div>
                              
                            );
                        })}
                        </div>

                </>
            ) : (
                <div>Data Not Found</div>
            )}
        </div>
    );
}

export default phrazleStatistics;
