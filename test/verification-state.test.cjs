const test=require('node:test');const assert=require('node:assert/strict');const {retentionPlan}=require('../policy.cjs');
function file(i,verified=true){const date='2030-01-'+String(i+1).padStart(2,'0');return {id:'backup'+i,name:'pg-backup-'+date+'T00-00-00.000Z.dump.aes256gcm',createdTime:date+'T00:00:00.000Z',size:'1234',sha256Checksum:'a'.repeat(64),appProperties:{purpose:'encrypted-pg-backup-v1',verification:verified?'verified':'pending',verifiedSha256:verified?'a'.repeat(64):'',verifiedSize:verified?'1234':''}};}
test('failed readback uploads cannot displace seven previously verified backups',()=>{const originals=Array.from({length:7},(_,i)=>file(i));const pending=Array.from({length:8},(_,i)=>file(i+10,false));assert.deepEqual(retentionPlan([...originals,...pending]),[]);});
test('a changed checksum after verification aborts retention',()=>{const changed=file(0);changed.sha256Checksum='b'.repeat(64);assert.throws(()=>retentionPlan([changed]));});
test('a changed size after verification aborts retention',()=>{const changed=file(0);changed.size='999';assert.throws(()=>retentionPlan([changed]));});
module.exports={file};
