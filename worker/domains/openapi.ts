export function buildOpenApiSpec(baseUrl = 'https://buildtrust.mysubshield.me') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'BuildTrust Global Renovation Escrow, Evidence Vault & AI Scope-Guard API',
      version: '1.2.0',
      description:
        'Production-hardened Cloudflare Workers API featuring ISO-4217 Multi-Currency Double-Entry Escrow Accounting (USD, EUR, GBP, CHF, AED, KES, UGX, TZS, RWF, ETB, ZAR, CAD, AUD, SGD, JPY), Need-to-Know Client Confidentiality, Optimistic Concurrency Control, Tamper-Evident SHA-256 Evidence Vault, MockPay HMAC-SHA256 Sandbox, PDF Receipts, and Prompt-Injection-Hardened Cloudflare Workers AI Scope Guard.',
    },
    servers: [{ url: baseUrl, description: 'BuildTrust Edge API' }],
    tags: [
      { name: 'System', description: 'Health and metadata endpoints' },
      { name: 'Auth', description: 'PBKDF2-SHA256 authentication, HS256 HttpOnly cookies & CSRF tokens' },
      { name: 'Projects', description: 'Tenant-isolated renovation projects, multi-currency BOQ baseline, ledger & audit trail' },
      { name: 'Milestones', description: 'Optimistic-lock state machine transitions, mediator arbitration & PDF certificates' },
      { name: 'Payments', description: 'MockPay HMAC-SHA256 SEPA/SWIFT/M-Pesa/Card sandbox checkout & replay-protected webhook' },
      { name: 'Evidence', description: 'Magic-byte & active-PDF hardened site proof upload, chunked D1 storage & signed temporary URLs' },
      { name: 'ScopeGuard', description: 'Cloudflare Workers AI Chartered QS BOQ Variation Order auditor' },
    ],
    components: {
      securitySchemes: {
        SessionCookie: {
          type: 'apiKey',
          in: 'cookie',
          name: 'bt_session',
        },
        CsrfHeader: {
          type: 'apiKey',
          in: 'header',
          name: 'X-CSRF-Token',
        },
        MockPayHmac: {
          type: 'apiKey',
          in: 'header',
          name: 'X-BuildTrust-Signature',
          description: 'HMAC-SHA256 signature formatted as t=<10-digit-unix>,v1=<hex>',
        },
      },
    },
    paths: {
      '/api/v1/health': {
        get: {
          tags: ['System'],
          summary: 'Health check and runtime binding status',
          responses: { '200': { description: 'Healthy service status' } },
        },
      },
      '/api/v1/auth/register': {
        post: {
          tags: ['Auth'],
          summary: 'Register a new BuildTrust client or contractor account (mediator self-registration blocked)',
          responses: {
            '201': { description: 'User created with HttpOnly session cookie and CSRF token' },
            '409': { description: 'Email already registered' },
            '422': { description: 'Validation error or disallowed role' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/auth/login': {
        post: {
          tags: ['Auth'],
          summary: 'Authenticate via email and password',
          responses: {
            '200': { description: 'Authenticated user profile and CSRF token' },
            '401': { description: 'Invalid credentials' },
            '429': { description: 'Rate limit exceeded' },
          },
        },
      },
      '/api/v1/auth/logout': {
        post: {
          tags: ['Auth'],
          summary: 'Clear active session cookie (CSRF-protected when authenticated)',
          responses: {
            '200': { description: 'Session cleared' },
            '403': { description: 'Missing or invalid CSRF token' },
          },
        },
      },
      '/api/v1/auth/me': {
        get: {
          tags: ['Auth'],
          summary: 'Retrieve current authenticated user and fresh CSRF token',
          responses: {
            '200': { description: 'Active session info' },
            '401': { description: 'Not authenticated' },
          },
        },
      },
      '/api/v1/projects': {
        get: {
          tags: ['Projects'],
          summary: 'List projects the authenticated user is a member of',
          responses: { '200': { description: 'Tenant-filtered project list' } },
        },
        post: {
          tags: ['Projects'],
          summary: 'Create a new multi-currency renovation project (15 ISO-4217 currencies) with escrow accounts, optional starter BOQ items, and draft milestones',
          responses: {
            '201': { description: 'Project created and creator enrolled as project member' },
            '422': { description: 'Validation error' },
          },
        },
      },
      '/api/v1/projects/{id}': {
        get: {
          tags: ['Projects'],
          summary: 'Get full project overview, BOQ items, milestones, evidence, VOs, escrow balances, and audit logs',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'Complete project workspace payload' },
            '403': { description: 'Anti-IDOR block: user is not a project member' },
          },
        },
      },
      '/api/v1/projects/{id}/boq': {
        post: {
          tags: ['Projects'],
          summary: 'Add a BOQ item to the project baseline (client or contractor)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '201': { description: 'BOQ item added' },
            '403': { description: 'Forbidden tenant or role' },
            '409': { description: 'Duplicate BOQ item code' },
          },
        },
      },
      '/api/v1/projects/{id}/boq/lock': {
        post: {
          tags: ['Projects'],
          summary: 'Lock the project BOQ baseline and record immutable boq.locked audit log',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'BOQ baseline locked' },
            '422': { description: 'No BOQ items to lock' },
          },
        },
      },
      '/api/v1/projects/{id}/milestones': {
        post: {
          tags: ['Milestones'],
          summary: 'Append a new draft milestone to a project and increment total contract value (client only)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '201': { description: 'Draft milestone created' },
            '403': { description: 'Client role required' },
          },
        },
      },
      '/api/v1/projects/{id}/ledger': {
        get: {
          tags: ['Projects'],
          summary: 'Get double-entry escrow account balances, balanced invariant check, and journal entries',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'Balanced double-entry ledger' },
            '403': { description: 'Forbidden tenant access' },
          },
        },
      },
      '/api/v1/projects/{id}/audit-logs': {
        get: {
          tags: ['Projects'],
          summary: 'Get chronological immutable audit trail for project',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Audit logs list' } },
        },
      },
      '/api/v1/sandbox/pay/{milestoneId}/checkout': {
        post: {
          tags: ['Payments'],
          summary: 'Client MockPay SEPA/SWIFT/M-Pesa/Card sandbox checkout (builds HMAC-signed payload and invokes webhook handler)',
          parameters: [
            { name: 'milestoneId', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Milestone funded and double-entry posted' },
            '400': { description: 'Missing or invalid Idempotency-Key' },
            '403': { description: 'Client role required' },
            '409': { description: 'Already funded or concurrent state conflict' },
          },
        },
      },
      '/api/v1/webhooks/mockpay': {
        post: {
          tags: ['Payments'],
          summary: 'HMAC-SHA256 verified MockPay webhook with 5-minute replay window protection',
          parameters: [
            { name: 'X-BuildTrust-Signature', in: 'header', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Escrow deposit posted atomically' },
            '401': { description: 'Invalid HMAC signature or stale timestamp (>300s)' },
            '409': { description: 'Cross-milestone idempotency collision or state conflict' },
          },
        },
      },
      '/api/v1/milestones/{id}/start': {
        post: {
          tags: ['Milestones'],
          summary: 'Contractor starts work on a funded milestone (funded -> in_progress)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Milestone moved to in_progress' } },
        },
      },
      '/api/v1/milestones/{id}/submit': {
        post: {
          tags: ['Milestones'],
          summary: 'Contractor submits completed milestone for client inspection (requires >=1 verified SHA-256 evidence file)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'Milestone moved to submitted' },
            '422': { description: 'Site evidence required before submission' },
          },
        },
      },
      '/api/v1/milestones/{id}/release': {
        post: {
          tags: ['Milestones'],
          summary: 'Client releases escrow funds to contractor (submitted -> released, posts DR CLIENT_ESCROW / CR CONTRACTOR_PAYABLE)',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Milestone released and ledger entry posted' },
            '400': { description: 'Missing or invalid Idempotency-Key' },
            '403': { description: 'Client role required' },
            '409': { description: 'Concurrent release conflict or insufficient escrow balance' },
          },
        },
      },
      '/api/v1/milestones/{id}/dispute': {
        post: {
          tags: ['Milestones'],
          summary: 'Client or Contractor flags an active milestone for Mediator arbitration',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Milestone moved to disputed' } },
        },
      },
      '/api/v1/milestones/{id}/resolve': {
        post: {
          tags: ['Milestones'],
          summary: 'Mediator arbitrates a disputed milestone (decision: release | refund | refund_to_escrow)',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Dispute resolved and logged' },
            '403': { description: 'Mediator role required' },
          },
        },
      },
      '/api/v1/milestones/{id}/certificate': {
        get: {
          tags: ['Milestones'],
          summary: 'Download PDF Milestone Completion & Escrow Release Certificate',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': {
              description: 'PDF receipt bytes',
              content: { 'application/pdf': { schema: { type: 'string', format: 'binary' } } },
            },
          },
        },
      },
      '/api/v1/milestones/{id}/evidence': {
        post: {
          tags: ['Evidence'],
          summary: 'Upload tamper-evident site proof (magic-byte & active-PDF validated JPEG/PNG/WebP/PDF, chunked D1 private storage, SHA-256 hashed)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '201': { description: 'Evidence stored privately with SHA-256 hash and signed URL' },
            '403': { description: 'Client or contractor role required (mediators read-only)' },
            '409': { description: 'Milestone already released' },
            '422': { description: 'Magic-byte, extension, or active-PDF security rejection' },
          },
        },
      },
      '/api/v1/evidence/{id}/file': {
        get: {
          tags: ['Evidence'],
          summary: 'Download private evidence bytes via HMAC-signed temporary URL (15-min TTL, sandboxed CSP, PDFs as attachment)',
          parameters: [
            { name: 'id', in: 'path', required: true, schema: { type: 'integer' } },
            { name: 'exp', in: 'query', required: true, schema: { type: 'integer' } },
            { name: 'sig', in: 'query', required: true, schema: { type: 'string' } },
          ],
          responses: {
            '200': { description: 'Verified private binary file' },
            '401': { description: 'Missing, expired, or invalid HMAC signature' },
          },
        },
      },
      '/api/v1/projects/{id}/variation-orders': {
        get: {
          tags: ['ScopeGuard'],
          summary: 'List project Variation Orders with Cloudflare Workers AI Scope Guard reviews',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: { '200': { description: 'Variation orders with AI reviews' } },
        },
        post: {
          tags: ['ScopeGuard'],
          summary: 'Submit a new Variation Order and run live Cloudflare Workers AI Scope Guard analysis (status ALWAYS awaits client)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '201': { description: 'VO created in awaiting_client status with AI scope review' },
            '429': { description: 'AI analysis rate limit exceeded' },
          },
        },
      },
      '/api/v1/variation-orders/{id}/reanalyze': {
        post: {
          tags: ['ScopeGuard'],
          summary: 'Re-run Cloudflare Workers AI Scope Guard on an undecided Variation Order (client or contractor)',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'Fresh AI scope review recorded' },
            '409': { description: 'Variation order already decided' },
          },
        },
      },
      '/api/v1/variation-orders/{id}/decision': {
        post: {
          tags: ['ScopeGuard'],
          summary: 'Client-only single-decision human governance to approve or reject a Variation Order',
          parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
          responses: {
            '200': { description: 'Client VO decision recorded in immutable audit trail' },
            '403': { description: 'Client role required' },
            '409': { description: 'Variation order already decided' },
          },
        },
      },
    },
  };
}

