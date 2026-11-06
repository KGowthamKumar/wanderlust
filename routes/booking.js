
const express = require("express");
const router = express.Router({ mergeParams: true });

const wrapAsync = require("../utils/wrapasync.js");
const { isLoggedin } = require("../middileware.js");
const routController = require("../controllers/booking.js");

// My Bookings
router.get(
    "/mybookings",
    isLoggedin,
    wrapAsync(routController.myBookings)
);

// Show Booking Form
router.get(
    "/:id",
    isLoggedin,
    wrapAsync(routController.bookings)
);

// Create Booking
router.post(
    "/:id",
    isLoggedin,
    wrapAsync(routController.createBooking)
);

// Cancel Booking
router.post(
    "/:id/cancel",
    isLoggedin,
    wrapAsync(routController.cancelBooking)
);

module.exports = router;
