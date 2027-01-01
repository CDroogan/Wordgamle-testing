import React from 'react'
import { Button } from 'react-bootstrap';
import Axios from 'axios';

function InviteGroupAndSite({ groupId }) {
    const userAuthData = JSON.parse(localStorage.getItem('auth')) || {};
    const baseURL = import.meta.env.VITE_BASE_URL;

    const inviteFriends = async () => {
        const encryptedGroupId = btoa(groupId);
        const frontendURL = `${window.location.origin}?group_id=${encryptedGroupId}`;
        // Looked up fresh rather than trusted from localStorage, same
        // reasoning as shareInviteFriends in utils/inviteFriends.js - a
        // Gamler with Privacy Please on should never have their full
        // name embedded in a message they send out, even their own.
        let fullName = 'A friend';
        if (userAuthData.id) {
            try {
                const res = await Axios.get(`${baseURL}/user/get-user-by-id.php`, { params: { user_id: userAuthData.id } });
                if (res.data.success) {
                    const { username, first_name, last_name, hide_full_name } = res.data.user;
                    if (hide_full_name) {
                        fullName = username || 'A friend';
                    } else if (first_name && last_name) {
                        fullName = `${first_name} ${last_name}`;
                    }
                }
            } catch (e) {
                // Falls back to "A friend" - never worth blocking the invite over.
            }
        }
        const groupText = encryptedGroupId ? ` and join a Group` : '';
        const message = `${fullName} has invited you to create an account on WordGAMLE.com*${groupText}.\n\n👉 *enter ‘Casa’ (case sensitive) to get into the site!`;

        const shareData = {
            title: 'Join WordGAMLE!',
            text: message,
            url: frontendURL,
        };

        if (navigator.share) {
            
            try {
            await navigator.share(shareData);
            
            } catch (err) {
            console.error('Share failed:', err);
            }
        } else {
            try {
            await navigator.clipboard.writeText(`${message}\n${shareData.url}`);
            alert('Invite message copied to clipboard!');
            } catch (err) {
            alert('Could not copy. Please share manually.');
            }
        }
    };
    return (
        <Button className=" mb-2 w-100" onClick={inviteFriends}>
            Invite Friends to Site & Group
        </Button>
    )
    }

export default InviteGroupAndSite