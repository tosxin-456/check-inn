"use strict";

const Registration = require('../models/registration.model');
const { relayToGoogleForm } = require('../utils/googleFormRelay');

// Shape a Mongo doc for the public API (exposes `id` instead of `_id`).
function publicRecord(doc) {
    return {
        id: String(doc._id),
        name: doc.name,
        phone: doc.phone || '',
        church: doc.church || '',
        checkedIn: !!doc.checkedIn,
        checkedInAt: doc.checkedInAt ? doc.checkedInAt.toISOString() : null,
    };
}

async function computeStats() {
    const [total, checkedIn] = await Promise.all([
        Registration.countDocuments({}),
        Registration.countDocuments({ checkedIn: true }),
    ]);
    return { total, checkedIn, remaining: total - checkedIn };
}

function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET /api/health
const health = (_req, res) => res.json({ ok: true });

// GET /api/stats
const stats = async (_req, res) => {
    try {
        res.json(await computeStats());
    } catch (err) {
        res.status(500).json({ error: 'Failed to compute stats.', detail: err.message });
    }
};

// GET /api/registrations?q=&status=all|in|out
const list = async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const status = String(req.query.status || 'all').toLowerCase();
        const terms = q.split(/\s+/).filter(Boolean);

        const filter = {};
        if (status === 'in') filter.checkedIn = true;
        else if (status === 'out') filter.checkedIn = false;

        if (terms.length) {
            // Each term must match somewhere in name/phone/church (AND of ORs).
            filter.$and = terms.map((t) => {
                const re = new RegExp(escapeRegExp(t), 'i');
                return { $or: [{ name: re }, { phone: re }, { church: re }] };
            });
        }

        // Newest first, but cap to keep responses small.
        const docs = await Registration.find(filter)
            .sort({ createdAt: 1 })
            .limit(1000)
            .lean();

        const [statsObj] = await Promise.all([computeStats()]);
        res.json({
            stats: statsObj,
            count: docs.length,
            registrations: docs.map(publicRecord),
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to list registrations.', detail: err.message });
    }
};

// POST /api/registrations  { name*, phone, church }
const create = async (req, res) => {
    try {
        const name = String((req.body && req.body.name) || '').trim();
        const phone = String((req.body && req.body.phone) || '').trim();
        const church = String((req.body && req.body.church) || '').trim();

        if (!name) return res.status(400).json({ error: 'Name is required.' });

        const doc = await Registration.create({ name, phone, church, source: 'form' });

        // Fire-and-relay to the Google Form (won't fail the request if it errors).
        const relay = await relayToGoogleForm({ name, phone, church });

        res.status(201).json({
            registration: publicRecord(doc),
            stats: await computeStats(),
            googleForm: relay,
        });
    } catch (err) {
        res.status(500).json({ error: 'Failed to create registration.', detail: err.message });
    }
};

// POST /api/registrations/:id/checkin
const checkin = async (req, res) => {
    try {
        const doc = await Registration.findByIdAndUpdate(
            req.params.id,
            { $set: { checkedIn: true, checkedInAt: new Date() } },
            { new: true },
        );
        if (!doc) return res.status(404).json({ error: 'Registration not found.' });
        res.json({ registration: publicRecord(doc), stats: await computeStats() });
    } catch (err) {
        if (err.name === 'CastError') return res.status(404).json({ error: 'Registration not found.' });
        res.status(500).json({ error: 'Failed to check in.', detail: err.message });
    }
};

// POST /api/registrations/:id/undo
const undo = async (req, res) => {
    try {
        const doc = await Registration.findByIdAndUpdate(
            req.params.id,
            { $set: { checkedIn: false, checkedInAt: null } },
            { new: true },
        );
        if (!doc) return res.status(404).json({ error: 'Registration not found.' });
        res.json({ registration: publicRecord(doc), stats: await computeStats() });
    } catch (err) {
        if (err.name === 'CastError') return res.status(404).json({ error: 'Registration not found.' });
        res.status(500).json({ error: 'Failed to undo check-in.', detail: err.message });
    }
};

module.exports = { health, stats, list, create, checkin, undo };
