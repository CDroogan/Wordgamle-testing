import { useState, useEffect } from 'react';
import Axios from 'axios';
import { Container, Row, Col } from 'react-bootstrap';
import moment from 'moment-timezone';
import SpotleStatistics from './SpotleStatistics';
import SpotlePlayService from './SpotlePlayService';
import SpotleScoreByDate from './SpotleScoreByDate';
import GroupButtonsRow from '../GroupButtonsRow';
import { formatSpotleHeader } from '../../../utils/gameShareFormat';

function SpotleStat() {
    const baseURL = import.meta.env.VITE_BASE_URL;
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const loginuserEmail = USER_AUTH_DATA?.email;

    const [statschart, setStatsChart] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (loginuserEmail) {
            getStatChart();
        }
    }, [loginuserEmail]);

    function getStatChart() {
        // Spotle's own "today" is Eastern-anchored, not this viewer's own
        // local date - matches games/spotle/create-score.php's bucketing.
        const todayDate = moment().tz('America/New_York').format('YYYY-MM-DD');

        Axios.get(`${baseURL}/games/spotle/get-score.php`, {
            params: { useremail: loginuserEmail, today: todayDate }
        })
        .then((res) => {
            if (res.data.status === "success") {
                const scoreData = res.data.spotlescore;
                setStatsChart(scoreData);
                setLoading(false);
            } else {
                setLoading(false);
            }
        })
        .catch((error) => {
            console.error("Error fetching data: ", error);
            setLoading(false);
        });
    }

    // Guess rows are lines made up only of ⬜/🟩/🟨 squares - the fixed
    // category-icon legend row and the "Spotle.io #N" header are neither.
    const extractGuessRows = (text) =>
        text
            .split("\n")
            .map(l => l.trim())
            .filter(l => l && /^[⬜🟩🟨]+$/u.test(l))
            .join("\n");

    return (
        <Container>
            <Row className='align-items-center justify-content-center'>
                <Col md={12} className='border p-3 shadow rounded'>
                    <Row>
                        <Col md={4} className="m-auto p-3">
                            <div>
                                {loading ? (
                                    <div className='text-center my-4'>
                                        <h4 className="my-2 font-weight-bold fs-4 text-center pb-3">Today's Result</h4>
                                        <p>Loading...</p>
                                    </div>
                                ) : (
                                    statschart && Array.isArray(statschart) && statschart.length > 0 ? (
                                        statschart.map((char, index) => {

                                            const cleanedScore = formatSpotleHeader(char.spotlescore) || char.spotlescore
                                                .split("\n")
                                                .map(line => line.trim())
                                                .find(line => line.startsWith("Spotle.io")) || "";

                                            const spotleScore = extractGuessRows(char.spotlescore);
                                            const createDate = char.createdat;
                                            const date = new Date(createDate);
                                            const todayDate = date.toLocaleDateString('en-US', {
                                                            year: 'numeric',
                                                            month: 'long',
                                                            day: 'numeric',
                                                            });
                                            const gamleScore = char.gamlescore;
                                            const gamlerAverage = char.gamlerAverage;
                                            return (

                                                <div key={index}>
                                                    <div className="todays-result-box todays-result-box-spotle">
                                                        <h4 className="my-2 font-weight-bold fs-4 text-center pb-3">Today's Result</h4>
                                                        <div className={`wordle-score-board-text my-3 fs-5 text-center`}>{cleanedScore}</div>
                                                        <div className='today text-center fs-6 my-2 fw-bold'>{todayDate}</div>
                                                        <pre className='text-center'>
                                                           {spotleScore}
                                                        </pre>
                                                        <h5 className='text-center'>Gamle Score: {gamleScore}</h5>
                                                    </div>
                                                    {gamlerAverage !== null && gamlerAverage !== undefined && (
                                                        <div className='gamler-average-bar text-center fw-bold py-2 my-3 rounded text-uppercase'>
                                                            Gamler Average: {gamlerAverage}
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })
                                    ) : (
                                        <div className='text-center my-4'>
                                            <h4 className="my-2 font-weight-bold fs-4 text-center pb-3">Today's Result</h4>
                                            <p>You have not played today.</p>
                                            <SpotlePlayService updateStatsChart={getStatChart}/>
                                        </div>
                                    )
                                )}
                            </div>
                        </Col>
                    </Row>
                    <Row className='align-items-center justify-content-center'>
                        <Col md={4}>
                            <GroupButtonsRow game="spotle" />
                        </Col>
                    </Row>
                    <Row className='align-items-center justify-content-center'>
                        <Col md={4}>
                            <SpotleStatistics statschart={statschart}/>
                        </Col>
                    </Row>
                    <Row className='align-items-center justify-content-center'>
                        <Col md={4} className='text-align-center py-5'>
                            <SpotleScoreByDate/>
                        </Col>
                    </Row>
                </Col>
            </Row>
        </Container>
    );
}

export default SpotleStat;
