const { test, expect, request } = require('@playwright/test');

async function createSession(api, baseURL, chitAmount = 100000) {
  const response = await api.post(`${baseURL}/api.php?action=create`, {
    headers: { referer: `${baseURL}/` },
    data: { chitAmount, openingAmount: 0 }
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

async function joinSession(api, baseURL, code, name, phone) {
  const response = await api.post(`${baseURL}/api.php?action=join&session=${code}`, {
    data: { name, phone }
  });
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  return data.participant;
}

test('admin can create a session and member can join from share link', async ({ page, baseURL }) => {
  await page.goto('/');
  await page.getByLabel('Chit amount').fill('100000');
  await page.getByLabel('Opening auction amount').fill('0');
  await page.getByRole('button', { name: 'Create session' }).click();

  await expect(page.getByText('Share member link')).toBeVisible();
  const shareLink = await page.locator('#shareLink').inputValue();
  expect(shareLink).toContain('?session=');
  await expect(page.getByText('Current auction amount')).toBeVisible();

  const member = await page.context().newPage();
  await member.goto(shareLink);
  await member.getByLabel('Your name').fill('Ravi Kumar');
  await member.getByLabel('Phone number').fill('9876543210');
  await member.getByRole('button', { name: 'Join now' }).click();
  await expect(member.getByText('₹0')).toBeVisible();
  await expect(member.getByRole('button', { name: '+₹1,000' })).toBeVisible();
  await expect(member.getByRole('button', { name: '+₹1,000' })).toBeDisabled();
});

test('member bid updates amount, bidder name, admin calls, and lock winner', async ({ page, baseURL }) => {
  const api = await request.newContext();
  const session = await createSession(api, baseURL, 150000);

  await page.goto(session.shareUrl);
  await page.getByLabel('Your name').fill('Lakshmi');
  await page.getByLabel('Phone number').fill('9000000001');
  await page.getByRole('button', { name: 'Join now' }).click();
  await expect(page.getByRole('button', { name: '+₹5,000' })).toBeDisabled();

  const admin = await page.context().newPage();
  await admin.goto(session.adminUrl);
  await admin.getByRole('button', { name: 'Start' }).click();
  await expect(page.locator('#startOverlay')).toBeVisible({ timeout: 2500 });
  await expect(page.locator('#startOverlay')).toBeHidden({ timeout: 4000 });
  await expect(page.getByRole('button', { name: '+₹5,000' })).toBeEnabled();

  await page.getByRole('button', { name: '+₹5,000' }).click();
  await expect(page.locator('#currentAmount')).toHaveText('₹5,000');
  await expect(page.locator('#bidderName')).toHaveText('Lakshmi');

  await admin.getByRole('button', { name: '1st time' }).click();
  await expect(page.locator('#statusMessage')).toHaveText('First time called', { timeout: 2500 });
  await expect(page.locator('#statusMessage')).not.toHaveText('First time called', { timeout: 12000 });
  await admin.getByRole('button', { name: '2nd time' }).click();
  await expect(page.locator('#statusMessage')).toHaveText('Second time called', { timeout: 2500 });
  await admin.getByRole('button', { name: '3rd time' }).click();
  await expect(page.locator('#statusMessage')).toHaveText('Third time called', { timeout: 2500 });
  await admin.getByRole('button', { name: 'Lock' }).click();
  await expect(page.locator('#winnerBand')).toBeVisible({ timeout: 2500 });
  await expect(page.locator('#winnerName')).toHaveText('Lakshmi');
  await expect(page.getByRole('button', { name: '+₹1,000' })).toBeDisabled();

  await api.dispose();
});

test('concurrent bids allow only one stale-version update', async ({ baseURL }) => {
  const api = await request.newContext();
  const session = await createSession(api, baseURL, 100000);
  const code = session.session.code;
  const first = await joinSession(api, baseURL, code, 'Arun', '9000000011');
  const second = await joinSession(api, baseURL, code, 'Meena', '9000000012');
  const blockedBid = await api.post(`${baseURL}/api.php?action=bid&session=${code}`, {
    data: {
      participantId: first.id,
      amountDelta: 1000,
      version: session.session.version,
      nonce: `before-start-${Date.now()}`
    }
  });
  expect(blockedBid.status()).toBe(423);

  const startResponse = await api.post(`${baseURL}/api.php?action=admin&session=${code}`, {
    data: {
      adminToken: session.adminToken,
      adminAction: 'start'
    }
  });
  expect(startResponse.ok()).toBeTruthy();
  const started = await startResponse.json();

  const currentVersion = started.session.version;
  const [bidOne, bidTwo] = await Promise.all([
    api.post(`${baseURL}/api.php?action=bid&session=${code}`, {
      data: {
        participantId: first.id,
        amountDelta: 1000,
        version: currentVersion,
        nonce: `race-${Date.now()}-1`
      }
    }),
    api.post(`${baseURL}/api.php?action=bid&session=${code}`, {
      data: {
        participantId: second.id,
        amountDelta: 2000,
        version: currentVersion,
        nonce: `race-${Date.now()}-2`
      }
    })
  ]);

  const statuses = [bidOne.status(), bidTwo.status()].sort();
  expect(statuses).toEqual([200, 409]);

  const stateResponse = await api.get(`${baseURL}/api.php?action=state&session=${code}`);
  const latest = await stateResponse.json();
  expect(latest.session.currentAmount === 1000 || latest.session.currentAmount === 2000).toBeTruthy();
  expect(latest.session.version).toBe(currentVersion + 1);

  await api.dispose();
});

test('rapid double tap submits one bid from the phone UI', async ({ page, baseURL }) => {
  const api = await request.newContext();
  const session = await createSession(api, baseURL, 100000);
  await page.goto(session.shareUrl);
  await page.getByLabel('Your name').fill('Sita');
  await page.getByLabel('Phone number').fill('9000000021');
  await page.getByRole('button', { name: 'Join now' }).click();
  await api.post(`${baseURL}/api.php?action=admin&session=${session.session.code}`, {
    data: {
      adminToken: session.adminToken,
      adminAction: 'start'
    }
  });
  await expect(page.locator('#startOverlay')).toBeVisible({ timeout: 2500 });
  await expect(page.locator('#startOverlay')).toBeHidden({ timeout: 4000 });

  const bidButton = page.getByRole('button', { name: '+₹1,000' });
  await Promise.allSettled([bidButton.click(), bidButton.click()]);
  await expect(page.locator('#currentAmount')).toHaveText('₹1,000');

  const stateResponse = await api.get(`${baseURL}/api.php?action=state&session=${session.session.code}`);
  const latest = await stateResponse.json();
  expect(latest.recentBids).toHaveLength(1);
  await api.dispose();
});
