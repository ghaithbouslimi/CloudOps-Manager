import {randomBytes} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
if (existsSync('.env')) { console.log('.env already exists; preserved.'); process.exit(0); }
const secret=()=>randomBytes(24).toString('hex');
const db=secret();
let env=readFileSync('.env.example','utf8').replaceAll('REPLACE_WITH_RANDOM_PASSWORD',db).replace('REPLACE_WITH_AT_LEAST_32_RANDOM_CHARACTERS',secret());
for(const role of ['ADMIN','DEVOPS','VIEWER']) env=env.replace(`DEMO_${role}_PASSWORD=${db}`,`DEMO_${role}_PASSWORD=${secret()}`);
writeFileSync('.env',env,{mode:0o600});
console.log('Created ignored .env with independent random demonstration passwords. Read it locally to sign in.');
