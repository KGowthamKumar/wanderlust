const mongoose = require("mongoose");
const { Schema } = mongoose;
const roomAllocationSchema = new Schema({
    roomCategory: {
        type: Schema.Types.ObjectId,
        ref: "RoomCategory",
        required: true
    },

    categoryName: {
        type: String,
        required: true
    },

    quantity: {
        type: Number,
        required: true,
        min: 1
    },

    guestDistribution: {
        type: [Number],
        required: true
    }
}, { _id: false });
module.exports = roomAllocationSchema;