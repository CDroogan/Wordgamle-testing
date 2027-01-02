import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { Container, Row, Col, Button } from 'react-bootstrap';
import axios from 'axios';
import { toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import GroupGameChat from './GroupLeaderboard/GroupGameChat';
import dayjs from "dayjs";

// Canonical display order for game leaderboard buttons, matching the
// order game buttons themselves appear in everywhere else in the app -
// otherwise buttons list in whatever order each member happened to check
// the boxes in, which varies per group/member.
const GAME_ORDER = ["wordle", "connections", "phrazle", "quordle", "octordle", "spotle"];
const sortByGameOrder = (games) =>
  [...games].sort((a, b) => GAME_ORDER.indexOf(a.toLowerCase()) - GAME_ORDER.indexOf(b.toLowerCase()));

function GroupStats() {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const navigate = useNavigate();
  const { id, groupName } = useParams();
  const location = useLocation();
  const msgId = new URLSearchParams(location.search).get("msg_id");
  const [selectedGames, setSelectedGames] = useState([]);
  const [group, setGroup] = useState(null);
  // Get user ID from localStorage
  const userAuthData = JSON.parse(localStorage.getItem('auth')) || {};
  const userId = userAuthData.id;
  const usertimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  useEffect(() => {
    const fetchGroupDetails = async () => {
        try {
            const res = await axios.get(`${baseURL}/groups/get-groups.php?id=${id}`);
            if (res.data.status === "success" && res.data.groups.length > 0) {
                const fetchedGroup = res.data.groups[0];
                setGroup(fetchedGroup);
            } else {
                setGroup(null);
                toast.error("Group not found.");
            }
        } catch (err) {
            setGroup(null);
            toast.error("Failed to load group details.");
        }
    };

    fetchGroupDetails();
  }, [id, userId]);

  useEffect(() => {
    const fetchSelectedGames = async () => {
        try {
          const res = await axios.get(`${baseURL}/groups/get-selected-games.php`, {
              params: { user_id: userId, group_id: id }
          });
            let userGames = res.data.selected_games;

            if (typeof userGames === "string") {
                userGames = userGames.split(",").map(game => game.trim()); // Convert string to array
            }

            if (Array.isArray(userGames)) {
                setSelectedGames(sortByGameOrder(userGames));
            } else {
                console.error("Invalid data format for selected games:", userGames);
                setSelectedGames([]); // Ensure state remains an array
            }
        } catch (error) {
            console.error("Error fetching selected games:", error);
            setSelectedGames([]);
        }
    };

    if (userId) {
        fetchSelectedGames();
    }
}, [userId]);


  return (
    <Container>
      <Row className="justify-content-center">
        <Col md={6} className="text-center mt-4">
          <h2 className='text-capitalize pb-2'>{group?.name || ""}</h2>
          <h3 className='pb-4'>Group Leaderboards</h3>
          <Row>
            {selectedGames.length > 0 && selectedGames.map((game, index) => (
              <Col key={index} className="text-center mt-4">
                <Button
                  className="btn-lg btn-block w-100"
                  onClick={() => navigate(`/group/${id}/stats/${game.toLowerCase()}`)}
                >
                  {game}
                </Button>
              </Col>
            ))}
          </Row>
          <Row>
            <Col className="mt-4">
              <GroupGameChat
                groupId={id}
                createdAt={dayjs().format("YYYY-MM-DD HH:mm:ss")}
                userTimezone = {usertimezone}
                generalChat = "true"
                userId={userId}
                highlightMsgId={msgId}
              />
            </Col>
          </Row>
        </Col>
      </Row>
    </Container>
  );
}

export default GroupStats;