export function renderApiDocsScript(): string {
  return `(function () {
  fetch('/api/v1/openapi.json')
    .then(function (r) { return r.json(); })
    .then(function (spec) {
      var container = document.getElementById('endpoints');
      if (!container) return;
      container.innerHTML = '';
      var groups = {};
      Object.keys(spec.paths || {}).forEach(function (path) {
        var item = spec.paths[path];
        Object.keys(item).forEach(function (method) {
          var op = item[method];
          var tag = (op.tags && op.tags[0]) || 'General';
          if (!groups[tag]) groups[tag] = [];
          groups[tag].push({ method: method.toUpperCase(), path: path, op: op });
        });
      });
      Object.keys(groups).forEach(function (tag) {
        var section = document.createElement('section');
        section.className = 'tag-group';
        var title = document.createElement('h2');
        title.className = 'tag-title';
        title.textContent = tag;
        section.appendChild(title);
        groups[tag].forEach(function (entry) {
          var card = document.createElement('div');
          card.className = 'endpoint';
          var row = document.createElement('div');
          row.className = 'ep-row';
          var badge = document.createElement('span');
          badge.className = 'method ' + entry.method;
          badge.textContent = entry.method;
          var pathEl = document.createElement('span');
          pathEl.className = 'path';
          pathEl.textContent = entry.path;
          row.appendChild(badge);
          row.appendChild(pathEl);
          card.appendChild(row);
          var sum = document.createElement('div');
          sum.className = 'summary';
          sum.textContent = entry.op.summary || '';
          card.appendChild(sum);
          var resps = document.createElement('div');
          resps.className = 'responses';
          Object.keys(entry.op.responses || {}).forEach(function (code) {
            var pill = document.createElement('span');
            pill.className = 'resp-pill';
            pill.textContent = code + ': ' + (entry.op.responses[code].description || '');
            resps.appendChild(pill);
          });
          card.appendChild(resps);
          section.appendChild(card);
        });
        container.appendChild(section);
      });
    })
    .catch(function (err) {
      var el = document.getElementById('endpoints');
      if (el) el.textContent = 'Failed to load OpenAPI spec: ' + err;
    });
})();
`;
}

