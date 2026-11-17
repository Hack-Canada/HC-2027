/**
 * Mailing list backend: saves hero sign-ups to a Google Sheet, emails each new sign-up a
 * confirmation through Resend, and handles unsubscribes from hackcanada.org/unsubscribe.
 *
 * Sign-ups return as soon as the row is saved. A one-minute trigger (processPending) sends
 * the queued confirmations and retries temporary failures such as Resend's daily limit.
 *
 * Setup (once):
 *   1. Create the project either way:
 *        - Bound: open the Sheet → Extensions → Apps Script.
 *        - Standalone: script.google.com → New project, then add a Script Property
 *          SPREADSHEET_ID set to the ID in the Sheet's URL (docs.google.com/spreadsheets/d/<ID>/edit).
 *          Use this when the Extensions menu fails because you're signed into several Google accounts.
 *   2. Replace the editor contents with this file and save.
 *   3. Add a Resend API key with sending access as the Script Property RESEND_API_KEY.
 *   4. Pick setup in the function dropdown → Run, and approve the permissions. It adds the
 *      Sheet headers, creates the unsubscribe secret and starts the one-minute trigger.
 *   5. Deploy → New deployment → type "Web app".
 *        Execute as: Me
 *        Who has access: Anyone
 *   6. Copy the web app URL (ends in /exec) and set it as
 *      PUBLIC_MAILING_LIST_ENDPOINT in Vercel (Production + Preview), then redeploy.
 *
 * After editing this script, use Deploy → Manage deployments → edit → "New version"
 * so the same /exec URL picks up the change.
 */

const SHEET_NAME = 'Signups';
const HEADERS = ['Signed up at', 'Email', 'Source', 'Confirmation', 'Unsubscribed at'];
const COL = { SIGNED_UP: 1, EMAIL: 2, SOURCE: 3, STATUS: 4, UNSUBSCRIBED: 5 };

const SITE_URL = 'https://hackcanada.org';
// Send-only: no inbox exists for this address, so the email tells people not to reply.
const EMAIL_FROM = 'Hack Canada <newsletter@hackcanada.org>';

// Confirmations sent per trigger run. Keeps each run well inside Apps Script's time limit.
const BATCH_SIZE = 20;
// A row left in "sending" this long belongs to a run that crashed, so it is queued again.
const STALE_SENDING_MS = 10 * 60 * 1000;

// processPending runs every minute, but most minutes nobody has signed up. Instead of reading
// the whole Sheet each time, sign-ups raise this Script Property flag and processPending only
// scans when it is set. It is cleared, under the lock, once a scan finds nothing left to send.
const QUEUE_FLAG = 'QUEUE_HAS_WORK';
// Scan anyway at least this often, so rows set back to "pending" by hand in the Sheet (which
// doesn't raise the flag) still go out.
const FULL_SCAN_EVERY_MS = 60 * 60 * 1000;
const LAST_FULL_SCAN = 'LAST_FULL_SCAN_AT';

// Requiring a letter or digit first also keeps formula-looking input (=, +, -, @) out of the Sheet.
const EMAIL_PATTERN = /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

function doPost(e) {
  const params = (e && e.parameter) || {};
  if (params.action === 'unsubscribe') return respond(unsubscribe(params));

  // Honeypot field: real visitors never see it, so anything here is a bot.
  if (params.company) return respond({ ok: true });

  const email = normalizeEmail(params.email);
  if (!email) return respond({ ok: false, error: 'invalid_email' });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const row = findRow(sheet, email);
    if (row && !sheet.getRange(row, COL.UNSUBSCRIBED).getValue()) {
      return respond({ ok: true, duplicate: true });
    }
    if (row) {
      // Signing up again after unsubscribing re-subscribes and re-sends the confirmation.
      sheet.getRange(row, COL.STATUS, 1, 2).setValues([['pending', '']]);
    } else {
      sheet.appendRow([new Date(), email, String(params.source || '').slice(0, 100), 'pending', '']);
    }
    PropertiesService.getScriptProperties().setProperty(QUEUE_FLAG, '1');
  } finally {
    lock.releaseLock();
  }
  return respond({ ok: true });
}

