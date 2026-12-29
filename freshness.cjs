const crypto=require('node:crypto');const fs=require('node:fs');
const {validateConfig,fail}=require('./policy.cjs');
const MAX_BACKUP_AGE_MS=12*60*60*1000;
function backupBinding(c){return crypto.createHash('sha256').update(JSON.stringify({host:c.pg.host,port:c.pg.port,database:c.pg.database,user:c.pg.user,key:crypto.createHash('sha256').update(Buffer.from(c.encryptionKey,'base64')).digest('hex')})).digest('hex');}
function backupDue(file,now=Date.now()){if(!Number.isFinite(now))fail('FRESHNESS_CLOCK_INVALID');const created=Date.parse(file?.createdTime);return !Number.isFinite(created)||created>now||now-created>=MAX_BACKUP_AGE_MS;}
function selectFreshBackup(files,binding,now=Date.now()){
 if(!Array.isArray(files)||!/^[a-f0-9]{64}$/.test(binding)||!Number.isFinite(now))fail('FRESHNESS_INPUT_INVALID');
 return files.filter(f=>f.appProperties?.backupBinding===binding&&f.appProperties.purpose==='encrypted-pg-backup-v1'&&f.appProperties.verification==='verified'&&/^[A-Za-z0-9_-]{1,200}$/.test(f.id||'')&&/^pg-backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.\d{3}Z\.dump\.aes256gcm$/.test(f.name||'')&&Number.isFinite(Date.parse(f.createdTime))&&Date.parse(f.createdTime)<=now&&/^[a-f0-9]{64}$/.test(f.sha256Checksum||'')&&f.appProperties.verifiedSha256===f.sha256Checksum&&/^[1-9]\d*$/.test(f.size||'')&&Number(f.size)<=256*1024*1024&&f.appProperties.verifiedSize===f.size).sort((a,b)=>Date.parse(b.createdTime)-Date.parse(a.createdTime))[0]||null;
}
async function check(env=process.env,makeDrive,now=Date.now()){
 if(env.BACKUP_ENABLED!=='true')return {due:false,reason:'disabled'};
 if(env.BACKUP_FORCE==='true')return {due:true,reason:'forced'};
 const raw=env.BACKUP_CONFIG_JSON;if(!raw||raw.length>32000)fail('CONFIG_MISSING');let c;try{c=JSON.parse(raw);}catch{fail('CONFIG_INVALID');}validateConfig(c,env);
 const drive=(makeDrive||require('./drive.cjs').createDrive)({google:c.google});const latest=await drive.latestVerifiedBackup(backupBinding(c),now);
 return {due:backupDue(latest,now),reason:latest?(backupDue(latest,now)?'stale':'verified_fresh'):'no_verified_bound_backup'};
}
module.exports={MAX_BACKUP_AGE_MS,backupBinding,backupDue,selectFreshBackup,check};
if(require.main===module)check().then(result=>{if(!process.env.GITHUB_OUTPUT)fail('WORKFLOW_OUTPUT_MISSING');fs.appendFileSync(process.env.GITHUB_OUTPUT,'backup_due='+String(result.due)+'\n');console.log(result.due?'Backup is due.':'Recent verified backup is fresh; no new backup or success heartbeat.');}).catch(e=>{console.error(typeof e.safeCode==='string'&&/^[A-Z_]{1,60}$/.test(e.safeCode)?e.safeCode:'FRESHNESS_CHECK_FAILED');process.exitCode=1;});