export function renderApiDocsHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BuildTrust API Documentation — OpenAPI 3.1</title>
  <style>
    :root { --bg: #0f172a; --surface: #1e293b; --card: #ffffff; --ink: #0f172a; --muted: #64748b; --emerald: #059669; --border: #e2e8f0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, sans-serif; background: #f8fafc; color: var(--ink); line-height: 1.5; }
    header { background: var(--bg); color: #fff; padding: 28px 32px; border-bottom: 3px solid var(--emerald); }
    header .top { max-width: 1100px; margin: 0 auto; display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; }
    header h1 { margin: 0; font-size: 22px; letter-spacing: -0.02em; }
    header p { margin: 6px 0 0; color: #cbd5e1; font-size: 14px; max-width: 720px; }
    .btn { display: inline-flex; align-items: center; gap: 8px; background: var(--emerald); color: #fff; text-decoration: none; padding: 9px 16px; border-radius: 8px; font-weight: 600; font-size: 13px; }
    .btn-ghost { background: rgba(255,255,255,0.1); color: #fff; }
    main { max-width: 1100px; margin: 28px auto 64px; padding: 0 24px; }
    .meta-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 28px; }
    .meta-card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
    .meta-card .label { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); font-weight: 700; }
    .meta-card .val { font-size: 15px; font-weight: 700; margin-top: 4px; color: var(--ink); }
    .tag-group { margin-bottom: 24px; }
    .tag-title { font-size: 16px; font-weight: 700; margin: 0 0 10px; color: var(--bg); display: flex; align-items: center; gap: 8px; }
    .endpoint { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 6px; }
    .ep-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .method { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; font-weight: 700; padding: 3px 9px; border-radius: 6px; text-transform: uppercase; }
    .GET { background: #dbeafe; color: #1d4ed8; }
    .POST { background: #d1fae5; color: #047857; }
    .path { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13.5px; font-weight: 600; color: #0f172a; }
    .summary { font-size: 13.5px; color: #475569; }
    .responses { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 2px; }
    .resp-pill { font-size: 11.5px; background: #f1f5f9; border: 1px solid var(--border); border-radius: 999px; padding: 2px 9px; color: #334155; }
    #loading { padding: 32px; text-align: center; color: var(--muted); }
  </style>
</head>
<body>
  <header>
    <div class="top">
      <div>
        <h1>BuildTrust Edge API — OpenAPI 3.1</h1>
        <p>ISO-4217 Multi-Currency Double-Entry Renovation Escrow, Need-to-Know Confidentiality, Tamper-Evident SHA-256 Evidence Vault &amp; Cloudflare Workers AI Scope Guard.</p>
      </div>
      <div style="display:flex;gap:10px;">
        <a class="btn btn-ghost" href="/api/v1/openapi.json" target="_blank" rel="noopener noreferrer">Raw OpenAPI JSON</a>
        <a class="btn" href="/">Return to App</a>
      </div>
    </div>
  </header>
  <main>
    <div class="meta-grid">
      <div class="meta-card"><div class="label">Specification</div><div class="val">OpenAPI 3.1.0</div></div>
      <div class="meta-card"><div class="label">Authentication</div><div class="val">HS256 HttpOnly JWT + X-CSRF-Token</div></div>
      <div class="meta-card"><div class="label">Financial Safety</div><div class="val">Double-Entry + Optimistic Locks</div></div>
      <div class="meta-card"><div class="label">Webhook Defense</div><div class="val">HMAC-SHA256 + 5-Min Replay Window</div></div>
    </div>
    <div id="endpoints"><div id="loading">Loading OpenAPI 3.1 specification...</div></div>
  </main>
  <script src="/docs/api.js" defer></script>
</body>
</html>`;
}
