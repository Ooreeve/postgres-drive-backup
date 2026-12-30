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

The scheduler checks every hour at minute 17 UTC, away from the top of the hour. A new backup is due when there is no verified archive for this database/key or the newest one is at least 12 hours old. Hourly checks provide repeated opportunities after a delayed, missing or failed trigger; they do not make GitHub a reliable clock. A fresh backup skips PostgreSQL client installation and dumping. Manual dispatch can set `force_backup=true` for an explicit recovery rehearsal.

Freshness is read-only: it verifies the private folder, the archive's owner-only metadata, size, ciphertext checksum, verified marker and a database/key binding. Old unbound archives, pending uploads, future timestamps and mismatched metadata cannot suppress a new backup. The binding is a SHA-256 digest of the destination identifiers and a digest of the random encryption key; passwords and key material are never written to file metadata or logs. A failed freshness check fails the job and sends a failure signal; it is never treated as a healthy skip. Only an actual newly verified backup sends a success heartbeat. The seven newest verified recovery points for the current database/key binding remain retained. Other bindings, old unbound archives and recovery files are preserved; they cannot be displaced by another database's backups. A missing binding or last-minute binding change stops retention. For each binding; with approximately two backups daily this is roughly three days, not a promise of seven days.

GitHub may delay or drop scheduled jobs, and may disable public-repository schedules after 60 days without repository activity. This project does not bypass that rule or claim a guaranteed one-day RPO. Use an independent 18-hour freshness timeout plus 30-minute grace, measured from the last actual successful backup. This gives warning before approximately one day's data is at risk. A reviewed maintenance arrangement is still required before production acceptance. No local schedule is created.

GitHub-hosted runners have changing egress addresses. Do not modify database network rules automatically, create an Aiven admin API token or disable TLS. Any source-access expansion requires a separate, exact review; it would affect the reachability of all login roles on the service, not just the backup role.

The current Ubuntu image lists PostgreSQL 16, so the enabled backup workflow installs PostgreSQL 18 client tools from the official signed PostgreSQL APT repository. No database server is installed or started. If verified installation fails, the workflow stops; do not substitute an older client or unverified download. The cloud execution, Google credentials, network access, monitoring, retention and independent restore remain unverified until exercised against a separately approved non-production database.

## Configuration structure

The single secret has fields `pg` (`host`, numeric `port`, `database`, `user`, `password`), `caPem`, `encryptionKey` (32 bytes as base64) and `google` (`clientId`, `clientSecret`, `refreshToken`). There is intentionally no real or placeholder credential bundle in this repository. Do not publish configuration examples copied from a real service.

This project does not deploy or change a production website.

## Independent freshness monitoring

The enabled workflow expects a separate `HEALTHCHECKS_PING_URL` Actions secret containing a Healthchecks.io UUID ping URL. Treat it as a credential: never commit it, put it in command arguments or publish it in logs. The monitor sends empty HTTPS POST requests only, rejects redirects, and never receives database data, backup configuration, keys or Google credentials. The monitoring secret is provided only to its own final step.

A success heartbeat requires the actual encrypted-backup step to succeed. Disabled or skipped backups, successful freshness-only checks and client-only tests do not produce a success signal. An enabled failed job sends a failure signal when the final step can run. An independent elapsed-time deadline must also be configured to catch jobs which never start, time out or cannot send a failure signal. Configure an 18-hour period and 30-minute grace in the monitoring service. Verify actual notification delivery and missed-run detection before relying on it. An outage of the monitor or email service can still delay an alert.

## Dated references and verification status

Checked 2026-12-27: [GitHub Actions pricing](https://docs.github.com/en/billing/concepts/product-billing/github-actions), [scheduled-workflow restrictions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule), [Ubuntu image tools](https://github.com/actions/runner-images/blob/main/images/ubuntu/Ubuntu2404-Readme.md), [official signed PostgreSQL Ubuntu packages](https://www.postgresql.org/download/linux/ubuntu/), [Drive per-file scopes](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), and [Google refresh-token expiration](https://developers.google.com/identity/protocols/oauth2#expiration). Provider policies can change. Synthetic tests and local PostgreSQL privilege regressions do not prove a successful hosted runner, real OAuth consent, continuing schedule delivery or a one-day recovery point.
## Independent recovery check

The manual `restore.yml` workflow uses the existing backup secret and a fresh standard Ubuntu 26.04 runner. The backup schedule remains on Ubuntu 24.04; recovery uses the newer image to test matching collation libraries rather than weakening the compatibility guard. Supply the successful backup run ID and the full reviewed commit SHA that produced it. Both values are public; never put credentials, Drive identifiers or private data in workflow inputs.

Recovery requires the successful actual backup step, exactly one verified archive in that run's time window, private owner-only Drive metadata before and after download, matching size and SHA-256, and authenticated AES-GCM decryption before archive execution. Restore mode never uploads, prunes, creates folders or changes Drive permissions.

The temporary PostgreSQL 18 server runs without TCP listeners in a private Unix socket directory. Local socket authentication is confined to the runner's owner; the source connection still requires hostname/CA TLS verification and the read-only backup role. Database secrets are not passed to the restored server. Plaintext archives are not saved to disk and no data artifacts are published.

The workflow compares all public table row multisets without parsing numeric values, catalog definitions and full schema-only dumps (including enums, functions, triggers, policies and partitions), validated foreign keys, next sequence values, and database/custom collation runtime versions. A version mismatch fails the check even if data restored. Source comparison runs sequentially; concurrent source writes can cause a safe mismatch, so use a quiescent rehearsal database. This check does not verify portable passphrase recovery, website login flows, ongoing daily delivery, or application compatibility. The server is stopped and owned temporary files removed before reporting success; the ephemeral runner is discarded on job timeout or cancellation.

Catalog comparison preserves visible column order while normalizing physical position gaps left by dropped columns, which pg_dump does not recreate. Reordered columns, changed types, other catalog differences and full schema dump differences still fail verification.

Recovery also extracts PostgreSQL18 and a strict ICU76/XML/LDAP library allowlist from one digest-pinned official `postgres:18.7-trixie` image. The container is never started, receives no credentials, has no networking, and is removed with its empty anonymous volumes. Copied binaries execute as the unprivileged runner using Ubuntu26's own glibc/locale data. Core libc, loaders and unrelated vendor libraries cannot enter the selected library directory. This public runtime contains no database data and disappears with the ephemeral runner.

A private socket-only synthetic probe must report the expected database/collation versions before the step containing backup credentials can start. The existing final live source-versus-restore version guard still applies; matching a probe does not waive data, schema or collation checks. The fixed runtime requires revalidation after provider or library changes and is not a promise of future compatibility. The daily backup workflow remains unchanged.
