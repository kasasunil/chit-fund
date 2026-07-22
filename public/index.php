<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>Chit Auction</title>
    <link rel="stylesheet" href="/assets/app.css">
</head>
<body>
    <main id="app" class="app-shell" data-testid="app">
        <section class="create-view" id="createView" hidden>
            <div class="brand-row">
                <span class="brand-mark">CA</span>
                <span>Chit Auction</span>
            </div>
            <h1>Start a chit auction session</h1>
            <p class="muted">Create one private admin screen and one share link for members.</p>
            <form id="createForm" class="form-panel">
                <label>
                    Chit amount
                    <input id="chitAmount" name="chitAmount" inputmode="numeric" autocomplete="off" placeholder="Example: 100000" required>
                </label>
                <label>
                    Opening auction amount
                    <input id="openingAmount" name="openingAmount" inputmode="numeric" autocomplete="off" placeholder="0" value="0">
                </label>
                <button type="submit" class="primary-button">Create session</button>
            </form>
        </section>

        <section class="join-view" id="joinView" hidden>
            <div class="top-strip">
                <div>
                    <span class="label">Session</span>
                    <strong id="joinSessionCode"></strong>
                </div>
                <div>
                    <span class="label">Chit amount</span>
                    <strong id="joinChitAmount"></strong>
                </div>
            </div>
            <form id="joinForm" class="form-panel">
                <h1>Join auction</h1>
                <label>
                    Your name
                    <input id="memberName" name="memberName" autocomplete="name" required>
                </label>
                <label>
                    Phone number
                    <input id="memberPhone" name="memberPhone" inputmode="tel" autocomplete="tel" required>
                </label>
                <button type="submit" class="primary-button">Join now</button>
            </form>
        </section>

        <section class="auction-view" id="auctionView" hidden>
            <header class="auction-header">
                <div>
                    <span class="label">Session</span>
                    <strong id="sessionCode"></strong>
                </div>
                <div>
                    <span class="label">Members</span>
                    <strong id="memberCount">0</strong>
                </div>
            </header>

            <section class="amount-stage" aria-live="polite">
                <span class="label">Current auction amount</span>
                <strong id="currentAmount" class="current-amount">₹0</strong>
                <div id="bidderName" class="bidder-name">Waiting for first auction</div>
                <div id="statusMessage" class="status-pill">Auction ready</div>
            </section>

            <section id="startOverlay" class="start-overlay" hidden aria-live="assertive">
                <div class="start-symbol" aria-hidden="true"></div>
                <strong>Start</strong>
            </section>

            <section class="winner-band" id="winnerBand" hidden>
                <span>Locked winner</span>
                <strong id="winnerName"></strong>
            </section>

            <section class="share-panel" id="adminShare" hidden>
                <div>
                    <span class="label">Share member link</span>
                    <input id="shareLink" readonly>
                </div>
                <button type="button" id="copyShare" class="secondary-button">Copy</button>
            </section>

            <section class="recent-panel">
                <div class="recent-title">Recent bids</div>
                <ul id="recentBids"></ul>
            </section>

            <footer class="bottom-actions" id="memberActions" hidden>
                <div class="quick-grid">
                    <button type="button" data-bid="1000">+₹1,000</button>
                    <button type="button" data-bid="2000">+₹2,000</button>
                    <button type="button" data-bid="5000">+₹5,000</button>
                    <button type="button" data-bid="10000">+₹10,000</button>
                </div>
                <form id="customBidForm" class="custom-row">
                    <input id="customBid" inputmode="numeric" placeholder="Custom amount">
                    <button type="submit">Bid</button>
                </form>
            </footer>

            <footer class="bottom-actions admin-actions" id="adminActions" hidden>
                <button type="button" data-admin-action="start" class="start-button">Start</button>
                <button type="button" data-admin-action="first">1st time</button>
                <button type="button" data-admin-action="second">2nd time</button>
                <button type="button" data-admin-action="third">3rd time</button>
                <button type="button" data-admin-action="lock" class="lock-button">Lock</button>
            </footer>
        </section>
    </main>
    <div id="toast" class="toast" role="status" hidden></div>
    <script src="/assets/app.js"></script>
</body>
</html>
