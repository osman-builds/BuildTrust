export type SecurityIncidentType =
  | 'security.auth_failed'
  | 'security.idor_attempt_blocked'
  | 'security.webhook_forgery_blocked'
  | 'security.malicious_upload_blocked'
  | 'security.prompt_injection_detected'
  | 'security.signed_url_tampering';

export type IncidentSeverity = 'medium' | 'high' | 'critical';

export interface SecurityIncidentInput {
  type: SecurityIncidentType;
  severity: IncidentSeverity;
  actorId?: number | null;
  projectId?: number | null;
  subjectType?: string;
  subjectId?: string | number;
  ipAddress: string;
  route: string;
  details?: Record<string, unknown>;
}

/**
 * Records a structured security incident for SIEM / Workers Logs alerting
 * and persists an immutable audit_logs entry when tied to a database context.
 * Never logs raw secrets, passwords, cookies, or untrusted raw payloads.
 */
export async function recordSecurityIncident(
  db: D1Database | undefined,
  input: SecurityIncidentInput
): Promise<void> {
  const timestamp = new Date().toISOString();
  const safeDetails = {
    severity: input.severity,
    route: input.route.slice(0, 160),
    ...input.details,
  };

  // Structured JSON security telemetry for Cloudflare Workers Logs / SIEM alerts
  console.warn(
    JSON.stringify({
      event: 'BUILDTRUST_SECURITY_INCIDENT',
      type: input.type,
      severity: input.severity,
      actor_id: input.actorId ?? null,
      project_id: input.projectId ?? null,
      route: safeDetails.route,
      timestamp,
    })
  );

  if (!db) return;

  try {
    await db
      .prepare(
        `INSERT INTO audit_logs (project_id, actor_id, action, subject_type, subject_id, ip_address, meta_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        input.projectId ?? null,
        input.actorId ?? null,
        input.type,
        input.subjectType ?? 'security',
        String(input.subjectId ?? 'system'),
        input.ipAddress || '0.0.0.0',
        JSON.stringify(safeDetails),
        timestamp
      )
      .run();
  } catch {
    // Never let telemetry persistence break the fail-closed HTTP denial response
  }
}
