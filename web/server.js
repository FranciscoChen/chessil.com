// nodejs libraries
const http = require('http');
const https = require('https');
const fs = require('fs');
var path = require("path");
const zlib = require('zlib');
const crypto = require('crypto');
const querystring = require('querystring');
const observability = require('../observability');
const renderPage = require('./render-page');
const botCatalog = require('../bots/catalog');
const { configuredRegions, chooseRegion } = require('./game-regions');

// Using Redis as Sessions database
const Redis = require("ioredis");
const redis = new Redis();
const redisSub = new Redis();
const lobbyChannel = 'lobby:started';
const notifyGlobalChannel = 'notify:global';
const notifyUserChannelPrefix = 'notify:user:';

// Using PostgreSQL as main database for storing information about: users, game seeks, game data, etc.
const pg = require("pg");
const config = require("../config.json");

// const conString = 'postgres://user:password@host:port/db?sslmode=require'
const conString = config.shared.postgresUrl;
const lobbyTimeControls = ['1+0', '3+0', '3+2', '5+0', '10+0', '15+10'];
const lobbyDb = new pg.Pool({ connectionString: conString, max: 10, connectionTimeoutMillis: 5000, statement_timeout: 5000 });
lobbyDb.on('error', err => console.error('lobby database error', err));

// Password complexity calculator
const zxcvbn = require('zxcvbn');
// Argon2id password hashing
const argon2 = require('argon2');

// To check for and limit user input
const usernameregex = new RegExp('^[a-zA-Z][a-zA-Z0-9_-]*[a-zA-Z0-9]$')
const gameidregex = new RegExp('^[a-zA-Z0-9]{9}$')
const randidregex = new RegExp('^[1234567890abcdef]{32}$')
const isodateregex = new RegExp('^[0-9]{4}-[0-9]{2}-[0-9]{2}$')

// The IPs of one or more websocket servers
const websocketserver = config.web.websocketServerIps;

// This could be a very long random string, but it has to match in both the web server and the websocket server. For example:
// const websocketpassword = '4n729fm8dwyb475tynferh7w8qb7qwnrhmfx4362trgb627f3yg4n2f67svgb26734gnfb6weuysdf4738pzn1'
const websocketpassword = config.shared.websocketPassword;

const domainname = config.web.domainName;
const trainingApi = require('./training-api').createTrainingApi({ db: lobbyDb, origin: domainname });
const authRateLimits = config.web.authRateLimits;
const gameRegions = configuredRegions(config);
const gameServerHost = config.engine.gameHost;
const gameServerAuthToken = config.shared.gameServerAuthToken;
const lobbyWatchers = new Map();
const liveRedis = require('../shared/lobby-redis')(config);
const lobbyIndex = require('./lobby-index')({client:liveRedis,db:lobbyDb,notify:notifyLobbyWatchers});
const lobbyStreams=new Set();
const liveStream=require('./live-stream')({index:lobbyIndex});
const gameMenu = require('./game-menu')({db:lobbyDb,index:lobbyIndex,redis:liveRedis,rateRedis:redis,join:joinLobbyGame,create:createLobbyGame,notify:publishUserNotification});
const gameStarts = require('./game-starts')({db:lobbyDb,start:startGameOnServer,notify:notifyLobbyWatchers,publish:publishUserNotification});

const developmentGames = require('./development-games').schedule({db:lobbyDb, regions:gameRegions, start:gameStarts.run,
  exists:(region, gameid)=>new Promise((resolve,reject)=>{
    const req=https.request({method:'POST',hostname:region.host,path:'/game',headers:{authorization:gameServerAuthToken,'x-real-ip':gameServerAuthIp,gn:gameid}},res=>{
      res.resume();
      resolve(res.statusCode===404?false:res.statusCode===200?true:null);
    });
    req.on('error',reject);
    req.setTimeout(3000,()=>req.destroy(Error('Development game status timed out')));
    req.end();
  }), enabled:false /* Show now runs under fastchess on the engine host. */, control:config.web.developmentTimeControl});

function getGameServerAuthIp() {
  const entries = Object.entries(config.game.myServers || {});
  for (var i = 0; i < entries.length; i++) {
    if (entries[i][1] === 'http') {
      return entries[i][0];
    }
  }
  if (entries.length === 0) {
    throw new Error('Missing config.game.myServers entries');
  }
  throw new Error('Missing http entry in config.game.myServers');
}

const gameServerAuthIp = getGameServerAuthIp();

const languages = {
  en: true,
  es: true,
  zh: true,
}

// Maintenance mode switch
const maintenance = config.web.maintenance;
// The IPs that are allowed when server is down for maintenance
const maintenanceips = config.web.maintenanceIps;

// This is the root directory of the website, everything inside here could be requested
// The name of the folder, which must be in the same directory as this file (server.js)
var folder = 'web'
var dir = path.join(__dirname, folder)

// This port is closed to the outside, but connected to our nginx instance
const envPort = parseInt(process.env.PORT || '', 10);
const port = Number.isFinite(envPort) ? envPort : config.web.port;
const obs = observability.createObserver('web');
obs.installProcessHandlers();

redisSub.subscribe(lobbyChannel, (err) => {
  if (err) {
    obs.log('error', 'lobby_subscribe_error', { error: err && err.stack ? err.stack : String(err) });
  }
});

redisSub.on('message', (channel, message) => {
  if (channel !== lobbyChannel) return;
  if (typeof message !== 'string' || message.length === 0) return;
  try {
    const event = message[0] === '{' ? JSON.parse(message) : { gameid: message, finished: false };
    if (gameidregex.test(event.gameid)) notifyLobbyWatchers(event.gameid, false, event.finished === true);
  } catch (error) { console.error('Invalid lobby event:', error); }
});

// The mime types of files that can be served, and which ones are to be gzipped or cached. It is limited on purpose and can be expanded as needed
const mime = require('./mime.js')

process.chdir(dir);

if (!authRateLimits || !authRateLimits.register || !authRateLimits.login || !authRateLimits.registered || !authRateLimits.logout) {
  throw new Error('Missing authRateLimits config');
}

var server = http.createServer(function (req, res) {

  if (maintenance === true) {
    if (typeof req.headers['x-real-ip'] === 'undefined') {
      res.writeHead(503, { "Content-Type": "text/html" });
      res.end();
      return;
    } else {
      if (typeof maintenanceips[req.headers['x-real-ip']] === 'undefined') {
        res.writeHead(503, { "Content-Type": "text/html" });
        res.end();
        return;
      }
    }
  }

  var filename;
  var url = req.url;
  var endOfPath = url.indexOf("?");
  if (endOfPath > -1) {
    url = url.substr(0, endOfPath);
  }

  try {
    url = decodeURI(url);
  } catch (e) {
    console.log(e, url)
    res.writeHead(400, { "Content-Type": "text/html" });
    res.end();
    return;
  }

  /// Redirect dirs to index.html.
  if (url.slice(-1) === '/') {
    url += 'index.html'
  }

  filename = path.join(dir, url);

  /// Make sure that the request is within the allowed directory.
  if (url.indexOf("..") !== -1 || url.substr(0, 1) !== "/" || path.relative(dir, filename).indexOf("..") !== -1) {
    return false;
  }

  /// Redirect no extension url paths to index.html.
  var ext = path.extname(filename);
  if (ext.length === 0) {
    filename += '/index.html'
    ext = '.html'
  }

  // user-agent can get big, up to 8k with nginx header limits. If stored on a 2GB memory system, the maximum is 250000 user-agents
  // truncating user-agent to 255 characters gives way to 32 times 250000 user-agents
  var useragent = sanitizeUserAgent(req.headers['user-agent'])
  // If ip changes, and user-agent is the same, check that geographical area or country is the same
  var cookie = req.headers['cookie'];
  // The sessionid must always be of length 32 (16 random bytes as hex string)
  var sessionid;
  var sessiondata;
  /* var sessionparams = {
     //u means userid, if it's n it's anon
     userid:'n',
     //t means theme, l for light and d for dark theme
     theme:'l',
     //l means language, en for english, es for spanish... ISO code 2
     lang:'en',
     //unix timestamp of when the cookie was set in redis
     created:1,
     useragent:'',
   };*/
  const resHeaders = require('./isolation')(req.url);
  if (req.method === 'GET' && /^\/show(?:\?|$)/.test(req.url)) {
    const run = new URL(req.url,'http://localhost').searchParams.get('run');
    res.writeHead(302,{Location:'/en/database?series=show'+(run ? '&run='+encodeURIComponent(run) : '')});
    return res.end();
  }
  if (req.method === 'GET' && /^\/api\/show(?:\/runs|\/\d{1,6}\.pgn)?(?:\?.*)?$/.test(req.url))
    return require('./show').serve(lobbyDb,req,res,resHeaders);


  if (req.url === '/websocket' && req.method === 'POST') {
    wsauth(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }

  if (typeof cookie === 'undefined') {
    // No cookies, so set the s cookie for session id
    newsession(filename, mime, ext, res, req, resHeaders, sessiondata)
  } else {
    //  37.181.67.5 1 l en 1695652108 Flamerare Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/117.0.0.0 Safari/537.36
    // Check that the cookie is normal and not forged. 16 bytes at 2 hex chars per byte plus the s= cookie name assignment results in length 34
    if (cookie.length === 34 && cookie.slice(0, 2) === 's=') {
      sessionid = cookie.slice(2)
      // Check the sessionid with Redis, if found or not. Proceed as normal in each case
      redis.get(sessionid, (err, result) => {
        if (err) {
          console.error(err);
        } else {
          if (result === null) {
            // Not found or expired session id
            newsession(filename, mime, ext, res, req, resHeaders, sessiondata)
          } else {
            // In case sessionid is found on redis
            sessiondata = parseSessionData(result)
            if (!sessiondata) {
              newsession(filename, mime, ext, res, req, resHeaders, sessiondata)
              return
            }
            if (Math.floor(Date.now() / 1000) - sessiondata[4] > 31536000) {
              // Hard limit absolute timeout of 1 year
              newsession(filename, mime, ext, res, req, resHeaders, sessiondata)
            } else {
              // Idle timeout 1 week
              redis.expire(sessionid, '604800', (err, result) => { if (err) { console.error(err) } })
              if (req.headers['x-real-ip'] === sessiondata[0]) {
                // Same IP, same cookie - serve normally as that user or as n (nn, noname, anon)
                route(filename, mime, ext, res, req, resHeaders, sessiondata) //use sessiondata[1] which is the user id, to customise the html dynamically
              } else {
                // Different IP, same cookie - cookie theft or dynamic IP reassignment?
                if (useragent === sessiondata[6]) {
                  // If same user agent, assuming dynamic IP case, but can be further checked to be in the same location or country
                  route(filename, mime, ext, res, req, resHeaders, sessiondata) //use sessiondata[1] which is the user id, to customise the html dynamically
                } else {
                  // Different IP, different user agent, same cookie - cookie theft most probably! Set new cookie
                  newsession(filename, mime, ext, res, req, resHeaders, sessiondata)
                }
              }
            }
          }
        }
      });
    } else {
      //console.log('Bad or forged cookie');
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
    }
  }
})

server.listen(port);
obs.log('info', 'server_listen', { port: port });

server.on('error', function (e) {
  obs.count('server_error');
  obs.log('error', 'server_error', { error: e && e.stack ? e.stack : String(e) });
});

let shuttingDown = false;

function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  obs.log('info', 'shutdown_start', { reason: reason });

  server.close(() => {
    obs.log('info', 'shutdown_server_closed', {});
  });

  lobbyWatchers.forEach((watchers) => {
    watchers.forEach((entry) => {
      clearInterval(entry.keepalive);
      try {
        entry.res.write('data: ' + JSON.stringify({ shutdown: true }) + '\n\n');
      } catch (e) {}
      entry.res.end();
    });
  });
  lobbyWatchers.clear();
  developmentGames.stop();
  gameStarts.stop();
  for(const res of lobbyStreams)res.end();
  liveStream.close();lobbyIndex.stop();liveRedis.disconnect();
  lobbyDb.end().catch(err => console.error('lobby database shutdown error', err));

  redisSub.unsubscribe(lobbyChannel, () => {
    redisSub.quit().catch(() => {});
  });
  redis.quit().catch(() => {});

  setTimeout(() => {
    obs.log('info', 'shutdown_forced_exit', {});
    process.exit(0);
  }, 30000);
}

process.on('SIGTERM', () => shutdown('sigterm'));
process.on('SIGINT', () => shutdown('sigint'));

function sanitizeUserAgent(useragent) {
  if (typeof useragent !== 'string') {
    return ''
  }
  return useragent.replace(/[\r\n]/g, ' ').slice(0, 255)
}

function logAuthEvent(event, req, details) {
  const entry = {
    ip: req.headers['x-real-ip'],
    ua: sanitizeUserAgent(req.headers['user-agent']),
    session: typeof req.headers['cookie'] === 'string' ? req.headers['cookie'].slice(2) : '',
  }
  if (details && typeof details === 'object') {
    Object.keys(details).forEach((key) => {
      entry[key] = details[key]
    })
  }
  obs.log('info', 'auth_' + event, entry)
}

function applyAuthRateLimit(action, req, res, resHeaders, callback) {
  const limit = authRateLimits[action];
  const ip = req.headers['x-real-ip'];
  const key = 'rl:auth:' + action + ':' + ip;
  redis.incr(key, (err, count) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.error(err);
      return;
    }
    if (count === 1) {
      redis.expire(key, limit.windowSec, (expireErr) => {
        if (expireErr) {
          console.error(expireErr);
        }
      });
    }
    if (count > limit.max) {
      logAuthEvent('rate_limit', req, { action: action });
      res.writeHead(429, { "Content-Type": "text/html" });
      res.end();
      return;
    }
    callback();
  });
}

function setSessionProps(sessiondata) {
  sessiondata.ip = sessiondata[0]
  sessiondata.userid = sessiondata[1]
  sessiondata.theme = sessiondata[2]
  sessiondata.lang = sessiondata[3]
  sessiondata.created = sessiondata[4]
  sessiondata.username = sessiondata[5]
  sessiondata.useragent = sessiondata[6] || ''
  return sessiondata
}

function getUserRole(userid, callback) {
  if (!userid || userid === '0') return callback(null, 0)
  var client = new pg.Client(conString)
  client.connect()
  client.query('SELECT role FROM users WHERE id = $1', [userid], (err, response) => {
    client.end()
    if (err) return callback(err)
    if (response.rows.length !== 1) return callback(null, 0)
    return callback(null, Number(response.rows[0].role) || 0)
  })
}

