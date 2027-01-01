import React, { useState } from 'react';

// The one shared "avatar that links to a Member Profile" look, used
// everywhere a Gamler's photo/initial shows up next to their name
// site-wide (GameFeed, group chat, leaderboards, GamleFriends, Group
// Info, etc.) - previously each of those ~20 call sites had its own
// copy, and all but three of them just fell back to a generic
// silhouette image (default_avatar.png) with no letter at all when a
// Gamler had no photo. Centralizing this one component is what makes
// "the same Letter display everywhere" actually mean the same thing
// everywhere, instead of slowly drifting apart call site by call site.
function MemberAvatar({ avatar, username, baseURL, size = 40, color = '#0d6efd', style = {}, className = '', onClick }) {
  const [broken, setBroken] = useState(false);

  if (avatar && !broken) {
    return (
      <img
        src={`${baseURL}/user/uploads/${avatar}`}
        alt=""
        className={`rounded-circle ${className}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          objectFit: 'cover',
          border: `2px solid ${color}`,
          cursor: onClick ? 'pointer' : undefined,
          ...style,
        }}
        onError={() => setBroken(true)}
        onClick={onClick}
      />
    );
  }

  return (
    <div
      className={`rounded-circle d-inline-flex align-items-center justify-content-center ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        border: `2px solid ${color}`,
        color,
        fontFamily: "'Playfair Display', serif",
        fontWeight: 900,
        fontSize: `${size * 0.45}px`,
        flexShrink: 0,
        cursor: onClick ? 'pointer' : undefined,
        ...style,
      }}
      onClick={onClick}
    >
      {username?.charAt(0).toUpperCase()}
    </div>
  );
}

export default MemberAvatar;
