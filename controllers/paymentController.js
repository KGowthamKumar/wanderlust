
const Booking = require("../models/bookingSchema");
const Payment = require("../models/paymentSchema");
const razorpay = require("../config/razorpay");
const crypto = require("crypto");


// CREATE RAZORPAY ORDER
module.exports.createOrder = async (req, res, next) => {
    try {
        const { bookingId } = req.params;

        const booking = await Booking.findOne({
            _id: bookingId,
            user: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found"
            });
        }

        if (
            booking.bookingStatus !== "pending_payment" ||
            booking.paymentStatus !== "pending"
        ) {
            return res.status(400).json({
                success: false,
                message: "Booking is not awaiting payment"
            });
        }

        if (booking.expiresAt <= new Date()) {
            booking.bookingStatus = "expired";
            booking.paymentStatus = "expired";

            booking.items.forEach(item => {
                if (item.status === "held") {
                    item.status = "expired";
                }
            });

            await booking.save();

            return res.status(400).json({
                success: false,
                message: "Booking hold has expired"
            });
        }

        const amountInPaise = Math.round(
            booking.totalAmount * 100
        );

        const order = await razorpay.orders.create({
            amount: amountInPaise,
            currency: "INR",
            receipt: `booking_${booking._id}`
        });

        const payment = new Payment({
            booking: booking._id,
            gateway: "razorpay",
            gatewayOrderId: order.id,
            amount: booking.totalAmount,
            currency: "INR",
            status: "created"
        });

        await payment.save();

        return res.json({
            success: true,
            key: process.env.RAZORPAY_KEY_ID,
            orderId: order.id,
            amount: order.amount,
            currency: order.currency,
            paymentId: payment._id
        });

    } catch (err) {
        next(err);
    }
};


// VERIFY RAZORPAY PAYMENT
module.exports.verifyPayment = async (req, res, next) => {
    try {
        const {
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (
            !razorpay_order_id ||
            !razorpay_payment_id ||
            !razorpay_signature
        ) {
            return res.status(400).json({
                success: false,
                message: "Missing payment details"
            });
        }

        const generatedSignature = crypto
            .createHmac(
                "sha256",
                process.env.RAZORPAY_KEY_SECRET
            )
            .update(
                `${razorpay_order_id}|${razorpay_payment_id}`
            )
            .digest("hex");

        const expected = Buffer.from(generatedSignature, "hex");
        const received = Buffer.from(razorpay_signature, "hex");

        if (
            expected.length !== received.length ||
            !crypto.timingSafeEqual(expected, received)
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment verification failed"
            });
        }

        const payment = await Payment.findOne({
            gatewayOrderId: razorpay_order_id,
            gateway: "razorpay"
        });

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment record not found"
            });
        }

        const booking = await Booking.findOne({
            _id: payment.booking,
            user: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found"
            });
        }

        if (payment.status === "successful") {
            return res.json({
                success: true,
                message: "Payment already verified"
            });
        }

        if (
            booking.bookingStatus !== "pending_payment" ||
            booking.paymentStatus !== "pending" ||
            booking.expiresAt <= new Date()
        ) {
            return res.status(400).json({
                success: false,
                message: "Booking hold is no longer active. Payment reconciliation is required."
            });
        }

        // Verify payment status directly with Razorpay
        const razorpayPayment = await razorpay.payments.fetch(
            razorpay_payment_id
        );

        if (
            razorpayPayment.order_id !== razorpay_order_id ||
            razorpayPayment.status !== "captured" ||
            razorpayPayment.amount !== Math.round(booking.totalAmount * 100) ||
            razorpayPayment.currency !== "INR"
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment is not captured or details do not match"
            });
        }

        payment.gatewayPaymentId = razorpay_payment_id;
        payment.status = "successful";
        payment.paidAt = new Date();

        booking.paymentStatus = "paid";
        booking.bookingStatus = "confirmed";

        booking.items.forEach(item => {
            if (item.status === "held") {
                item.status = "confirmed";
            }
        });

        await payment.save();
        await booking.save();

        return res.json({
            success: true,
            message: "Payment successful. Booking confirmed."
        });

    } catch (err) {
        next(err);
    }
}
    // HANDLE FAILED RAZORPAY PAYMENT
module.exports.handleFailedPayment = async (req, res, next) => {
    try {
        const { razorpay_order_id, razorpay_payment_id } = req.body;

        if (!razorpay_order_id || !razorpay_payment_id) {
            return res.status(400).json({
                success: false,
                message: "Missing payment details"
            });
        }

        const payment = await Payment.findOne({
            gatewayOrderId: razorpay_order_id,
            gateway: "razorpay"
        });

        if (!payment) {
            return res.status(404).json({
                success: false,
                message: "Payment record not found"
            });
        }

        const booking = await Booking.findOne({
            _id: payment.booking,
            user: req.user._id
        });

        if (!booking) {
            return res.status(404).json({
                success: false,
                message: "Booking not found"
            });
        }

        if (payment.status === "successful") {
            return res.json({
                success: true,
                message: "Payment was already successful"
            });
        }

        // Check the actual payment status with Razorpay
        const razorpayPayment = await razorpay.payments.fetch(
            razorpay_payment_id
        );

        if (
            razorpayPayment.order_id !== razorpay_order_id ||
            razorpayPayment.status !== "failed"
        ) {
            return res.status(400).json({
                success: false,
                message: "Payment is not confirmed as failed"
            });
        }

        payment.status = "failed";
        payment.gatewayPaymentId = razorpay_payment_id;
        payment.failureReason = razorpayPayment.error_description ||
            "Payment failed";

        await payment.save();

        return res.json({
            success: true,
            message: "Payment failure recorded"
        });

    } catch (err) {
        next(err);
    }
};
