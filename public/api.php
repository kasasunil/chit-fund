<?php
declare(strict_types=1);

header('Content-Type: application/json');
header('Cache-Control: no-store');

function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }

    $data = json_decode($raw, true);
    if (!is_array($data)) {
        respond(['ok' => false, 'error' => 'Invalid request body.'], 400);
    }

    return $data;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dataDir = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'data';
    if (!is_dir($dataDir)) {
        mkdir($dataDir, 0775, true);
    }

    $pdo = new PDO('sqlite:' . $dataDir . DIRECTORY_SEPARATOR . 'chitfund.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA foreign_keys = ON');
    $pdo->exec('PRAGMA busy_timeout = 3000');
    $pdo->exec('PRAGMA journal_mode = WAL');
    $schema = file_get_contents(dirname(__DIR__) . DIRECTORY_SEPARATOR . 'schema.sql');
    if ($schema === false) {
        respond(['ok' => false, 'error' => 'Database schema is missing.'], 500);
    }
    $pdo->exec($schema);
    ensure_columns($pdo);

    return $pdo;
}

function ensure_columns(PDO $pdo): void
{
    $columns = $pdo->query('PRAGMA table_info(sessions)')->fetchAll();
    $existing = array_flip(array_column($columns, 'name'));
    $required = [
        'status_expires_at' => 'ALTER TABLE sessions ADD COLUMN status_expires_at TEXT',
        'started' => 'ALTER TABLE sessions ADD COLUMN started INTEGER NOT NULL DEFAULT 0',
        'started_at' => 'ALTER TABLE sessions ADD COLUMN started_at TEXT',
    ];

    foreach ($required as $column => $sql) {
        if (!isset($existing[$column])) {
            $pdo->exec($sql);
        }
    }
}

function clean_text(mixed $value, int $maxLength): string
{
    $text = trim((string)$value);
    $text = preg_replace('/\s+/', ' ', $text) ?? '';
    return substr($text, 0, $maxLength);
}

function int_amount(mixed $value, int $min, int $max): int
{
    if (!is_numeric($value)) {
        respond(['ok' => false, 'error' => 'Enter a valid amount.'], 422);
    }

    $amount = (int)$value;
    if ($amount < $min || $amount > $max) {
        respond(['ok' => false, 'error' => "Amount must be between {$min} and {$max}."], 422);
    }

    return $amount;
}

function make_code(PDO $pdo): string
{
    do {
        $code = strtoupper(bin2hex(random_bytes(3)));
        $stmt = $pdo->prepare('SELECT id FROM sessions WHERE code = ?');
        $stmt->execute([$code]);
    } while ($stmt->fetch());

    return $code;
}

function session_by_code(PDO $pdo, string $code): ?array
{
    $stmt = $pdo->prepare('SELECT * FROM sessions WHERE code = ?');
    $stmt->execute([$code]);
    $session = $stmt->fetch();
    return $session ?: null;
}

function public_state(PDO $pdo, array $session, ?string $adminToken = null): array
{
    $participants = $pdo->prepare('SELECT COUNT(*) AS total FROM participants WHERE session_id = ?');
    $participants->execute([$session['id']]);

    $bids = $pdo->prepare(
        'SELECT bidder_name, amount_delta, amount_after, created_at
         FROM bids
         WHERE session_id = ?
         ORDER BY id DESC
         LIMIT 5'
    );
    $bids->execute([$session['id']]);

    $statusMessage = (string)$session['status_message'];
    if (!empty($session['status_expires_at']) && strtotime((string)$session['status_expires_at']) <= time()) {
        if ((bool)$session['locked']) {
            $statusMessage = 'Auction locked';
        } elseif (!(bool)$session['started']) {
            $statusMessage = 'Waiting to start';
        } elseif (!empty($session['current_bidder_name'])) {
            $statusMessage = 'Auction running';
        } else {
            $statusMessage = 'Auction started';
        }
    }

    return [
        'ok' => true,
        'session' => [
            'code' => $session['code'],
            'chitAmount' => (int)$session['chit_amount'],
            'currentAmount' => (int)$session['current_amount'],
            'currentBidderName' => $session['current_bidder_name'],
            'statusMessage' => $statusMessage,
            'started' => (bool)$session['started'],
            'startedAt' => $session['started_at'],
            'locked' => (bool)$session['locked'],
            'winnerName' => $session['winner_name'],
            'version' => (int)$session['version'],
            'participantCount' => (int)$participants->fetch()['total'],
            'isAdmin' => $adminToken !== null && hash_equals($session['admin_token'], $adminToken),
        ],
        'recentBids' => $bids->fetchAll(),
    ];
}

