
const Booking = require("../models/bookingSchema");
const Listing = require("../models/listing");
const Hotel = require("../models/hotel");
const RoomCategory = require("../models/roomcategory");
const Villa = require("../models/villa");

// Display booking form
module.exports.renderBookingForm = async (req, res, next) => {
    try {
        const { id } = req.params;

        const listing = await Listing.findById(id);

        if (!listing) {
            req.flash("error", "Property not found");
            return res.redirect("/listings");
        }

        let hotel = null;
        let villa = null;
        let roomCategories = [];

        // Get hotel details and room categories
        if (listing.propertyType === "hotel") {
            hotel = await Hotel.findOne({
                listing: listing._id
            });

            if (!hotel) {
                req.flash("error", "Hotel details not found");
                return res.redirect(`/listings/${id}`);
            }

            roomCategories = await RoomCategory.find({
                hotel: hotel._id
            });
            

        }

        // Get villa details
        else if (listing.propertyType === "villa") {
            villa = await Villa.findOne({
                listing: listing._id
            });

            if (!villa) {
                req.flash("error", "Villa details not found");
                return res.redirect(`/listings/${id}`);
            }
        }

        else {
            req.flash("error", "Invalid property type");
            return res.redirect("/listings");
        }

        res.render("bookings/new.ejs", {
            listing,
            hotel,
            villa,
            roomCategories
        });

    } catch (err) {
        next(err);
    }
};


// Create booking
module.exports.createBooking = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { checkIn, checkOut, guests, roomCategory } = req.body;

        const guestCount = Number(guests);

        // Validate guests
        if (!Number.isInteger(guestCount) || guestCount < 1) {
            req.flash("error", "Enter a valid guest count");
            return res.redirect(`/booking/${id}`);
        }

        // Validate dates
        if (!checkIn || !checkOut) {
            req.flash("error", "Select check-in and check-out dates");
            return res.redirect(`/booking/${id}`);
        }

        const startDate = new Date(checkIn);
        const endDate = new Date(checkOut);

        const today = new Date();
        today.setHours(0, 0, 0, 0);

        if (
            isNaN(startDate.getTime()) ||
            isNaN(endDate.getTime()) ||
            startDate < today ||
            endDate <= startDate
        ) {
            req.flash("error", "Select valid booking dates");
            return res.redirect(`/booking/${id}`);
        }

        // Calculate stay duration in 24-hour blocks
        const nights = Math.ceil(
            (endDate - startDate) / (1000 * 60 * 60 * 24)
        );

        // Find listing
        const listing = await Listing.findById(id);

        if (!listing) {
            req.flash("error", "Property not found");
            return res.redirect("/listings");
        }

        // Prevent owner from booking their own property
        if (listing.owner.toString() === req.user._id.toString()) {
            req.flash("error", "You cannot book your own property");
            return res.redirect(`/listings/${id}`);
        }

        // Find overlapping confirmed bookings and active holds
        const existingBookings = await Booking.find({
            $or: [
                {
                    bookingStatus: "confirmed"
                },
                {
                    bookingStatus: "pending_payment",
                    expiresAt: { $gt: new Date() }
                }
            ],
            items: {
                $elemMatch: {
                    listing: listing._id,
                    checkIn: { $lt: endDate },
                    checkOut: { $gt: startDate },
                    status: { $in: ["confirmed", "held"] }
                }
            }
        });

        let itemData;
        let totalAmount;

        // HOTEL BOOKING
        if (listing.propertyType === "hotel") {

            const hotel = await Hotel.findOne({
                listing: listing._id
            });

            if (!hotel) {
                req.flash("error", "Hotel details not found");
                return res.redirect(`/booking/${id}`);
            }

            const category = await RoomCategory.findOne({
                _id: roomCategory,
                hotel: hotel._id
            });

            if (!category) {
                req.flash("error", "Select a valid room category");
                return res.redirect(`/booking/${id}`);
            }

            // Calculate required rooms
            const quantity = Math.ceil(
                guestCount / category.capacity
            );

            // Count occupied rooms in this category
            let occupiedRooms = 0;

            existingBookings.forEach(booking => {
                booking.items.forEach(item => {

                    if (
                        item.listing.toString() === listing._id.toString() &&
                        (item.status === "confirmed" || item.status === "held")
                    ) {
                        if (
                            item.roomAllocation &&
                            item.roomAllocation.roomCategory.toString() === category._id.toString()
                        ) {
                            occupiedRooms += item.roomAllocation.quantity;
                        }
                    }

                });
            });

            // Check room availability
            if (occupiedRooms + quantity > category.totalRooms) {
                req.flash("error", "Not enough rooms available");
                return res.redirect(`/booking/${id}`);
            }

            // Distribute guests among rooms
            const guestDistribution = [];
            let remainingGuests = guestCount;

            for (let i = 0; i < quantity; i++) {
                const guestsInRoom = Math.min(
                    remainingGuests,
                    category.capacity
                );

                guestDistribution.push(guestsInRoom);
                remainingGuests -= guestsInRoom;
            }

            // Calculate total amount
            totalAmount =
                category.pricePerNight * quantity * nights;

            itemData = {
                listing: listing._id,
                listingName: listing.title,
                location: `${listing.location}, ${listing.country}`,
                image: listing.image,
                propertyType: "hotel",
                checkIn: startDate,
                checkOut: endDate,
                guests: guestCount,

                roomAllocation: {
                    roomCategory: category._id,
                    categoryName: category.name,
                    quantity: quantity,
                    guestDistribution: guestDistribution
                },

                price: {
                    pricePerNight: category.pricePerNight * quantity,
                    nights: nights,
                    subtotal: totalAmount
                },

                cancellationPolicy: {
                    policyType: "flexible",
                    freeCancellationDays: 0
                },

                status: "held"
            };
        }

        // VILLA BOOKING
        else if (listing.propertyType === "villa") {

            const villa = await Villa.findOne({
                listing: listing._id
            });

            if (!villa) {
                req.flash("error", "Villa details not found");
                return res.redirect(`/booking/${id}`);
            }

            // Check guest capacity
            if (guestCount > villa.maxGuestCapacity) {
                req.flash("error", "Villa cannot accommodate these guests");
                return res.redirect(`/booking/${id}`);
            }

            // Check whether villa is already booked
            const villaAlreadyBooked = existingBookings.some(booking =>
                booking.items.some(item =>
                    item.listing.toString() === listing._id.toString() &&
                    item.propertyType === "villa" &&
                    (item.status === "confirmed" || item.status === "held")
                )
            );

            if (villaAlreadyBooked) {
                req.flash("error", "Villa is unavailable for these dates");
                return res.redirect(`/booking/${id}`);
            }

            totalAmount = villa.pricePerNight * nights;

            itemData = {
                listing: listing._id,
                listingName: listing.title,
                location: `${listing.location}, ${listing.country}`,
                image: listing.image,
                propertyType: "villa",
                checkIn: startDate,
                checkOut: endDate,
                guests: guestCount,
                roomAllocation: null,

                price: {
                    pricePerNight: villa.pricePerNight,
                    nights: nights,
                    subtotal: totalAmount
                },

                cancellationPolicy: {
                    policyType: "flexible",
                    freeCancellationDays: 0
                },

                status: "held"
            };
        }

        else {
            req.flash("error", "Invalid property type");
            return res.redirect("/listings");
        }

        // Create temporary booking hold
        const booking = new Booking({
            user: req.user._id,
            items: [itemData],
            totalAmount: totalAmount,
            paymentStatus: "pending",
            bookingStatus: "pending_payment",
            expiresAt: new Date(Date.now() + 10 * 60 * 1000)
        });

        await booking.save();

        req.flash(
            "success",
            "Booking hold created. Complete payment within 10 minutes."
        );

        res.redirect("/booking/mybookings");

    } catch (err) {
        next(err);
    }
};


