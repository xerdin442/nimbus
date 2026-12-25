import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '@/lib/api';
import { request, setAccessToken } from '@/lib/api-client';
import { DEMO_USERS } from './data';
import { resetMockData } from './server';

const signIn = (role: keyof typeof DEMO_USERS) =>
  api.auth.login({ email: DEMO_USERS[role], password: 'anything at all' });
const code = (value: string) => ({ code: value });

beforeEach(async () => {
  vi.stubEnv('NEXT_PUBLIC_MOCK_API', 'true');
  // Noon, so today has both past and coming showings.
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-16T12:00:00Z') });
  resetMockData();
  setAccessToken(null);
  await signIn('owner');
});
afterEach(() => vi.useRealTimers());

describe('mock settings', () => {
  it('fills the plan’s last place, then turns people away', async () => {
    await request('/demo/billing', {
      method: 'POST',
      body: { sample: 'none' },
    });
    const invite = (email: string) =>
      api.team.invite({ email, role: 'staff', locationIds: ['loc-lekki'] });
    await expect(invite(DEMO_USERS.staff)).rejects.toMatchObject(
      code('already_member'),
    );
    await invite('new@lagoon.example');
    await expect(invite('late@lagoon.example')).rejects.toMatchObject(
      code('plan_limit_reached'),
    );
  });

  it('shows managers only their own people, and always keeps an owner', async () => {
    const { members } = await api.team.get();
    const ada = members.find(({ role }) => role === 'owner')!;
    await expect(
      api.team.update(ada.userId, { role: 'staff', locationIds: [] }),
    ).rejects.toMatchObject(code('last_owner'));

    await signIn('manager');
    const own = await api.team.get();
    expect(own.members.map(({ name }) => name)).not.toContain('Ada Obi');
    await expect(api.team.remove(ada.userId)).rejects.toMatchObject(
      code('insufficient_role'),
    );
    await expect(api.payments.get('test')).rejects.toMatchObject({
      status: 403,
    });
  });

  it('replaces keys at the limit, and never keeps a typed one', async () => {
    const [key] = await api.apiKeys.list('test');
    await expect(api.apiKeys.create('test', 'secret')).rejects.toMatchObject(
      code('plan_limit_reached'),
    );
    const { key: full } = await api.apiKeys.roll('test', key.id);
    expect(full).toMatch(/^[ps]k_test_/);
    await expect(api.apiKeys.revoke('test', key.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(api.apiKeys.create('live', 'secret')).rejects.toMatchObject(
      code('org_not_verified'),
    );

    await api.payments.connect('live', 'sk_live_verysecret');
    await expect(api.payments.get('live')).resolves.toMatchObject({
      last4: 'demo',
    });
  });

  it('hears from Paystack a moment after the verification payment', async () => {
    const { authorizationUrl } = await api.payments.verifyWebhook('test');
    expect(authorizationUrl).toMatch(/^\/settings\/payments\?/);
    await expect(api.payments.get('test')).resolves.toMatchObject({
      isWebhookVerified: false,
    });
    vi.setSystemTime(Date.now() + 5000);
    await expect(api.payments.get('test')).resolves.toMatchObject({
      isWebhookVerified: true,
    });
  });

  it('retries only the emails another try can fix', async () => {
    const failed = async () =>
      (await api.emails.list('live', { status: 'failed' }, 1, 100)).data;
    const before = await failed();
    const fixable = before.filter(
      ({ failureReason }) => failureReason === 'provider_unavailable',
    );
    expect(fixable.length).toBeGreaterThan(0);
    expect(fixable.length).toBeLessThan(before.length);

    await expect(api.emails.retryFailed('live')).resolves.toEqual({
      retried: fixable.length,
    });
    expect(await failed()).toHaveLength(before.length - fixable.length);
  });

  it('previews test emails that were never sent', async () => {
    const { data } = await api.emails.list('test', {}, 1);
    expect(data.every(({ status }) => status === 'skipped')).toBe(true);
    const confirmation = data.find(({ type }) => type === 'confirmation')!;
    const { subject, html } = await api.emails.preview('test', confirmation.id);
    expect(subject).toContain('Lagoon Pictures');
    expect(html).toContain('instagram.com/lagoon.example');
    expect(html).toContain('not valid at the door');
    expect(html).toContain('QR code for seat');
    expect(html).not.toMatch(/src="http/);
  });

  it('logs deliveries for the events a webhook listens to', async () => {
    const [endpoint] = await api.webhooks.endpoints('test');
    const { data } = await api.webhooks.deliveries('test', {}, 1);
    expect(data.length).toBeGreaterThan(0);
    expect(data.every(({ event }) => endpoint.events.includes(event))).toBe(
      true,
    );
    const confirmed = await api.webhooks.deliveries(
      'test',
      { event: 'reservation.confirmed' },
      1,
    );
    expect(JSON.stringify(confirmed.data)).not.toContain('box_office');
    await api.webhooks.remove('test', endpoint.id);
    const after = await api.webhooks.deliveries('test', {}, 1);
    expect(after.meta.total).toBe(0);
  });

  it('plans new showings with the cinema’s own timings', async () => {
    await api.organization.updateSettings({ adsMinutes: 40 });
    await expect(api.organization.settings()).resolves.toMatchObject({
      adsMinutes: 40,
      cleanupMinutes: 15,
    });
  });
});
