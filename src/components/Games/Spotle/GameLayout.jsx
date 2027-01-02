import React, { useState, useEffect } from 'react';
import { Col, Container, Row, Button } from 'react-bootstrap';
import Axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import LoginModal from './Modals/LoginModal';
import SpotleScoreModal from './Modals/SpotleScoreModal';
import { isPastePending, markPastePending, clearPastePending } from '../../../utils/pendingPaste';
import { isSpotleGraceActive, getPreviousSpotleDayEnd, formatLocalDateTime, formatDateOnly, markGracePeriodJump, getSpotleGameNumber, textHasGameNumber } from '../../../utils/gracePeriod';
import { usePushSoftAsk } from '../../../context/PushSoftAskContext';
import { checkMigrationSoftAsk } from '../../../utils/pushNotifications';
import moment from 'moment-timezone';

function GameLayout() {
  const { triggerFirstScore, triggerMigration } = usePushSoftAsk();
  const baseURL = import.meta.env.VITE_BASE_URL;
  const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
  const { username: loginUsername, email: loginUserEmail } = USER_AUTH_DATA;
  const userId = USER_AUTH_DATA?.id;
  const [allGroup, setAllGroup] = useState([]);

  // Groups this user belongs to, so a submitted score can notify group
  // members ("X has played Spotle") and announce a winner once everyone
  // in the group has played - same as every other game.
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

  const [showForm, setShowForm] = useState(() => isPastePending('spotle_enter_result'));
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [score, setScore] = useState('');

  const navigate = useNavigate();

  const handleFormClose = () => {
    clearPastePending('spotle_enter_result');
    setShowForm(false);
    setScore('');
  };

  const handleLoginPromptClose = () => {
    setShowLoginPrompt(false);
  };

  const handleShow = async (event) => {
    event.preventDefault();
    if (!loginUsername || !loginUserEmail) {
      setShowLoginPrompt(true);
      return;
    }
    markPastePending('spotle_enter_result');
    setShowForm(true);
  };

  // "Play" needs to do everything "Enter Result" does (arm the form to
  // reopen automatically on return), in addition to opening the external
  // site - it was only doing the latter, so coming back from actually
  // playing never landed on the paste form the way every other game's
  // "Play" button does.
  const handlePlayClick = (event) => {
    event.preventDefault();
    if (!loginUsername || !loginUserEmail) {
      setShowLoginPrompt(true);
      return;
    }
    window.open('https://spotle.io/', '_blank');
    markPastePending('spotle_enter_result');
    setShowForm(true);
  };

  // Spotle's share text: a "Spotle.io #N" header, a blank line, a fixed
  // 6-icon category legend row (not a guess), then up to 10 rows of
  // colored squares (⬜🟩🟨). The first all-green row is the winning
  // guess - its 1-based row number is the Gamle Score. No all-green row
  // among the guess rows means a Loss (score 11), regardless of how many
  // guess rows were actually pasted.
  const determineResult = (text) => {
    const guessRows = text
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && /^[⬜🟩🟨]+$/u.test(l));

    if (guessRows.length === 0) {
      return { isWin: false, gamleScore: null };
    }

    const winRowIndex = guessRows.findIndex(row => /^🟩+$/u.test(row));
    if (winRowIndex !== -1) {
      return { isWin: true, gamleScore: winRowIndex + 1 };
    }
    return { isWin: false, gamleScore: 11 };
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    setShowForm(false);

    const { isWin, gamleScore } = determineResult(score);

    if (gamleScore === null) {
      toast.error('Could not read a score from that result.', { position: 'top-center' });
      return;
    }

    // Spotle's own puzzle resets once a day at midnight EASTERN for every
    // Gamler worldwide, unlike every other game (whose day boundary is
    // each Gamler's own local midnight) - so this sends a fixed Eastern
    // wall-clock moment (and a fixed 'America/New_York' timeZone below)
    // rather than this device's own local time/timezone (see
    // games/spotle/create-score.php's own note).
    const nowEastern = moment().tz('America/New_York');
    const adjustedCreatedAt = nowEastern.format('YYYY-MM-DDTHH:mm:ss.SSS');

    // Grace period: filed under the PREVIOUS Eastern day only if we're
    // within 3 hours of Eastern midnight AND the pasted text is actually
    // yesterday's number, not today's - a time-only check (as this used
    // to be) misfiled every paste made in that window under yesterday
    // regardless of which puzzle it was actually for, wrongly rejecting
    // a genuinely new day's result as "already submitted."
    const now = new Date();
    const todaysGameNumber = getSpotleGameNumber(now);
    const isGracePeriodResult = isSpotleGraceActive(now) &&
        !textHasGameNumber(score, todaysGameNumber) &&
        textHasGameNumber(score, todaysGameNumber - 1);
    const finalCreatedAt = isGracePeriodResult
        ? formatLocalDateTime(getPreviousSpotleDayEnd(now))
        : adjustedCreatedAt;

    const groupGameMap = (allGroup || []).map(group => ({
      groupId: group.id,
      selectedGame: group.selected_games,
      groupName: group.group_name,
      scoring_method: group.scoring_method,
    }));

    const scoreObject = {
      baseURL,
      username: loginUsername,
      useremail: loginUserEmail,
      spotlescore: score,
      isWin,
      gamleScore,
      createdAt: finalCreatedAt,
      timeZone: 'America/New_York',
      groups: groupGameMap,
      gameName: "spotle",
      userId,
    };

    try {
      const res = await Axios.post(
        `${baseURL}/games/spotle/create-score.php`,
        scoreObject
      );

      if (res.data.status === "success") {
        if (res.data.totalScoreCount === 1) {
          triggerFirstScore();
        } else {
          checkMigrationSoftAsk(baseURL, USER_AUTH_DATA.id).then((show) => {
            if (show) triggerMigration();
          });
        }

        clearPastePending('spotle_enter_result');
        setScore("");
        if (isGracePeriodResult) {
            markGracePeriodJump('spotle', formatDateOnly(getPreviousSpotleDayEnd(now)));
        }
        navigate("/spotlestats");
      } else {
        toast.error(res.data.message);
      }
    } catch (err) {
      toast.error(
        err.response?.data?.message || "An unexpected error occurred.",
        { position: "top-center" }
      );
    }
  };

  return (
    <>
      <Container>
        <Row className="justify-content-center align-items-center">
          <Col className="text-center py-3">
            {USER_AUTH_DATA.username ? <h2>{"Welcome " + USER_AUTH_DATA.username + "!"}</h2> : <h2>{"Welcome Guest!"}</h2>}
          </Col>
        </Row>
        <Row className="justify-content-center align-items-center">
          <Col sm={6} className="border p-3 shadow rounded text-center">
            <Row className="justify-content-between align-items-center">
              <Col sm={3} className="text-center">
                <h5 className="shadow p-2 bg-body rounded">Spotle</h5>
              </Col>
              <Col sm={6}>
                <Row>
                  <Col className="text-sm-end">
                    <div className="my-3">
                      <Button className="spotle-btn px-5" onClick={handlePlayClick}>
                        Play
                      </Button>
                    </div>
                  </Col>
                  <Col className="text-sm-end">
                    <div className="my-3">
                      <Button className="spotle-btn px-5" onClick={() => navigate('/spotlestats')}>
                        Stats
                      </Button>
                    </div>
                  </Col>
                </Row>
              </Col>
            </Row>
          </Col>
        </Row>
        <Row className="justify-content-center align-items-center">
          <Col sm={6} className="py-4 px-3">
            <div>
              <p>Click the “Play” button to go to the Spotle website and play. Then:</p>
              <ol>
                <li><strong>PLAY:</strong> Play Spotle</li>
                <li><strong>COPY:</strong> Click Share, then Copy to copy your Spotle result</li>
                <li><strong>PASTE:</strong> Navigate back to WordGAMLE.com to paste your Spotle result</li>
              </ol>
              <Row className="d-flex justify-content-between align-items-center">
                <Col sm={7} xs={6}>
                  <p className="bottom-message">*For anyone who has already played and has the result copied, click the “Enter Result” button to enter today’s game result.</p>
                </Col>
                <Col sm={5} xs={6} className="text-center text-sm-end">
                  <Button className="spotle-btn bottom-btn" onClick={handleShow}>
                    Enter Result
                  </Button>
                </Col>
              </Row>
            </div>
          </Col>
        </Row>

        <LoginModal
          showLoginPrompt={showLoginPrompt}
          handleLoginPromptClose={handleLoginPromptClose}
        />

        <SpotleScoreModal
          showForm={showForm}
          handleFormClose={handleFormClose}
          onSubmit={onSubmit}
          score={score}
          setScore={setScore}
          loginUsername={loginUsername}
        />
      </Container>
    </>
  );
}

export default GameLayout;