try {
    $pdo = db();
    $action = $_GET['action'] ?? '';

    if ($action === 'create') {
        $data = read_json();
        $chitAmount = int_amount($data['chitAmount'] ?? null, 1000, 100000000);
        $openingAmount = int_amount($data['openingAmount'] ?? 0, 0, $chitAmount);
        $code = make_code($pdo);
        $token = bin2hex(random_bytes(24));

        $stmt = $pdo->prepare(
            'INSERT INTO sessions (code, admin_token, chit_amount, current_amount, status_message)
             VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([$code, $token, $chitAmount, $openingAmount, 'Waiting to start']);

        $session = session_by_code($pdo, $code);
        $base = strtok($_SERVER['HTTP_REFERER'] ?? '', '?');
        if (!$base) {
            $scheme = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https' : 'http';
            $host = $_SERVER['HTTP_HOST'] ?? '127.0.0.1';
            $base = $scheme . '://' . $host . '/';
        }
        respond([
            ...public_state($pdo, $session, $token),
            'adminToken' => $token,
            'shareUrl' => $base . '?session=' . rawurlencode($code),
            'adminUrl' => $base . '?session=' . rawurlencode($code) . '&admin=' . rawurlencode($token),
        ]);
    }

    $code = clean_text($_GET['session'] ?? '', 12);
    if ($code === '') {
        respond(['ok' => false, 'error' => 'Session is required.'], 400);
    }

    $session = session_by_code($pdo, strtoupper($code));
    if (!$session) {
        respond(['ok' => false, 'error' => 'Session not found.'], 404);
    }

    if ($action === 'state') {
        $token = isset($_GET['admin']) ? (string)$_GET['admin'] : null;
        respond(public_state($pdo, $session, $token));
    }

    if ($action === 'join') {
        $data = read_json();
        $name = clean_text($data['name'] ?? '', 50);
        $phone = preg_replace('/\D+/', '', (string)($data['phone'] ?? '')) ?? '';

        if (strlen($name) < 2) {
            respond(['ok' => false, 'error' => 'Enter your name.'], 422);
        }
        if (strlen($phone) < 10 || strlen($phone) > 15) {
            respond(['ok' => false, 'error' => 'Enter a valid phone number.'], 422);
        }

        $stmt = $pdo->prepare(
            'INSERT INTO participants (session_id, name, phone)
             VALUES (?, ?, ?)
             ON CONFLICT(session_id, phone) DO UPDATE SET name = excluded.name
             RETURNING id, name, phone'
        );
        $stmt->execute([$session['id'], $name, $phone]);
        $participant = $stmt->fetch();

        respond([
            ...public_state($pdo, $session),
            'participant' => [
                'id' => (int)$participant['id'],
                'name' => $participant['name'],
                'phone' => $participant['phone'],
            ],
        ]);
    }

    if ($action === 'bid') {
        $data = read_json();
        $participantId = (int)($data['participantId'] ?? 0);
        $delta = int_amount($data['amountDelta'] ?? null, 100, 10000000);
        $clientVersion = (int)($data['version'] ?? 0);
        $nonce = clean_text($data['nonce'] ?? '', 80);
        if ($participantId <= 0 || $nonce === '') {
            respond(['ok' => false, 'error' => 'Bidder details are missing.'], 422);
        }

        $pdo->beginTransaction();

        $session = session_by_code($pdo, strtoupper($code));
        $participantStmt = $pdo->prepare('SELECT id, name FROM participants WHERE id = ? AND session_id = ?');
        $participantStmt->execute([$participantId, $session['id']]);
        $participant = $participantStmt->fetch();

        if (!$participant) {
            $pdo->rollBack();
            respond(['ok' => false, 'error' => 'Join the session before bidding.'], 403);
        }

        $existingStmt = $pdo->prepare('SELECT id FROM bids WHERE participant_id = ? AND client_nonce = ?');
        $existingStmt->execute([$participantId, $nonce]);
        if ($existingStmt->fetch()) {
            $pdo->commit();
            respond(public_state($pdo, $session));
        }

        if ((bool)$session['locked']) {
            $pdo->rollBack();
            respond(['ok' => false, 'error' => 'Auction is locked.'], 423);
        }

        if (!(bool)$session['started']) {
            $pdo->rollBack();
            respond(['ok' => false, 'error' => 'Auction has not started yet.'], 423);
        }

        if ((int)$session['version'] !== $clientVersion) {
            $pdo->rollBack();
            respond([
                ...public_state($pdo, $session),
                'error' => 'Someone updated the auction. Please try again.',
            ], 409);
        }

        $newAmount = (int)$session['current_amount'] + $delta;
        $newVersion = (int)$session['version'] + 1;
        $bidStmt = $pdo->prepare(
            'INSERT INTO bids (session_id, participant_id, bidder_name, amount_delta, amount_after, client_nonce, version_after)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $bidStmt->execute([$session['id'], $participantId, $participant['name'], $delta, $newAmount, $nonce, $newVersion]);

        $update = $pdo->prepare(
            'UPDATE sessions
             SET current_amount = ?, current_bidder_id = ?, current_bidder_name = ?, status_message = ?, status_expires_at = NULL,
                 version = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ? AND version = ? AND locked = 0 AND started = 1'
        );
        $update->execute([$newAmount, $participantId, $participant['name'], 'Auction running', $newVersion, $session['id'], $clientVersion]);
        if ($update->rowCount() !== 1) {
            $pdo->rollBack();
            $fresh = session_by_code($pdo, strtoupper($code));
            respond([
                ...public_state($pdo, $fresh),
                'error' => 'Someone updated the auction. Please try again.',
            ], 409);
        }
        $pdo->commit();

        $fresh = session_by_code($pdo, strtoupper($code));
        respond(public_state($pdo, $fresh));
    }

    if ($action === 'admin') {
        $data = read_json();
        $token = (string)($data['adminToken'] ?? '');
        if (!hash_equals($session['admin_token'], $token)) {
            respond(['ok' => false, 'error' => 'Admin access is invalid.'], 403);
        }

        $adminAction = (string)($data['adminAction'] ?? '');
        $labels = [
            'first' => 'First time called',
            'second' => 'Second time called',
            'third' => 'Third time called',
        ];

        $pdo->beginTransaction();
        $session = session_by_code($pdo, strtoupper($code));

        if ($adminAction === 'start') {
            if ((bool)$session['locked']) {
                $pdo->rollBack();
                respond(['ok' => false, 'error' => 'Auction is already locked.'], 423);
            }
            $newVersion = (int)$session['version'] + 1;
            $stmt = $pdo->prepare(
                'UPDATE sessions
                 SET started = 1, started_at = COALESCE(started_at, CURRENT_TIMESTAMP), status_message = ?,
                     status_expires_at = datetime("now", "+3 seconds"), version = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?'
            );
            $stmt->execute(['Auction started', $newVersion, $session['id']]);
        } elseif ($adminAction === 'lock') {
            if (!$session['current_bidder_id']) {
                $pdo->rollBack();
                respond(['ok' => false, 'error' => 'No bid has been placed yet.'], 422);
            }
            $newVersion = (int)$session['version'] + 1;
            $stmt = $pdo->prepare(
                'UPDATE sessions
                 SET locked = 1, winner_participant_id = current_bidder_id, winner_name = current_bidder_name,
                     status_message = ?, status_expires_at = NULL, version = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?'
            );
            $stmt->execute(['Auction locked', $newVersion, $session['id']]);
        } elseif (array_key_exists($adminAction, $labels)) {
            if ((bool)$session['locked']) {
                $pdo->rollBack();
                respond(['ok' => false, 'error' => 'Auction is already locked.'], 423);
            }
            if (!(bool)$session['started']) {
                $pdo->rollBack();
                respond(['ok' => false, 'error' => 'Start the auction first.'], 423);
            }
            $newVersion = (int)$session['version'] + 1;
            $stmt = $pdo->prepare(
                'UPDATE sessions
                 SET status_message = ?, status_expires_at = datetime("now", "+10 seconds"), version = ?, updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?'
            );
            $stmt->execute([$labels[$adminAction], $newVersion, $session['id']]);
        } else {
            $pdo->rollBack();
            respond(['ok' => false, 'error' => 'Unknown admin action.'], 400);
        }

        $pdo->commit();
        $fresh = session_by_code($pdo, strtoupper($code));
        respond(public_state($pdo, $fresh, $token));
    }

    respond(['ok' => false, 'error' => 'Unknown action.'], 404);
} catch (Throwable $error) {
    if (isset($pdo) && $pdo instanceof PDO && $pdo->inTransaction()) {
        $pdo->rollBack();
    }
    respond(['ok' => false, 'error' => 'Server error: ' . $error->getMessage()], 500);
}