function denyAdmin(res, responseType) {
  if (responseType === 'json') {
    res.writeHead(403, { "Content-Type": "application/json" })
    res.end(JSON.stringify({ error: 'admin_only' }))
  } else {
    res.writeHead(403, { "Content-Type": "text/html" })
    res.end()
  }
}

function requireAdmin(sessiondata, req, res, responseType, callback) {
  if (!sessiondata || sessiondata[1] === '0') {
    logAuthEvent('admin_reject', req, { reason: 'not_logged_in' })
    return denyAdmin(res, responseType)
  }
  getUserRole(sessiondata[1], (err, role) => {
    if (err) {
      res.writeHead(500, { "Content-Type": responseType === 'json' ? "application/json" : "text/html" })
      res.end(responseType === 'json' ? JSON.stringify({ error: 'db_error' }) : '')
      return
    }
    if (role !== 2) {
      logAuthEvent('admin_reject', req, { reason: 'not_admin', userid: sessiondata[1] })
      return denyAdmin(res, responseType)
    }
    callback()
  })
}

function buildSessionData(ip, userid, theme, lang, created, username, useragent) {
  const sessiondata = [ip, userid, theme, lang, created, username, useragent || '']
  return setSessionProps(sessiondata)
}

function parseSessionData(raw) {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null
  }
  if (raw[0] !== '{') {
    return null
  }
  try {
    const parsed = JSON.parse(raw)
    return buildSessionData(
      parsed.ip || '',
      parsed.userid || '0',
      parsed.theme || 'n',
      parsed.lang || 'en',
      parsed.created || '0',
      parsed.username || 'u',
      sanitizeUserAgent(parsed.useragent || '')
    )
  } catch (err) {
    console.error(err)
    return null
  }
}

function serializeSessionData(sessiondata) {
  return JSON.stringify({
    ip: sessiondata[0] || sessiondata.ip || '',
    userid: sessiondata[1] || sessiondata.userid || '0',
    theme: sessiondata[2] || sessiondata.theme || 'n',
    lang: sessiondata[3] || sessiondata.lang || 'en',
    created: sessiondata[4] || sessiondata.created || '0',
    username: sessiondata[5] || sessiondata.username || 'u',
    useragent: sessiondata[6] || sessiondata.useragent || ''
  })
}

function storeSessionData(sessionid, sessiondata, callback) {
  redis.set(sessionid, serializeSessionData(sessiondata), 'EX', '604800', callback)
}

function newsession(filename, mime, ext, res, req, resHeaders, sessiondata) {
  crypto.randomBytes(16, (err, buf) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.log(err);
    } else {
      var sessionid = buf.toString('hex')
      var useragent = sanitizeUserAgent(req.headers['user-agent'])
      // Ensure it is a new id, not in use
      redis.get(sessionid, (err, result) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          console.error(err);
        } else {
          if (result === null) {
            const oldcookie = req.headers['cookie']
            if (typeof oldcookie !== 'undefined') {
              const oldsessionid = oldcookie.slice(2)
              var client = new pg.Client(conString);
              client.connect();
              // Will disrupt seeks in the unlikely event of a cookie theft
              client.query('DELETE FROM seeks WHERE sessionid = $1', [oldsessionid], (err, response) => {
                if (err) { console.log(err); }
                client.query('DELETE FROM connections WHERE sessionid = $1', [oldsessionid], (err, response) => {
                  if (err) { console.log(err); }
                  client.end()
                  resHeaders["Set-Cookie"] = "s=" + sessionid + '; Domain=.chessil.com; Max-Age=31536000; HttpOnly; Path=/; Secure; SameSite=Lax'
                  // Set it in Redis and keep going normally
                  const sessiondata = buildSessionData(req.headers['x-real-ip'], '0', 'n', 'en', Math.floor(Date.now() / 1000), 'u', useragent)
                  storeSessionData(sessionid, sessiondata, (err, result) => {
                    if (err) {
                      res.writeHead(500, { "Content-Type": "text/html" });
                      res.end();
                      console.error(err);
                    } else {
                      resHeaders["Location"] = req.url
                      res.writeHead(307, resHeaders);
                      res.end();
                    }
                  });
                })
              })
            } else {
              // There is no old cookie or sessionid to delete
              resHeaders["Set-Cookie"] = "s=" + sessionid + '; Domain=.chessil.com; Max-Age=31536000; HttpOnly; Path=/; Secure; SameSite=Lax'
              // Set it in Redis and keep going normally
              const sessiondata = buildSessionData(req.headers['x-real-ip'], '0', 'n', 'en', Math.floor(Date.now() / 1000), 'u', useragent)
              storeSessionData(sessionid, sessiondata, (err, result) => {
                if (err) {
                  res.writeHead(500, { "Content-Type": "text/html" });
                  res.end();
                  console.error(err);
                } else {
                  resHeaders["Location"] = req.url
                  res.writeHead(307, resHeaders);
                  res.end();
                }
              });
            }
          } else {
            res.writeHead(500, { "Content-Type": "text/html" });
            res.end();
          }
        }
      })
    }
  });
}

function routelanguage(filename, mime, ext, res, req, resHeaders, sessiondata) {
  resHeaders["Location"] = req.url.slice(3)
  if (resHeaders["Location"] === '') resHeaders["Location"] = '/'
  // Accepted set language. Update in session...
  sessiondata[3] = req.url.slice(1, 3)
  storeSessionData(req.headers['cookie'].slice(2), sessiondata, (err, result) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.error(err);
    } else {
      // Check if logged in as a user, and write preference in database if so.
      if (sessiondata[1] !== '0') {
        var client = new pg.Client(conString);
        client.connect();
        client.query('UPDATE users SET language = $1 WHERE id = $2', [sessiondata[3], sessiondata[1]], (err, response) => {
          client.end()
          res.writeHead(307, resHeaders);
          res.end();
        })
      } else {
        res.writeHead(307, resHeaders);
        res.end();
      }
    }
  });
}

