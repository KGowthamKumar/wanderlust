
const mongoose = require("mongoose");

const roomCategorySchema = new mongoose.Schema({
    hotel: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Hotel",
        required: true
    },

    name: {
        type: String,
        enum: ["standard", "luxury", "family"],
        required: true,
        lowercase: true,
        trim: true
    },

    capacity: {
        type: Number,
        required: true,
        min: 1
    },

    totalRooms: {
        type: Number,
        required: true,
        min: 0
    },

    pricePerNight: {
        type: Number,
        required: true,
        min: 0
    }
});

const RoomCategory = mongoose.models.RoomCategory ||
    mongoose.model("RoomCategory", roomCategorySchema);

module.exports = RoomCategory;
