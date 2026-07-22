const { chromium } = require('@playwright/test');

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8082';
const pauseMs = Number(process.env.DEMO_PAUSE_MS || 1800);

const actors = [
  { role: 'Admin', position: [0, 0] },
  { role: 'User 1 - Ravi', position: [410, 0], name: 'Ravi Kumar', phone: '9000001001' },
  { role: 'User 2 - Lakshmi', position: [820, 0], name: 'Lakshmi Devi', phone: '9000001002' },
  { role: 'User 3 - Meena', position: [1230, 0], name: 'Meena Rao', phone: '9000001003' }
];

async function pause(label) {
  console.log(label);
  await new Promise((resolve) => setTimeout(resolve, pauseMs));
}

async function launchActor(actor) {
  const browser = await chromium.launch({
    headless: false,
    slowMo: 450,
    args: [
      '--new-window',
      '--window-size=390,820',
      `--window-position=${actor.position[0]},${actor.position[1]}`
    ]
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 820 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2
  });
  const page = await context.newPage();
  return { ...actor, browser, context, page };
}

async function main() {
  const sessions = [];
  try {
    for (const actor of actors) {
      sessions.push(await launchActor(actor));
    }

    const [admin, user1, user2, user3] = sessions;
    await admin.page.goto(baseURL);
    await pause('Admin browser opened. Users are ready.');

    await admin.page.getByLabel('Chit amount').fill('100000');
    await pause('Admin enters chit amount: 100000.');
    await admin.page.getByLabel('Opening auction amount').fill('0');
    await pause('Admin keeps opening auction amount at 0.');
    await admin.page.getByRole('button', { name: 'Create session' }).click();
    await admin.page.waitForSelector('#shareLink');
    const shareLink = await admin.page.locator('#shareLink').inputValue();
    await pause(`Session created. Share link: ${shareLink}`);

    for (const user of [user1, user2, user3]) {
      await user.page.goto(shareLink);
      await pause(`${user.role} opens the shared session link.`);
      await user.page.getByLabel('Your name').fill(user.name);
      await user.page.getByLabel('Phone number').fill(user.phone);
      await pause(`${user.role} fills name and phone.`);
      await user.page.getByRole('button', { name: 'Join now' }).click();
      await pause(`${user.role} joins the auction.`);
    }

    await pause('All users are joined. Bid buttons are visible but disabled until admin starts.');
    await admin.page.getByRole('button', { name: 'Start' }).click();
    await pause('Admin presses Start. A large start symbol appears on all user phones.');
    await user1.page.locator('#startOverlay').waitFor({ state: 'hidden', timeout: 5000 });
    await pause('Start symbol is gone. User bid buttons are now enabled.');

    await user1.page.getByRole('button', { name: '+₹1,000' }).click();
    await pause('Ravi bids +1000. Current bidder should show Ravi.');
    await user2.page.getByRole('button', { name: '+₹5,000' }).click();
    await pause('Lakshmi bids +5000. Amount and bidder update on all phones.');
    await user3.page.locator('#customBid').fill('3000');
    await pause('Meena enters a custom bid of 3000.');
    await user3.page.getByRole('button', { name: 'Bid' }).click();
    await pause('Meena submits custom bid. Meena becomes current bidder.');

    await admin.page.getByRole('button', { name: '1st time' }).click();
    await pause('Admin calls 1st time. Everyone should see it.');
    await admin.page.getByRole('button', { name: '2nd time' }).click();
    await pause('Admin calls 2nd time.');
    await admin.page.getByRole('button', { name: '3rd time' }).click();
    await pause('Admin calls 3rd time.');
    await admin.page.getByRole('button', { name: 'Lock' }).click();
    await pause('Admin locks. Meena should be shown as the winner and bid buttons are disabled.');

    console.log('Demo complete. Browser windows will stay open for 45 seconds.');
    await new Promise((resolve) => setTimeout(resolve, 45000));
  } finally {
    for (const session of sessions) {
      await session.browser.close().catch(() => {});
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