function route(filename, mime, ext, res, req, resHeaders, sessiondata) {
  // Public endpoints are served here; internal-only endpoint is /websocket (restricted by auth + IP allowlist in wsauth).
  if (req.method === 'GET' && /^\/api\/archive(?:[/?]|$)/.test(req.url)) return require('./game-archive').serve(lobbyDb,req,res,resHeaders);
  if (req.url.split('?', 1)[0].startsWith('/api/training/')) {
    return trainingApi(req, res, resHeaders, sessiondata);
  }
  if(req.url==='/my-games' && req.method==='GET') {
    gameMenu.list(String(sessiondata[1]||'0'),req.headers.cookie.slice(2)).then(data=>{
      res.writeHead(200,{...resHeaders,'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));
    }).catch(error=>{console.error('Game menu:',error.message);res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Games temporarily unavailable'}));});return;
  }
  if(req.url==='/game-invites' && req.method==='POST')return handleLobbyRequest(req,res,resHeaders,data=>gameMenu.action(data,req,sessiondata));
  // Manage language part of url
  if (typeof languages[req.url.slice(1, 3)] !== 'undefined' && (req.url.length === 3 || req.url[3] === '/')) {
    routelanguage(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if ((req.method === 'GET' || req.method === 'HEAD') &&
      /^\/report\/(gigantua-move-generation|compact-policy-nnue|incremental-policy-training|economical-policy-search|policy-guided-reductions)(?:\/index\.html|\/)?$/.test(req.url.split('?', 1)[0])) {
    res.writeHead(308, { ...resHeaders, Location: '/report' });
    res.end();
    return;
  }
  if (req.url === '/profile' && req.method === 'GET') {
    resHeaders.Location = String(sessiondata[1]) !== '0' ? '/@/' + encodeURIComponent(sessiondata[5]) : '/login';
    res.writeHead(303, resHeaders);
    res.end();
    return;
  }
  // User page
  if (req.url.slice(0, 3) === '/@/') {
    userpage(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/user' || req.url.startsWith('/user/')) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end();
    return
  }

  if (req.url.slice(0, 6) === '/game/') {
    gamepage(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url.slice(0, 5) === '/play') {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end();
    return
  }
  if (req.url === '/loggedin' && req.method === 'POST') {
    loggedin(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url.startsWith('/admin/api/tests')) {
    requireAdmin(sessiondata, req, res, 'json', () => require('./tests').serve(lobbyDb, req, res, resHeaders, sessiondata[1]))
    return
  }
  if (req.url === '/admin/api/selfplay' && req.method === 'GET') {
    requireAdmin(sessiondata, req, res, 'json', () => require('./selfplay').serve(res, resHeaders))
    return
  }
  if (req.url === '/admin/user' && req.method === 'POST') {
    adminUser(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url.slice(0, 6) === '/admin') {
    adminPage(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  // If the request is a POST for account creation (config nginx to rate limit this one for all languages)
  if (req.url === '/register' && req.method === 'POST') {
    applyAuthRateLimit('register', req, res, resHeaders, () => {
      registration(filename, mime, ext, res, req, resHeaders, sessiondata)
    })
    return
  }
  if (req.url === '/login' && req.method === 'POST') {
    applyAuthRateLimit('login', req, res, resHeaders, () => {
      login(filename, mime, ext, res, req, resHeaders, sessiondata)
    })
    return
  }
  if (req.url === '/logout' && req.method === 'POST') {
    applyAuthRateLimit('logout', req, res, resHeaders, () => {
      logout(filename, mime, ext, res, req, resHeaders, sessiondata)
    })
    return
  }
  if (req.url === '/language' && req.method === 'POST') {
    setlanguage(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/registered' && req.method === 'POST') {
    applyAuthRateLimit('registered', req, res, resHeaders, () => {
      checknewuser(filename, mime, ext, res, req, resHeaders, sessiondata)
    })
    return
  }
  if (req.url === '/search' && req.method === 'POST') {
    searchuser(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/preferences' && ['GET','POST'].includes(req.method)) {
    return handleUiPreferences(req,res,resHeaders,sessiondata);
  }
  if (req.url === '/game-servers' && req.method === 'GET') {
    res.writeHead(200, { ...resHeaders, 'Content-Type':'application/json', 'Cache-Control':'no-store' });
    res.end(JSON.stringify(gameRegions.map(region => ({ id:region.id, enabled:region.enabled, url:'wss://' + region.host + '/ping' }))));
    return;
  }
  if(req.url==='/matchmaking/casual'&&req.method==='POST')return handleLobbyRequest(req,res,resHeaders,data=>findCasualGame(data,req,sessiondata));
  if(req.url==='/game-rematch'&&req.method==='POST')return handleLobbyRequest(req,res,resHeaders,data=>require('./game-rematch')({db:lobbyDb,redis:liveRedis,rateRedis:redis,index:lobbyIndex,create:createLobbyGame,join:joinLobbyGame,notify:publishUserNotification})(data,req,sessiondata));
  if (req.url === '/matchmaking/find' && req.method === 'POST') {
    return handleRankedMatch(req, res, resHeaders, sessiondata);
  }
  if (req.url.split('?')[0] === '/live/games' && req.method === 'GET') return liveStream.open(req,res,resHeaders);
  if (req.url === '/lobby/events' && req.method === 'GET') {
    res.writeHead(200,{...resHeaders,'Content-Type':'text/event-stream','Cache-Control':'no-cache','Connection':'keep-alive','X-Accel-Buffering':'no'});
    const update=type=>{if(type==='position')return;if(res.writableLength>65536){res.end();return;}res.write('data: {"changed":true}\n\n');};
    const unsubscribe=lobbyIndex.subscribe(update);lobbyStreams.add(res);
    const timer=setInterval(()=>res.write(': heartbeat\n\n'),15000);
    res.on('close',()=>{clearInterval(timer);unsubscribe();lobbyStreams.delete(res);});update();return;
  }
  if (req.url === '/lobby/heartbeat' && req.method === 'POST') {
    return handleLobbyRequest(req,res,resHeaders,async({gameid})=>{
      if(typeof gameid!=='string' || !gameidregex.test(gameid))throw lobbyError(400,'Invalid gameid');
      const {rows:[game]}=await lobbyDb.query('SELECT started,finished,state,userid2,sessionid2 FROM games WHERE gameid=$1',[gameid]);
      if(!game || game.finished || Number(game.state)>0)throw lobbyError(410,'This challenge has expired.');
      if(game.started || game.userid2!=null || game.sessionid2!=null)return {success:true,started:!!game.started,claimed:true};
      if(!await lobbyIndex.renew(gameid,String(sessiondata[1] || '0'),req.headers.cookie.slice(2)))throw lobbyError(410,'This challenge has expired.');
      return {success:true};
    });
  }
  if (req.url === '/lobby/cancel' && req.method === 'POST') {
    return handleLobbyCancel(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/lobby/create' && req.method === 'POST') {
    return handleLobbyCreate(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/easy/bots' && req.method === 'POST') {
    return handleEasyBots(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/easy/start' && req.method === 'POST') {
    return handleEasyStart(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/lobby/list' && req.method === 'POST') {
    return handleLobbyList(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/lobby/status' && req.method === 'POST') {
    return handleLobbyStatus(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url.slice(0, 12) === '/lobby/watch' && req.method === 'GET') {
    return handleLobbyWatch(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/lobby/action' && req.method === 'POST') {
    return handleLobbyAction(filename, mime, ext, res, req, resHeaders, sessiondata);
  }
  if (req.url === '/light' && req.method === 'POST') {
    lightmode(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/dark' && req.method === 'POST') {
    darkmode(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/gamestate' && req.method === 'POST') {
    gamedata(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/gameinfo' && req.method === 'POST') {
    gameinfo(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/userinfo' && req.method === 'POST') {
    userinfo(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/ratings' && req.method === 'POST') {
    userratings(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/myrating' && req.method === 'POST') {
    myrating(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/gamecount' && req.method === 'POST') {
    usergamecount(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/livegamecount' && req.method === 'POST') {
    userlivegamecount(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }
  if (req.url === '/gamehistory' && req.method === 'POST') {
    usergames(filename, mime, ext, res, req, resHeaders, sessiondata)
    return
  }

  serve(filename, mime, ext, res, req, resHeaders, sessiondata)
}


function userpage(filename, mime, ext, res, req, resHeaders, sessiondata) {
  // Select user from database
  if (usernameregex.test(req.url.slice(3)) === false) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end();
    return
  }
  var client = new pg.Client(conString);
  client.connect();
  client.query('SELECT username FROM users WHERE canonical = $1', [req.url.slice(3).toLowerCase()], (err, response) => {
    if (response.rows.length === 1) {
      const template = '/user/index.html'
      if (ext === '.html') {
        // Serve the correct language and template
        filename = filename.slice(0, dir.length) + '/' + sessiondata[3] + template
      }
      fs.stat(filename, function (err, stats) {
        if (!err && !stats.isDirectory()) {
          /// Client cache all except some file types
          if (typeof mime.cache[ext] === 'undefined') {
            resHeaders["Cache-Control"] = 'max-age=9999';
          }
          if (typeof mime.data[ext] === 'undefined') {
            res.writeHead(404, { "Content-Type": "text/html" });
            res.end();
            return
          }
          resHeaders["Content-Type"] = mime.data[ext];
          fs.readFile(filename, function (err, data) {
            if (!err) {
              if (ext === '.html') {
                data = renderPage(data, sessiondata[3], sessiondata[2]);
                resHeaders['Cache-Control'] = 'no-store';
              }
              // gzip compression only to text
              if (typeof req.headers['accept-encoding'] !== 'undefined' && req.headers['accept-encoding'].indexOf('gzip') !== -1 && typeof mime.gzip[ext] !== 'undefined') {
                resHeaders["Content-Encoding"] = "gzip";
                res.writeHead(200, resHeaders);
                zlib.gzip(data, function (_, result) {
                  res.end(result);
                });
              } else {
                res.writeHead(200, resHeaders);
                res.end(data);
              }
            } else {
              res.writeHead(404, { "Content-Type": "text/html" });
              res.end();
              console.log(err);
            }
          });
        } else {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end();
        }
      });
      client.end()
    } else {
      // User not found 
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end();
      return
    }
  })
}
function gamepage(filename, mime, ext, res, req, resHeaders, sessiondata) {
  // Select game from database
  if (gameidregex.test(req.url.slice(6, 15)) === false) {
    res.writeHead(404, { "Content-Type": "text/html" });
    res.end();
    return
  }
  var client = new pg.Client(conString);
  client.connect();
  client.query('SELECT g.userid1, g.userid2, u1.username as username1, u2.username as username2, g.gameserver, g.rated, g.state, g.started, g.initialtime, g.increment, ROUND(g.rating1) as rating1, ROUND(g.rating2) as rating2, g.created, g.sessionid1, g.sessionid2 FROM games g LEFT JOIN users u1 ON u1.id = g.userid1 LEFT JOIN users u2 ON u2.id = g.userid2 WHERE g.gameid = $1', [req.url.slice(6, 15)], (err, response) => {
    if (response.rows.length === 1) {
      const template = '/play/index.html'
      if (ext === '.html') {
        // Serve the correct language and template
        filename = filename.slice(0, dir.length) + '/' + sessiondata[3] + template
      }
      fs.stat(filename, function (err, stats) {
        if (!err && !stats.isDirectory()) {
          /// Client cache all except some file types
          if (typeof mime.cache[ext] === 'undefined') {
            resHeaders["Cache-Control"] = 'max-age=9999';
          }
          if (typeof mime.data[ext] === 'undefined') {
            res.writeHead(404, { "Content-Type": "text/html" });
            res.end();
            return
          }
          resHeaders["Content-Type"] = mime.data[ext];
          fs.readFile(filename, function (err, data) {
            if (!err) {
              if (ext === '.html') {
                data = renderPage(data, sessiondata[3], sessiondata[2]);
                resHeaders['Cache-Control'] = 'no-store';
              }
              // gzip compression only to text
              if (typeof req.headers['accept-encoding'] !== 'undefined' && req.headers['accept-encoding'].indexOf('gzip') !== -1 && typeof mime.gzip[ext] !== 'undefined') {
                resHeaders["Content-Encoding"] = "gzip";
                res.writeHead(200, resHeaders);
                zlib.gzip(data, function (_, result) {
                  res.end(result);
                });
              } else {
                res.writeHead(200, resHeaders);
                res.end(data);
              }
            } else {
              res.writeHead(404, { "Content-Type": "text/html" });
              res.end();
              console.log(err);
            }
          });
        } else {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end();
        }
      });
      client.end()
    } else {
      // Game not found 
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end();
      return
    }
  })
}

function serve(filename, mime, ext, res, req, resHeaders, sessiondata) {
  if (ext === '.html') {
    // Serve the correct language
    filename = filename.slice(0, dir.length) + '/' + sessiondata[3] + filename.slice(dir.length)
  }
  fs.stat(filename, function (err, stats) {
    if (!err && !stats.isDirectory()) {
      /// Client cache all except some file types
      if (typeof mime.cache[ext] === 'undefined') {
        resHeaders["Cache-Control"] = 'max-age=9999';
      }
      if (typeof mime.data[ext] === 'undefined') {
        res.writeHead(404, { "Content-Type": "text/html" });
        res.end();
        return
      }
      resHeaders["Content-Type"] = mime.data[ext];
      const assetPath = path.relative(dir, filename);
      if (/^engine\/[a-f0-9]{16}\/[^/]+\.(?:gz|policy)$/.test(assetPath)) {
        resHeaders['Content-Length'] = stats.size;
        resHeaders['Cache-Control'] = 'public, max-age=31536000, immutable';
        resHeaders['X-Accel-Buffering'] = 'no';
        res.writeHead(200, resHeaders);
        if (req.method === 'HEAD') {
          res.end();
          return;
        }
        const stream = fs.createReadStream(filename);
        stream.once('error', error => res.destroy(error));
        res.once('close', () => stream.destroy());
        stream.pipe(res);
        return;
      }
      fs.readFile(filename, function (err, data) {
        if (!err) {
          if (ext === '.html') {
            data = renderPage(data, sessiondata[3], sessiondata[2], new URL(req.url, domainname).searchParams);
            resHeaders['Cache-Control'] = 'no-store';
          } else if (ext === '.css') {
            data = renderPage.styles(data, '/' + path.relative(dir, filename).split(path.sep).join('/'));
          }
          // gzip compression only to text
          if (typeof req.headers['accept-encoding'] !== 'undefined' && req.headers['accept-encoding'].indexOf('gzip') !== -1 && typeof mime.gzip[ext] !== 'undefined') {
            resHeaders["Content-Encoding"] = "gzip";
            res.writeHead(200, resHeaders);
            zlib.gzip(data, function (_, result) {
              res.end(result);
            });
          } else {
            res.writeHead(200, resHeaders);
            res.end(data);
          }
        } else {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end();
          console.log(err);
        }
      });
    } else {
      res.writeHead(404, { "Content-Type": "text/html" });
      res.end();
    }
  });
}

function registration(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', registercheck)
  function registercheck(chunk) {
    req.removeListener('data', registercheck);
    const postcontent = querystring.parse(chunk.toString())
    if (typeof postcontent === 'object') {
      logAuthEvent('register_attempt', req, { username: postcontent.username || '' });
      if (postcontent.nocheating === 'true' &&
        postcontent.treatotherswell === 'true' &&
        postcontent.nomultiaccount === 'true' &&
        postcontent.noattacks === 'true') {
        if (typeof postcontent.username !== 'undefined' &&
          typeof postcontent.password !== 'undefined'
          //&& typeof postcontent.email !== 'undefined'
        ) {
          if (postcontent.username.length > 2 && postcontent.username.length < 21 && usernameregex.test(postcontent.username)) {
            if (postcontent.password.length > 3 && postcontent.password.length < 256) {
              //if (postcontent.email.length > 5 && postcontent.email.length < 256 && postcontent.email.split('@').length > 1 && postcontent.email.split('.').length > 1) {
              // Check password strength
              if (zxcvbn(postcontent.password).score === 4) {
                // Check that it is not a disposable email, the list is kept refreshed and updated
                //delete require.cache['/home/ubuntu/blacklist.js']
                //var emailblacklist = require('/home/ubuntu/blacklist.js')
                //if (emailblacklist.blacklist[postcontent.email.split('@')[postcontent.email.split('@').length - 1]]) {
                //  // Blacklisted email found
                //  console.log('Blacklisted email found')
                //  serve(filename,mime,ext,res,req,resHeaders,sessiondata)
                //} else {
                // Email passed the checks
                // Check if username exists in database already
                var client = new pg.Client(conString);
                client.connect();
                client.query("SELECT id FROM connections WHERE sessionid = $1 AND updated < NOW() - INTERVAL '2 second'", [req.headers['cookie'].slice(2)], (err, rere) => {
                  if (err) {
                    res.writeHead(500, { "Content-Type": "text/html" });
                    res.end();
                    client.end();
                    console.log(err);
                    return
                  }
                  if (rere.rows.length === 0) {
                    // Makes sure a user opened the page, and connected to ws, and took 2 seconds or more to fill the form
                    // Bot and spam account creation protection number 1
                    logAuthEvent('register_reject', req, { reason: 'missing_ws_handshake', username: postcontent.username });
                    res.writeHead(401, { "Content-Type": "text/html" });
                    res.end();
                    client.end();
                    return
                  }
                  client.query("SELECT count(id) as c FROM users WHERE ip = $1 AND created > NOW() - INTERVAL '1 month'", [sessiondata[0]], (err, respo) => {
                    if (err) {
                      res.writeHead(500, { "Content-Type": "text/html" });
                      res.end();
                      client.end();
                      console.log(err);
                      return
                    }
                    if (respo.rows.length === 1) {
                      // If there are more than 70 accounts created from the same IP in the last month, deny further account creations
                      // Bot and spam account creation protection number 2
                      if (respo.rows[0].c > 70) {
                        logAuthEvent('register_reject', req, { reason: 'ip_quota', username: postcontent.username });
                        res.writeHead(401, { "Content-Type": "text/html" });
                        res.end();
                        client.end();
                        return
                      }
                      client.query('SELECT id FROM users WHERE canonical = $1', [postcontent.username.toLowerCase()], (err, response) => {
                        if (err) {
                          res.writeHead(500, { "Content-Type": "text/html" });
                          res.end();
                          client.end();
                          console.log(err);
                          return
                        }
                        if (response.rows.length === 0) {
                          // Username is available
                          try {
                            argon2.hash(postcontent.password).then(hashedpassword => {
                              const rating = '1500';
                              const deviation = '350';
                              const volatility = '0.06';
                              client.query('INSERT INTO users (id,username,canonical,password,email,created,ip,theme,language,role,rating,deviation,volatility) VALUES (DEFAULT,$1,$2,$3,$4,NOW(),$5,$6,$7,$8,' + rating + ',' + deviation + ',' + volatility + ')', [postcontent.username, postcontent.username.toLowerCase(), hashedpassword,
                                //postcontent.email
                                null, sessiondata[0]
                                , sessiondata[2], sessiondata[3], 1], (err, respo) => {
                                  if (err) {
                                    // Account creation unsuccessful
                                    logAuthEvent('register_error', req, { reason: 'db_insert', username: postcontent.username });
                                    res.writeHead(500, { "Content-Type": "text/html" });
                                    res.end();
                                    console.log(err);
                                    client.end()
                                  } else {
                                    // Account creation successful, autoperform login and go to main page
                                    client.query('SELECT * FROM users WHERE canonical = $1', [postcontent.username.toLowerCase()], (err, response2) => {
                                      if (err) {
                                        logAuthEvent('register_error', req, { reason: 'db_select', username: postcontent.username });
                                        res.writeHead(500, { "Content-Type": "text/html" });
                                        res.end();
                                        console.log(err);
                                        client.end()
                                        return
                                      }
                                      if (response2.rows.length === 1) {
                                        // Authenticated sessionid to userid, make new sessionid, expire old session, assign new sessionid which is linked to userid
                                        sessiondata[1] = response2.rows[0].id
                                        sessiondata[2] = response2.rows[0].theme
                                        sessiondata[3] = response2.rows[0].language
                                        sessiondata[5] = response2.rows[0].username
                                        logAuthEvent('register_success', req, { userid: sessiondata[1], username: sessiondata[5] });
                                        newsessionwithloginuser(filename, mime, ext, res, req, resHeaders, sessiondata)
                                        client.end()
                                        return
                                      } else {
                                        // Username not found 
                                        resHeaders["Location"] = domainname + '/login'
                                        res.writeHead(303, resHeaders);
                                        res.end();
                                        client.end()
                                        //serve(filename,mime,ext,res,req,resHeaders,sessiondata)
                                      }
                                    })
                                  }
                                })
                            }).catch(err => {
                              res.writeHead(500, { "Content-Type": "text/html" });
                              res.end();
                              console.log('Password hashing error')
                              console.log(err)
                              client.end()
                              return
                            });
                          } catch (err) {
                            res.writeHead(500, { "Content-Type": "text/html" });
                            res.end();
                            console.log('Password hashing error')
                            console.log(err)
                            client.end()
                            return;
                          }

                        } else {
                          // Username already exists
                          logAuthEvent('register_reject', req, { reason: 'username_exists', username: postcontent.username });
                          console.log('Username already exists')
                          client.end()
                          serve(filename, mime, ext, res, req, resHeaders, sessiondata)
                        }
                      })
                    } else {
                      res.writeHead(500, { "Content-Type": "text/html" });
                      res.end();
                      client.end();
                      return
                    }
                  })
                })
                //}
              } else {
                res.writeHead(500, { "Content-Type": "text/html" });
                res.end();
                logAuthEvent('register_reject', req, { reason: 'weak_password', username: postcontent.username || '' });
                console.log('Low password strength, not normal user behaviour')
                return;
              }
              //} else {
              //  res.writeHead(500, {"Content-Type": "text/html"});
              //  res.end();
              //  console.log('Incorrect email length, not normal user behaviour')
              //  return;
              //}
            } else {
              res.writeHead(500, { "Content-Type": "text/html" });
              res.end();
              logAuthEvent('register_reject', req, { reason: 'password_length', username: postcontent.username || '' });
              console.log('Incorrect password length, not normal user behaviour')
              return;
            }
          } else {
            res.writeHead(500, { "Content-Type": "text/html" });
            res.end();
            logAuthEvent('register_reject', req, { reason: 'username_invalid', username: postcontent.username || '' });
            console.log('Incorrect username length, or not conforming to the rules. not normal user behaviour')
            return;
          }
        } else {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          logAuthEvent('register_reject', req, { reason: 'missing_fields' });
          console.log('postcontent not fully defined, this is not normal user behaviour, but rather a custom packet send')
          return;
        }

      } else {
        // Could result in a web page message, you have to agree to the terms of service
        logAuthEvent('register_reject', req, { reason: 'agreements_missing', username: postcontent.username || '' });
        console.log('Not all agreements were true or defined')
        res.writeHead(500, { "Content-Type": "text/html" });
        res.end();
        //serve(filename,mime,ext,res,req,resHeaders,sessiondata)
        return;
      }

    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      logAuthEvent('register_error', req, { reason: 'parse_failed' });
      console.log('failed to parse registration POST')
      return;
    }
  }
}
function checknewuser(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', newusercheck)
  function newusercheck(chunk) {
    req.removeListener('data', newusercheck);
    const uname = chunk.toString()
    if (uname.length > 1 && uname.length < 21 && usernameregex.test(uname)) {
      // Check if username exists in database already
      var client = new pg.Client(conString);
      client.connect();
      client.query('SELECT id FROM users WHERE canonical = $1', [uname.toLowerCase()], (err, response) => {
        if (response.rows.length === 0) {
          // Username is available
          logAuthEvent('register_check', req, { username: uname, available: true });
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end('false');
          client.end();
          return;
        } else {
          // Username already exists
          logAuthEvent('register_check', req, { username: uname, available: false });
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end('true');
          client.end();
          return;
        }
      })
    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      logAuthEvent('register_check_reject', req, { reason: 'username_invalid', username: uname || '' });
      console.log('Incorrect username length, or not conforming to the rules. not normal user behaviour')
      return;
    }
  }
}
function searchuser(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', searchbyname)
  function searchbyname(chunk) {
    req.removeListener('data', searchbyname);
    const uname = chunk.toString()
    if (uname.length > 1 && uname.length < 21 && usernameregex.test(uname)) {
      // Check if username exists in database already
      var client = new pg.Client(conString);
      client.connect();
      client.query('SELECT username FROM users WHERE canonical LIKE $1 ORDER BY (CASE WHEN canonical = $2 THEN 1 ELSE 2 END), canonical LIMIT 12', [(uname.toLowerCase()) + '%', uname.toLowerCase()], (err, response) => {
        const resp = []
        const rr = response.rows
        for (var i = rr.length; i--;) {
          resp.unshift(rr[i].username)
        }
        res.writeHead(200, { "Content-Type": "text/javascript" });
        res.end(JSON.stringify(resp));
        client.end();
        return;
      })
    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.log('Incorrect username length, or not conforming to the rules. not normal user behaviour')
      return;
    }
  }
}

function newsessionwithloginuser(filename, mime, ext, res, req, resHeaders, sessiondata) {
  crypto.randomBytes(16, (err, buf) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.log(err);
    } else {
      var sessionid = buf.toString('hex')
      var useragent = sanitizeUserAgent(req.headers['user-agent'])
      // Ensure it is a new id, not in use
      redis.get(sessionid, (err, result) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          console.error(err);
        } else {
          if (result === null) {
            const oldcookie = req.headers['cookie']
            const oldsessionid = oldcookie.slice(2)
            var client = new pg.Client(conString);
            client.connect();
            client.query('DELETE FROM seeks WHERE sessionid = $1', [oldsessionid], (err, response) => {
              if (err) { console.log(err); }
              client.query('DELETE FROM connections WHERE sessionid = $1', [oldsessionid], (err, response) => {
                if (err) { console.log(err); }
                client.end()
                // Delete old cookie at server
                redis.del(oldsessionid, (err, result) => {
                  if (err) {
                    res.writeHead(500, { "Content-Type": "text/html" });
                    res.end();
                    console.error(err);
                  } else {
                    // Delete old cookie at client by overwriting new cookie
                    resHeaders["Set-Cookie"] = "s=" + sessionid + '; Domain=.chessil.com; Max-Age=31536000; HttpOnly; Path=/; Secure; SameSite=Lax'
                    // Register in Redis and keep going normally
                    const newdata = buildSessionData(req.headers['x-real-ip'], sessiondata[1], sessiondata[2], sessiondata[3], Math.floor(Date.now() / 1000), sessiondata[5], useragent)
                    storeSessionData(sessionid, newdata, (err, result) => {
                      if (err) {
                        res.writeHead(500, { "Content-Type": "text/html" });
                        res.end();
                        console.error(err);
                      } else {
                        resHeaders["Location"] = domainname
                        res.writeHead(303, resHeaders);
                        res.end();
                      }
                    });
                  }
                })
              })
            })
          } else {
            res.writeHead(500, { "Content-Type": "text/html" });
            res.end();
          }
        }
      })
    }
  });
}

function login(filename, mime, ext, res, req, resHeaders, sessiondata) {
  let receivedBody = false
  req.once('end', () => {
    if (!receivedBody) serve(filename, mime, ext, res, req, resHeaders, sessiondata)
  })
  req.on('data', logincheck)
  function logincheck(chunk) {
    receivedBody = true
    req.removeListener('data', logincheck);
    const postcontent = querystring.parse(chunk.toString())
    if (typeof postcontent === 'object') {
      logAuthEvent('login_attempt', req, { username: postcontent.username || '' });
      if (typeof postcontent.username !== 'undefined' && typeof postcontent.password !== 'undefined') {
        if (postcontent.username.length > 1 && postcontent.username.length < 21 && usernameregex.test(postcontent.username)) {
          if (postcontent.password.length > 3 && postcontent.password.length < 256) {
            // Check if username exists in database already
            var client = new pg.Client(conString);
            client.connect();
            client.query('SELECT * FROM users WHERE canonical = $1 AND development_engine IS NULL', [postcontent.username.toLowerCase()], (err, response) => {
              if (err) {
                logAuthEvent('login_failure', req, { reason: 'db_select', username: postcontent.username });
                res.writeHead(500, { "Content-Type": "text/html" });
                res.end();
                console.log(err);
                client.end()
                return
              }
              if (response.rows.length === 1) {
                try {
                  argon2.verify(response.rows[0].password, postcontent.password).then(passwordmatch => {
                    // Compare password hashes
                    if (passwordmatch === true) {
                      // Authenticated sessionid to userid, make new sessionid, expire old session, assign new sessionid which is linked to userid
                      sessiondata[1] = response.rows[0].id
                      sessiondata[2] = response.rows[0].theme
                      sessiondata[3] = response.rows[0].language
                      sessiondata[5] = response.rows[0].username
                      logAuthEvent('login_success', req, { userid: sessiondata[1], username: sessiondata[5] });
                      newsessionwithloginuser(filename, mime, ext, res, req, resHeaders, sessiondata)
                      client.end()
                      return
                    } else {
                      // Wrong password
                      logAuthEvent('login_failure', req, { reason: 'wrong_password', username: postcontent.username });
                      client.end()
                      serve(filename, mime, ext, res, req, resHeaders, sessiondata)
                    }
                  }).catch(err => {
                    res.writeHead(500, { "Content-Type": "text/html" });
                    res.end();
                    console.log('Password hashing error')
                    console.log(err)
                    client.end()
                    return
                  });
                } catch (err) {
                  res.writeHead(500, { "Content-Type": "text/html" });
                  res.end();
                  console.log('Password hashing error')
                  console.log(err)
                  client.end()
                  return;
                }
              } else {
                // Username not found 
                logAuthEvent('login_failure', req, { reason: 'username_not_found', username: postcontent.username });
                client.end()
                serve(filename, mime, ext, res, req, resHeaders, sessiondata)
              }
            })
          } else {
            logAuthEvent('login_reject', req, { reason: 'password_length', username: postcontent.username });
            serve(filename, mime, ext, res, req, resHeaders, sessiondata)
            // console.log('Incorrect password length, not normal user behaviour')
            return;
          }
        } else {
          logAuthEvent('login_reject', req, { reason: 'username_invalid', username: postcontent.username });
          serve(filename, mime, ext, res, req, resHeaders, sessiondata)
          //console.log('Incorrect username length, not normal user behaviour')
          return;
        }
      } else {
        logAuthEvent('login_reject', req, { reason: 'missing_fields' });
        serve(filename, mime, ext, res, req, resHeaders, sessiondata)
        //console.log('Username or password missing')
        return;
      }
    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      logAuthEvent('login_error', req, { reason: 'parse_failed' });
      console.log('postcontent not fully defined, this is not normal user behaviour, but rather a custom packet send')
      return;
    }
  }
}

function logout(filename, mime, ext, res, req, resHeaders, sessiondata) {
  logAuthEvent('logout_attempt', req, { userid: sessiondata[1] || '0', username: sessiondata[5] || 'u' });
  crypto.randomBytes(16, (err, buf) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.log(err);
    } else {
      var sessionid = buf.toString('hex')
      var useragent = sanitizeUserAgent(req.headers['user-agent'])
      // Ensure it is a new id, not in use
      redis.get(sessionid, (err, result) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          console.error(err);
        } else {
          if (result === null) {
            const oldcookie = req.headers['cookie']
            const oldsessionid = oldcookie.slice(2)
            var client = new pg.Client(conString);
            client.connect();
            client.query('DELETE FROM seeks WHERE sessionid = $1', [oldsessionid], (err, response) => {
              if (err) { console.log(err); }
              client.query('DELETE FROM connections WHERE sessionid = $1', [oldsessionid], (err, response) => {
                if (err) { console.log(err); }
                client.end()
                // Delete old cookie at server
                redis.del(oldsessionid, (err, result) => {
                  if (err) {
                    res.writeHead(500, { "Content-Type": "text/html" });
                    res.end();
                    console.error(err);
                  } else {
                    // Delete old cookie at client by overwriting new cookie
                    resHeaders["Set-Cookie"] = "s=" + sessionid + '; Domain=.chessil.com; Max-Age=31536000; HttpOnly; Path=/; Secure; SameSite=Lax'
                    // Register logged out cookie in Redis
                    const newdata = buildSessionData(req.headers['x-real-ip'], '0', sessiondata[2], sessiondata[3], Math.floor(Date.now() / 1000), 'u', useragent)
                    storeSessionData(sessionid, newdata, (err, result) => {
                      if (err) {
                        res.writeHead(500, { "Content-Type": "text/html" });
                        res.end();
                        console.error(err);
                      } else {
                        resHeaders["Location"] = domainname
                        logAuthEvent('logout_success', req, { userid: sessiondata[1] || '0', username: sessiondata[5] || 'u' });
                        res.writeHead(303, resHeaders);
                        res.end();
                      }
                    });
                  }
                })
              })
            })
          } else {
            res.writeHead(500, { "Content-Type": "text/html" });
            res.end();
          }
        }
      })
    }
  });
}

function loggedin(filename, mime, ext, res, req, resHeaders, sessiondata) {
  if (sessiondata.userid !== '0') {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end('1');
  } else {
    res.writeHead(200, { "Content-Type": "text/html" });
    res.end('0');
  }
}

function adminPage(filename, mime, ext, res, req, resHeaders, sessiondata) {
  if (req.method !== 'GET') {
    res.writeHead(405, { "Content-Type": "text/html" })
    res.end()
    return
  }
  requireAdmin(sessiondata, req, res, 'html', () => {
    const adminSession = setSessionProps(sessiondata.slice())
    adminSession[3] = 'en'
    adminSession.lang = 'en'
    serve(filename, mime, ext, res, req, resHeaders, adminSession)
  })
}

function adminUser(filename, mime, ext, res, req, resHeaders, sessiondata) {
  requireAdmin(sessiondata, req, res, 'json', () => {
    let body = ''
    req.on('data', chunk => {
      body += chunk
      if (body.length > 2000000) {
        res.writeHead(413, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: 'payload_too_large' }))
        req.destroy()
      }
    })
    req.on('end', () => {
      let payload
      if (body.trim() === '') {
        res.writeHead(400, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: 'missing_payload' }))
        return
      }
      try {
        payload = JSON.parse(body)
      } catch (err) {
        payload = querystring.parse(body)
      }
      const action = payload.action
      const identifier = payload.identifier === 'username' ? 'username' : 'id'
      const target = payload.target
      let data = payload.data
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data)
        } catch (err) {
          res.writeHead(400, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ error: 'invalid_data_json' }))
          return
        }
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        res.writeHead(400, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: 'invalid_data' }))
        return
      }
      if (action !== 'create' && action !== 'update') {
        res.writeHead(400, { "Content-Type": "application/json" })
        res.end(JSON.stringify({ error: 'invalid_action' }))
        return
      }
      if (data.username && !data.canonical) {
        data.canonical = String(data.username).toLowerCase()
      }
      if (typeof data.role !== 'undefined') {
        data.role = Number(data.role)
      }
      const applyChanges = () => {
        const keys = Object.keys(data)
        if (keys.length === 0) {
          res.writeHead(400, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ error: 'empty_data' }))
          return
        }
        var client = new pg.Client(conString)
        client.connect()
        client.query(
          "SELECT column_name, is_nullable, column_default FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'users'",
          [],
          (err, response) => {
            if (err) {
              client.end()
              res.writeHead(500, { "Content-Type": "application/json" })
              res.end(JSON.stringify({ error: 'db_error' }))
              return
            }
            const columns = response.rows
            const columnSet = new Set(columns.map(row => row.column_name))
            const invalid = keys.filter(key => !columnSet.has(key))
            if (invalid.length) {
              client.end()
              res.writeHead(400, { "Content-Type": "application/json" })
              res.end(JSON.stringify({ error: 'unknown_columns', columns: invalid }))
              return
            }
            if (action === 'create') {
              const missingRequired = columns
                .filter(row => row.is_nullable === 'NO' && row.column_default === null)
                .map(row => row.column_name)
                .filter(col => !Object.prototype.hasOwnProperty.call(data, col))
              if (missingRequired.length) {
                client.end()
                res.writeHead(400, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ error: 'missing_required_columns', columns: missingRequired }))
                return
              }
              const values = keys.map(key => data[key])
              const placeholders = keys.map((_, idx) => '$' + (idx + 1))
              const sql = 'INSERT INTO users (' + keys.join(',') + ') VALUES (' + placeholders.join(',') + ') RETURNING id'
              client.query(sql, values, (err2, response2) => {
                client.end()
                if (err2) {
                  res.writeHead(500, { "Content-Type": "application/json" })
                  res.end(JSON.stringify({ error: 'db_insert_error' }))
                  return
                }
                res.writeHead(200, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ ok: true, id: response2.rows[0] ? response2.rows[0].id : null }))
              })
              return
            }
            if (action === 'update') {
              if (!target) {
                client.end()
                res.writeHead(400, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ error: 'missing_target' }))
                return
              }
              const values = keys.map(key => data[key])
              let whereValue = target
              let whereColumn = 'id'
              if (identifier === 'username') {
                whereColumn = 'canonical'
                whereValue = String(target).toLowerCase()
              }
              values.push(whereValue)
              const setSql = keys.map((key, idx) => key + ' = $' + (idx + 1)).join(',')
              const sql = 'UPDATE users SET ' + setSql + ' WHERE ' + whereColumn + ' = $' + (keys.length + 1) + ' RETURNING id'
              client.query(sql, values, (err2, response2) => {
                client.end()
                if (err2) {
                  res.writeHead(500, { "Content-Type": "application/json" })
                  res.end(JSON.stringify({ error: 'db_update_error' }))
                  return
                }
                if (response2.rows.length === 0) {
                  res.writeHead(404, { "Content-Type": "application/json" })
                  res.end(JSON.stringify({ error: 'user_not_found' }))
                  return
                }
                res.writeHead(200, { "Content-Type": "application/json" })
                res.end(JSON.stringify({ ok: true, id: response2.rows[0].id }))
              })
              return
            }
          }
        )
      }
      if (typeof data.password !== 'undefined') {
        if (typeof data.password !== 'string' || data.password.length < 4) {
          res.writeHead(400, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ error: 'password_too_short' }))
          return
        }
        try {
          argon2.hash(data.password).then(hashedpassword => {
            data.password = hashedpassword
            applyChanges()
          }).catch(() => {
            res.writeHead(500, { "Content-Type": "application/json" })
            res.end(JSON.stringify({ error: 'password_hash_error' }))
          })
        } catch (err) {
          res.writeHead(500, { "Content-Type": "application/json" })
          res.end(JSON.stringify({ error: 'password_hash_error' }))
        }
        return
      }
      applyChanges()
    })
  })
}