// Display user's bookings

module.exports.myBookings = async (req, res, next) => {
    try {

        const now = new Date();

        // Find expired pending bookings
        const expiredBookings = await Booking.find({
            user: req.user._id,
            bookingStatus: "pending_payment",
            paymentStatus: "pending",
            expiresAt: { $lte: now }
        });

        // Update each expired booking
        for (const booking of expiredBookings) {

            booking.bookingStatus = "expired";
            booking.paymentStatus = "expired";

            booking.items.forEach(item => {
                if (item.status === "held") {
                    item.status = "expired";
                }
            });

            await booking.save();
        }

        // Fetch updated bookings
        const bookings = await Booking.find({
            user: req.user._id
        })
        .populate("items.listing")
        .sort({ createdAt: -1 });

        res.render("bookings/myBookings.ejs", {
            bookings
        });

    } catch (err) {
        next(err);
    }
};


// Cancel booking
module.exports.cancelBooking = async (req, res, next) => {
    try {
        const { bookingId, itemId } = req.params;

        // Find booking belonging to the logged-in user
        const booking = await Booking.findOne({
            _id: bookingId,
            user: req.user._id
        });

        if (!booking) {
            req.flash("error", "Booking not found");
            return res.redirect("/booking/mybookings");
        }

        // Find selected booking item
        const item = booking.items.id(itemId);

        if (!item) {
            req.flash("error", "Booking item not found");
            return res.redirect("/booking/mybookings");
        }

        // Check whether already cancelled or expired
        if (["cancelled", "expired"].includes(item.status)) {
            req.flash("error", "This booking is already cancelled or expired");
            return res.redirect("/booking/mybookings");
        }

        // Do not cancel an item while payment is still pending
        if (booking.bookingStatus === "pending_payment") {
            req.flash("error", "Complete or let the payment hold expire before cancelling");
            return res.redirect("/booking/mybookings");
        }

        // Cancel the selected item
        item.status = "cancelled";

        // Update overall booking status
        const activeItems = booking.items.filter(
            item => item.status === "confirmed" || item.status === "held"
        );

        booking.bookingStatus = activeItems.length > 0
            ? "partially_cancelled"
            : "cancelled";

        await booking.save();

        req.flash("success", "Booking cancelled successfully");
        res.redirect("/booking/mybookings");

    } catch (err) {
        next(err);
    }
};
