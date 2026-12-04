
const mongoose = require("mongoose");
const { Schema } = mongoose;

const bookingItemSchema = require("./bookingItem");

const bookingSchema = new Schema({
    user: {
        type: Schema.Types.ObjectId,
        ref: "User",
        required: true
    },

    items: {
        type: [bookingItemSchema],
        required: true,
        validate: {
            validator: items => items.length > 0,
            message: "Booking must contain at least one property"
        }
    },

    totalAmount: {
        type: Number,
        required: true,
        min: 0
    },

    paymentStatus: {
        type: String,
        enum: [
            "pending",
            "paid",
            "expired",
            "partially_refunded",
            "refunded"
        ],
        default: "pending"
    },

    bookingStatus: {
        type: String,
        enum: [
            "pending_payment",
            "confirmed",
            "partially_cancelled",
            "cancelled",
            "expired"
        ],
        default: "pending_payment"
    },

    expiresAt: {
        type: Date,
        required: true
    }

}, { timestamps: true });

const Booking = mongoose.models.Booking ||
    mongoose.model("Booking", bookingSchema);

module.exports = Booking;