function setlanguage(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', setlang)
  function setlang(chunk) {
    req.removeListener('data', setlang);
    const postcontent = querystring.parse(chunk.toString())
    if (typeof postcontent === 'object') {
      if (typeof postcontent.lang !== 'undefined' && postcontent.lang.length === 2 && typeof languages[postcontent.lang] !== 'undefined') {
        // Check that the referer is from https://chessil.com
        if (typeof req.headers.referer !== 'undefined' && req.headers.referer.slice(0, domainname.length) === domainname) {
          resHeaders["Location"] = req.headers.referer.slice(domainname.length)
          // Accepted set language. Update in session...
          sessiondata[3] = postcontent.lang
          storeSessionData(req.headers['cookie'].slice(2), sessiondata, (err, result) => {
            if (err) {
              res.writeHead(500, { "Content-Type": "text/html" });
              res.end();
              console.error(err);
            } else {
              // Check if logged in as a user, and write preference in database if so.
              if (sessiondata[1] !== '0') {
                var client = new pg.Client(conString);
                client.connect();
                client.query('UPDATE users SET language = $1 WHERE id = $2', [sessiondata[3], sessiondata[1]], (err, response) => {
                  client.end()
                  res.writeHead(303, resHeaders);
                  res.end();
                })
              } else {
                res.writeHead(303, resHeaders);
                res.end();
              }
            }
          });
        } else {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          console.log('Strange referer or non existent')
          return;
        }
      } else {
        res.writeHead(500, { "Content-Type": "text/html" });
        res.end();
        console.log('postcontent without lang or erratic length, or trying an undefined language... this is not normal user behaviour, but rather a custom packet send')
        return;
      }
    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.log('postcontent not fully defined, this is not normal user behaviour, but rather a custom packet send')
      return;
    }
  }
}

