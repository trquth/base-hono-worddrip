/**
 * Worddrip scheduler (Google Apps Script).
 *
 * Calls the Worker's POST /words/send on a schedule. Each call sends the next word of the selected lesson to the
 * bot's chat, exactly as the Next Word button does (picture, AI example, buttons; progress saved). When the lesson is
 * finished it sends the lesson-done message; with no lesson selected it sends "choose a lesson first".
 *
 * Setup (see gas/README.md):
 *   1. Push it with the "Push Apps Script" workflow: it writes the Worker's https URL (e.g.
 *      https://worddrip.<subdomain>.workers.dev) into WORKER_URL and the Worker's API_KEY into API_KEY below, from the
 *      repository variable WORKER_URL and the repository secret API_KEY, and fails when either is empty. There is no
 *      default and no Script Property: a copy pasted by hand has empty values and every call throws.
 *   2. Run checkSetup, then installTriggers once, and authorize when asked.
 *
 * The repository never contains the key: API_KEY below is empty here and is filled in only in the pushed copy.
 * Anyone who can open the Apps Script project can read it, so keep the project private. Never log the key.
 */

/** Whole hours (0-23, Vietnam time) at which to send a word. One daily trigger per hour; each fires within that hour. */
var HOURS = [7, 11, 14, 17, 21];

/** The project version (package.json) this file was pushed from; .github/workflows/gas.yml writes it on every push. */
var VERSION = 'dev';

/** The Worker's https URL; .github/workflows/gas.yml writes it on every push from the repository variable WORKER_URL.
 *  Empty in the repository, and there is no default: workerUrl_() throws while it is empty. */
var WORKER_URL = '';

/** The Worker's API_KEY; .github/workflows/gas.yml writes it on every push from the repository secret API_KEY.
 *  Empty in the repository, there is no default, and it is never logged: apiKey_() throws while it is empty. */
var API_KEY = '';

var TIME_ZONE = 'Asia/Ho_Chi_Minh';
var HANDLER = 'sendWord';

/** Called by the time triggers: send the next word now. Throws on failure, so Apps Script emails the owner. */
function sendWord() {
  var res = callWorker_('post', '/words/send');
  var body = parseJson_(res.getContentText());
  var status = res.getResponseCode();
  if (status === 200) {
    var data = body && body.data ? body.data : {};
    if (data.status === 'sent') Logger.log('v' + VERSION + ' sent the word "' + data.word + '".');
    else if (data.status === 'done') Logger.log('v' + VERSION + ' lesson finished (' + data.total + ' words): sent the lesson-done message.');
    else Logger.log('v' + VERSION + ' no lesson selected: sent "choose a lesson first". Pick one with /all_lessons.');
    return;
  }
  var code = body && body.error ? body.error.code : 'UNKNOWN';
  var message = 'v' + VERSION + ' POST /words/send answered ' + status + ' ' + code + ': ' + hint_(status, code);
  Logger.log(message);
  throw new Error(message);
}

/** Run once by hand: one daily trigger per hour in HOURS. Removes every existing trigger of this project first. */
function installTriggers() {
  removeTriggers();
  HOURS.forEach(function (hour) {
    ScriptApp.newTrigger(HANDLER).timeBased().everyDays(1).atHour(hour).inTimezone(TIME_ZONE).create();
  });
  Logger.log('Installed ' + HOURS.length + ' daily triggers for ' + HANDLER + ' at ' + HOURS.join(', ') + ' h (' + TIME_ZONE + ').');
}

/**
 * Deletes every trigger of this project, not only sendWord: the project holds only this script, and a trigger left over
 * from an older script (e.g. fetchAll) fails with "Script function not found" and emails the owner on every run.
 */
function removeTriggers() {
  var removed = 0;
  var stale = [];
  ScriptApp.getProjectTriggers().forEach(function (trigger) {
    var handler = trigger.getHandlerFunction();
    if (handler !== HANDLER && stale.indexOf(handler) === -1) stale.push(handler);
    ScriptApp.deleteTrigger(trigger);
    removed++;
  });
  Logger.log('Removed ' + removed + ' trigger(s)' + (stale.length ? ', including stale ones for: ' + stale.join(', ') : '') + '.');
}

/** Checks the setup without sending anything to Telegram: the key is set and accepted, and Supabase is connected. */
function checkSetup() {
  apiKey_(); // throws when missing
  Logger.log('Script v' + VERSION + ', Worker: ' + workerUrl_());
  var health = UrlFetchApp.fetch(workerUrl_() + '/health', { muteHttpExceptions: true });
  var healthBody = parseJson_(health.getContentText());
  var workerVersion = healthBody && healthBody.data ? healthBody.data.version : 'unknown';
  Logger.log('GET /health → ' + health.getResponseCode() + ' (Worker v' + workerVersion + ')');
  if (VERSION !== 'dev' && workerVersion !== VERSION) {
    Logger.log('Note: the script is v' + VERSION + ' but the Worker is v' + workerVersion + '.');
  }
  var supabase = callWorker_('get', '/health/supabase');
  var status = supabase.getResponseCode();
  var body = parseJson_(supabase.getContentText());
  if (status === 200) {
    Logger.log('GET /health/supabase → 200 (API_KEY accepted, Supabase connected)');
  } else {
    var error = body && body.error ? body.error : {};
    Logger.log('GET /health/supabase → ' + status + ' ' + (error.code || 'UNKNOWN') + ': ' + (error.hint || hint_(status, error.code)));
  }
  var triggers = ScriptApp.getProjectTriggers().filter(function (t) {
    return t.getHandlerFunction() === HANDLER;
  });
  Logger.log(triggers.length + ' ' + HANDLER + ' trigger(s) installed.');
}

// ---- helpers ------------------------------------------------------------------------------------

function callWorker_(method, path, payload) {
  var options = {
    method: method,
    headers: { Authorization: 'Bearer ' + apiKey_() },
    muteHttpExceptions: true
  };
  if (payload !== undefined) {
    options.contentType = 'application/json';
    options.payload = JSON.stringify(payload);
  }
  return UrlFetchApp.fetch(workerUrl_() + path, options);
}

function apiKey_() {
  var key = (API_KEY || '').trim();
  if (!key) throw new Error('API_KEY is not set: set the API_KEY repository secret and push again.');
  return key;
}

function workerUrl_() {
  var url = (WORKER_URL || '').trim().replace(/\/+$/, '');
  if (!/^https:\/\//.test(url)) {
    throw new Error("WORKER_URL is not set: set the WORKER_URL repository variable (the Worker's https URL) and push again.");
  }
  return url;
}

function parseJson_(text) {
  try {
    return JSON.parse(text);
  } catch (e) {
    return null;
  }
}

function hint_(status, code) {
  if (status === 401) return "API_KEY differs from the Worker's API_KEY: update the API_KEY repository secret and push again";
  if (status === 404) return 'the Worker has no such route: check WORKER_URL, or deploy the Worker';
  if (status === 503) return 'the Worker cannot send: NOTIFY_API_KEY (buzz) is not set on the Worker';
  if (code === 'SUPABASE_ERROR') return 'the Worker could not read Supabase: run checkSetup';
  if (code === 'TELEGRAM_ERROR') return 'buzz or Telegram failed; the next run retries';
  if (status === 502) return 'a service behind the Worker failed; the next run retries';
  return 'unexpected answer';
}
