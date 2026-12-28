# Private PostgreSQL backups

Generic, dependency-free Node.js backup code. This repository must contain no website source, database host, credentials, CA certificate, private Drive identifiers, business rows or recovery keys.

Status: deployment draft. Publishing this code does not activate backups. `BACKUP_ENABLED` defaults to unset; the workflow performs only synthetic tests until separately enabled. No successful cloud run or daily recovery objective is claimed yet.

## Security and storage

- PostgreSQL 18 client, strict CA and hostname verification (`verify-full`), channel binding when offered, a dedicated read-only role capped at one connection. Preflight rejects role memberships, object ownership, database/schema creation, temporary-object privileges, writes to tables/views/foreign tables/sequences and executable non-system security-definer routines. PostgreSQL's built-in `pg_settings` view is excluded from the relation-write check because its update interface changes the caller's permitted session settings rather than granting business-table writes.
- `pg_dump` custom-format output is encrypted directly with AES-256-GCM and gzip. Only the public CA and encrypted archive are written to the ephemeral runner. No password, key or plaintext dump file is written.
- One `BACKUP_CONFIG_JSON` Actions secret supplies the database connection, public CA, 32-byte encryption key and dedicated Google OAuth credentials. It must never be committed or printed. Configure it only after reviewing the exact permissions and destination.
- Google OAuth accepts only `https://www.googleapis.com/auth/drive.file`, covering files selected for or created by this backup app. The connected assistant's Google token is never extracted or reused. External OAuth apps left in Testing may issue refresh tokens that expire after seven days; the deployment must verify its actual publishing state and token policy.
- The dedicated app creates a separate private My Drive folder named `Private PostgreSQL encrypted backups`. Sole-owner privacy, free-space margin and uploaded checksum are verified. The original manually verified recovery bundle remains separately recoverable.
- Uploads begin with a pending marker. Only after private metadata/checksum/size readback succeeds is a hash-and-size-bound verified marker written and read back. Seven newest verified backup files created by this app are retained; pending/failed uploads cannot displace them. Older verified files move to recoverable Google Drive Trash only after a new upload is verified. Nothing is permanently deleted. Trash can still consume storage until Google removes it; the quota check reserves at least 100 MiB or twice the new backup size. Other account files can still exhaust storage.

## Operating limits

The draft uses a standard Ubuntu runner. Standard GitHub-hosted runners are currently free without monthly compute-minute charges for public repositories; private repository limits differ. This is not an uptime guarantee.

The daily draft schedule is 21:17 Asia/Taipei (13:17 UTC), away from the top of the hour. GitHub may delay or drop scheduled jobs, and may disable public-repository schedules after 60 days without repository activity. This draft does not bypass that rule or claim a proven one-day RPO. An independent freshness monitor and a reviewed maintenance arrangement are required before acceptance. No local schedule is created.

GitHub-hosted runners have changing egress addresses. Do not modify database network rules automatically, create an Aiven admin API token or disable TLS. Any source-access expansion requires a separate, exact review; it would affect the reachability of all login roles on the service, not just the backup role.

The current Ubuntu image lists PostgreSQL 16, so the enabled backup workflow installs PostgreSQL 18 client tools from the official signed PostgreSQL APT repository. No database server is installed or started. If verified installation fails, the workflow stops; do not substitute an older client or unverified download. The cloud execution, Google credentials, network access, monitoring, retention and independent restore remain unverified until exercised against a separately approved non-production database.

## Configuration structure

The single secret has fields `pg` (`host`, numeric `port`, `database`, `user`, `password`), `caPem`, `encryptionKey` (32 bytes as base64) and `google` (`clientId`, `clientSecret`, `refreshToken`). There is intentionally no real or placeholder credential bundle in this repository. Do not publish configuration examples copied from a real service.

This project does not deploy or change a production website.

## Independent freshness monitoring

The enabled workflow expects a separate `HEALTHCHECKS_PING_URL` Actions secret containing a Healthchecks.io UUID ping URL. Treat it as a credential: never commit it, put it in command arguments or publish it in logs. The monitor sends empty HTTPS POST requests only, rejects redirects, and never receives database data, backup configuration, keys or Google credentials. The monitoring secret is provided only to its own final step.

A success heartbeat requires the actual encrypted-backup step to succeed. Disabled or skipped backups and client-only tests do not produce a success signal. An enabled failed job sends a failure signal when the final step can run. An independent cron deadline must also be configured to catch jobs which never start, time out or cannot send a failure signal. Configure the expected daily UTC schedule and a suitable grace interval in the monitoring service; a reasonable initial grace is 30 minutes. Verify actual notification delivery and missed-run detection before relying on it. An outage of the monitor or email service can still delay an alert.

## Dated references and verification status

Checked 2026-12-27: [GitHub Actions pricing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [scheduled-workflow restrictions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [Ubuntu image tools](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md), [official signed PostgreSQL Ubuntu packages](https://www.postgresql.org/download/linux/ubuntu/), [Drive per-file scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), and [Google refresh-token expiration](https://developers.google.com/identity/protocols/oauth2#expiration). Provider policies can change. Synthetic tests and local PostgreSQL privilege regressions do not prove a successful hosted runner, real OAuth consent, continuing schedule delivery or a one-day recovery point.
