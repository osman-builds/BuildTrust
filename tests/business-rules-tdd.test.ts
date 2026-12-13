import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createApp } from '../worker/index';
import { DEMO_PASSWORD_PLAIN, DEMO_USERS } from '../worker/seed';
import {
  getProjectEscrowSummary,
  postEscrowEntry,
} from '../worker/domains/escrow';
import {
  MilestoneTransitionError,
  transitionMilestone,
} from '../worker/domains/milestones';
import { createSignedEvidenceUrl } from '../worker/domains/evidence';
import {
  SUPPORTED_CURRENCIES,
  type Env,
  type MilestoneRow,
  type SupportedCurrency,
} from '../worker/types';
import {
  createSeededTestEnv,
  TEST_SECRETS,
  type TestHarness,
} from './d1-sqlite-harness';

interface AuthSession {
  cookie: string;
  csrfToken: string;
  user: { id: number; name: string; email: string; role: string };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  env: Env,
  email: string,
  ip = '10.20.0.1'
): Promise<AuthSession> {
  const res = await app.fetch(
    new Request('https://buildtrust.mysubshield.me/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': ip,
      },
      body: JSON.stringify({ email, password: DEMO_PASSWORD_PLAIN }),
    }),
    env
  );
  expect(res.status).toBe(200);
  const cookie = res.headers.get('set-cookie')!.split(';')[0];
  const body = (await res.json()) as {
    user: AuthSession['user'];
    csrf_token: string;
  };
  return { cookie, csrfToken: body.csrf_token, user: body.user };
}

function authHeaders(
  session: AuthSession,
  extra: Record<string, string> = {}
): Record<string, string> {
  return {
    Cookie: session.cookie,
    'X-CSRF-Token': session.csrfToken,
    'CF-Connecting-IP': '10.20.0.2',
    ...extra,
  };
}

function makeJpeg(seed = 0x33): Uint8Array {
  return new Uint8Array([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xfe, 0x00, 0x04,
    seed, 0x11, 0xff, 0xd9,
  ]);
}

