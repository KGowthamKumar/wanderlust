
const Listing = require("../models/listing");
const Booking = require("../models/booking");
const Razorpay = require("razorpay");
const crypto = require("crypto");

// Razorpay instanc

// ======================================
// SHOW BOOKING FORM
// ======================================

module.exports.bookings = async (req, res) => {

    const { id } = req.params;

    const listing = await Listing.findById(id);

    if (!listing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }

    // Confirmed bookings and pending payments from the last 10 minutes
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    const existingBookings = await Booking.find({
        listing: id,
        $or: [
            { status: "confirmed" },
            {
                status: "pending",
                createdAt: { $gt: tenMinutesAgo }
            }
        ]
    });

    res.render("bookings/bookingform.ejs", {
        listing,
        existingBookings
    });
};


// ======================================
// CREATE BOOKING + RAZORPAY ORDER
// ======================================

module.exports.createBooking = async (req, res) => {

    const { id } = req.params;
    const { checkIn, checkOut, guests } = req.body;

    const guestCount = Number(guests);

    if (
        !Number.isInteger(guestCount) ||
        guestCount < 1 ||
        guestCount > 12
    ) {
        req.flash("error", "Guests must be between 1 and 12.");
        return res.redirect(`/bookings/${id}`);
    }

    if (!checkIn || !checkOut) {
        req.flash("error", "Please select booking dates.");
        return res.redirect(`/bookings/${id}`);
    }

    // Validate date format
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;

    if (!datePattern.test(checkIn) || !datePattern.test(checkOut)) {
        req.flash("error", "Invalid date format.");
        return res.redirect(`/bookings/${id}`);
    }

    const start = new Date(checkIn + "T00:00:00");
    const end = new Date(checkOut + "T00:00:00");

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime()) ||
        start < today ||
        end <= start
    ) {
        req.flash("error", "Please select valid booking dates.");
        return res.redirect(`/bookings/${id}`);
    }

    const listing = await Listing.findById(id);

    if (!listing) {
        req.flash("error", "Listing does not exist.");
        return res.redirect("/listings");
    }

    // Check existing confirmed and recently pending bookings
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);

    const conflict = await Booking.findOne({
        listing: id,
        $or: [
            { status: "confirmed" },
            {
                status: "pending",
                createdAt: { $gt: tenMinutesAgo }
            }
        ],
        checkIn: { $lt: end },
        checkOut: { $gt: start }
    });

    if (conflict) {
        req.flash(
            "error",
            "These dates are already booked or temporarily reserved."
        );

        return res.redirect(`/bookings/${id}`);
    }

    // Calculate total price on server
    const millisecondsPerDay = 24 * 60 * 60 * 1000;

    const nights = Math.round(
        (Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) -
        Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) /
        millisecondsPerDay
    );

    const price = Number(listing.price);
    const totalPrice = nights * price;

    if (!Number.isFinite(price) || price <= 0 || !Number.isSafeInteger(totalPrice) || totalPrice <= 0) {
        req.flash("error", "Invalid listing price.");
        return res.redirect(`/bookings/${id}`);
    }

    // Create pending booking
    const booking = new Booking({
        listing: id,
        user: req.user._id,
        checkIn: start,
        checkOut: end,
        guests: guestCount,
        totalPrice,
        status: "pending",
        paymentStatus: "pending"
    });

    await booking.save();

    try {

        // Razorpay amount is in paise
        const order = await razorpay.orders.create({
            amount: Math.round(totalPrice * 100),
            currency: "INR",
            receipt: booking._id.toString(),
            notes: {
                bookingId: booking._id.toString(),
                listingId: id
            }
        });

        booking.razorpayOrderId = order.id;
        await booking.save();

        // Show payment page
        return res.render("bookings/payment.ejs", {
            booking,
            order,
            razorpayKeyId: process.env.RAZORPAY_KEY_ID
        });

    } catch (err) {

        // Remove pending booking if order creation fails
        await Booking.findByIdAndDelete(booking._id);

        console.error("Razorpay order error:", err);

        req.flash("error", "Unable to start payment. Please try again.");

        return res.redirect(`/bookings/${id}`);
    }
};


// ======================================
// VERIFY RAZORPAY PAYMENT
// ======================================

module.exports.verifyPayment = async (req, res) => {

    const {
        bookingId,
        razorpay_payment_id,
        razorpay_order_id,
        razorpay_signature
    } = req.body;

    const booking = await Booking.findOne({
        _id: bookingId,
        user: req.user._id
    });

    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/bookings/mybookings");
    }

    if (
        booking.status !== "pending" ||
        booking.paymentStatus !== "pending"
    ) {
        req.flash("error", "This booking is no longer awaiting payment.");
        return res.redirect("/bookings/mybookings");
    }

    if (
        !booking.razorpayOrderId ||
        booking.razorpayOrderId !== razorpay_order_id
    ) {
        req.flash("error", "Invalid payment order.");
        return res.redirect("/bookings/mybookings");
    }

    // Generate expected signature on the server
    const generatedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(razorpay_order_id + "|" + razorpay_payment_id)
        .digest("hex");

    const received = Buffer.from(razorpay_signature || "");
    const expected = Buffer.from(generatedSignature);

    const signatureValid =
        received.length === expected.length &&
        crypto.timingSafeEqual(received, expected);

    if (!signatureValid) {
        booking.paymentStatus = "failed";
        await booking.save();

        req.flash("error", "Payment verification failed.");
        return res.redirect("/bookings/mybookings");
    }

    // Confirm only after successful signature verification
    booking.razorpayPaymentId = razorpay_payment_id;
    booking.razorpaySignature = razorpay_signature;
    booking.paymentStatus = "paid";
    booking.status = "confirmed";

    await booking.save();

    req.flash("success", "Payment successful! Your booking is confirmed.");

    return res.redirect("/bookings/mybookings");
};


// ======================================
// SHOW MY BOOKINGS
// ======================================

module.exports.myBookings = async (req, res) => {

    const bookings = await Booking.find({
        user: req.user._id
    })
    .populate("listing")
    .sort({ createdAt: -1 });

    res.render("bookings/mybookings.ejs", {
        bookings
    });

};


// ======================================
// CANCEL BOOKING
// ======================================

module.exports.cancelBooking = async (req, res) => {

    const { id } = req.params;

    const booking = await Booking.findOne({
        _id: id,
        user: req.user._id
    });

    if (!booking) {
        req.flash("error", "Booking not found.");
        return res.redirect("/bookings/mybookings");
    }

    if (booking.status === "cancelled") {
        req.flash("error", "This booking is already cancelled.");
        return res.redirect("/bookings/mybookings");
    }

    // Do not cancel paid bookings until refund handling is implemented
    if (booking.paymentStatus === "paid") {
        req.flash(
            "error",
            "This booking has been paid. Refund processing is not available yet."
        );
        return res.redirect("/bookings/mybookings");
    }

    booking.status = "cancelled";

    await booking.save();

    req.flash("success", "Booking cancelled successfully!");

    return res.redirect("/bookings/mybookings");
};
