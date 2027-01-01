import React, { useState, useEffect } from "react";
import { Modal, Button, Form } from "react-bootstrap";
import Axios from "axios";
import { toast } from 'react-toastify';
import Select from "react-select";
import { shareText } from '../../utils/inviteFriends';

const AddMembers = ({ showForm, handleFormClose, groupName, groupId, existingMembers = [], onBack, allowNewGamlerInvite = false }) => {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const [groups, setGroups] = useState([]);
  const [users, setUsers] = useState([]);
  const [selectedGroup, setSelectedGroup] = useState("");
  const [selectedCaptain, setSelectedCaptain] = useState("");
  const [selectedMembers, setSelectedMembers] = useState([]);
  const [searchInput, setSearchInput] = useState("");
  const [newGamlerName, setNewGamlerName] = useState("");
  const [hasSentOnce, setHasSentOnce] = useState(false);
  const [loadingExisting, setLoadingExisting] = useState(false);
  const [loadingNewGamler, setLoadingNewGamler] = useState(false);
  const userAuthData = JSON.parse(localStorage.getItem('auth')) || {};
  const loggedInUserId = String(userAuthData.id || "");
  const loggedInUsername = userAuthData.username || "";
  // Looked up fresh rather than trusted from localStorage, same
  // reasoning as shareInviteFriends in utils/inviteFriends.js - a
  // Gamler with Privacy Please on should never have their full name
  // embedded in a message they send out, even their own.
  const [inviterFullName, setInviterFullName] = useState(loggedInUsername || 'A friend');
  useEffect(() => {
    if (!loggedInUserId) return;
    Axios.get(`${baseURL}/user/get-user-by-id.php`, { params: { user_id: loggedInUserId } })
      .then((res) => {
        if (res.data.success) {
          const { username, first_name, last_name, hide_full_name } = res.data.user;
          if (hide_full_name) {
            setInviterFullName(username || 'A friend');
          } else if (first_name && last_name) {
            setInviterFullName(`${first_name} ${last_name}`);
          }
        }
      })
      .catch(() => {});
  }, [loggedInUserId, baseURL]);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await Axios.get(`${baseURL}/groups/get-groups.php`);
        setGroups(res.data.groups || []);
      } catch (err) {
        console.error("Failed to fetch groups");
      }
    };

    const fetchUsers = async () => {
      try {
        const res = await Axios.get(`${baseURL}/groups/get-user.php`);
        setUsers(res.data.users || []);
      } catch (err) {
        console.error("Failed to fetch users");
      }
    };

    fetchGroups();
    fetchUsers();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const selectedGroupName = groups.find(group => String(group.id) === String(selectedGroup))?.name || "Unknown Group";
    const groupData = {
      group_id: selectedGroup,
      group_name: selectedGroupName,
      captain_id: selectedCaptain,
      members: selectedMembers.map(member => member.value),
    };

    try {
      const res = await Axios.post(`${baseURL}/groups/add-group-members.php`, groupData);
      if (res.data.status === "success") {
        toast.success(res.data.message);
        handleFormClose();
        setSelectedGroup('');
        setSelectedCaptain('');
        setSelectedMembers([]);
      } else {
        toast.error(res.data.message);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'An unexpected error occurred.');
    }
  };

  // Shown both in the open dropdown list and in the chip for an already-
  // selected Gamler (react-select calls this for both, distinguished by
  // context) - smaller in a chip since several can sit side by side.
  const formatOptionLabel = ({ label, avatar }, { context }) => (
    <div className="d-flex align-items-center gap-2">
      <img
        src={avatar ? `${baseURL}/user/uploads/${avatar}` : `${baseURL}/user/uploads/default_avatar.png`}
        alt=""
        style={{
          width: context === 'menu' ? '28px' : '20px',
          height: context === 'menu' ? '28px' : '20px',
          borderRadius: '50%',
          objectFit: 'cover',
          flexShrink: 0,
        }}
      />
      <span>{label}</span>
    </div>
  );

  const frontendBaseUrl = window.location.origin;

  // Split into two independent actions (each works on its own regardless
  // of what's filled in the other section) - these used to be one combined
  // handler fired by a single button, which meant selecting existing
  // Gamlers AND leaving a stray Name typed in would silently send both at
  // once from a single click.
  const afterSendSuccess = () => {
    if (allowNewGamlerInvite) {
      setHasSentOnce(true);
    } else {
      handleFormClose();
    }
  };

  const handleSendExistingMembersInvites = async () => {
    if (selectedMembers.length === 0) {
      toast.error("Please select at least one existing Gamler.");
      return;
    }

    setLoadingExisting(true);
    try {
      const invitations = selectedMembers.map(member => ({
        group_id: groupId,
        group_name: groupName,
        invited_user_id: member.value,
        invited_user_name: member.label,
        frontendBaseUrl
      }));

      await Promise.all(invitations.map(invite =>
        Axios.post(`${baseURL}/groups/send-invite.php`, invite)
      ));

      toast.success("Invitations sent successfully!");
      setSelectedMembers([]);
      afterSendSuccess();
    } catch (error) {
      toast.error("Failed to send invitations.");
    } finally {
      setLoadingExisting(false);
    }
  };

  const handleSendNewGamlerInvite = async () => {
    const trimmedNewGamlerName = newGamlerName.trim();
    if (trimmedNewGamlerName === '') {
      toast.error("Please enter a name to invite someone new.");
      return;
    }

    setLoadingNewGamler(true);
    try {
      const res = await Axios.post(`${baseURL}/groups/create-site-invite.php`, {
        group_id: groupId,
        invited_by_user_id: loggedInUserId,
        invited_name: trimmedNewGamlerName,
      });

      if (res.data.status === 'success') {
        // Greet by first word only ("Jay Droogan" -> "Jay") - a full
        // name in a greeting reads like a form letter.
        const firstWord = trimmedNewGamlerName.split(' ')[0];
        const inviteUrl = `${frontendBaseUrl}/register?invite_token=${res.data.token}`;
        // This link already bypasses the site's Casa password gate (see
        // Layout.jsx's always-unlocked routes), so the note below is
        // purely informational - for if this message gets forwarded on
        // its own, without the link.
        const message = `Hi ${firstWord}!\n${inviterFullName} has invited you to create a WordGAMLE account and join the group "${groupName}"!\n${inviteUrl}\n\n👉 Note that WordGAMLE is password protected: Casa\n\nAnyone who logs on without an Invitation from an existing Gamler will need to enter ‘Casa’ (case sensitive) to access WordGAMLE.`;
        await shareText(message);
        toast.success("Invitation sent successfully!");
        setNewGamlerName('');
        afterSendSuccess();
      } else {
        toast.error(res.data.message || "Failed to create invite link.");
      }
    } catch (error) {
      toast.error("Failed to send invitation.");
    } finally {
      setLoadingNewGamler(false);
    }
  };

  const filteredUsers = users.filter(user =>
    // !user.is_paused &&
    String(user.id) !== String(selectedCaptain) &&
    String(user.id) !== String(loggedInUserId) &&
    !existingMembers.includes(String(user.id))
  );
  return (
  <>
    <Modal show={showForm} onHide={handleFormClose}>
      <Modal.Header closeButton>
        <Modal.Title>Add Group Members</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <Form onSubmit={handleSubmit}>
          <Form.Group className="mb-3">
            <Form.Label>Group</Form.Label>
            <Form.Control type="text" readOnly value={groupName} />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label>Captain</Form.Label>
            <Form.Control type="text" readOnly value={loggedInUsername} />
          </Form.Group>

          {allowNewGamlerInvite && hasSentOnce && (
            <Form.Group className="mb-3">
              <p className="fw-bold mb-2">Do you want to add any additional Group Members?</p>
              <Button variant="primary" onClick={handleFormClose}>
                No, I'm Done Adding Members
              </Button>
            </Form.Group>
          )}

          <Form.Group className="mb-3">
            <Form.Label className="fw-bold" style={{ fontSize: '1.1rem' }}>Invite Group Members{allowNewGamlerInvite ? ' - Existing Gamlers' : ''}</Form.Label>
            <Select
              isMulti
              options={filteredUsers
                .filter(user => {
                  const input = searchInput.toLowerCase();
                  return (
                    searchInput.length >= 3 &&
                    (
                      user.first_name?.toLowerCase().includes(input) ||
                      user.last_name?.toLowerCase().includes(input) ||
                      user.username?.toLowerCase().includes(input)
                    )
                  );
                })
                .map(user => ({
                  value: user.id,
                  label: user.hide_full_name
                    ? user.username
                    : `${user.first_name} ${user.last_name} (${user.username})`,
                  avatar: user.avatar,
                }))}
              value={selectedMembers}
              onChange={setSelectedMembers}
              onInputChange={(input) => setSearchInput(input)}
              placeholder="Type at least 3 characters to search..."
              noOptionsMessage={() =>
                searchInput.length < 3 ? "Type at least 3 letters..." : "No users found"
              }
              formatOptionLabel={formatOptionLabel}
            />
            <div className="alert alert-warning py-2 px-3 mb-2" style={{ fontSize: '0.85rem', marginBottom: '5px' }}>
              * Only active users are shown. Paused users are not available for selection.
            </div>
          </Form.Group>

          <Button type="button" variant="primary" className="mb-3" onClick={handleSendExistingMembersInvites} disabled={loadingExisting}>
            {loadingExisting ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                Sending...
              </>
            ) : (
              "Send Invitation(s)"
            )}
          </Button>

          {allowNewGamlerInvite && (
            <Form.Group className="mb-3">
              <Form.Label className="fw-bold" style={{ fontSize: '1.1rem' }}>Invite Someone to Join WordGAMLE and this Group</Form.Label>
              <div className="text-muted mb-2" style={{ fontSize: '0.85rem' }}>
                These invitations will need to be sent one at a time.
              </div>
              <Form.Label className="mb-1">Name:</Form.Label>
              <Form.Control
                type="text"
                value={newGamlerName}
                onChange={(e) => setNewGamlerName(e.target.value)}
                placeholder="Enter their name"
              />
              <div className="text-muted mt-1" style={{ fontSize: '0.8rem' }}>
                Your friend will be able to change this at sign-up.
              </div>
            </Form.Group>
          )}

          {allowNewGamlerInvite && (
            <Button type="button" variant="primary" onClick={handleSendNewGamlerInvite} disabled={loadingNewGamler}>
              {loadingNewGamler ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                  Sending...
                </>
              ) : (
                "Send Invitation"
              )}
            </Button>
          )}

        </Form>
      </Modal.Body>
      <Modal.Footer>
        {onBack && (
          <Button variant="outline-secondary" onClick={onBack}>
            Back
          </Button>
        )}
        <Button variant="secondary" onClick={handleFormClose}>
          Close
        </Button>
      </Modal.Footer>
    </Modal>
   
  </>
);

};

export default AddMembers;
