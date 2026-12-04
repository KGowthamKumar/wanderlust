const mongoose = require("mongoose");
const { Schema } = mongoose;
const cancellationPolicySchema = new Schema({
    policyType: {
        type: String,
        enum: ["flexible", "moderate", "strict", "non-refundable"],
        required: true
    },

    freeCancellationDays: {
        type: Number,
        enum: [0, 3, 7, 14],
        required: true
    }
}, { _id: false });
module.exports = cancellationPolicySchema;