function wsauth(filename, mime, ext, res, req, resHeaders, sessiondata) {
  if (typeof req.headers['authorization'] === 'undefined' || req.headers['authorization'] !== websocketpassword || typeof websocketserver[req.headers['x-real-ip']] === 'undefined') {
    res.writeHead(401, { "Content-Type": "text/html" });
    res.end();
    return;
  }
  req.on('data', wsdata)
  function wsdata(chunk) {
    req.removeListener('data', wsdata);
    const postcontent = chunk.toString()

    if (typeof postcontent === 'string' && postcontent.length === 34 && postcontent.slice(0, 2) === 's=') {
      const sessionid = postcontent.slice(2)
      redis.get(sessionid, (err, result) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          console.error(err);
        } else {
          if (result === null) {
            res.writeHead(404, { "Content-Type": "text/html" });
            res.end();
          } else {
            const parsed = parseSessionData(result)
            if (!parsed) {
              res.writeHead(500, { "Content-Type": "text/html" });
              res.end();
              return;
            }
            res.writeHead(200, { "Content-Type": "text/html" });
            res.end(serializeSessionData(parsed));
          }
        }
      })
    } else {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}
function usergames(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', getusergames)
  async function getusergames(chunk) {
    req.removeListener('data', getusergames);
    const postcontent = querystring.parse(chunk.toString())
    if (typeof postcontent === 'object' && (typeof postcontent.u === 'string' && parseInt(postcontent.p) > 0) && typeof { all: 1, rated: 1, win: 1, loss: 1, draw: 1, playing: 1 }[postcontent.q] !== 'undefined') {
      if (usernameregex.test(postcontent.u) !== false) {
        let live;
        try{live=await lobbyIndex.read();}catch(error){res.writeHead(503,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Live games temporarily unavailable'}));return;}
        // User input validated
        var client = new pg.Client(conString);
        client.connect();
        client.query('SELECT g.gameid, g.gameserver, g.moves, g.rated, g.state, g.result, g.initialtime, g.increment, ROUND(g.rating1) as r1, ROUND(g.rating2) as r2, ROUND(g.ratingdiff1) as d1, ROUND(g.ratingdiff2) as d2, g.created, w.username as w, b.username as b FROM games g LEFT JOIN users w ON w.id = g.userid1 LEFT JOIN users b ON b.id = g.userid2 WHERE ' + { all: '', rated: 'g.rated is true AND ', win: '((w.canonical = $1 AND g.result = true) OR (b.canonical = $1 AND g.result = false)) AND ', loss: '((w.canonical = $1 AND g.result = false) OR (b.canonical = $1 AND g.result = true)) AND ', draw: 'g.state != 0 AND g.result is null AND ', playing: 'g.gameid=ANY($3::text[]) AND ' }[postcontent.q] + '(w.canonical = $1 OR b.canonical = $1) AND ($3::text[] IS NOT NULL) ORDER BY g.created DESC LIMIT 7 OFFSET $2', [postcontent.u.toLowerCase(), 7 * postcontent.p - 7, [...live.keys()]], (err, response) => {
          if (err) {
            res.writeHead(500, { "Content-Type": "text/html" });
            res.end();
            client.end();
            console.log(err);
            return
          }
          const games = []
          for (var i = response.rows.length; i--;) {
            const re = response.rows[i]
            games.unshift({ i: re.gameid, s: re.gameserver, m: re.moves, r: re.rated, f: re.state==null || Number(re.state)===0 ? (live.has(re.gameid)?0:10) : re.state, e: re.result, t: re.initialtime, n: re.increment, d: re.created, w: re.w, b: re.b, v: re.r1, x: re.r2, y: re.d1, z: re.d2 })
          }
          res.writeHead(200, { "Content-Type": "text/javascript" });
          res.end(JSON.stringify(games))
          client.end()
        })
      } else {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end();
        return;
      }
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}
function usergamecount(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', getusergamecount)
  function getusergamecount(chunk) {
    req.removeListener('data', getusergamecount);
    //     xhr.send('u='+userid+'&t='+tc+'&w='+wdl+'&r='+rated+'&f='+finished)
    const postcontent = querystring.parse(chunk.toString())
    if (typeof postcontent === 'object'
      && typeof postcontent.u === 'string'
      && typeof { all: 1, ultrabullet: 1, bullet: 1, blitz: 1, rapid: 1, classical: 1 }[postcontent.t] !== 'undefined'
      && typeof { all: 1, win: 1, loss: 1, draw: 1 }[postcontent.w] !== 'undefined'
      && typeof { all: 1, true: 1, false: 1 }[postcontent.r] !== 'undefined'
      && typeof { all: 1, true: 1, false: 1 }[postcontent.f] !== 'undefined'
    ) {
      if (usernameregex.test(postcontent.u) !== false) {
        // User input validated
        var client = new pg.Client(conString);
        client.connect();
        client.query('SELECT count(g.id) as n FROM games g LEFT JOIN users w ON w.id = g.userid1 LEFT JOIN users b ON b.id = g.userid2 WHERE '
          + { all: '', true: 'g.state != 0 AND ', false: 'g.state = 0 AND ' }[postcontent.f]
          + { all: '', true: 'g.rated is true AND ', false: 'g.rated is false AND ' }[postcontent.r]
          + {
            all: '',
            win: '((w.canonical = $1 AND g.result = true) OR (b.canonical = $1 AND g.result = false)) AND ',
            loss: '((w.canonical = $1 AND g.result = false) OR (b.canonical = $1 AND g.result = true)) AND ',
            draw: 'g.state != 0 AND g.result is null AND '
          }[postcontent.w]
          + {
            all: '',
            ultrabullet: 'g.initialtime*60+g.increment*40 <= 15 AND ',
            bullet: 'g.initialtime*60+g.increment*40 <= 180 AND g.initialtime*60+g.increment*40 > 15 AND ',
            blitz: 'g.initialtime*60+g.increment*40 <= 480 AND g.initialtime*60+g.increment*40 > 180 AND ',
            rapid: 'g.initialtime*60+g.increment*40 <= 1500 AND g.initialtime*60+g.increment*40 > 480 AND ',
            classical: 'g.initialtime*60+g.increment*40 > 1500 AND '
          }[postcontent.t]
          + '(w.canonical = $1 OR b.canonical = $1)', [postcontent.u.toLowerCase()], (err, response) => {
            if (err) {
              res.writeHead(500, { "Content-Type": "text/html" });
              res.end();
              client.end();
              console.log(err);
              return
            }
            if (response.rows.length === 1) {
              const re = response.rows[0]
              res.writeHead(200, { "Content-Type": "text/javascript" });
              res.end(re.n)
            }
            client.end()
          })
      } else {
        res.writeHead(400, { "Content-Type": "text/html" });
        res.end();
        return;
      }
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}
function userlivegamecount(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', getusergamecount)
  function getusergamecount(chunk) {
    req.removeListener('data', getusergamecount);
    const postcontent = chunk.toString();
    if (usernameregex.test(postcontent) !== false) {
      // User input validated
      var client = new pg.Client(conString);
      client.connect();
      client.query('SELECT count(g.id) as n FROM games g LEFT JOIN users w ON w.id = g.userid1 LEFT JOIN users b ON b.id = g.userid2 WHERE g.state = 0 AND (w.canonical = $1 OR b.canonical = $1)', [postcontent.toLowerCase()], (err, response) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          client.end();
          console.log(err);
          return
        }
        if (response.rows.length === 1) {
          const re = response.rows[0]
          res.writeHead(200, { "Content-Type": "text/javascript" });
          res.end(re.n)
        }
        client.end()
      })
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}
function userinfo(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', getuserinfo)
  function getuserinfo(chunk) {
    req.removeListener('data', getuserinfo);
    const postcontent = chunk.toString();
    if (usernameregex.test(postcontent) !== false) {
      var client = new pg.Client(conString);
      client.connect();
      client.query(`SELECT u.username, u.role, f.warning, f.status AS fair_play_status,
        f.flagged_games, f.analysed_games, f.observed_games, f.flagged_rate,
        f.compared_moves, f.updated_at
        FROM users u LEFT JOIN fair_play_accounts f ON f.userid=u.id
        WHERE u.canonical = $1`, [postcontent.toLowerCase()], (err, response) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          client.end();
          console.log(err);
          return
        }
        if (response.rows.length === 1) {
          res.writeHead(200, { "Content-Type": "application/json" });
          const row = response.rows[0];
          const current = row.updated_at && Date.now() - new Date(row.updated_at).getTime() < 30 * 86400000;
          const fairPlay = {
            warning: current && row.warning != null ? Number(row.warning) : null,
            status: Number(row.role) === 3 ? 'bot' : current ? row.fair_play_status : 'insufficient-data',
            flaggedGames: current ? row.flagged_games : 0,
            analysedGames: current ? row.analysed_games : 0,
            observedGames: current ? row.observed_games : 0,
            comparedMoves: current ? row.compared_moves : 0,
            flaggedRate: current && row.flagged_rate != null ? Number(row.flagged_rate) : null,
            updated: current ? row.updated_at : null
          };
          res.end(JSON.stringify({ username: row.username, fairPlay }))
        } else {
          res.writeHead(404, { "Content-Type": "text/html" });
          res.end();
        }
        client.end()
      })
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}
function userratings(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', ff)
  function ff(chunk) {
    req.removeListener('data', ff);
    const postcontent = chunk.toString();
    if (usernameregex.test(postcontent) !== false) {
      // User input validated
      var client = new pg.Client(conString);
      client.connect();
      client.query('SELECT ROUND(rating) as rating FROM users WHERE canonical = $1', [postcontent.toLowerCase()], (err, response) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          client.end();
          console.log(err);
          return
        }
        if (response.rows.length === 1) {
          const re = response.rows[0]
          res.writeHead(200, { "Content-Type": "text/javascript" });
          res.end(JSON.stringify({ rating: re.rating }))
        }
        client.end()
      })
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}

function myrating(filename, mime, ext, res, req, resHeaders, sessiondata) {
  if (!sessiondata || sessiondata.userid === '0') {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ rating: null }));
    return;
  }
  var client = new pg.Client(conString);
  client.connect();
  client.query('SELECT ROUND(rating) as rating FROM users WHERE id = $1', [sessiondata.userid], (err, response) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: 'Internal error' }));
      client.end();
      return;
    }
    if (response.rows.length === 1) {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ rating: response.rows[0].rating }));
    } else {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ rating: null }));
    }
    client.end();
  });
}
async function gameinfo(filename,mime,ext,res,req,resHeaders,sessiondata) {
  try {
    let gameid='';for await(const chunk of req){gameid+=chunk.toString();if(gameid.length>32)throw lobbyError(400,'Invalid gameid');}
    if(!gameidregex.test(gameid))throw lobbyError(400,'Invalid gameid');
    const {rows:[row]}=await lobbyDb.query(`SELECT g.*,ROUND(g.rating1) AS rating1,ROUND(g.rating2) AS rating2,u1.username AS username1,u2.username AS username2
      FROM games g LEFT JOIN users u1 ON u1.id=g.userid1 LEFT JOIN users u2 ON u2.id=g.userid2 WHERE g.gameid=$1`,[gameid]);
    if(!row)throw lobbyError(404,'Game not found');
    let state=row.state==null?(row.started?0:-1):Number(row.state);
    if(!(state>0)) {
      const live=await lobbyIndex.read([gameid]);
      if(live.has(gameid))state=0;
      else {
        const {rowCount}=await lobbyDb.query('SELECT 1 FROM game_start_jobs WHERE gameid=$1',[gameid]);
        if(rowCount)state=-1;
        else if(!row.started)state=(await lobbyIndex.openIds([gameid])).has(gameid)?-1:9;
        else if(Date.now()-new Date(row.started).getTime()<30000)state=-1;
        else state=await require('../shared/live-games').alive(liveRedis,row.gameserver)?10:-1;
      }
    }
    const userId=String(sessiondata[1] || '0'),sessionId=req.headers.cookie.slice(2);
    const side1=row.color1==='black'?'b':'w',side2=row.color2==='black'?'b':'w';
    let side='s';
    if((userId!=='0' && String(row.userid1)===userId) || row.sessionid1===sessionId)side=side1;
    else if((userId!=='0' && String(row.userid2)===userId) || row.sessionid2===sessionId)side=side2;
    const botLabel={en:'Level',es:'Nivel',zh:'级别'}[sessiondata[3]] || 'Level';
    const first=row.bot_program==='swift'?'Swift · '+botLabel+' '+row.bot_difficulty:row.username1;
    const second=row.sessionid2?.startsWith('bot:')?({en:'Bot',es:'Bot',zh:'机器人'}[sessiondata[3]] || 'Bot'):row.username2;
    const reversed=row.color1==='black';
    res.writeHead(200,{...resHeaders,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify({username1:reversed?second:first,username2:reversed?first:second,
      rating1:reversed?row.rating2:row.rating1,rating2:reversed?row.rating1:row.rating2,
      ratingdiff1:reversed?row.ratingdiff2:row.ratingdiff1,ratingdiff2:reversed?row.ratingdiff1:row.ratingdiff2,
      state,timeLabel:row.development?row.timecontrol1:null,initialtime:row.initialtime,increment:row.increment,rated:row.rated,gameserver:row.gameserver,side,
      bot:row.bot_program?{program:row.bot_program,difficulty:Number(row.bot_difficulty),side:row.bot_side}:null}));
  }catch(error){console.error('Game metadata:',error.message);res.writeHead(error.status || 503,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({error:error.status?error.message:'Game status temporarily unavailable'}));}
}

function gamedata(filename, mime, ext, res, req, resHeaders, sessiondata) {
  req.on('data', getgameinfo)
  function getgameinfo(chunk) {
    req.removeListener('data', getgameinfo);
    const postcontent = chunk.toString();
    if (gameidregex.test(postcontent) !== false) {
      // User input validated
      var client = new pg.Client(conString);
      client.connect();
      client.query('SELECT id, gameid, color1, moves, clock, events, eventsclock, result, ROUND(ratingdiff1) as ratingdiff1, ROUND(ratingdiff2) as ratingdiff2, clock1, clock2 FROM games WHERE gameid = $1', [postcontent], (err, response) => {
        if (err) {
          res.writeHead(500, { "Content-Type": "text/html" });
          res.end();
          client.end();
          console.log(err);
          return
        }
        if (response.rows.length === 1) {
          const re = response.rows[0]
          res.writeHead(200, { "Content-Type": "text/javascript" });
          res.end(JSON.stringify({ m: re.moves, c: re.clock, e: re.events, d: re.eventsclock, r: re.result, w: re.color1 === 'black' ? re.ratingdiff2 : re.ratingdiff1, b: re.color1 === 'black' ? re.ratingdiff1 : re.ratingdiff2, t: re.color1 === 'black' ? re.clock2 : re.clock1, u: re.color1 === 'black' ? re.clock1 : re.clock2 }))
        }
        client.end()
      })
    } else {
      res.writeHead(400, { "Content-Type": "text/html" });
      res.end();
      return;
    }
  }
}

function lightmode(filename, mime, ext, res, req, resHeaders, sessiondata) {
  sessiondata[2] = 'l'
  storeSessionData(req.headers['cookie'].slice(2), sessiondata, (err, result) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.error(err);
    } else {
      // Check if logged in as a user, and write preference in database if so.
      if (sessiondata[1] !== '0') {
        var client = new pg.Client(conString);
        client.connect();
        client.query('UPDATE users SET theme = $1 WHERE id = $2', [sessiondata[2], sessiondata[1]], (err, response) => {
          client.end()
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end();
        })
      } else {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end();
      }
    }
  });
}
function darkmode(filename, mime, ext, res, req, resHeaders, sessiondata) {
  sessiondata[2] = 'd'
  storeSessionData(req.headers['cookie'].slice(2), sessiondata, (err, result) => {
    if (err) {
      res.writeHead(500, { "Content-Type": "text/html" });
      res.end();
      console.error(err);
    } else {
      // Check if logged in as a user, and write preference in database if so.
      if (sessiondata[1] !== '0') {
        var client = new pg.Client(conString);
        client.connect();
        client.query('UPDATE users SET theme = $1 WHERE id = $2', [sessiondata[2], sessiondata[1]], (err, response) => {
          client.end()
          res.writeHead(200, { "Content-Type": "text/html" });
          res.end();
        })
      } else {
        res.writeHead(200, { "Content-Type": "text/html" });
        res.end();
      }
    }
  });
}

