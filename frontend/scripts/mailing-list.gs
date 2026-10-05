/**
 * Mailing list backend: appends hero sign-ups to a Google Sheet.
 *
 * Setup (once):
 *   1. Create the project either way:
 *        - Bound: open the Sheet → Extensions → Apps Script (leave SPREADSHEET_ID empty).
 *        - Standalone: script.google.com → New project, and set SPREADSHEET_ID below to the
 *          ID in the Sheet's URL (docs.google.com/spreadsheets/d/<ID>/edit). Use this when the
 *          Extensions menu fails because you're signed into several Google accounts.
 *   2. Replace the editor contents with this file and save.
 *   3. Deploy → New deployment → type "Web app".
 *        Execute as: Me
 *        Who has access: Anyone
 *   4. Copy the web app URL (ends in /exec) and set it as
 *      PUBLIC_MAILING_LIST_ENDPOINT in Vercel (Production + Preview), then redeploy.
 *
 * After editing this script, use Deploy → Manage deployments → edit → "New version"
 * so the same /exec URL picks up the change.
 */

// Leave empty when the script is bound to the Sheet.
const SPREADSHEET_ID = '';
const SHEET_NAME = 'Signups';
const HEADERS = ['Signed up at', 'Email', 'Source'];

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
  try {
    const sheet = getSheet();
    const lastRow = sheet.getLastRow();
    if (lastRow > 1) {
      const existing = sheet.getRange(2, 2, lastRow - 1, 1).getValues();
      if (existing.some((row) => row[0] === email)) return respond({ ok: true, duplicate: true });
    }
    sheet.appendRow([new Date(), email, String(params.source || '').slice(0, 100)]);
  } finally {
    lock.releaseLock();
  }

  return respond({ ok: true });
}

function getSheet() {
  const spreadsheet = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  let sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = spreadsheet.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function respond(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
