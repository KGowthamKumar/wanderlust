
const mongoose = require("mongoose");
const { Schema } = mongoose;

const cancellationPolicySchema = require("./cancellationPolicySchema");
const roomAllocationSchema = require("./roomAllocationSchema");

const bookingItemSchema = new Schema({
    listing: {
        type: Schema.Types.ObjectId,
        ref: "Listing",
        required: true
    },

    listingName: {
        type: String,
        required: true
    },

    location: {
        type: String,
        required: true
    },

    image: {
        url: String,
        filename: String
    },

    propertyType: {
        type: String,
        enum: ["hotel", "villa"],
        required: true
    },

    checkIn: {
        type: Date,
        required: true
    },

    checkOut: {
        type: Date,
        required: true
    },

    guests: {
        type: Number,
        required: true,
        min: 1
    },

    roomAllocation: {
        type: roomAllocationSchema,
        default: null
    },

    price: {
        pricePerNight: {
            type: Number,
            required: true,
            min: 0
        },
        nights: {
            type: Number,
            required: true,
            min: 1
        },
        subtotal: {
            type: Number,
            required: true,
            min: 0
        }
    },

    cancellationPolicy: {
        type: cancellationPolicySchema,
        required: true
    },

    status: {
        type: String,
        enum: ["held", "confirmed", "cancelled", "expired"],
        default: "held"
    }
});

module.exports = bookingItemSchema;