function notifyLobbyWatchers(gameid, publish, finished = false) {
  const event = { started: !finished, finished, gameid };
  if (publish) {
    redis.publish(lobbyChannel, finished ? JSON.stringify(event) : gameid);
  }
  const watchers = lobbyWatchers.get(gameid);
  if (!watchers || watchers.size === 0) return;
  const payload = 'data: ' + JSON.stringify(event) + '\n\n';
  watchers.forEach((entry) => {
    entry.res.write(payload);
    entry.res.end();
    clearInterval(entry.keepalive);
  });
  lobbyWatchers.delete(gameid);
}

function publishUserNotification(userid, payload) {
  if (!userid || userid === '0') return;
  try {
    redis.publish(notifyUserChannelPrefix + userid, JSON.stringify(payload));
  } catch (err) {
    console.error('notify/user publish error', err);
  }
}

function publishGlobalNotification(payload) {
  try {
    redis.publish(notifyGlobalChannel, JSON.stringify(payload));
  } catch (err) {
    console.error('notify/global publish error', err);
  }
}

function parseTimeControl(timecontrol) {
  const parts = typeof timecontrol === 'string' && /^(\d+(?:\.\d+)?)\+(\d+)$/.exec(timecontrol);
  if (parts) {
    const minutes = Number(parts[1]);
    const increment = Number(parts[2]);
    if (minutes <= 180 && increment <= 180 && minutes + increment > 0) {
      return { minutes, increment, raw: timecontrol };
    }
  }
  return { minutes: 5, increment: 0, raw: '5+0' };
}

function normalizeTimeControl(timecontrol) {
  if (lobbyTimeControls.includes(timecontrol)) return timecontrol;
  return '5+0';
}

function getPlayerIdentity(userid, sessionid) {
  if (userid && userid !== '0') return String(userid);
  return String(sessionid);
}

function assignColorsForGame(game) {
  var color1 = game.color1;
  var color2 = game.color2;
  if (game.randomcolor || (color1 !== 'white' && color1 !== 'black')) {
    if (Math.random() < 0.5) {
      color1 = 'white';
      color2 = 'black';
    } else {
      color1 = 'black';
      color2 = 'white';
    }
  } else {
    color2 = color1 === 'white' ? 'black' : 'white';
  }
  return { color1: color1, color2: color2, whiteIsPlayer1: color1 === 'white' };
}

function startGameOnServer(payload, callback) {
  const headers = {
    'authorization': gameServerAuthToken,
    'x-real-ip': gameServerAuthIp,
    'gn': payload.gameid,
    'w': payload.whitePlayerId,
    'b': payload.blackPlayerId,
    'wt': String(payload.time.minutes),
    'bt': String(payload.time.minutes),
    'wi': String(payload.time.increment),
    'bi': String(payload.time.increment),
    'wr': String(payload.whiteRatings.rating),
    'br': String(payload.blackRatings.rating),
    'wd': String(payload.whiteRatings.deviation),
    'bd': String(payload.blackRatings.deviation),
    'wv': String(payload.whiteRatings.volatility),
    'bv': String(payload.blackRatings.volatility)
  };
  if (payload.development) {
    headers['development-hybrid'] = payload.development.hybrid;
    headers['development-opening'] = payload.development.opening;
  }
  if (payload.bot) {
    headers['bot-program']=payload.bot.program;
    headers['bot-difficulty']=String(payload.bot.difficulty);
    headers['bot-side']=payload.bot.side;
  }
  if (payload.whiteBotElo != null) headers.bw = String(payload.whiteBotElo);
  if (payload.blackBotElo != null) headers.bb = String(payload.blackBotElo);
  let settled = false;
  let timer;
  function finish(err) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    if (err && !payload.retried) {
      return startGameOnServer({...payload,retried:true},callback);
    }
    callback(err);
  }
  const req = https.request(
    {
      hostname: payload.region ? payload.region.host : gameServerHost,
      path: '/ng',
      method: 'POST',
      port: 443,
      headers: headers
    },
    (re) => {
      re.resume();
      if (re.statusCode === 200) {
        finish(null);
        return;
      }
      finish(new Error('game server /ng failed: ' + re.statusCode));
    }
  );
  req.on('error', finish);
  timer = setTimeout(() => {
    const err = new Error('Game server request timed out');
    finish(err);
    req.destroy(err);
  }, 10000);
  req.end();
}

function validateFilters(filters) {
  function rating(value) {
    if (value === '' || value == null || !['string', 'number'].includes(typeof value)) return null;
    const number = Number(value);
    return Number.isFinite(number) && number >= 0 && number <= 4000 ? number : null;
  }
  function date(value) {
    if (typeof value !== 'string' || !value) return null;
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }
  const safe = {
    rated: filters.rated === true || filters.rated === '1' ? true
      : filters.rated === false || filters.rated === '0' ? false : null,
    eloMin: rating(filters.eloMin),
    eloMax: rating(filters.eloMax),
    username: typeof filters.username === 'string' && /^[a-zA-Z0-9_-]{1,30}$/.test(filters.username) ? filters.username : null,
    color: ['white', 'black', 'random'].includes(filters.color) ? filters.color : null,
    time: lobbyTimeControls.includes(filters.time) ? filters.time : null,
    mode: ['play', 'watch', 'finished'].includes(filters.mode) ? filters.mode : null
  };
  for (const key of ['createdFrom', 'createdTo', 'startedFrom', 'startedTo', 'finishedFrom', 'finishedTo']) {
    safe[key] = date(filters[key]);
  }
  return safe;
}

function handleLobbyList(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req, res, resHeaders, async data => {
    const filters = validateFilters(data);
    const activeIds=filters.mode==='finished'?[]:await lobbyIndex.ids();
    const values = [
      typeof filters.rated === 'boolean' ? filters.rated : null,
      filters.eloMin,
      filters.eloMax,
      filters.username || null,
      filters.color || null,
      filters.time || null,
      filters.mode || null,
      filters.createdFrom || null,
      filters.createdTo || null,
      filters.startedFrom || null,
      filters.startedTo || null,
      filters.finishedFrom || null,
      filters.finishedTo || null,
      100,
      String(sessiondata[1] || '0'),
      req.headers.cookie.slice(2),
      typeof data.gameid === 'string' && gameidregex.test(data.gameid) ? data.gameid : null,
      activeIds
    ];

    const sql = `
      SELECT g.id, g.gameid, g.rated, g.timecontrol1, g.randomcolor,
             g.color1, g.color2, g.created, g.started, g.finished, g.state,
             (g.sessionid2 IS NOT NULL OR g.userid2 IS NOT NULL) AS "hasOpponent",
             ((($15::bigint <> 0) AND (g.userid1 = $15 OR g.userid2=$15)) OR g.sessionid1 = $16::text OR g.sessionid2=$16::text) AS "isOwn",
             g.userid1 AS userid1, CASE WHEN g.bot_program='swift' THEN 'Swift · Level '||g.bot_difficulty::text ELSE u1.username END AS username1, ROUND(u1.rating)::int AS rating1,
             g.userid2 AS userid2, u2.username AS username2, ROUND(u2.rating)::int AS rating2
      FROM games g
      LEFT JOIN users u1 ON g.userid1 = u1.id
      LEFT JOIN users u2 ON g.userid2 = u2.id
      WHERE ($17::text IS NULL OR g.gameid = $17)
        AND ($7='finished' OR g.started IS NULL OR g.gameid=ANY($18::text[]))
        AND (g.started IS NOT NULL OR g.sessionid2 IS NULL OR g.sessionid1=$16 OR g.sessionid2=$16 OR ($15::bigint<>0 AND (g.userid1=$15 OR g.userid2=$15)))
        AND ($7 = 'finished' OR (g.finished IS NULL AND (g.state IS NULL OR g.state = 0)))
        AND ($1::boolean IS NULL OR g.rated = $1)
        AND ($2::numeric IS NULL OR COALESCE(u1.rating, 1500) >= $2)
        AND ($3::numeric IS NULL OR COALESCE(u1.rating, 1500) <= $3)
        AND ($4::text IS NULL OR u1.username ILIKE '%' || $4 || '%' OR u2.username ILIKE '%' || $4 || '%')
        AND (
          $5::text IS NULL
          OR ($5 = 'random' AND g.randomcolor = TRUE)
          OR ($5 IN ('white','black') AND g.randomcolor = FALSE AND g.color1 = $5)
        )
        AND ($6::text IS NULL OR g.timecontrol1 = $6)
        AND (
          $7::text IS NULL
          OR ($7 = 'play'     AND g.started IS NULL AND g.finished IS NULL)
          OR ($7 = 'watch'    AND g.started IS NOT NULL AND g.finished IS NULL)
          OR ($7 = 'finished' AND g.finished IS NOT NULL)
        )
        AND ($8::timestamptz IS NULL OR g.created  >= $8)
        AND ($9::timestamptz IS NULL OR g.created  <= $9)
        AND ($10::timestamptz IS NULL OR g.started >= $10)
        AND ($11::timestamptz IS NULL OR g.started <= $11)
        AND ($12::timestamptz IS NULL OR g.finished >= $12)
        AND ($13::timestamptz IS NULL OR g.finished <= $13)
      ORDER BY "isOwn" DESC, g.created DESC
      LIMIT $14;
    `;
    const { rows } = await lobbyDb.query(sql, values);
    const running=rows.filter(game=>game.started && !game.finished && !(Number(game.state)>0));
    const live=await lobbyIndex.read(running.map(game=>game.gameid));
    const waiting=await lobbyIndex.openIds(rows.filter(game=>!game.started).map(game=>game.gameid));
    const reservations=rows.length?await liveRedis.mget(rows.map(game=>'lobby:reserved:'+game.gameid)):[];
    return rows.filter((game,i)=>(!reservations[i]||game.isOwn)&&(filters.mode==='finished'?true:game.started?live.has(game.gameid):!game.hasOpponent && waiting.has(game.gameid)))
      .map(game=>({...game,...(live.has(game.gameid)?{live:live.get(game.gameid)}:{})}));
  });
}

