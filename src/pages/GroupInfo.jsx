import React, { useState, useEffect } from 'react';
import { Container, Row, Col, Button, Modal, Spinner } from 'react-bootstrap';
import { useParams, useNavigate } from 'react-router-dom';
import Axios from 'axios';
import { toast } from 'react-toastify';
import { FaCheck } from "react-icons/fa6";
import { IoClose } from "react-icons/io5";
import GroupModal from '../constant/Models/GroupModal';
import GroupExitConfirmModal from '../constant/Models/GroupExitConfirmModal';
import GroupDeleteConfirmModal from '../constant/Models/GroupDeleteConfirmModal';
import MemberProfile from '../constant/Models/MemberProfile';
import { FaTrash } from 'react-icons/fa';
import InviteGroupandSite from './InviteGroupAndSite';
import GroupDeletePreference from '../constant/Models/GroupDeletePreference';
import RemoveMemberConfirmModal from '../constant/Models/RemoveMemberConfirmModal';
import AddMembers from '../constant/Models/AddMembers';
import MemberGameSelections from './MemberGameSelections';
import { usePushSoftAsk } from '../context/PushSoftAskContext';
import PushSoftAskPrompt from '../components/PushSoftAsk/PushSoftAskPrompt';

function GroupInfo() {
    const { activeSoftAsk, dismiss } = usePushSoftAsk();
    const baseURL = import.meta.env.VITE_BASE_URL;
    const { id } = useParams();
    const navigate = useNavigate();
    const [group, setGroup] = useState(null);
    const [captainid, setCaptainId] = useState(null);
    const [members, setMembers] = useState([]);
    // Some members' avatar files are missing/broken on disk even though a
    // filename is on record (not just "no avatar set" at all) - caught via
    // the <img>'s own onError below, same fallback either way.
    const [brokenAvatars, setBrokenAvatars] = useState({});
    const [scoringMethod, setScoringMethod] = useState([]);
    const [showModal, setShowModal] = useState(false);  // Modal state
    const [groupname, setGroupname] = useState('');
    const [loading, setLoading] = useState(false);
    const [deleteloading, setDeleteLoading] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth'));
    const userId = USER_AUTH_DATA?.id;
    const [invites, setInvites] = useState([]);
    const [showProfile, setShowProfile] = useState(false);
    const [showChangePreferences, setShowChangePreferences] = useState(false);
    const [leaderboardText, setLeaderboardText] = useState({});
    const [selectedMember, setSelectedMember] = useState(null);
    const [showInviteDeleteModal, setShowInviteDeleteModal] = useState(false);
    const [selectedInviteId, setSelectedInviteId] = useState(null);
    const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
    const [selectedMemberId, setSelectedMemberId] = useState(null);
    const [showMemberForm, setShowMemberForm] = useState(false);
    useEffect(() => {
        fetchGroupInfo();
    }, [id]);

    useEffect(() => {
        Axios.get(`${baseURL}/user/get-homepage-text.php`)
            .then((res) => setLeaderboardText(res.data || {}))
            .catch(() => {});
    }, [baseURL]);

    const fetchGroupInfo = async () => {
        try {
            const res = await Axios.get(`${baseURL}/groups/get-group-members.php?group_id=${id}`);
            
            if (res.data.status === "success") {
                setGroup(res.data.group);
                setCaptainId(res.data.captain_id);
                setMembers(res.data.members);
            } else {
                toast.error("Group not found.");
            }
        } catch (err) {
            toast.error("Failed to load group info.");
        }
    };

    useEffect(() => {
        const fetchScoringMethod = async () => {
            try {
                const res = await Axios.get(`${baseURL}/groups/get-scoring-method.php`, {
                    params: { user_id: userId, group_id: id }
                });

                if (res.data.status === "success") {
                    setScoringMethod(res.data.scoring_method || "");
                } else {
                    toast.error("Scoring Method not found.");
                }
            } catch (err) {
                toast.error("Failed to load scoring method.");
            }
        };

        if (id && userId) {  
            fetchScoringMethod();
        }
    }, [id, userId]); 


    const handleUpdateGroup = async (event) => {
        event.preventDefault();
        setLoading(true);
    
        const localDate = new Date();
        const offsetMinutes = localDate.getTimezoneOffset();
        const adjustedDate = new Date(localDate.getTime() - offsetMinutes * 60 * 1000); 
        const created_at = adjustedDate.toISOString().slice(0, 19); // Correct format for MySQL DATETIME
    
        try {
            const res = await Axios.post(`${baseURL}/groups/update-group.php`, {
                group_id: id,
                captainid: userId,
                groupname,
                created_at, // Ensure the key matches the backend field
                frontendBaseUrl: window.location.origin,
            });
    
            if (res.data.status === "success") {
                toast.success(res.data.message);
                setShowModal(false);
    
                // Update group name in state without reloading
                setGroup((prevGroup) => ({
                    ...prevGroup,
                    name: groupname
                }));
            } else {
                toast.error(res.data.message);
            }
        } catch (err) {
            toast.error(res.data.message);
        } finally {
            setLoading(false);
        }
    };
    

    const handleShowModal = () => {
        setGroupname(group?.name || ""); // Ensure existing name is set before opening modal
        setShowModal(true);
    };

    const handleCloseModal = (updated) => {
        setShowModal(false);
        // if (updated) fetchGroupInfo();
    };

    const handleRemoveMember = async (memberId) => {

        try {
            const response = await Axios.post(`${baseURL}/groups/remove-member.php`, {
                group_id: Number(id), // pass current group ID
                member_id: memberId,
                frontendBaseUrl: window.location.origin,
            });

            if (response.data.success) {
                // Refresh members list
                setMembers((prev) => prev.filter(m => m.member_id !== memberId));
            } else {
                toast.error(response.data.message || "Failed to remove member.");
            }
        } catch (error) {
            console.error(error);
           
        }
    };
    const confirmDeleteGroup = async () => {
        setDeleteLoading(true);
        setShowDeleteConfirm(false);
        try {
            const res = await Axios.post(`${baseURL}/groups/delete-group.php`, { group_id: Number(id), user_id: userId, frontendBaseUrl: window.location.origin });
            if (res.data.status === "success") {
                navigate('/groups');
            } else {
                toast.error(res.data.message);
            }
        } catch (err) {
            toast.error("Error deleting group.");
        }finally {
            setDeleteLoading(false);
        }
        
    };

    const handleExitGroup = async () => {
    
        try {
        const response = await Axios.post(`${baseURL}/groups/exit-group.php`, {
            member_id: userId,
            group_id: group.id
        });

        if (response.data.success) {
            setShowExitConfirm(false);
            navigate('/groups'); 
        } else {
            
        }
        } catch (error) {
        console.error("Exit error:", error);
        
        }
   
    };


    useEffect(() => {
        fetchGroupInvites();
    }, [id]);
    const fetchGroupInvites = async () => {
        try {
          const response = await Axios.get(
            `${baseURL}/groups/get-group-invites.php?group_id=${id}`
          );
    
          const newInvites = Array.isArray(response.data.invitations)
            ? response.data.invitations
            : [];
    
          if (JSON.stringify(newInvites) !== JSON.stringify(invites)) {
            setInvites(newInvites);
          }
        } catch (error) {
          console.error('Error fetching invites:', error);
        }
      };
    const handleShowProfile = (member) => {
        setSelectedMember(member);
        setShowProfile(true);
    };
    if (!group) return null;

    const handleDeleteInvite = async (inviteId) => {
        try {
        const response = await Axios.post(`${baseURL}/groups/delete-invite.php`, {
            invite_id: inviteId
        });

        if (response.data.success) {
            setInvites((prevInvites) =>
                prevInvites.filter((invite) => invite.id !== inviteId)
            );
        } else {
            
        }
        } catch (error) {
        console.error("Exit error:", error);
        
        }
    };
    return (
        <Container>
            <Row className="justify-content-center">
                <Col xs={12} md={6} lg={6} className="border p-3 shadow rounded">
                    <h3 className="text-center">{group.name}</h3>

                    {activeSoftAsk === 'first-group' && (
                        <PushSoftAskPrompt
                            as="modal"
                            title="Welcome to your first WordGAMLE group!"
                            body="Want reminders to play and Group updates? You can opt out any time."
                            enableLabel="Enable Notifications"
                            dismissLabel="Maybe Later"
                            onDismiss={dismiss}
                        />
                    )}

                    {members.map((member) => (
                    <Row
                    key={member.member_id}
                    className="mt-3 py-3 align-items-center border rounded"
                    style={{ flexWrap: 'nowrap' }}
                    >
                        {/* Avatar and username */}
                        <Col xs={4} md={4} lg={4} className="text-center text-md-start">
                            <div onClick={() => handleShowProfile(member)} style={{ cursor: 'pointer' }}>
                                <div style={{ position: 'relative', display: 'inline-block' }}>
                                    {member.avatar && !brokenAvatars[member.member_id] ? (
                                        <img
                                        src={`${baseURL}/user/uploads/${member.avatar}`}
                                        alt="Profile"
                                        className="rounded-circle mb-1"
                                        style={{ width: '50px', height: '50px', objectFit: 'cover', border: '2px solid #0d6efd' }}
                                        onError={() => setBrokenAvatars((prev) => ({ ...prev, [member.member_id]: true }))}
                                        />
                                    ) : (
                                        <div
                                        className="rounded-circle mb-1 d-flex align-items-center justify-content-center"
                                        style={{ width: '50px', height: '50px', border: '2px solid #0d6efd', fontSize: '1.25rem' }}
                                        >
                                        {member.username?.charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    {!!member.is_paused && (
                                    <span
                                    className="badge bg-danger"
                                    style={{
                                        position: 'absolute',
                                        top: '0px',
                                        left: '45px',
                                        fontSize: '0.65rem',
                                        padding: '3px 6px',
                                        borderRadius: '8px'
                                    }}
                                    >
                                    Inactive
                                    </span>
                                    )}
                                </div>

                                <h6 className="mt-1 mb-0 text-primary">
                                    {member.username} {member.member_id === captainid && <strong><sup>*</sup></strong>}
                                </h6>
                                </div>

                        </Col>

                        {/* Selected Games */}
                        <Col xs={4}  md={3} lg={3}  className="text-start px-1">
                            <ul style={{ listStyleType: 'none', padding: 0, marginBottom: 0, fontSize: '0.85rem' }}>
                            {["Wordle", "Connections", "Phrazle", "Quordle", "Octordle"].map((game) => (
                                <li key={game}>
                                <span style={{ whiteSpace: 'nowrap' }}>
                                    {game}: {member.selected_games.includes(game) ? <FaCheck /> : <IoClose />}
                                </span>
                                </li>
                            ))}
                            </ul>
                        </Col>

                        {/* Remove button - captain viewing someone else's row.
                            Mutually exclusive with Change Preferences below
                            (which covers the viewer's own row, captain or
                            not) so a captain's own row never renders both
                            columns at once and overflows the row. */}
                        {userId === captainid && member.member_id !== captainid && (
                            <Col xs={4} md={5} lg={5}  className="text-center">
                                <Button
                                    variant="danger"
                                    size="sm"
                                    onClick={() => {
                                        setSelectedMemberId(member.member_id);
                                        setShowRemoveConfirm(true);
                                    }}
                                >
                                    <FaTrash />
                                </Button>
                            </Col>
                        )}

                        {/* Change Preferences - only next to the viewer's own row */}
                        {member.member_id === userId && (
                            <Col xs={4} md={5} lg={5} className="text-center">
                                <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => setShowChangePreferences(true)}
                                >
                                    Change Preferences
                                </Button>
                            </Col>
                        )}
                    </Row>

                    ))}

                    {/* Scoring method */}
                    <div className="scoring-method my-4 text-md-start">
                    <h4>Scoring Method</h4>
                    <h5>{scoringMethod}</h5>
                    </div>

                    {/* Footer actions */}
                    <div className="text-md-start">
                        <p><strong>*Captain</strong></p>
                        <Row className="justify-content-center">
                            <Col xs={10} md={6}>
                                <Button
                                    className="mb-2 w-100"
                                    onClick={() =>
                                    navigate(`/group/${group.id}/stats`)
                                    }
                                >
                                    Group Leaderboards
                                </Button>
                            </Col>
                        </Row>
                        {userId === captainid && (
                        <Row className="justify-content-center">
                            <Col xs={10} md={6}>
                                <Button className="mb-2 w-100" onClick={() => setShowMemberForm(true)}>
                                    Add Group Members
                                </Button>
                            </Col>
                        </Row>
                        )}
                        {userId === captainid ? (
                        <Row className="justify-content-center">
                            <Col xs={10} md={6}>
                                <Button className="btn btn-warning w-100 mb-2" onClick={handleShowModal}>
                                    Edit Group Name
                                </Button>
                            </Col>
                        </Row>
                        ) : (
                        <Row className="justify-content-center">
                            <Col xs={10} md={6}>
                                <Button className="btn-danger w-100" onClick={() => {setShowExitConfirm(true);}}>
                                Exit Group
                                </Button>
                            </Col>
                        </Row>
                        )}
                        {invites.length > 0 && userId === captainid && (
                        <Row className="my-4">
                            <Col>
                            <div style={{ background: '#330072', borderRadius: '1rem', padding: '1rem' }}>
                                <div className="border rounded p-3 bg-white">
                                    <h5 className="mb-3">Invitations Pending Acceptance:</h5>
                                    {invites.map((invite, i) => (
                                    <Row key={i} className="align-items-center mb-3">
                                        {/* Avatar */}
                                        <Col xs="auto">
                                        {invite.avatar && !brokenAvatars[`invite-${i}`] ? (
                                            <img
                                                src={`${baseURL}/user/uploads/${invite.avatar}`}
                                                alt="Profile"
                                                className="rounded-circle"
                                                style={{
                                                width: "30px",
                                                height: "30px",
                                                objectFit: "cover",
                                                }}
                                                onError={() => setBrokenAvatars((prev) => ({ ...prev, [`invite-${i}`]: true }))}
                                            />
                                        ) : (
                                            <div
                                                className="rounded-circle d-flex align-items-center justify-content-center"
                                                style={{ width: "30px", height: "30px", border: "1px solid #ccc", fontSize: "0.9rem" }}
                                            >
                                                {invite.username?.charAt(0).toUpperCase()}
                                            </div>
                                        )}
                                        </Col>

                                        {/* Name & username */}
                                        <Col>
                                        <strong>
                                            {invite.first_name} {invite.last_name}
                                        </strong>
                                        <br />
                                        <small className="text-muted">@{invite.username}</small>
                                        </Col>
                                        {/* Delete Icon */}
                                        <Col xs="auto" >
                                            <Button
                                                variant="danger"
                                                size="sm"
                                                onClick={() => {
                                                    setSelectedInviteId(invite.id);
                                                    setShowInviteDeleteModal(true);
                                                }}
                                                >
                                                <FaTrash />
                                            </Button>
                                        </Col>
                                    </Row>
                                    ))}
                                </div>
                            </div>
                            </Col>
                        </Row>
                        )}

                        {userId === captainid && (
                        <Row className="justify-content-center">
                            <Col xs={10} md={6}>
                                <Button variant="danger" className="w-100" onClick={() => {setShowDeleteConfirm(true);}} disabled={loading}>
                                    {deleteloading? (
                                        <>
                                        <Spinner
                                            as="span"
                                            animation="border"
                                            size="sm"
                                            role="status"
                                            aria-hidden="true"
                                        />{' '}
                                        Deleting...
                                        </>
                                    ) : (
                                        'Delete Group'
                                    )}
                                </Button>
                            </Col>
                        </Row>
                        )}

                    </div>
                </Col>
            </Row>
            <MemberProfile
            show={showProfile}
            onHide={() => setShowProfile(false)}
            selectedMember={selectedMember}
            baseURL= {baseURL}
            />

            {/* Group Exit Modal */}            
            <GroupExitConfirmModal
            show={showExitConfirm}
            onHide={() => setShowExitConfirm(false)}
            onConfirm={() => {
                handleExitGroup();
                setShowExitConfirm(false);
            }}
            />        
            {/* Group Delete Modal */}
            <GroupDeleteConfirmModal
                show={showDeleteConfirm}
                onHide={() => setShowDeleteConfirm(false)}
                onConfirm={() => {
                    confirmDeleteGroup();
                    setShowDeleteConfirm(false);
                }}
            /> 
            
            <RemoveMemberConfirmModal
                show={showRemoveConfirm}
                onHide={() => setShowRemoveConfirm(false)}
                onConfirm={() => {
                    handleRemoveMember(selectedMemberId);
                    setShowRemoveConfirm(false);
                }}
            />
            <GroupDeletePreference
                show={showInviteDeleteModal}
                onHide={() => setShowInviteDeleteModal(false)}
                onConfirm={() => {
                    handleDeleteInvite(selectedInviteId);
                    setShowInviteDeleteModal(false);
                }}
            />  
            {/* Group Edit Modal */}
            <GroupModal 
                showForm={showModal} 
                handleFormClose={handleCloseModal} 
                groupname={groupname}  // Ensure this is a state variable
                setGroupname={setGroupname} // Pass setter function
                group={group} 
                editMode={true} 
                onSubmit={handleUpdateGroup} 
                loading={loading}
            />

            <AddMembers
                showForm={showMemberForm}
                handleFormClose={() => setShowMemberForm(false)}
                groupName={group.name}
                groupId={group.id}
                allowNewGamlerInvite
            />

            <Modal
                show={showChangePreferences}
                onHide={() => { setShowChangePreferences(false); fetchGroupInfo(); }}
            >
                <Modal.Header closeButton>
                    <Modal.Title>Change Preferences</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <MemberGameSelections leaderboardText={leaderboardText} bare />
                </Modal.Body>
            </Modal>
        </Container>
    );
}

export default GroupInfo;
