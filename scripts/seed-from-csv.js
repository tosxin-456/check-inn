"use strict";

// One-shot importer: backend/data/registrations.csv -> Mongo.
// Safe to re-run: uses (name, phone) as a soft dedupe key.
//
// Usage: from backend/  -> npm run seed
//                          (or:  node scripts/seed-from-csv.js path/to/file.csv)

require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const connectDB = require('../mongoose.connect');
const Registration = require('../models/registration.model');

const SRC = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(__dirname, '..', 'data', 'registrations.csv');

function parseCSV(text) {
    const rows = [];
    let row = [], field = '', i = 0, inQuotes = false;
    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const len = text.length;
    while (i < len) {
        const c = text[i];
        if (inQuotes) {
            if (c === '"') {
                if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
                inQuotes = false; i++; continue;
            }
            field += c; i++; continue;
        }
        if (c === '"') { inQuotes = true; i++; continue; }
        if (c === ',') { row.push(field); field = ''; i++; continue; }
        if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; i++; continue; }
        field += c; i++;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
}

(async () => {
    if (!fs.existsSync(SRC)) {
        console.error('CSV not found:', SRC);
        process.exit(1);
    }

    await connectDB();

    const rows = parseCSV(fs.readFileSync(SRC, 'utf8'));
    const header = (rows.shift() || []).map((h) => h.trim().toLowerCase());

    // Accept both the seed-shape ("id,name,phone,church,checkedIn,checkedInAt")
    // and the original 3-col export ("Full Name,Phone Number,Church").
    const idx = {
        name: header.findIndex((h) => h === 'name' || h === 'full name'),
        phone: header.findIndex((h) => h === 'phone' || h === 'phone number'),
        church: header.findIndex((h) => h === 'church'),
        checkedIn: header.findIndex((h) => h === 'checkedin'),
        checkedInAt: header.findIndex((h) => h === 'checkedinat'),
    };

    // Build bulk upserts (one round-trip — Atlas can be slow).
    const ops = [];
    let blank = 0;
    for (const r of rows) {
        const name = (idx.name >= 0 ? r[idx.name] : '').trim();
        const phone = (idx.phone >= 0 ? r[idx.phone] : '').trim();
        const church = (idx.church >= 0 ? r[idx.church] : '').trim();
        if (!name && !phone && !church) continue;
        if (!name) { blank++; continue; }

        const checkedInRaw = idx.checkedIn >= 0 ? r[idx.checkedIn] : '';
        const checkedIn = /^(true|yes|1)$/i.test(String(checkedInRaw).trim());
        const checkedInAtRaw = idx.checkedInAt >= 0 ? String(r[idx.checkedInAt] || '').trim() : '';
        const parsedDate = checkedIn && checkedInAtRaw ? new Date(checkedInAtRaw) : null;

        ops.push({
            updateOne: {
                filter: { name, phone },
                update: {
                    $setOnInsert: {
                        name, phone, church,
                        checkedIn,
                        checkedInAt: parsedDate && !isNaN(parsedDate) ? parsedDate : null,
                        source: 'csv-seed',
                    },
                },
                upsert: true,
            },
        });
    }

    console.log(`Upserting ${ops.length} rows (skipping ${blank} blank-name)…`);
    const result = await Registration.bulkWrite(ops, { ordered: false });
    console.log(`Seed complete  ->  inserted: ${result.upsertedCount}, matched-existing: ${result.matchedCount}, errored: ${result.writeErrors?.length || 0}`);
    await mongoose.disconnect();
})();