async function lobbyGameStatus(gameid) {
  const {rows:[game]}=await lobbyDb.query('SELECT started,finished,state,userid2,sessionid2 FROM games WHERE gameid=$1',[gameid]);
  if(!game)throw lobbyError(404,'Game not found');
  const terminal=!!game.finished || Number(game.state)>0;
  const expired=!game.started && !terminal && game.userid2==null && game.sessionid2==null && !(await lobbyIndex.openIds([gameid])).has(gameid);
  const live=game.started && !terminal?(await lobbyIndex.read([gameid])).has(gameid):false;
  return {started:!!game.started && (terminal || live),finished:terminal || expired,expired,gameid};
}
function handleLobbyStatus(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req,res,resHeaders,async({gameid})=>{
    if(typeof gameid!=='string' || !gameidregex.test(gameid))throw lobbyError(400,'Invalid gameid');
    return lobbyGameStatus(gameid);
  });
}

async function handleLobbyWatch(filename, mime, ext, res, req, resHeaders, sessiondata) {
  const gameid = new URL(req.url, domainname).searchParams.get('gameid') || '';
  if (!gameidregex.test(gameid)) {
    res.writeHead(400, { ...resHeaders, 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Invalid gameid' }));
  }
  res.writeHead(200, { ...resHeaders, 'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });

  // Subscribe before checking the DB so a start notification cannot be missed.
  const entry = { res, keepalive: setInterval(() => res.write(':\n\n'), 15000) };
  if (!lobbyWatchers.has(gameid)) lobbyWatchers.set(gameid, new Set());
  lobbyWatchers.get(gameid).add(entry);
  res.on('close', () => {
    clearInterval(entry.keepalive);
    const watchers = lobbyWatchers.get(gameid);
    if (watchers) {
      watchers.delete(entry);
      if (!watchers.size) lobbyWatchers.delete(gameid);
    }
  });

  try {
    const game=await lobbyGameStatus(gameid);
    if(res.destroyed || res.writableEnded)return;
    if(game.started || game.finished)res.end('data: '+JSON.stringify(game)+'\n\n');
  } catch (err) {
    console.error('lobby/watch error', err);
    if (!res.destroyed && !res.writableEnded) res.end('data: ' + JSON.stringify({ error: 'Internal error' }) + '\n\n');
  }
}

// Keep parsing, responses and errors in one place for the matchmaking endpoints.
function lobbyError(status, message) {
  return Object.assign(new Error(message), { status });
}

function validLobbyId(id) {
  return (typeof id === 'string' || Number.isSafeInteger(id))
    && /^[1-9][0-9]{0,18}$/.test(String(id)) && BigInt(id) <= 9223372036854775807n;
}

function readLobbyJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += Buffer.byteLength(chunk);
      if (size > 16384) {
        chunks.length = 0;
        reject(lobbyError(413, 'Request body too large'));
      } else {
        chunks.push(Buffer.from(chunk));
      }
    });
    req.on('error', reject);
    req.on('aborted', () => reject(lobbyError(400, 'Request aborted')));
    req.on('end', () => {
      if (size > 16384) return;
      try {
        const data = JSON.parse(Buffer.concat(chunks).toString());
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error();
        resolve(data);
      } catch (err) {
        reject(lobbyError(400, 'Invalid JSON'));
      }
    });
  });
}

async function handleLobbyRequest(req, res, resHeaders, handler) {
  try {
    const result = await handler(await readLobbyJson(req));
    res.writeHead(200, { ...resHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(result));
  } catch (err) {
    if (!err.status || err.status >= 500) console.error(req.url + ' error', err);
    if (res.destroyed || res.writableEnded) return;
    res.writeHead(err.status || 500, { ...resHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.status ? err.message : 'Internal error', ...(err.gameid ? {gameid: err.gameid} : {}) }));
  }
}

function handleLobbyAction(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req, res, resHeaders, data => joinLobbyGame(data, req, sessiondata));
}

async function joinLobbyGame({ id, action }, req, sessiondata) {
    if (!validLobbyId(id) || !['join', 'watch'].includes(action)) {
      throw lobbyError(400, 'Invalid game id or action');
    }
    const { rows: [game] } = await lobbyDb.query(
      `SELECT id, gameid, userid1, userid2, sessionid1, sessionid2, rated, timecontrol1,
              randomcolor, color1, color2, started, finished, state, initialtime, increment, gameserver
       FROM games WHERE id = $1`, [id]);
    if (!game) throw lobbyError(404, 'Game not found');
    if (action === 'watch') {
      if (!game.started || game.finished || Number(game.state)>0 || !(await lobbyIndex.read([game.gameid])).has(game.gameid)) throw lobbyError(410, 'This game is no longer live.');
      return { success: true, mode: 'watch', gameid: game.gameid };
    }
    const joiningSession = req.headers.cookie.slice(2);
    if (!game.finished && game.sessionid2 === joiningSession) {
      if(game.started && !(await lobbyIndex.read([game.gameid])).has(game.gameid))throw lobbyError(410,'This game is no longer live.');
      const ready = game.started || await gameStarts.run(game.gameid);
      return { success:true, mode:'join', gameid:game.gameid, initializing:!ready };
    }
    if (game.started || game.finished) throw lobbyError(400, 'Game already started or finished');
    if (game.userid2 != null || game.sessionid2 != null) throw lobbyError(409, 'Game already full');

    const userId = String(sessiondata[1] || '0');
    const sessionId = req.headers.cookie.slice(2);
    const creatorId = String(game.userid1 || '0');
    if (game.sessionid1 === sessionId || (userId !== '0' && creatorId === userId)) {
      throw lobbyError(403, 'Cannot join your own game');
    }
    if (game.rated && (userId === '0' || creatorId === '0')) {
      throw lobbyError(403, 'Anonymous users cannot join rated games');
    }

    if(!(await lobbyIndex.openIds([game.gameid])).has(game.gameid))throw lobbyError(410,'This challenge has expired.');

    const reserved=await liveRedis.get('lobby:reserved:'+game.gameid);
    if(reserved){const target=JSON.parse(reserved);if(!(target.user!=='0'&&target.user===userId)&&target.session!==sessionId)throw lobbyError(403,'This rematch is reserved for the original opponent.');}

    // Fetch both players together, before claiming the game.
    const userIds = [...new Set([creatorId, userId].filter(id => id !== '0'))];
    const { rows } = await lobbyDb.query(
      'SELECT id, rating, deviation, volatility, role, uci_elo FROM users WHERE id = ANY($1::bigint[])', [userIds]);
    const ratings = Object.fromEntries(rows.map(row => [String(row.id), {
      rating: Number(row.rating), deviation: Number(row.deviation), volatility: Number(row.volatility),
      botElo: Number(row.role) === 3 ? Number(row.uci_elo || row.rating) : null
    }]));
    if (userIds.some(id => !ratings[id])) throw lobbyError(500, 'Error fetching ratings');
    const defaults = { rating: 1500, deviation: 200, volatility: 0.06 };
    const player1Ratings = ratings[creatorId] || defaults;
    const player2Ratings = ratings[userId] || defaults;
    if (game.rated && Math.abs(player1Ratings.rating - player2Ratings.rating) > 500) {
      throw lobbyError(403, 'Rating difference too large');
    }

    const time = parseTimeControl(game.timecontrol1);
    const colors = assignColorsForGame(game);
    const isBot = player1Ratings.botElo != null || player2Ratings.botElo != null;
    const region = await chooseRegion(gameRegions, lobbyDb,
      player1Ratings.botElo != null ? sessionId : game.sessionid1, sessionId, isBot);
    const payload = {
        gameid: game.gameid, region,
        whitePlayerId: colors.whiteIsPlayer1 ? getPlayerIdentity(creatorId, game.sessionid1) : getPlayerIdentity(userId, sessionId),
        blackPlayerId: colors.whiteIsPlayer1 ? getPlayerIdentity(userId, sessionId) : getPlayerIdentity(creatorId, game.sessionid1),
        time,
        whiteRatings: game.rated ? (colors.whiteIsPlayer1 ? player1Ratings : player2Ratings) : { rating: -1, deviation: 0, volatility: 0 },
        blackRatings: game.rated ? (colors.whiteIsPlayer1 ? player2Ratings : player1Ratings) : { rating: -1, deviation: 0, volatility: 0 },
        whiteBotElo: colors.whiteIsPlayer1 ? player1Ratings.botElo : player2Ratings.botElo,
        blackBotElo: colors.whiteIsPlayer1 ? player2Ratings.botElo : player1Ratings.botElo
    };
    const client = await lobbyDb.connect();
    try {
      await client.query('BEGIN');
      const claim = await client.query(`UPDATE games SET userid2=$1,sessionid2=$2,color1=$3,color2=$4,
        initialtime=$5,increment=$6,gameserver=$7 WHERE id=$8 AND userid2 IS NULL AND sessionid2 IS NULL
        AND started IS NULL AND finished IS NULL RETURNING id`,
        [userId,sessionId,colors.color1,colors.color2,time.minutes,time.increment,region.id,id]);
      if (!claim.rowCount) throw lobbyError(409,'Game already full');
      await client.query('INSERT INTO game_start_jobs (gameid,payload) VALUES ($1,$2::jsonb)',[game.gameid,JSON.stringify({
        payload,creatorId,userId,rated:Boolean(game.rated),whiteIsPlayer1:colors.whiteIsPlayer1,
        rating1:game.rated?player1Ratings.rating:null,rating2:game.rated?player2Ratings.rating:null
      })]);
      await client.query('COMMIT');
    } catch(error) { await client.query('ROLLBACK'); throw error; }
    finally { client.release(); }
    await lobbyIndex.close(game.gameid);
    const ready = await gameStarts.run(game.gameid);
    return { success: true, mode: 'join', gameid: game.gameid, initializing:!ready };
}

function handleLobbyCancel(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req, res, resHeaders, async ({ gameid }) => {
    if (typeof gameid !== 'string' || !gameidregex.test(gameid)) throw lobbyError(400, 'Invalid gameid');
    const { rowCount } = await lobbyDb.query(`UPDATE games SET finished=NOW(), state=9
      WHERE gameid=$1 AND started IS NULL AND finished IS NULL
      AND userid2 IS NULL AND sessionid2 IS NULL
      AND ((userid1=$2 AND $2::bigint<>0) OR sessionid1=$3)`,
      [gameid, String(sessiondata[1] || '0'), req.headers.cookie.slice(2)]);
    if (!rowCount) throw lobbyError(409, 'This challenge cannot be canceled. It may already have started.');
    await lobbyIndex.close(gameid);
    notifyLobbyWatchers(gameid, true, true);
    return { success: true, gameid };
  });
}

function handleLobbyCreate(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req, res, resHeaders, data => createLobbyGame(data, req, sessiondata));
}

