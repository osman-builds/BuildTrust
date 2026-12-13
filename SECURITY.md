# Security Policy & Incident Response

## Reporting a Vulnerability

If you discover a security vulnerability in BuildTrust, please report it responsibly via private security advisory on GitHub (**Security → Advisories → Report a vulnerability**) rather than opening a public issue.

Please include:
- A clear description of the issue and affected endpoint or component
- Steps to reproduce or proof-of-concept request
- Potential impact assessment

We aim to acknowledge reports within 24 hours and remediate confirmed Critical/High issues within 72 hours.

## Secret Management & Rotation

- All runtime cryptographic secrets (`SESSION_SECRET`, `MOCKPAY_WEBHOOK_SECRET`, `EVIDENCE_SIGNING_SECRET`) are injected strictly via environment secrets and fail closed if missing, shorter than 32 characters, or set to a template value.
- **Immediate Session Invalidation / Key Rotation:** Rotating `SESSION_SECRET` immediately invalidates all active session JWTs and CSRF tokens across all edge nodes. Rotating `EVIDENCE_SIGNING_SECRET` immediately invalidates all outstanding temporary signed media URLs.

## Incident Response Runbook

1. **Detection:** Security events (`security.auth_failed`, `security.idor_attempt_blocked`, `security.webhook_forgery_blocked`, `security.malicious_upload_blocked`, `security.prompt_injection_detected`, `security.signed_url_tampering`) are emitted as structured JSON telemetry (`BUILDTRUST_SECURITY_INCIDENT`) and recorded in the immutable audit trail.
2. **Containment:** Rotate compromised secrets via the hosting platform secret manager, revoke affected sessions, and tighten WAF/rate-limiting rules at the edge.
3. **Eradication & Recovery:** Patch the root cause, add a permanent regression test in the automated security suite, verify all CI gates pass, and deploy.
4. **Post-Incident Review:** Audit timeline logs, verify financial ledger balance invariants, and document preventive controls.
