import React, { useEffect, useState } from 'react';
import Axios from 'axios';
import DataTable from 'react-data-table-component';
import moment from 'moment-timezone';

function UsersList() {
  const baseURL = import.meta.env.VITE_BASE_URL;
  const USER_AUTH_DATA = JSON.parse(localStorage.getItem('auth')) || {};
  const userId = USER_AUTH_DATA?.id;
  const [users, setUsers] = useState([]);

  useEffect(() => {
    Axios.get(`${baseURL}/user/get-users-list.php`, { params: { user_id: userId } })
      .then(response => {
        setUsers(response.data.users || []);
      })
      .catch(error => {
        console.error('Error fetching users:', error);
      });
  }, []);

   const columns = [
    {
      name: 'Avatar',
      cell: row => (
        <img
          src={
            row.avatar
              ? `${baseURL}/user/uploads/${row.avatar}`
              : `${baseURL}/user/uploads/default_avatar.png`
          }
          alt="avatar"
          width="40"
          height="40"
          style={{ borderRadius: '50%', objectFit: 'cover' }}
        />
      ),
    },
    {
      name: 'Name',
      selector: row => `${row.first_name} ${row.last_name} (${row.username})`,
      sortable: true,
      wrap: true,
    },
    {
      name: 'Email',
      selector: row => row.email,
      sortable: true,
      wrap: true,
    },
    
    {
      name: 'Status',
      cell: row => (
        <span className={`badge ${row.is_paused === '1' ? 'bg-danger' : 'bg-success'}`}>
          {row.is_paused === '1' ? 'Inactive' : 'Active'}
        </span>
      ),
      sortable: true,
    },
    {
      name: 'Push Notifications',
      cell: row => (
        <span className={`badge ${row.push_enabled ? 'bg-success' : 'bg-light text-dark border'}`}>
          {row.push_enabled ? 'Enabled' : 'Not Enabled'}
        </span>
      ),
      sortable: true,
      selector: row => (row.push_enabled ? 1 : 0),
    },
    {
      name: 'Registered',
      selector: row => row.createdAt,
      // createdAt is stored as a true UTC instant (signup sends
      // new Date().toISOString()) but with no 'Z'/offset in the string
      // MySQL hands back - moment(), with no .utc(), would otherwise
      // read those digits as the ADMIN's OWN browser timezone instead of
      // UTC, silently showing the wrong time for anyone not in UTC
      // themselves. .utc(...) parses it correctly as UTC first, then
      // .tz('America/New_York') converts to Eastern, automatically
      // accounting for the EST/EDT switch on any given date - never a
      // fixed offset.
      cell: row => row.createdAt && row.createdAt !== '0000-00-00 00:00:00'
        ? moment.utc(row.createdAt).tz('America/New_York').format('MMM D, YYYY h:mm A z')
        : '-',
      sortable: true,
    },
  ];

  const activeCount = users.filter(user => user.is_paused !== '1').length;
  const inactiveCount = users.filter(user => user.is_paused === '1').length;

  return (
    <div className="container mt-5">
      <h3 className="mb-4">Users List</h3>
      <div className="mb-3">
        <span className="badge bg-success me-2">Active: {activeCount}</span>
        <span className="badge bg-danger">Inactive: {inactiveCount}</span>
      </div>
      <DataTable
        columns={columns}
        data={users}
        pagination
        highlightOnHover
        responsive
        defaultSortField="username"
      />
    </div>
  );
}
export default UsersList;