/**
 * Runs every minute from the trigger setup() creates. Claims a batch of pending rows under
 * the lock, then sends outside it so sign-ups never wait on Resend.
 */
function processPending() {
  const props = PropertiesService.getScriptProperties();
  const now = Date.now();
  const fullScanDue = now - Number(props.getProperty(LAST_FULL_SCAN) || 0) > FULL_SCAN_EVERY_MS;
  // The cheap idle path: one property read, no Sheet access.
  if (!props.getProperty(QUEUE_FLAG) && !fullScanDue) return;

  const claimed = [];
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (fullScanDue) props.setProperty(LAST_FULL_SCAN, String(now));
    const sheet = getSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      props.deleteProperty(QUEUE_FLAG);
      return;
    }
    const rows = sheet.getRange(2, 1, lastRow - 1, HEADERS.length).getValues();
    // True when something is still queued that this run isn't sending: rows past the batch
    // limit, or rows another run is sending right now.
    let outstanding = false;
    for (let i = 0; i < rows.length; i++) {
      const status = String(rows[i][COL.STATUS - 1]);
      const sending = status.startsWith('sending ');
      const stale = sending && now - Number(status.slice(8)) > STALE_SENDING_MS;
      if (sending && !stale) outstanding = true;
      if (!status.startsWith('pending') && !stale) continue;
      if (rows[i][COL.UNSUBSCRIBED - 1]) {
        sheet.getRange(i + 2, COL.STATUS).setValue('skipped: unsubscribed');
        continue;
      }
      if (claimed.length >= BATCH_SIZE) {
        outstanding = true;
        break;
      }
      sheet.getRange(i + 2, COL.STATUS).setValue('sending ' + now);
      claimed.push({ row: i + 2, email: String(rows[i][COL.EMAIL - 1]) });
    }
    // Nothing claimed and nothing left: the queue is empty, so idle runs can stop scanning.
    // When rows were claimed the flag stays up, and the next run confirms they all went out
    // (or picks up any that came back as "pending: …" retries) before clearing it.
    if (!claimed.length && !outstanding) props.deleteProperty(QUEUE_FLAG);
  } finally {
    lock.releaseLock();
  }

  const sheet = getSheet();
  for (let i = 0; i < claimed.length; i++) {
    const result = sendConfirmation(claimed[i].email);
    sheet.getRange(claimed[i].row, COL.STATUS).setValue(result.status);
    if (result.stopBatch) {
      // Resend is rate limiting or down: hand the rest back to the queue for the next run.
      for (let j = i + 1; j < claimed.length; j++) sheet.getRange(claimed[j].row, COL.STATUS).setValue('pending');
      break;
    }
  }
}

/**
 * Returns { status, stopBatch }. status is what goes in the Confirmation column: "sent",
 * "failed: …" for errors retrying won't fix, or "pending: …" to try again on a later run.
 */
function sendConfirmation(email) {
  // Tolerate whitespace or quotes picked up when pasting the key into Script Properties.
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('RESEND_API_KEY') || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (!apiKey) return { status: 'pending: no RESEND_API_KEY', stopBatch: true };

  const unsubscribeUrl = unsubscribeLink(email);
  const payload = {
    from: EMAIL_FROM,
    to: [email],
    subject: "You're on the Hack Canada mailing list",
    // Lets Gmail, Apple Mail and others show their own Unsubscribe button next to the sender.
    headers: { 'List-Unsubscribe': '<' + unsubscribeUrl + '>' },
    text: [
      "You're on the list!",
      '',
      "Thanks for signing up for Hack Canada 2027 updates. We'll let you know as soon as applications open, plus any other news about the event.",
      '',
      'When: January 8-10, 2027',
      'Format: In-person hackathon',
      '',
      SITE_URL,
      '',
      'See you soon,',
      'The Hack Canada team',
      '',
      "Didn't sign up? You can ignore this email. This address doesn't receive replies.",
      'Unsubscribe: ' + unsubscribeUrl,
    ].join('\n'),
    html: confirmationHtml(unsubscribeUrl),
  };

  try {
    const res = UrlFetchApp.fetch('https://api.resend.com/emails', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + apiKey },
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
    });
    const status = res.getResponseCode();
    if (status >= 200 && status < 300) return { status: 'sent', stopBatch: false };

    const body = res.getContentText();
    console.error('Resend rejected confirmation', status, body);
    let reason = body;
    try {
      const error = JSON.parse(body);
      reason = [error.name, error.message].filter(Boolean).join(': ');
    } catch (parseError) {
      // Not JSON; keep the raw body.
    }
    const detail = ('HTTP ' + status + ' ' + reason).trim().slice(0, 180);
    // 429 (rate or daily limit) and 5xx clear up on their own; other 4xx need a person.
    if (status === 429 || status >= 500) return { status: 'pending: retrying after ' + detail, stopBatch: true };
    return { status: 'failed: ' + detail, stopBatch: false };
  } catch (error) {
    console.error('Resend request failed', error);
    return { status: 'pending: retrying after ' + String(error).slice(0, 120), stopBatch: true };
  }
}

