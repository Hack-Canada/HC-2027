/**
 * Mailing list backend: appends hero sign-ups to a Google Sheet and emails each new
 * sign-up a confirmation through Resend.
 *
 * Setup (once):
 *   1. Create the project either way:
 *        - Bound: open the Sheet → Extensions → Apps Script.
 *        - Standalone: script.google.com → New project, then add a Script Property
 *          SPREADSHEET_ID set to the ID in the Sheet's URL (docs.google.com/spreadsheets/d/<ID>/edit).
 *          Use this when the Extensions menu fails because you're signed into several Google accounts.
 *   2. Replace the editor contents with this file and save.
 *   3. Deploy → New deployment → type "Web app".
 *        Execute as: Me
 *        Who has access: Anyone
 *   4. Copy the web app URL (ends in /exec) and set it as
 *      PUBLIC_MAILING_LIST_ENDPOINT in Vercel (Production + Preview), then redeploy.
 *   5. Confirmation emails: verify hackcanada.org in Resend, create an API key with
 *      sending access, and add it under Project Settings → Script Properties as
 *      RESEND_API_KEY. Without it, sign-ups are still saved and no email is sent.
 *
 * After editing this script, use Deploy → Manage deployments → edit → "New version"
 * so the same /exec URL picks up the change.
 */

const SHEET_NAME = 'Signups';
const HEADERS = ['Signed up at', 'Email', 'Source', 'Confirmation'];

// Send-only: no inbox exists for this address, so the email tells people not to reply.
const EMAIL_FROM = 'Hack Canada <newsletter@hackcanada.org>';

// Requiring a letter or digit first also keeps formula-looking input (=, +, -, @) out of the Sheet.
const EMAIL_PATTERN = /^[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;

function doPost(e) {
  const params = (e && e.parameter) || {};

  // Honeypot field: real visitors never see it, so anything here is a bot.
  if (params.company) return respond({ ok: true });

  const email = String(params.email || '').trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return respond({ ok: false, error: 'invalid_email' });
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let sheet;
  let row;
  try {
    sheet = getSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const existing = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
      if (existing.some((r) => r[0] === email)) return respond({ ok: true, duplicate: true });
    }
    sheet.appendRow([new Date(), email, String(params.source || '').slice(0, 100), 'pending']);
    row = sheet.getLastRow();
  } finally {
    lock.releaseLock();
  }

  // Sent outside the lock so a slow email doesn't hold up other sign-ups. The sign-up is
  // already saved, so a failed email is only recorded in the Confirmation column.
  sheet.getRange(row, 4).setValue(sendConfirmation(email));

  return respond({ ok: true });
}

/** Returns what to record in the Confirmation column: "sent", "skipped: …" or "failed: …". */
function sendConfirmation(email) {
  // Tolerate whitespace or quotes picked up when pasting the key into Script Properties.
  const apiKey = String(PropertiesService.getScriptProperties().getProperty('RESEND_API_KEY') || '')
    .trim()
    .replace(/^["']|["']$/g, '');
  if (!apiKey) return 'skipped: no RESEND_API_KEY';

  const payload = {
    from: EMAIL_FROM,
    to: [email],
    subject: "You're on the Hack Canada mailing list",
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
    ].join('\n'),
    html: confirmationHtml(),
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
    if (status >= 200 && status < 300) return 'sent';
    const body = res.getContentText();
    console.error('Resend rejected confirmation', status, body);
    let reason = '';
    try {
      const error = JSON.parse(body);
      reason = [error.name, error.message].filter(Boolean).join(': ');
    } catch (parseError) {
      reason = body;
    }
    return ('failed: HTTP ' + status + ' ' + reason).trim().slice(0, 200);
  } catch (error) {
    console.error('Resend request failed', error);
    return 'failed: ' + String(error).slice(0, 80);
  }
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

const SITE_URL = 'https://hackcanada.org';

/**
 * The confirmation email. Email clients ignore most modern CSS, so this sticks to tables,
 * inline styles and absolute image URLs.
 */
function confirmationHtml() {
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
                  <a href="${SITE_URL}" style="color:${muted};">hackcanada.org</a>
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

/**
 * Run once from the editor (pick it in the function dropdown → Run) to grant the
 * "connect to an external service" permission that sendConfirmation needs. Running
 * other functions won't ask for it, because Google only requests what the run uses.
 */
function authorizeExternalRequests() {
  UrlFetchApp.fetch('https://api.resend.com', { muteHttpExceptions: true });
}
