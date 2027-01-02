import React, { useState, useEffect } from 'react';
import { Button } from 'react-bootstrap';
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

function SpotlePlayService({ updateStatsChart }) {
  const { triggerFirstScore, triggerMigration } = usePushSoftAsk();
  const baseURL = import.meta.env.VITE_BASE_URL;
  const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
  const { username: loginUsername, email: loginUserEmail } = USER_AUTH_DATA;
  const userId = USER_AUTH_DATA?.id;

  const [showForm, setShowForm] = useState(() => isPastePending('spotle'));
  const [showLoginPrompt, setShowLoginPrompt] = useState(false);
  const [score, setScore] = useState('');
  const [allGroup, setAllGroup] = useState([]);

  const navigate = useNavigate();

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

  const handleFormClose = () => {
    clearPastePending('spotle');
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
    markPastePending('spotle');
    setShowForm(true);
  };

  // Spotle's share text: a "Spotle.io #N" header, a blank line, a fixed
  // 6-icon category legend row (not a guess), then up to 10 rows of
  // colored squares (⬜🟩🟨). The first all-green row is the winning
  // guess - its 1-based row number is the Gamle Score. No all-green row
  // among the guess rows means a Loss (score 11), regardless of how many
  // guess rows were actually pasted (confirmed: a real Loss paste had
  // exactly 10 rows, not 11 - 11 is purely the fixed Loss sentinel, the
  // same way Wordle's Loss sentinel is 7 regardless of guess count).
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

    if (typeof updateStatsChart === "function") {
      updateStatsChart();
    }
    setShowForm(false);

    const { isWin, gamleScore } = determineResult(score);

    if (gamleScore === null) {
      toast.error('Could not read a score from that result.', { position: 'top-center' });
      return;
    }

    // Spotle's own puzzle resets once a day at midnight EASTERN for every
    // Gamler worldwide, unlike every other game (whose day boundary is
    // each Gamler's own local midnight) - so, unlike every other game,
    // this sends a fixed Eastern wall-clock moment (and a fixed
    // 'America/New_York' timeZone below) rather than this device's own
    // local time/timezone. That keeps every group member's Spotle
    // leaderboard day in sync with the one real, global Spotle puzzle,
    // instead of splintering by whoever's local midnight happens to land
    // where (see games/spotle/create-score.php's own note).
    const nowEastern = moment().tz('America/New_York');
    const adjustedCreatedAt = nowEastern.format('YYYY-MM-DDTHH:mm:ss.SSS');

    // Grace period: filed under the PREVIOUS Eastern day only if we're
    // within 3 hours of Eastern midnight AND the pasted text is actually
    // yesterday's number, not today's - gracePeriod.js gained a real
    // epoch formula for Spotle (getSpotleGameNumber) since this was
    // first written, so this no longer has to be time-only. A time-only
    // check misfiled every paste made in that window under yesterday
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
      userId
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
        if (typeof updateStatsChart === "function") {
          updateStatsChart();
        }

        clearPastePending('spotle');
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
      <div className="my-3">
        <Button className="spotle-btn px-5" onClick={() => handleShow('https://spotle.io/')}>
          Play
        </Button>
      </div>

      <LoginModal showLoginPrompt={showLoginPrompt} handleLoginPromptClose={handleLoginPromptClose} />

      <SpotleScoreModal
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

export default SpotlePlayService;