/** Handles the POST from hackcanada.org/unsubscribe. */
function unsubscribe(params) {
  const email = normalizeEmail(params.email);
  if (!email || !tokensMatch(String(params.token || ''), unsubscribeToken(email))) {
    return { ok: false, error: 'invalid_link' };
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = getSheet();
    const row = findRow(sheet, email);
    if (row && !sheet.getRange(row, COL.UNSUBSCRIBED).getValue()) {
      sheet.getRange(row, COL.UNSUBSCRIBED).setValue(new Date());
    }
  } finally {
    lock.releaseLock();
  }
  // Same answer whether or not the address was on the list, so the page can't be used to probe it.
  return { ok: true };
}

function unsubscribeLink(email) {
  return SITE_URL + '/unsubscribe?e=' + encodeURIComponent(email) + '&t=' + unsubscribeToken(email);
}

/** HMAC of the address, so a link only unsubscribes the person it was sent to. */
function unsubscribeToken(email) {
  const signature = Utilities.computeHmacSha256Signature(email, unsubscribeSecret());
  return Utilities.base64EncodeWebSafe(signature).replace(/=+$/, '');
}

function tokensMatch(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function unsubscribeSecret() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('UNSUBSCRIBE_SECRET');
  if (!secret) {
    // Normally created by setup(); this covers a project that skipped it.
    secret = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('UNSUBSCRIBE_SECRET', secret);
  }
  return secret;
}

function normalizeEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : '';
}

/**
 * The inbox an address actually delivers to, used only to spot duplicates: "+tag" suffixes
 * are dropped for every domain, and Gmail also ignores dots and treats googlemail.com as
 * gmail.com. Without this, one inbox could be signed up (and emailed) once per alias.
 */
function inboxKey(email) {
  const at = email.lastIndexOf('@');
  let local = email.slice(0, at).split('+')[0];
  let domain = email.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return local + '@' + domain;
}

/** 1-based row whose address reaches the same inbox, or 0. */
function findRow(sheet, email) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 0;
  const key = inboxKey(email);
  const emails = sheet.getRange(2, COL.EMAIL, lastRow - 1, 1).getValues();
  for (let i = 0; i < emails.length; i++) {
    if (inboxKey(String(emails[i][0]).trim().toLowerCase()) === key) return i + 2;
  }
  return 0;
}

