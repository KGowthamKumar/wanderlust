
const mongoose = require("mongoose");

const villaSchema = new mongoose.Schema({
    listing: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Listing",
        required: true
    },

    maxGuestCapacity: {
        type: Number,
        required: true,
        min: 1
    },

    pricePerNight: {
        type: Number,
        required: true,
        min: 0
    },

    bedrooms: {
        type: Number,
        required: true,
        min: 1
    },

    bathrooms: {
        type: Number,
        required: true,
        min: 1
    },

    facilities: {
        type: [String],
        default: []
    },

    checkInTime: {
        type: String,
        required: true
    },

    checkOutTime: {
        type: String,
        required: true
    }
});

const Villa = mongoose.model("Villa", villaSchema);

module.exports = Villa;
