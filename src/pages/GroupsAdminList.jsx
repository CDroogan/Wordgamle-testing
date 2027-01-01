import React, { useEffect, useState } from 'react';
import Axios from 'axios';
import { Button, ButtonGroup } from 'react-bootstrap';
import { toast } from 'react-toastify';

function GroupsAdminList() {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const userId = JSON.parse(localStorage.getItem('auth'))?.id;
  const [groups, setGroups] = useState([]);
  const [sortMode, setSortMode] = useState('alphabetical'); // 'alphabetical' | 'chronological'

  useEffect(() => {
    Axios.get(`${baseURL}/groups/get-all-groups-with-members.php`, { params: { user_id: userId } })
      .then((response) => {
        setGroups(response.data.groups || []);
      })
      .catch((error) => {
        console.error('Error fetching groups:', error);
      });
  }, [baseURL, userId]);

  const handleDeleteGroup = async (group) => {
    if (!window.confirm(`Delete "${group.name}"? This cannot be undone.`)) return;
    try {
      const res = await Axios.post(`${baseURL}/groups/delete-group.php`, { group_id: group.id, user_id: userId, frontendBaseUrl: window.location.origin });
      if (res.data.status === 'success') {
        setGroups((prev) => prev.filter((g) => g.id !== group.id));
      } else {
        toast.error(res.data.message || 'Could not delete that group.');
      }
    } catch (err) {
      toast.error('Failed to delete that group - please try again.');
    }
  };

  // created_at is the creating Gamler's own local wall-clock time (not
  // UTC, see the same note below) - swapping the space for 'T' is just
  // to get a reliably-parsed Date out of it for sorting, same idea as
  // the display line's own date-only parse.
  const sortedGroups = [...groups].sort((a, b) => {
    if (sortMode === 'alphabetical') {
      return a.name.localeCompare(b.name);
    }
    return new Date(b.created_at?.replace(' ', 'T')) - new Date(a.created_at?.replace(' ', 'T'));
  });

  return (
    <div className="container mt-5">
      <h3 className="mb-4">Groups List</h3>
      <div className="mb-3 d-flex align-items-center gap-3">
        <span className="badge bg-primary">Groups: {groups.length}</span>
        <ButtonGroup size="sm">
          <Button
            variant={sortMode === 'alphabetical' ? 'primary' : 'outline-primary'}
            onClick={() => setSortMode('alphabetical')}
          >
            Alphabetical
          </Button>
          <Button
            variant={sortMode === 'chronological' ? 'primary' : 'outline-primary'}
            onClick={() => setSortMode('chronological')}
          >
            Chronological (Newest First)
          </Button>
        </ButtonGroup>
      </div>
      {sortedGroups.map((group) => (
        <div key={group.id} className="border rounded p-3 mb-3 bg-white">
          <div className="d-flex justify-content-between align-items-start">
            <h5 className="mb-1">{group.name}</h5>
            <Button size="sm" variant="outline-danger" onClick={() => handleDeleteGroup(group)}>
              Delete Group
            </Button>
          </div>
          <div className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
            Captain: {group.captain_first_name} {group.captain_last_name} ({group.captain_username})
          </div>
          <div className="text-muted mb-2" style={{ fontSize: '0.9rem' }}>
            {/* created_at is stored as the creating Gamler's own local
                wall-clock time (not UTC), so this is parsed and
                formatted with no timezone conversion at all - any
                conversion here would shift the calendar date depending
                on the viewer's own timezone instead of showing the same
                date it was actually created on. */}
            Created: {group.created_at
              ? new Date(group.created_at.split(' ')[0] + 'T00:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
              : 'Unknown'}
          </div>
          <div className="fw-bold mb-1" style={{ fontSize: '0.85rem' }}>
            Members ({group.members.length}):
          </div>
          <ul className="mb-0">
            {group.members.map((member) => (
              <li key={member.user_id}>
                {member.first_name} {member.last_name} ({member.username})
                {member.is_paused && <span className="badge bg-danger ms-2">Inactive</span>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default GroupsAdminList;
