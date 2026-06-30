"use strict";

// Posts a new registration into a Google Form so it lands in the Form's responses
// (and therefore the linked Google Sheet).
//
// CONFIG (in .env):
//   GOOGLE_FORM_ID                  the ID inside /forms/d/e/<ID>/viewform
//   GOOGLE_FORM_ENTRY_NAME          e.g. entry.123456789
//   GOOGLE_FORM_ENTRY_PHONE         e.g. entry.234567890
//   GOOGLE_FORM_ENTRY_CHURCH        e.g. entry.345678901
//
// HOW TO FIND THESE: open the Form -> three-dot menu -> "Get pre-filled link",
// fill placeholders into Name/Phone/Church, click "Get link" + "Copy link".
// The copied URL contains the form ID and three entry.NNN params.

function isConfigured() {
    return !!(
        process.env.GOOGLE_FORM_ID &&
        process.env.GOOGLE_FORM_ENTRY_NAME &&
        process.env.GOOGLE_FORM_ENTRY_PHONE &&
        process.env.GOOGLE_FORM_ENTRY_CHURCH
    );
}

async function relayToGoogleForm({ name, phone, church }) {
    if (!isConfigured()) return { skipped: true, reason: 'not-configured' };

    const url = `https://docs.google.com/forms/d/e/${process.env.GOOGLE_FORM_ID}/formResponse`;
    const body = new URLSearchParams();
    body.set(process.env.GOOGLE_FORM_ENTRY_NAME, name || '');
    body.set(process.env.GOOGLE_FORM_ENTRY_PHONE, phone || '');
    body.set(process.env.GOOGLE_FORM_ENTRY_CHURCH, church || '');

    try {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: body.toString(),
            redirect: 'follow',
        });
        // Google returns 200 with the "Your response has been recorded" page on success.
        // It can also 302 to the confirmation page (handled by redirect:'follow').
        return { skipped: false, ok: res.ok, status: res.status };
    } catch (err) {
        // Don't fail the registration if the Form relay errors out; just log it.
        console.error('[googleFormRelay] error:', err.message);
        return { skipped: false, ok: false, error: err.message };
    }
}

module.exports = { relayToGoogleForm, isConfigured };
