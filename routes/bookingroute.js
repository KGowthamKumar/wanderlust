
const express = require("express");
const router = express.Router();

const bookingController = require("../controllers/bookingcrontroller");
const { isLoggedin } = require("../middileware");

const paymentController = require("../controllers/paymentController");
// Create Razorpay order
router.post("/:bookingId/pay", isLoggedin, paymentController.createOrder);
// Verify Razorpay payment
router.post("/verify-payment", isLoggedin, paymentController.verifyPayment);
// Display user's bookings
router.get("/mybookings", isLoggedin, bookingController.myBookings);
router.post(
    "/payment-failed",
    isLoggedin,
    paymentController.handleFailedPayment
);
// Display booking form
router.get("/:id", isLoggedin, bookingController.renderBookingForm);

// Create booking
router.post("/:id", isLoggedin, bookingController.createBooking);


// Cancel booking
router.post("/:bookingId/cancel/:itemId", isLoggedin, bookingController.cancelBooking);

module.exports = router;
