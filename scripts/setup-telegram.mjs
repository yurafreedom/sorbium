// Run in the local checkout. Secrets go to Telegram for verification and to
// Wrangler over a pipe. Only the public HTTPS endpoint is committed to Git.
import {spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {readFileSync,writeFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';
import {stripVTControlCharacters} from 'node:util';

process.chdir(fileURLToPath(new URL('../',import.meta.url)));
const config = 'worker/wrangler.jsonc';
const settings = 'src/lead-endpoint.json';
const paths = [settings, 'docs/index.html'];
const childEnv = {...process.env, WRANGLER_SEND_METRICS:'false',NO_COLOR:'1'};
delete childEnv.BOT_TOKEN;
delete childEnv.ID_CHAT;
function run(program, args, {capture=false,secret}={}) {
  const result=spawnSync(program,args,{
    env:childEnv, encoding:'utf8', input:secret,
    stdio:[secret?'pipe':'inherit',capture||secret?'pipe':'inherit',secret?'pipe':'inherit']
  });
  if(result.status!==0) throw new Error(secret?'Cloudflare не принял секреты. Проверь вход через Wrangler.':'Ошибка команды '+program+' '+args[0]);
  return result.stdout?.trim() || '';
}
const git=(...args)=>run('git',args,{capture:true});
const wrangler=(args,options)=>run('npx',['--yes','wrangler@4',...args],options);
async function prompt(key) {
  if (process.env[key]?.trim()) return process.env[key].trim();
  if (!process.stdin.isTTY) throw new Error('Открой Терминал и запусти npm run telegram.');
  const silent = new Writable({write(_data,_encoding,next){next();}});
  const rl = createInterface({input:process.stdin,output:silent,terminal:true});
  rl.once('SIGINT',()=>{rl.close(); process.exit(130);});
  process.stdout.write(key+' (ввод скрыт) › ');
  try {return (await rl.question('')).trim();}
  finally { rl.close(); process.stdout.write('\n'); }
}
async function telegram(token, method, body) {
  try {
    const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{
      method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(10000)
    });
    if(!r.ok) return false;
    const data=await r.json();
    return data.ok===true && data.result?.id!=null;
  } catch {return false;}
}
async function ready(origin) {
  for(let i=0;i<12;i++){
    try {
      const r=await fetch(origin+'/health',{redirect:'error',signal:AbortSignal.timeout(3500)});
      const info=await r.json();
      if(r.ok && info.service==='sorbium-leads' && info.ready===true) return true;
    } catch {}
    await delay(2000);
  }
  return false;
}
async function main() {
  const remote=git('remote','get-url','--push','origin');
  if(!/^(https:\/\/github\.com\/|git@github\.com:)yurafreedom\/sorbium(?:\.git)?$/.test(remote) ||
      git('branch','--show-current')!=='main' || git('status','--porcelain')) {
    throw new Error('Нужна чистая ветка main в yurafreedom/sorbium. Сохрани свои изменения перед настройкой.');
  }
  if(git('ls-remote','origin','refs/heads/main').split(/\s+/)[0]!==git('rev-parse','HEAD'))
    throw new Error('Локальная main отличается от GitHub. Сначала синхронизируй её.');
  console.log('Подключаю Cloudflare Worker для Sorbium. Настройка проверит доступ без отправки тестового сообщения.');
  let who='';
  try { who=wrangler(['whoami'],{capture:true}); } catch {}
  if(!/logged in|authenticated with/i.test(who) || /not authenticated|not logged in/i.test(who)) wrangler(['login']);
  const BOT_TOKEN=await prompt('BOT_TOKEN');
  if(!/^\d+:[A-Za-z0-9_-]+$/.test(BOT_TOKEN) || !await telegram(BOT_TOKEN,'getMe',{}))
    throw new Error('Telegram не подтвердил BOT_TOKEN. Проверь токен и соединение.');
  const ID_CHAT=await prompt('ID_CHAT');
  if(!/^(?:-?\d+|@[A-Za-z][A-Za-z0-9_]{4,31})$/.test(ID_CHAT) ||
     !await telegram(BOT_TOKEN,'getChat',{chat_id:ID_CHAT}))
    throw new Error('Чат недоступен. Проверь ID_CHAT, начни диалог с ботом или добавь его в группу.');
  console.log('Проверка Telegram прошла. Разворачиваю обработчик на workers.dev…');
  const deployment=stripVTControlCharacters(wrangler(['deploy','--config',config],{capture:true}));
  const origin=deployment.match(/https:\/\/sorbium-leads-yurafreedom\.[a-z0-9-]+\.workers\.dev(?=[\s/]|$)/)?.[0];
  if(!origin) throw new Error('Wrangler не вернул адрес Worker. Проверь наличие поддомена workers.dev.');
  wrangler(['secret','bulk','--config',config],{secret:JSON.stringify({BOT_TOKEN,ID_CHAT})});
  if(!await ready(origin)) throw new Error('Worker ещё не готов. Сайт не изменён. Проверь /health и повтори команду.');
  const before=paths.map(path=>readFileSync(path));
  try {
    writeFileSync(settings,JSON.stringify({endpoint:origin+'/api/requests'},null,2)+'\n');
    run('npm',['test']);
  } catch(error) {
    paths.forEach((path,i)=>writeFileSync(path,before[i]));
    throw error;
  }
  if(git('diff','--name-only','--',...paths)){
    run('git',['commit','--only','-m','Connect the Sorbium early access form to its Telegram relay','--',...paths]);
    run('git',['push','origin','main']);
  }
  console.log('Готово. После публикации GitHub Pages проверь форму на https://sachenkolabs.tech/sorbium/#access');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
