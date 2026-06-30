const mongoose = require('mongoose');
const Schema = mongoose.Schema;

const registrationSchema = new Schema({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    phone: {
        type: String,
        trim: true,
        default: '',
    },
    church: {
        type: String,
        trim: true,
        default: '',
    },
    checkedIn: {
        type: Boolean,
        default: false,
        index: true,
    },
    checkedInAt: {
        type: Date,
        default: null,
    },
    // Where the registration came from: "csv-seed", "form" (in-app), or "google-form-sync"
    source: {
        type: String,
        default: 'form',
    },
}, { timestamps: true });

// Helpful for the search regex queries
registrationSchema.index({ name: 1 });
registrationSchema.index({ church: 1 });

const Registration = mongoose.model('Registration', registrationSchema);
module.exports = Registration;
