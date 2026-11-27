
const mongoose = require("mongoose");

const hotelSchema = new mongoose.Schema({
    listing: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Listing",
        required: true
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

const Hotel = mongoose.model("Hotel", hotelSchema);

module.exports = Hotel;