function getSheet() {
  // Kept in Script Properties rather than in the code, so pasting a new version of this file
  // can't wipe it. Bound scripts don't need it.
  const spreadsheetId = String(PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID') || '').trim();
  const spreadsheet = spreadsheetId ? SpreadsheetApp.openById(spreadsheetId) : SpreadsheetApp.getActiveSpreadsheet();
  if (!spreadsheet) throw new Error('No spreadsheet: set the SPREADSHEET_ID Script Property');
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * Run once from the editor after pasting this file (and again any time, it's safe to repeat).
 * Fills in missing Sheet headers, creates the unsubscribe secret, replaces the one-minute
 * trigger, then sends anything already queued, which also prompts for every permission.
 */
function setup() {
  const sheet = getSheet();
  const header = sheet.getRange(1, 1, 1, HEADERS.length);
  header.setValues([header.getValues()[0].map((value, i) => value || HEADERS[i])]);

  unsubscribeSecret();

  for (const trigger of ScriptApp.getProjectTriggers()) {
    if (trigger.getHandlerFunction() === 'processPending') ScriptApp.deleteTrigger(trigger);
  }
  ScriptApp.newTrigger('processPending').timeBased().everyMinutes(1).create();

  PropertiesService.getScriptProperties().setProperty(QUEUE_FLAG, '1');
  processPending();
}

/**
 * The confirmation email. Email clients ignore most modern CSS, so this sticks to tables,
 * inline styles and absolute image URLs.
 */
function confirmationHtml(unsubscribeUrl) {
  const navy = '#043251';
  const ink = '#102b3d';
  const muted = '#6b7f8e';
  const display = "'Londrina Solid', 'Arial Black', Arial, sans-serif";
  const body = "Inter, 'Helvetica Neue', Helvetica, Arial, sans-serif";

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>You're on the Hack Canada mailing list</title>
<link href="https://fonts.googleapis.com/css2?family=Londrina+Solid&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>
  @media (max-width: 600px) {
    .card { border-radius: 0 !important; }
    .pad { padding-left: 24px !important; padding-right: 24px !important; }
    .title { font-size: 34px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:#e6f1fc;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;">We'll email you as soon as applications for Hack Canada 2027 open.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e6f1fc;">
  <tr>
    <td align="center" style="padding:32px 12px;">
      <table role="presentation" class="card" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 8px 28px rgba(16,43,61,0.10);">
        <tr>
          <td>
            <a href="${SITE_URL}" style="display:block;"><img src="https://i.imgur.com/1XEh2cc.png" width="560" alt="The Hack Canada beaver sailing past a lighthouse" style="display:block;width:100%;max-width:560px;height:auto;border:0;"></a>
          </td>
        </tr>
        <tr>
          <td class="pad" style="padding:36px 44px 8px;">
            <h1 class="title" style="margin:0 0 14px;font-family:${display};font-size:40px;line-height:1.05;font-weight:400;color:${navy};">You're on the list!</h1>
            <p style="margin:0 0 24px;font-family:${body};font-size:16px;line-height:1.6;color:${ink};">Thanks for signing up for Hack Canada 2027 updates. We'll let you know as soon as applications open, plus any other news about the event.</p>
          </td>
        </tr>
        <tr>
          <td class="pad" style="padding:0 44px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef6fe;border-radius:16px;">
              <tr>
                <td style="padding:18px 22px;font-family:${body};font-size:15px;line-height:1.5;color:${ink};">
                  <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${muted};">When</div>
                  <div style="margin:2px 0 12px;font-weight:600;">January 8-10, 2027</div>
                  <div style="font-size:12px;font-weight:600;letter-spacing:0.08em;text-transform:uppercase;color:${muted};">Format</div>
                  <div style="margin-top:2px;font-weight:600;">In-person hackathon</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="pad" align="left" style="padding:28px 44px 8px;">
            <a href="${SITE_URL}" style="display:inline-block;padding:14px 28px;border-radius:999px;background:${navy};font-family:${body};font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">Visit hackcanada.org &rarr;</a>
          </td>
        </tr>
        <tr>
          <td class="pad" style="padding:24px 44px 36px;font-family:${body};font-size:16px;line-height:1.6;color:${ink};">
            See you soon,<br><strong>The Hack Canada team</strong>
          </td>
        </tr>
        <tr>
          <td class="pad" style="padding:22px 44px 28px;border-top:1px solid #e4edf5;">
            <table role="presentation" cellpadding="0" cellspacing="0">
              <tr>
                <td style="padding-right:14px;vertical-align:middle;">
                  <img src="${SITE_URL}/social-preview.png" width="44" height="44" alt="Hack Canada" style="display:block;border:0;border-radius:50%;">
                </td>
                <td style="vertical-align:middle;font-family:${body};font-size:12px;line-height:1.5;color:${muted};">
                  Didn't sign up? You can ignore this email. This address doesn't receive replies.<br>
                  <a href="${SITE_URL}" style="color:${muted};">hackcanada.org</a> &middot; <a href="${unsubscribeUrl}" style="color:${muted};">Unsubscribe</a>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

function respond(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
