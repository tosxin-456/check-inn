"use strict";

require('dotenv').config();
const express = require('express');
const cors = require('cors');

const connectDB = require('./mongoose.connect');
const registrationRoutes = require('./routes/registration.route');
const { health, stats } = require('./controllers/registration.controller');
const { isConfigured: googleFormConfigured } = require('./utils/googleFormRelay');

const PORT = process.env.PORT || 3001;

const app = express();
app.use(cors());
app.use(express.json());

// Small request logger
app.use((req, _res, next) => {
    console.log(`${new Date().toISOString()}  ${req.method} ${req.url}`);
    next();
});

app.get('/api/health', health);
app.get('/api/stats', stats);
app.use('/api/registrations', registrationRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found', path: req.url }));

async function start() {
    await connectDB();
    app.listen(PORT, () => {
        console.log(`Check-in API listening on http://localhost:${PORT}`);
        console.log(`Google Form relay: ${googleFormConfigured() ? 'configured' : 'NOT configured (set GOOGLE_FORM_* in .env to enable)'}`);
    });
}

start();