async function createLobbyGame(data, req, sessiondata, reservation=null) {
    if (data.rated != null && ![true, false, '1', '0'].includes(data.rated)) throw lobbyError(400, 'Invalid game mode');
    const rated = data.rated === true || data.rated === '1';
    const userId = String(sessiondata[1] || '0');
    if (rated && userId === '0') throw lobbyError(403, 'Sign in to create a rated game.');
    const timecontrol = data.timecontrol == null ? '5+0' : data.timecontrol;
    if (!lobbyTimeControls.includes(timecontrol)) throw lobbyError(400, 'Choose a supported time control.');
    if (data.color != null && !['random','white','black'].includes(data.color)) throw lobbyError(400, 'Invalid color');
    const color = !rated && ['white', 'black'].includes(data.color) ? data.color : null;
    let creatorId = userId;
    const sessionId = req.headers.cookie.slice(2);
    let creatorSession = sessionId;
    const easy = data.easy === true || data.easy === '1';
    if (easy) {
      if (!validLobbyId(data.botId)) throw lobbyError(400, 'Invalid bot');
      const { rowCount } = await lobbyDb.query('SELECT id FROM users WHERE id=$1 AND role=3 AND development_engine IS NULL', [data.botId]);
      if (!rowCount) throw lobbyError(404, 'Bot not found');
      creatorId = String(data.botId);
      creatorSession = 'bot:' + creatorId + ':' + sessionId;
    }
    const client = await lobbyDb.connect();
    try {
      await client.query('BEGIN');
      // Serialize duplicate submissions across both web instances without a schema change.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', ['lobby:' + (userId === '0' ? sessionId : userId)]);
      if (easy) {
        const { rows:[existing] } = await client.query(`SELECT id,gameid FROM games
          WHERE sessionid1=$1 AND rated=$2 AND timecontrol1=$3 AND finished IS NULL
          ORDER BY created DESC LIMIT 1`,[creatorSession,rated,timecontrol]);
        if (existing) { await client.query('COMMIT'); return {success:true,...existing,reused:true}; }
      }
      if (!easy) {
        const {rows:pendingGames}=await client.query(`SELECT id,gameid,rated,timecontrol1,color1,randomcolor FROM games
          WHERE ((userid1=$1 AND $1::bigint<>0) OR sessionid1=$2) AND started IS NULL AND finished IS NULL
          AND userid2 IS NULL AND sessionid2 IS NULL ORDER BY created DESC FOR UPDATE`,[userId,sessionId]);
        const leased=await lobbyIndex.openIds(pendingGames.map(game=>game.gameid));
        for(const pending of pendingGames) {
          if(!leased.has(pending.gameid)) {await client.query('UPDATE games SET finished=NOW(),state=9 WHERE id=$1',[pending.id]);continue;}
          if(pending.rated===rated && pending.timecontrol1===timecontrol && (pending.randomcolor?color===null:pending.color1===color)) {
            const reserved=await liveRedis.get('lobby:reserved:'+pending.gameid);
            if(reservation&&(!reserved||JSON.stringify(reservation)!==reserved)||!reservation&&reserved)throw lobbyError(409,'You already have an open invitation.');
            await lobbyIndex.renew(pending.gameid,userId,sessionId);await client.query('COMMIT');return {success:true,id:pending.id,gameid:pending.gameid,reused:true};
          }
          throw Object.assign(lobbyError(409,'You already have an open challenge. Cancel it before creating another.'),{gameid:pending.gameid});
        }
      }
      const chars = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
      for (let attempt=0; attempt<3; attempt++) {
        const gameid = Array.from({length:9}, () => chars[crypto.randomInt(chars.length)]).join('');
        const { rows: [game] } = await client.query(`INSERT INTO games
          (gameid,userid1,sessionid1,rated,timecontrol1,randomcolor,color1,created)
          VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()) ON CONFLICT (gameid) DO NOTHING RETURNING id,gameid`,
          [gameid,creatorId,creatorSession,rated,timecontrol,color === null,color]);
        if (game) {
          if(reservation)await liveRedis.set('lobby:reserved:'+game.gameid,JSON.stringify(reservation),'EX',86400);
          await lobbyIndex.open(game.gameid,userId,sessionId);
          await client.query('COMMIT');
          await lobbyIndex.changed('challenge');
          return { success: true, id: game.id, gameid: game.gameid };
        }
      }
      throw lobbyError(503, 'Please try creating the game again.');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally { client.release(); }
}

function handleEasyBots(filename, mime, ext, res, req, resHeaders, sessiondata) {
  let body = '';
  req.on('data', chunk => { body += chunk; });
  req.on('end', () => {
    let data;
    try {
      data = JSON.parse(body);
    } catch (e) {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: 'Invalid JSON' }));
    }

    const timecontrol = normalizeTimeControl(data.timecontrol);

    const rawMin = data.eloMin == null || data.eloMin === '' ? NaN : Number(data.eloMin);
    const rawMax = data.eloMax == null || data.eloMax === '' ? NaN : Number(data.eloMax);
    const eloMin = Number.isFinite(rawMin) && rawMin >= 0 && rawMin <= 4000 ? rawMin : null;
    const eloMax = Number.isFinite(rawMax) && rawMax >= 0 && rawMax <= 4000 ? rawMax : null;
    const filterBy = data.filterBy === 'uci_elo' ? 'uci_elo' : 'rating';
    const filterField = filterBy === 'uci_elo' ? 'uci_elo' : 'rating';

    const sql = `
      SELECT id, username, ROUND(rating) AS rating, ROUND(uci_elo) AS uci_elo
      FROM users
      WHERE role = 3 AND development_engine IS NULL
        AND ($1::numeric IS NULL OR ${filterField} >= $1)
        AND ($2::numeric IS NULL OR ${filterField} <= $2)
      ORDER BY ${filterField} ASC
      LIMIT 200
    `;

    var client = new pg.Client(conString);
    client.connect();
    client.query(sql, [eloMin, eloMax], (err, result) => {
      if (err) {
        console.error('easy/bots error', err);
        res.writeHead(500, { 'Content-Type': 'application/json' });
        client.end();
        return res.end(JSON.stringify({ error: 'Internal error' }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(result.rows));
      client.end();
    });
  });
}

function handleEasyStart(filename, mime, ext, res, req, resHeaders, sessiondata) {
  return handleLobbyRequest(req,res,resHeaders,async data => {
    const level=botCatalog.difficulty(data.difficulty);
    if (data.bot != null && data.bot !== 'swift') throw lobbyError(400,'Unknown bot program');
    if (data.rated === true || data.rated === '1') throw lobbyError(400,'Built-in bot games are practice games.');
    const timecontrol=data.timecontrol || '5+0';
    if (!lobbyTimeControls.includes(timecontrol)) throw lobbyError(400,'Choose a supported time control.');
    if (data.color != null && !['random','white','black'].includes(data.color)) throw lobbyError(400,'Invalid color');
    const session=req.headers.cookie.slice(2),userId=String(sessiondata[1] || '0');
    const region=await chooseRegion(gameRegions,lobbyDb,session,session,true);
    const time=parseTimeControl(timecontrol);
    const colors=assignColorsForGame({randomcolor:!data.color || data.color==='random',
      color1:data.color==='white'?'black':data.color==='black'?'white':null});
    const side=colors.whiteIsPlayer1?'w':'b';
    const client=await lobbyDb.connect();
    let game;
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))',['easy:'+session]);
      const existing=await client.query(`SELECT g.gameid,g.started,EXISTS(SELECT 1 FROM game_start_jobs j WHERE j.gameid=g.gameid) AS initializing FROM games g WHERE sessionid2=$1
        AND bot_program='swift' AND bot_difficulty=$2 AND timecontrol1=$3 AND finished IS NULL
        AND ($4::text IS NULL OR color2=$4) ORDER BY created DESC LIMIT 1`,
        [session,level,timecontrol,['white','black'].includes(data.color)?data.color:null]);
      const existingLive=await lobbyIndex.read(existing.rows.map(game=>game.gameid));
      if (existing.rows.length && (existing.rows[0].initializing || existingLive.has(existing.rows[0].gameid))) { game=existing.rows[0]; await client.query('COMMIT'); }
      else {
        const chars='0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
        const gameid=Array.from({length:9},()=>chars[crypto.randomInt(chars.length)]).join('');
        const botIdentity='bot:swift:'+level;
        const unrated={rating:-1,deviation:0,volatility:0};
        const payload={gameid,region,time,whiteRatings:unrated,blackRatings:unrated,
          whitePlayerId:colors.whiteIsPlayer1?botIdentity:getPlayerIdentity(userId,session),
          blackPlayerId:colors.whiteIsPlayer1?getPlayerIdentity(userId,session):botIdentity,
          bot:{program:'swift',difficulty:level,side}};
        await client.query(`INSERT INTO games (gameid,userid1,sessionid1,userid2,sessionid2,rated,timecontrol1,
          randomcolor,color1,color2,initialtime,increment,gameserver,bot_program,bot_version,bot_difficulty,bot_side,created)
          VALUES ($1,0,$2,$3,$4,false,$5,$6,$7,$8,$9,$10,$11,'swift',1,$12,$13,NOW())`,
          [gameid,botIdentity,userId,session,timecontrol,!data.color||data.color==='random',colors.color1,colors.color2,
            time.minutes,time.increment,region.id,level,side]);
        await client.query('INSERT INTO game_start_jobs (gameid,payload) VALUES ($1,$2::jsonb)',[gameid,JSON.stringify({
          payload,creatorId:'0',userId,rated:false,whiteIsPlayer1:colors.whiteIsPlayer1,rating1:null,rating2:null
        })]);
        await client.query('COMMIT'); game={gameid,started:null};
      }
    } catch(error) { await client.query('ROLLBACK'); throw error; }
    finally {client.release();}
    const ready=game.started || await gameStarts.run(game.gameid);
    return {success:true,gameid:game.gameid,initializing:!ready,bot:{program:'swift',difficulty:level}};
  });
}

function handleRankedMatch(req, res, resHeaders, sessiondata) {
  return handleLobbyRequest(req, res, resHeaders, async data => {
    const userId = String(sessiondata[1] || '0');
    if (userId === '0') throw lobbyError(403, 'Sign in to create a rated game.');
    const timecontrol = data.timecontrol || '5+0';
    if (!lobbyTimeControls.includes(timecontrol)) throw lobbyError(400, 'Choose a supported time control.');
    // One allocator per time control across web instances. No SQL transaction spans network I/O.
    const key = 'matchmaking:' + timecontrol, token = crypto.randomBytes(16).toString('hex');
    if (await redis.set(key, token, 'NX', 'PX', 120000) !== 'OK') throw lobbyError(409, 'Matchmaking is busy. Please retry.');
    try {
      const session = req.headers.cookie.slice(2);
      const { rows:activeGames } = await lobbyDb.query(`SELECT g.gameid,g.started,EXISTS(SELECT 1 FROM game_start_jobs j WHERE j.gameid=g.gameid) AS initializing FROM games g WHERE rated=true
        AND finished IS NULL AND (state=0 OR state IS NULL) AND (userid1=$1 OR userid2=$1) AND userid2 IS NOT NULL ORDER BY started DESC LIMIT 30`, [userId]);
      const actual=await lobbyIndex.read(activeGames.map(game=>game.gameid));
      const active=activeGames.find(game=>game.initializing || actual.has(game.gameid));
      if (active) return { success:true, started:true, initializing:!active.started, gameid:active.gameid };
      const { rows:candidates } = await lobbyDb.query(`SELECT g.id,g.gameid FROM games g JOIN users u ON u.id=g.userid1
        JOIN users me ON me.id=$1 WHERE g.rated=true AND g.timecontrol1=$2
        AND g.started IS NULL AND g.finished IS NULL AND g.userid2 IS NULL AND g.sessionid2 IS NULL
        AND g.userid1<>$1 AND g.sessionid1<>$3 AND u.role<>3 AND ABS(u.rating-me.rating)<=500
        ORDER BY ABS(u.rating-me.rating),g.created LIMIT 5`, [userId,timecontrol,session]);
      const open=await lobbyIndex.openIds(candidates.map(game=>game.gameid));
      for (const candidate of candidates.filter(game=>open.has(game.gameid))) {
        if(await liveRedis.get('lobby:reserved:'+candidate.gameid))continue;
        try {
          const result = await joinLobbyGame({ id:candidate.id, action:'join' }, req, sessiondata);
          // Close this player's unclaimed challenge after successfully joining another.
          const closed = await lobbyDb.query(`UPDATE games SET finished=NOW(),state=9
            WHERE userid1=$1 AND gameid<>$2 AND started IS NULL AND finished IS NULL
            AND userid2 IS NULL AND sessionid2 IS NULL RETURNING gameid`,[userId,result.gameid]);
          for (const row of closed.rows) notifyLobbyWatchers(row.gameid,true,true);
          return { ...result, started:true };
        } catch(error) { if (![400,409,410].includes(error.status)) throw error; }
      }
      const game = await createLobbyGame({ rated:true, timecontrol }, req, sessiondata);
      return { ...game, started:false };
    } finally {
      await redis.eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",1,key,token);
    }
  });
}

// Account preferences sync across devices; anonymous preferences belong to this session.
async function handleUiPreferences(req,res,headers,session) {
  const {normalize}=require('../shared/ui-preferences');
  const user=String(session[1] || '0'),key='ui:preferences:'+req.headers.cookie.slice(2);
  try {
    let preferences;
    if(req.method==='POST') {
      preferences=normalize(await readLobbyJson(req));
      if(user!=='0') await lobbyDb.query('UPDATE users SET ui_preferences=$1::jsonb WHERE id=$2',[JSON.stringify(preferences),user]);
      else await redis.set(key,JSON.stringify(preferences),'EX',31536000);
    } else if(user!=='0') {
      const {rows:[row]}=await lobbyDb.query('SELECT ui_preferences FROM users WHERE id=$1',[user]);
      preferences=normalize(row?.ui_preferences);
    } else {
      const saved=await redis.get(key);preferences=normalize(saved?JSON.parse(saved):{});
    }
    res.writeHead(200,{...headers,'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify({preferences,account:user!=='0'}));
  } catch(error) {
    console.error('UI preferences:',error.message);
    res.writeHead(error.status || 500,{'Content-Type':'application/json','Cache-Control':'no-store'});
    res.end(JSON.stringify({error:'Could not save preferences'}));
  }
}

// Casual queue shares the live challenge lease and fair region allocator.
async function findCasualGame(data,req,sessiondata){
 const timecontrol=data.timecontrol||'5+0';
 if(!lobbyTimeControls.includes(timecontrol))throw lobbyError(400,'Choose a supported time control.');
 const key='matchmaking:casual:'+timecontrol,token=crypto.randomBytes(16).toString('hex');
 if(await liveRedis.set(key,token,'NX','PX',120000)!=='OK')throw lobbyError(409,'Matchmaking is busy. Please retry.');
 try{
  const user=String(sessiondata[1]||'0'),session=req.headers.cookie.slice(2);
  const {rows}=await lobbyDb.query(`SELECT id,gameid FROM games WHERE rated=false AND timecontrol1=$1
   AND started IS NULL AND finished IS NULL AND userid2 IS NULL AND sessionid2 IS NULL
   AND sessionid1<>$2 AND ($3::bigint=0 OR userid1<>$3) AND bot_program IS NULL ORDER BY created LIMIT 30`,[timecontrol,session,user]);
  const leased=await lobbyIndex.openIds(rows.map(g=>g.gameid));
  for(const row of rows){if(!leased.has(row.gameid)||await liveRedis.get('lobby:reserved:'+row.gameid))continue;
   try{const joined=await joinLobbyGame({id:row.id,action:'join'},req,sessiondata);
    const closed=await lobbyDb.query(`UPDATE games SET finished=NOW(),state=9 WHERE sessionid1=$1 AND gameid<>$2 AND started IS NULL AND finished IS NULL AND userid2 IS NULL AND sessionid2 IS NULL RETURNING gameid`,[session,joined.gameid]);
    for(const game of closed.rows)notifyLobbyWatchers(game.gameid,true,true);return {...joined,started:true};}catch(error){if(![400,403,409,410].includes(error.status))throw error;}
  }
  return {...await createLobbyGame({rated:false,timecontrol},req,sessiondata),started:false};
 }finally{await liveRedis.eval("if redis.call('GET',KEYS[1])==ARGV[1] then return redis.call('DEL',KEYS[1]) end return 0",1,key,token);}
}
