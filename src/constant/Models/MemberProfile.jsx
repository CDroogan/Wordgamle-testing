import React, { useEffect, useState } from 'react';
import { Modal, Button, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import Axios from 'axios';
import { toast } from 'react-toastify';
import { FaUpload } from 'react-icons/fa';

// GamleFriends-related props (viewerId, friendshipEnabled) are all
// optional and default to off, so every existing caller (GameFeed,
// Group Chat, Group Stats, Group Info) keeps behaving exactly as before.
// Pass friendshipEnabled + viewerId to also show the Add Friend / Pending
// / Friend+Manage controls - currently only done from the GamleFriends
// page itself.
function MemberProfile({ show, onHide, selectedMember, baseURL, viewerId, friendshipEnabled = false, onRelationshipChange }) {
  const navigate = useNavigate();
  // Not every caller's selectedMember uses the same id field - GroupInfo's
  // member list, for one, calls it member_id rather than id.
  const memberId = selectedMember?.id ?? selectedMember?.member_id;
  // Not every caller passes viewerId (only GamleFriends does, for the
  // friend controls below) - reading the logged-in account directly
  // means this works regardless of which page opened the modal.
  const loggedInUserId = JSON.parse(localStorage.getItem('auth') || 'null')?.id;
  const isOwnProfile = memberId && String(loggedInUserId) === String(memberId);

  const handleUploadClick = () => {
    onHide();
    navigate('/edit-profile', { state: { autoTriggerUpload: true } });
  };

  const [relationship, setRelationship] = useState(null);
  const [requestId, setRequestId] = useState(null);
  const [mutualCount, setMutualCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [confirmingUnfriend, setConfirmingUnfriend] = useState(false);
  const [finalConfirmingUnfriend, setFinalConfirmingUnfriend] = useState(false);
  // Each of this modal's several callers (GameFeed, Group Chat, Group
  // Stats, Group Info, GamleFriends...) builds selectedMember from its
  // own, separate query - rather than teaching all of them about the
  // Privacy Please preference, this fetches the authoritative profile
  // fresh from the one place that already serves exactly these public
  // fields. Starts from selectedMember so the modal isn't empty while
  // this loads - hide_full_name defaults to true (hidden) rather than
  // inheriting selectedMember's usual undefined, since no caller ever
  // actually carries that field - showing the real name by default for
  // the brief moment before the fetch below resolves, then retracting
  // it, would still count as the name being shown.
  const [profile, setProfile] = useState({ ...selectedMember, hide_full_name: true });
  // Some members' avatar files are missing/broken on disk even though a
  // filename is on record (not just "no avatar set" at all) - caught via
  // the <img>'s own onError below, same fallback either way.
  const [avatarBroken, setAvatarBroken] = useState(false);

  const canShowFriendControls = friendshipEnabled && viewerId && memberId && String(viewerId) !== String(memberId);

  useEffect(() => {
    setProfile({ ...selectedMember, hide_full_name: true });
    setAvatarBroken(false);
    if (!show || !memberId) return;
    Axios.get(`${baseURL}/user/get-user-by-id.php`, { params: { user_id: memberId } })
      .then((res) => {
        if (res.data.success) {
          setProfile((prev) => ({ ...prev, ...res.data.user }));
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [show, memberId, baseURL]);

  useEffect(() => {
    setConfirmingUnfriend(false);
    setFinalConfirmingUnfriend(false);
    if (!show || !canShowFriendControls) {
      setRelationship(null);
      return;
    }

    const fetchRelationship = async () => {
      try {
        const res = await Axios.get(`${baseURL}/friends/get-relationship.php`, {
          params: { user_id: viewerId, other_id: memberId },
        });
        if (res.data.status === 'success') {
          setRelationship(res.data.relationship);
          setRequestId(res.data.request_id);
          setMutualCount(res.data.mutual_count || 0);
        }
      } catch (err) {
        console.error('Error fetching friend relationship:', err);
      }
    };
    fetchRelationship();
  }, [show, memberId, viewerId, friendshipEnabled]);

  const notifyChange = () => {
    if (onRelationshipChange) onRelationshipChange();
  };

  const handleAddFriend = async () => {
    setLoading(true);
    try {
      const res = await Axios.post(`${baseURL}/friends/send-request.php`, {
        sender_id: viewerId,
        receiver_id: memberId,
        frontendBaseUrl: window.location.origin,
      });
      if (res.data.status === 'success') {
        setRelationship('pending_sent');
        notifyChange();
      } else {
        toast.error(res.data.message || 'Could not send friend request.');
      }
    } catch (err) {
      toast.error('Failed to send friend request - please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelRequest = async () => {
    setLoading(true);
    try {
      const res = await Axios.post(`${baseURL}/friends/cancel-request.php`, {
        user_id: viewerId,
        request_id: requestId,
      });
      if (res.data.status === 'success') {
        setRelationship('none');
        setRequestId(null);
        notifyChange();
      } else {
        toast.error(res.data.message || 'Could not cancel that request.');
      }
    } catch (err) {
      toast.error('Failed to cancel request - please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAcceptRequest = async () => {
    setLoading(true);
    try {
      const res = await Axios.post(`${baseURL}/friends/accept-request.php`, {
        user_id: viewerId,
        request_id: requestId,
      });
      if (res.data.status === 'success') {
        setRelationship('friends');
        notifyChange();
      } else {
        toast.error(res.data.message || 'Could not accept that request.');
      }
    } catch (err) {
      toast.error('Failed to accept request - please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeclineRequest = async () => {
    setLoading(true);
    try {
      const res = await Axios.post(`${baseURL}/friends/decline-request.php`, {
        user_id: viewerId,
        request_id: requestId,
      });
      if (res.data.status === 'success') {
        setRelationship('none');
        setRequestId(null);
        notifyChange();
      } else {
        toast.error(res.data.message || 'Could not decline that request.');
      }
    } catch (err) {
      toast.error('Failed to decline request - please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUnfriend = async () => {
    setLoading(true);
    try {
      const res = await Axios.post(`${baseURL}/friends/unfriend.php`, {
        user_id: viewerId,
        friend_id: memberId,
      });
      if (res.data.status === 'success') {
        setRelationship('none');
        setConfirmingUnfriend(false);
        setFinalConfirmingUnfriend(false);
        notifyChange();
      } else {
        toast.error(res.data.message || 'Could not unfriend that Gamler.');
      }
    } catch (err) {
      toast.error('Failed to unfriend - please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal show={show} onHide={onHide} centered>
      <Modal.Header closeButton>
        <Modal.Title>Member Profile</Modal.Title>
      </Modal.Header>
      <Modal.Body className="text-center">
        {profile ? (
          <>
            <div style={{ position: 'relative', display: 'inline-block' }} className="mb-3">
              {profile.avatar && !avatarBroken ? (
                <img
                  src={`${baseURL}/user/uploads/${profile.avatar}`}
                  alt="Avatar"
                  className="rounded-circle"
                  style={{ width: '100px', height: '100px', objectFit: 'cover' }}
                  onError={() => setAvatarBroken(true)}
                />
              ) : (
                <div
                  className="rounded-circle mx-auto d-flex align-items-center justify-content-center"
                  style={{
                    width: '100px',
                    height: '100px',
                    fontSize: '2.5rem',
                    border: '2px solid #330072',
                    color: '#330072',
                    fontFamily: "'Playfair Display', serif",
                  }}
                >
                  {profile.username?.charAt(0).toUpperCase()}
                </div>
              )}
              {/* Only when it's your own profile and there's no photo yet
                  (a letter avatar is showing) - lands on Edit Profile with
                  the file picker already open, same as clicking the
                  upload icon there by hand. */}
              {isOwnProfile && (!profile.avatar || avatarBroken) && (
                <Button
                  variant="primary"
                  className="rounded-circle d-flex align-items-center justify-content-center p-0"
                  style={{ position: 'absolute', bottom: '0', right: '0', width: '32px', height: '32px' }}
                  onClick={handleUploadClick}
                  title="Upload a profile picture"
                >
                  <FaUpload size={14} color="#ffffff" />
                </Button>
              )}
            </div>

            <p className="text-muted">@{profile.username}</p>
            {!profile.hide_full_name && <h5>{profile.first_name} {profile.last_name}</h5>}

            {canShowFriendControls && relationship && (
              <div className="mt-3">
                {relationship === 'friends' && !confirmingUnfriend && (
                  <>
                    <p className="text-muted mb-2">Friend - {mutualCount} mutual friend{mutualCount === 1 ? '' : 's'}</p>
                    <Button variant="outline-secondary" size="sm" disabled={loading} onClick={() => setConfirmingUnfriend(true)}>
                      Manage
                    </Button>
                  </>
                )}

                {relationship === 'friends' && confirmingUnfriend && !finalConfirmingUnfriend && (
                  <>
                    <p className="mb-2">Would you like to unfriend {profile.username}?</p>
                    <Button variant="secondary" size="sm" className="me-2" onClick={() => setConfirmingUnfriend(false)}>
                      Cancel
                    </Button>
                    <Button variant="danger" size="sm" onClick={() => setFinalConfirmingUnfriend(true)}>
                      Unfriend
                    </Button>
                  </>
                )}

                {relationship === 'friends' && finalConfirmingUnfriend && (
                  <>
                    <p className="mb-2">Are you sure you want to unfriend {profile.username}?</p>
                    <Button variant="secondary" size="sm" className="me-2" disabled={loading} onClick={() => setFinalConfirmingUnfriend(false)}>
                      Cancel
                    </Button>
                    <Button variant="danger" size="sm" disabled={loading} onClick={handleUnfriend}>
                      {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Yes, Unfriend'}
                    </Button>
                  </>
                )}

                {relationship === 'none' && (
                  <Button variant="primary" size="sm" disabled={loading} onClick={handleAddFriend}>
                    {loading ? <Spinner as="span" animation="border" size="sm" /> : 'Add Friend'}
                  </Button>
                )}

                {relationship === 'pending_sent' && (
                  <>
                    <p className="text-muted mb-2">Friend request sent</p>
                    <Button variant="outline-secondary" size="sm" disabled={loading} onClick={handleCancelRequest}>
                      Cancel Request
                    </Button>
                  </>
                )}

                {relationship === 'pending_received' && (
                  <>
                    <p className="text-muted mb-2">Wants to be your GamleFriend</p>
                    <Button variant="success" size="sm" className="me-2" disabled={loading} onClick={handleAcceptRequest}>
                      Accept
                    </Button>
                    <Button variant="danger" size="sm" disabled={loading} onClick={handleDeclineRequest}>
                      Decline
                    </Button>
                  </>
                )}
              </div>
            )}
          </>
        ) : (
          <p>No member selected</p>
        )}
      </Modal.Body>
    </Modal>
  );
}

export default MemberProfile;
