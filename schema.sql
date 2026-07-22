CREATE TABLE IF NOT EXISTS sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    admin_token TEXT NOT NULL,
    chit_amount INTEGER NOT NULL,
    current_amount INTEGER NOT NULL DEFAULT 0,
    current_bidder_id INTEGER,
    current_bidder_name TEXT,
    status_message TEXT NOT NULL DEFAULT 'Waiting to start',
    status_expires_at TEXT,
    started INTEGER NOT NULL DEFAULT 0,
    started_at TEXT,
    locked INTEGER NOT NULL DEFAULT 0,
    winner_participant_id INTEGER,
    winner_name TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS participants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(session_id, phone),
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bids (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id INTEGER NOT NULL,
    participant_id INTEGER NOT NULL,
    bidder_name TEXT NOT NULL,
    amount_delta INTEGER NOT NULL,
    amount_after INTEGER NOT NULL,
    client_nonce TEXT NOT NULL,
    version_after INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(participant_id, client_nonce),
    FOREIGN KEY(session_id) REFERENCES sessions(id) ON DELETE CASCADE,
    FOREIGN KEY(participant_id) REFERENCES participants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_participants_session ON participants(session_id);
CREATE INDEX IF NOT EXISTS idx_bids_session_created ON bids(session_id, created_at DESC);
