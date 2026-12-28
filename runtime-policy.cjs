const fs=require('node:fs');const os=require('node:os');const path=require('node:path');const {fail}=require('./policy.cjs');
const officialImage='docker.io/library/postgres:18.7-trixie@sha256:07315615d76e42127d2030b527f049d8a0af49e64f2b6fe6fcde26f9ce4bf786';
const libraryName=/^(?:libicu(?:data|i18n|io|test|tu|uc)\.so\.76(?:\.\d+)*|libxml2\.so\.2(?:\.\d+)*|lib(?:ldap|lber)\.so\.2(?:\.\d+)*)$/;
function runtimePaths(root){
 if(typeof root!=='string'||!path.isAbsolute(root)||!/^pg-recovery-runtime-[A-Za-z\d]{6,}$/.test(path.basename(root)))fail('RUNTIME_PATH_REJECTED');
 let actual,base;try{actual=fs.realpathSync(root);base=fs.realpathSync(os.tmpdir());}catch{fail('RUNTIME_PATH_REJECTED');}
 if(actual!==path.resolve(root)||path.dirname(actual)!==base||fs.lstatSync(root).isSymbolicLink())fail('RUNTIME_PATH_REJECTED');
 const dir=fs.statSync(root);if(typeof process.getuid==='function'&&(dir.uid!==process.getuid()||(dir.mode&0o077)!==0))fail('RUNTIME_OWNER_REJECTED');
 const binary=path.join(root,'usr/lib/postgresql/18/bin'),libraries=path.join(root,'libraries'),marker=path.join(root,'runtime-image.txt');
 try{
  for(const file of [marker,...['postgres','initdb','pg_ctl','psql','createdb','pg_restore','pg_dump'].map(p=>path.join(binary,p))]){const s=fs.lstatSync(file);if(!s.isFile()||s.isSymbolicLink()||typeof process.getuid==='function'&&(s.uid!==process.getuid()||(s.mode&0o022)!==0))fail('RUNTIME_FILE_REJECTED');}
  if(fs.readFileSync(marker,'utf8').trim()!==officialImage)fail('RUNTIME_IMAGE_REJECTED');
  const share=path.join(root,'usr/share/postgresql');for(const name of ['postgres.bki','postgresql.conf.sample','pg_hba.conf.sample','pg_ident.conf.sample']){const file=path.join(share,'18',name),resolved=fs.realpathSync(file),s=fs.statSync(file);if(!resolved.startsWith(share+path.sep)||!s.isFile()||typeof process.getuid==='function'&&(s.uid!==process.getuid()||(s.mode&0o022)!==0))fail('RUNTIME_SHARE_REJECTED');}
  if(fs.realpathSync(binary)!==binary||fs.realpathSync(libraries)!==libraries)fail('RUNTIME_PATH_REJECTED');
  const names=fs.readdirSync(libraries);if(!names.length||names.length>80||names.some(n=>!libraryName.test(n)))fail('RUNTIME_LIBRARY_REJECTED');
  for(const n of names){const f=path.join(libraries,n),s=fs.lstatSync(f);if(!s.isFile()&&!s.isSymbolicLink())fail('RUNTIME_LIBRARY_REJECTED');if(s.isSymbolicLink()){const target=fs.readlinkSync(f);if(path.basename(target)!==target||!libraryName.test(target)||!names.includes(target))fail('RUNTIME_LIBRARY_REJECTED');}const resolved=fs.realpathSync(f),v=fs.statSync(f);if(path.dirname(resolved)!==libraries||typeof process.getuid==='function'&&(v.uid!==process.getuid()||(v.mode&0o022)!==0))fail('RUNTIME_LIBRARY_REJECTED');}
  for(const n of ['libicudata.so.76','libicui18n.so.76','libicuuc.so.76'])if(!names.includes(n))fail('RUNTIME_LIBRARY_REJECTED');
 }catch(e){if(e.safeCode)throw e;fail('RUNTIME_FILE_REJECTED');}
 return {root,binary,libraries};
}
function runtimeEnvironment(base,root){if(root===undefined)return {...base};const p=runtimePaths(root);return {...base,RESTORE_RUNTIME_ROOT:p.root,LD_LIBRARY_PATH:p.libraries};}
module.exports={runtimePaths,runtimeEnvironment,officialImage};
if(require.main===module){try{if(process.argv[2]==='--image')console.log(officialImage);else if(process.argv[2]==='--verify'&&process.argv[3]){runtimePaths(process.argv[3]);console.log('Pinned official recovery runtime verified.');}else fail('RUNTIME_ARGUMENT_REJECTED');}catch(e){console.error(e.safeCode||'RUNTIME_VALIDATION_FAILED');process.exitCode=1;}}
