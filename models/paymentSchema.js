const mongoose = require("mongoose");
const Schema = mongoose.Schema;

const paymentSchema = new Schema({

    booking: {
        type: Schema.Types.ObjectId,
        ref: "Booking",
        required: true
    },

    gateway: {
        type: String,
        enum: ["razorpay"],
        required: true
    },

    gatewayOrderId: {
        type: String,
        required: true
    },

    gatewayPaymentId: {
        type: String,
        default: null
    },

    amount: {
        type: Number,
        required: true,
        min: 0
    },

    currency: {
        type: String,
        default: "INR"
    },

    status: {
        type: String,
        enum: [
            "created",
            "pending",
            "successful",
            "failed"
        ],
        default: "created"
    },

    failureReason: {
        type: String,
        default: null
    },

    refunds: [{
        bookingItem: {
            type: Schema.Types.ObjectId,
            required: true
        },

        gatewayRefundId: {
            type: String,
            default: null
        },

        amount: {
            type: Number,
            required: true,
            min: 0
        },

        status: {
            type: String,
            enum: ["pending", "successful", "failed"],
            default: "pending"
        }
    }],

    paidAt: {
        type: Date,
        default: null
    }

}, { timestamps: true });

const Payment = mongoose.model("Payment", paymentSchema);

module.exports = Payment;