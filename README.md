# Chit Fund Auction

A small PHP + SQLite web app for running live chit fund auction sessions on mobile phones.

## Local Run

```powershell
php -S 127.0.0.1:8080 -t public
```

Open `http://127.0.0.1:8080`.

If PHP was installed without a loaded `php.ini`, start it with SQLite enabled explicitly:

```powershell
php -d extension_dir="C:\Users\venka\AppData\Local\Microsoft\WinGet\Packages\PHP.PHP.8.3_Microsoft.Winget.Source_8wekyb3d8bbwe\ext" -d extension=pdo_sqlite -d extension=sqlite3 -S 127.0.0.1:8080 -t public
```

Run browser tests:

```powershell
npm install
$env:BASE_URL="http://127.0.0.1:8080"; npm run test:e2e
```

## How It Works

- Admin creates a session with the chit amount.
- The admin URL contains a private `admin` token.
- The share URL contains only `?session=CODE`.
- Participants join with name and phone number.
- Admin must press Start before members can bid.
- Members see a large start symbol for a short moment, then bidding buttons are enabled.
- Bid buttons add `1000`, `2000`, `5000`, or `10000` to the current auction amount.
- A custom bid box accepts another increment.
- Admin can call first time, second time, third time, then lock.
- First/second/third time call messages clear automatically after 10 seconds.
- Locking freezes bids and announces the latest bidder as the winner.

## Database

The app uses SQLite locally. The database file is created automatically at `data/chitfund.sqlite` from `schema.sql`.

## Deployment Note

GitHub Pages serves static HTML, CSS, and JavaScript only. It does not run PHP or SQLite, so this repository can be pushed to GitHub, but the working app must be hosted on a PHP-capable server such as shared hosting, a VPS, Render, Railway, Fly.io, or any Apache/Nginx + PHP environment.