describe('BuildTrust TDD Business-Rule & Zero-Loophole Matrix', () => {
  let harness: TestHarness;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    harness = await createSeededTestEnv();
    app = createApp();
  });

  afterEach(() => {
    harness.close();
  });

  // =========================================================================
  // 1. Exhaustive Milestone State-Machine Illegal Transition Matrix
  // =========================================================================
  describe('1. Milestone State Machine — Zero Illegal Transitions', () => {
    it('blocks every illegal state jump (draft->released, draft->in_progress, draft->submitted, draft->disputed, funded->released, in_progress->released, released->disputed)', async () => {
      const client = await loginAs(app, harness.env, DEMO_USERS.client.email);
      const contractor = await loginAs(app, harness.env, DEMO_USERS.contractor.email);
      const mediator = await loginAs(app, harness.env, DEMO_USERS.mediator.email);

      // Milestone 4 is 'draft'
      // draft -> released (client) => 409
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/release', {
              method: 'POST',
              headers: authHeaders(client, { 'Idempotency-Key': 'illegal-draft-rel' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // draft -> in_progress (contractor start) => 409
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/start', {
              method: 'POST',
              headers: authHeaders(contractor),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // draft -> submitted (contractor submit) => 409
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/submit', {
              method: 'POST',
              headers: authHeaders(contractor),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // draft -> disputed (client dispute) => 409
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/dispute', {
              method: 'POST',
              headers: authHeaders(client, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({ reason: 'Cannot dispute unfunded draft milestone' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // Milestone 3 is 'in_progress': in_progress -> released => 409
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/release', {
              method: 'POST',
              headers: authHeaders(client, { 'Idempotency-Key': 'illegal-inprog-rel' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // Milestone 1 is 'released': terminal state — cannot dispute, release, start, submit, or resolve
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/1/dispute', {
              method: 'POST',
              headers: authHeaders(client, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({ reason: 'Attempt to dispute terminal released milestone' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/1/release', {
              method: 'POST',
              headers: authHeaders(client, { 'Idempotency-Key': 'illegal-rerelease-m1' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/1/resolve', {
              method: 'POST',
              headers: authHeaders(mediator, {
                'Content-Type': 'application/json',
                'Idempotency-Key': 'illegal-resolve-m1',
              }),
              body: JSON.stringify({ decision: 'refund_to_escrow', note: 'Invalid resolve' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      // Fund Milestone 4 (draft -> funded), then verify funded -> released and funded -> submitted are blocked (409)
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/sandbox/pay/4/checkout', {
              method: 'POST',
              headers: authHeaders(client, {
                'Content-Type': 'application/json',
                'Idempotency-Key': 'fund-m4-matrix',
              }),
              body: JSON.stringify({ payment_method: 'MockPay-SEPA' }),
            }),
            harness.env
          )
        ).status
      ).toBe(200);

      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/release', {
              method: 'POST',
              headers: authHeaders(client, { 'Idempotency-Key': 'illegal-funded-rel' }),
            }),
            harness.env
          )
        ).status
      ).toBe(409);

      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/4/submit', {
              method: 'POST',
              headers: authHeaders(contractor),
            }),
            harness.env
          )
        ).status
      ).toBe(409);
    });

    it('executes full dispute -> refund_to_escrow -> restart -> upload -> submit -> dispute -> mediator release lifecycle with optimistic version increments', async () => {
      const client = await loginAs(app, harness.env, DEMO_USERS.client.email);
      const contractor = await loginAs(app, harness.env, DEMO_USERS.contractor.email);
      const mediator = await loginAs(app, harness.env, DEMO_USERS.mediator.email);

      // Dispute Milestone 3 (in_progress -> disputed)
      const d1 = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/dispute', {
          method: 'POST',
          headers: authHeaders(client, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({ reason: 'Alignment tolerance exceeded 3mm specification' }),
        }),
        harness.env
      );
      expect(d1.status).toBe(200);

      // Disputed milestone cannot be directly released by client -> 409
      const directRel = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/release', {
          method: 'POST',
          headers: authHeaders(client, { 'Idempotency-Key': 'illegal-disputed-rel' }),
        }),
        harness.env
      );
      expect(directRel.status).toBe(409);

      // Mediator returns Milestone 3 to funded
      const r1 = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/resolve', {
          method: 'POST',
          headers: authHeaders(mediator, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'med-refund-m3-1',
          }),
          body: JSON.stringify({
            decision: 'refund_to_escrow',
            note: 'Re-align cabinetry and upload fresh laser-level proof.',
          }),
        }),
        harness.env
      );
      expect(r1.status).toBe(200);

      // Contractor restarts (funded -> in_progress) and submits (already has seeded evidence #3)
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/start', {
              method: 'POST',
              headers: authHeaders(contractor),
            }),
            harness.env
          )
        ).status
      ).toBe(200);

      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/submit', {
              method: 'POST',
              headers: authHeaders(contractor, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({ note: 'Re-aligned within 1mm tolerance' }),
            }),
            harness.env
          )
        ).status
      ).toBe(200);

      // Contractor or client disputes again -> Mediator releases funds to contractor!
      expect(
        (
          await app.fetch(
            new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/dispute', {
              method: 'POST',
              headers: authHeaders(contractor, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({ reason: 'Requesting independent QS sign-off' }),
            }),
            harness.env
          )
        ).status
      ).toBe(200);

      const r2 = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/milestones/3/resolve', {
          method: 'POST',
          headers: authHeaders(mediator, {
            'Content-Type': 'application/json',
            'Idempotency-Key': 'med-release-m3-2',
          }),
          body: JSON.stringify({
            decision: 'release',
            note: 'Verified compliant on site inspection.',
          }),
        }),
        harness.env
      );
      expect(r2.status).toBe(200);
      const r2Json = (await r2.json()) as {
        milestone: { status: string; version: number };
        journal_entry: { total_debit_cents: number };
      };
      expect(r2Json.milestone.status).toBe('released');
      expect(r2Json.milestone.version).toBeGreaterThanOrEqual(6);
      expect(r2Json.journal_entry.total_debit_cents).toBe(1450000);

      const summary = await getProjectEscrowSummary(harness.db, 1);
      expect(summary.is_balanced).toBe(true);
      expect(summary.balances.CONTRACTOR_PAYABLE).toBe(550000 + 1450000);
    });

    it('rejects release with 409 INSUFFICIENT_ESCROW_BALANCE when CLIENT_ESCROW cannot cover milestone amount', async () => {
      // Simulate an unfunded milestone forced to 'submitted' directly in DB (e.g., corrupted state test)
      await harness.db
        .prepare("UPDATE milestones SET status = 'submitted', amount_cents = 99999999 WHERE id = 4")
        .run();

      const ms4 = await harness.db
        .prepare('SELECT * FROM milestones WHERE id = 4')
        .first<MilestoneRow>();
      expect(ms4).toBeTruthy();

      await expect(
        transitionMilestone({
          db: harness.db,
          milestone: ms4!,
          action: 'release',
          actorRole: 'client',
          actorId: 1,
          ipAddress: '10.0.0.1',
          idempotencyKey: 'insufficient-balance-test',
        })
      ).rejects.toMatchObject({
        statusCode: 409,
        code: 'INSUFFICIENT_ESCROW_BALANCE',
      });

      // Verify milestone was NOT mutated to 'released' and ledger stayed untouched
      const afterMs4 = await harness.db
        .prepare('SELECT status FROM milestones WHERE id = 4')
        .first<{ status: string }>();
      expect(afterMs4?.status).toBe('submitted');
      const summary = await getProjectEscrowSummary(harness.db, 1);
      expect(summary.is_balanced).toBe(true);
      expect(summary.entries).toHaveLength(4);
    });
  });

  // =========================================================================
  // 2. All 15 ISO-4217 Currencies & Domain Guardrails
  // =========================================================================
  describe('2. All 15 ISO-4217 Currencies & Domain Guardrails', () => {
    it('creates projects & balanced escrow accounts across all 15 supported ISO-4217 currencies', async () => {
      const client = await loginAs(app, harness.env, DEMO_USERS.client.email);
      expect(SUPPORTED_CURRENCIES).toHaveLength(15);

      for (const currency of SUPPORTED_CURRENCIES) {
        const res = await app.fetch(
          new Request('https://buildtrust.mysubshield.me/api/v1/projects', {
            method: 'POST',
            headers: authHeaders(client, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              title: `Global Fit-Out (${currency})`,
              site_address: `Site Ref: Suite ${currency}`,
              currency: currency as SupportedCurrency,
            }),
          }),
          harness.env
        );
        expect(res.status, `POST /api/v1/projects for ${currency} must return 201`).toBe(201);
        const body = (await res.json()) as { project: { id: number; currency: string } };
        expect(body.project.currency).toBe(currency);

        const summary = await getProjectEscrowSummary(harness.db, body.project.id);
        expect(summary.currency).toBe(currency);
        expect(summary.is_balanced).toBe(true);
        expect(summary.accounts).toHaveLength(3);
      }
    });

    it('enforces BOQ uniqueness (409), non-empty BOQ lock (422), cross-project milestone anti-IDOR (403), and preview_image_url traversal guard (#37)', async () => {
      const client = await loginAs(app, harness.env, DEMO_USERS.client.email);

      // Duplicate BOQ item_code on Project 1 -> 409
      const dupBoq = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/projects/1/boq', {
          method: 'POST',
          headers: authHeaders(client, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            item_code: 'BOQ-01',
            category: 'Demolition',
            description: 'Duplicate code test',
            quantity: 1,
            unit: 'lump sum',
            unit_price_cents: 10000,
          }),
        }),
        harness.env
      );
      expect(dupBoq.status).toBe(409);

      // Create empty project (0 BOQ, 0 milestones)
      const emptyProjRes = await app.fetch(
        new Request('https://buildtrust.mysubshield.me/api/v1/projects', {
          method: 'POST',
          headers: authHeaders(client, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            title: 'Empty BOQ Test Project',
            site_address: 'Site Ref: Block C',
            currency: 'GBP',
          }),
        }),
        harness.env
      );
      expect(emptyProjRes.status).toBe(201);
      const { project: emptyProj } = (await emptyProjRes.json()) as {
        project: { id: number };
      };

      // Locking empty BOQ -> 422
      const lockEmpty = await app.fetch(
        new Request(
          `https://buildtrust.mysubshield.me/api/v1/projects/${emptyProj.id}/boq/lock`,
          {
            method: 'POST',
            headers: authHeaders(client),
          }
        ),
        harness.env
      );
      expect(lockEmpty.status).toBe(422);

      // Nested anti-IDOR: passing Project 1's milestone_id=2 when creating a VO on emptyProj -> 403
      const crossMsVo = await app.fetch(
        new Request(
          `https://buildtrust.mysubshield.me/api/v1/projects/${emptyProj.id}/variation-orders`,
          {
            method: 'POST',
            headers: authHeaders(client, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              title: 'Cross-project milestone IDOR attempt',
              line_items_text: 'Extra glass partitions GBP 2,000',
              requested_cents: 200000,
              milestone_id: 2,
            }),
          }
        ),
        harness.env
      );
      expect(crossMsVo.status).toBe(403);

      // #37 preview_image_url path traversal guard ('..') -> must NOT redirect (returns 404)
      await harness.db
        .prepare("UPDATE evidence_files SET preview_image_url = '/images/../../etc/passwd' WHERE id = 1")
        .run();
      const signedEv1 = await createSignedEvidenceUrl(
        1,
        TEST_SECRETS.EVIDENCE_SIGNING_SECRET
      );
      const traversalRes = await app.fetch(
        new Request(`https://buildtrust.mysubshield.me${signedEv1.url}`),
        harness.env
      );
      expect(traversalRes.status).toBe(404);

      // postEscrowEntry idempotency: duplicate idempotencyKey returns existing entry with zero extra lines
      const entry1 = await postEscrowEntry(harness.db, {
        projectId: emptyProj.id,
        reference: 'JRN-IDEMP-DIRECT-1',
        idempotencyKey: 'direct-idemp-key-001',
        description: 'Direct idempotent entry',
        lines: [
          { accountCode: 'PLATFORM_HOLD', debitCents: 100000, creditCents: 0 },
          { accountCode: 'CLIENT_ESCROW', debitCents: 0, creditCents: 100000 },
        ],
      });
      const entry2 = await postEscrowEntry(harness.db, {
        projectId: emptyProj.id,
        reference: 'JRN-IDEMP-DIRECT-2',
        idempotencyKey: 'direct-idemp-key-001',
        description: 'Duplicate direct idempotent entry',
        lines: [
          { accountCode: 'PLATFORM_HOLD', debitCents: 100000, creditCents: 0 },
          { accountCode: 'CLIENT_ESCROW', debitCents: 0, creditCents: 100000 },
        ],
      });
      expect(entry2.id).toBe(entry1.id);
      const summary = await getProjectEscrowSummary(harness.db, emptyProj.id);
      expect(summary.entries).toHaveLength(1);
      expect(summary.balances.CLIENT_ESCROW).toBe(100000);
    });
  });
});
