function notificationFor({ enabled, jobStatus, backupOutcome }) {
  if (enabled !== 'true') return null;
  if (!['success', 'failure', 'cancelled'].includes(jobStatus)
    || !['', 'success', 'failure', 'cancelled', 'skipped'].includes(backupOutcome)) {
    throw Error('MONITOR_STATE_REJECTED');
  }
  if (jobStatus === 'failure' || jobStatus === 'cancelled') return 'fail';
  return backupOutcome === 'success' ? 'success' : null;
}

async function ping(endpoint, status, send = fetch) {
  if (typeof endpoint !== 'string'
    || !/^https:\/\/hc-ping\.com\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(endpoint)
    || !['success', 'fail'].includes(status)) throw Error('MONITOR_CONFIGURATION_REJECTED');
  const url = endpoint + (status === 'fail' ? '/fail' : '');
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await send(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000) });
      await response.body?.cancel();
      if (response.ok) return;
    } catch { /* Raw network errors can contain the capability URL. */ }
  }
  throw Error('MONITOR_DELIVERY_FAILED');
}

async function notify(env, send) {
  const status = notificationFor({ enabled: env.BACKUP_ENABLED,
    jobStatus: env.BACKUP_JOB_STATUS, backupOutcome: env.BACKUP_STEP_OUTCOME });
  if (status === null) return null;
  await ping(env.HEALTHCHECKS_PING_URL, status, send);
  return status;
}
module.exports = { notificationFor, ping, notify };
if (require.main === module) notify(process.env)
  .then(status => console.log(status === null ? 'Monitoring skipped.' : 'Backup monitoring signal delivered.'))
  .catch(() => { console.error('Backup monitoring could not be completed.'); process.exitCode = 1; });
