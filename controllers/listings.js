const Listing = require("../models/listing");
const Villa = require("../models/villa");
const RoomCategory = require("../models/roomcategory");
const getPriceByListingId = require("../utils/priceUtil");
const Hotel = require("../models/hotel");
const Booking = require("../models/bookingSchema");
module.exports.index = (req, res) => {
    res.render("home.ejs");
};

// Show All Listings

module.exports.renderNewForm = async (req, res) => {
    try {

        const allListings = await Listing.find({}).maxTimeMS(5000);

        const priceByListingId = await getPriceByListingId();

        console.log("Listings found:", allListings.length);
        console.log("PRICE MAP:", priceByListingId);

        res.render("index.ejs", {
            allListings,
            priceByListingId
        });

    } catch (err) {
        console.error("Listings query failed:", err);
        res.status(500).send(err.message);
    }
};


// Render New Listing Form
module.exports.createListing = async(req, res) => {
        console.log("createListing called");
    res.render("new.ejs");
};

// Show Single Listing

// Show Single Listing
module.exports.showListing = async (req, res) => {
    try {
        let { id } = req.params;

        let listing = await Listing.findById(id)
            .populate({
                path: "reviews",
                populate: {
                    path: "author",
                }
            })
            .populate("owner");

        if (!listing) {
            req.flash("error", "Listing does not exist");
            return res.redirect("/listings");
        }

        let hotel = null;
        let villa = null;
        let roomCategories = [];
        let availabilityDates = [];
        let roomAvailability = [];

        // Generate next 7 calendar dates
        const today = new Date();

        for (let i = 0; i < 7; i++) {
            const date = new Date(Date.UTC(
                today.getFullYear(),
                today.getMonth(),
                today.getDate() + i
            ));

            availabilityDates.push(date);
        }

        if (listing.propertyType === "hotel") {

            hotel = await Hotel.findOne({
                listing: listing._id
            });

            if (hotel) {

                roomCategories = await RoomCategory.find({
                    hotel: hotel._id
                });

                // Fetch confirmed bookings and pending holds
                const bookings = await Booking.find({
                    "items.listing": listing._id,
                    bookingStatus: {
                        $in: ["confirmed", "pending_payment"]
                    },
                    paymentStatus: {
                        $in: ["paid", "pending"]
                    }
                });

                // Calculate availability category by category
                for (const category of roomCategories) {

                    let dailyAvailability = [];

                    for (const date of availabilityDates) {

                        let occupiedRooms = 0;

                        bookings.forEach(booking => {

                            const isConfirmed =
                                booking.bookingStatus === "confirmed";

                            const isActiveHold =
                                booking.bookingStatus === "pending_payment" &&
                                booking.paymentStatus === "pending" &&
                                booking.expiresAt > new Date();

                            if (!isConfirmed && !isActiveHold) return;

                            booking.items.forEach(item => {

                                if (
                                    item.listing.toString() === listing._id.toString() &&
                                    item.roomAllocation &&
                                    item.roomAllocation.roomCategory.toString() === category._id.toString() &&
                                    (
                                        item.status === "confirmed" ||
                                        (item.status === "held" && isActiveHold)
                                    )
                                ) {

                                    // Checkout date is excluded
                                    if (
                                        date >= item.checkIn &&
                                        date < item.checkOut
                                    ) {
                                        occupiedRooms += item.roomAllocation.quantity;
                                    }
                                }
                            });
                        });

                        dailyAvailability.push({
                            date,
                            availableRooms: Math.max(
                                0,
                                category.totalRooms - occupiedRooms
                            )
                        });
                    }

                    roomAvailability.push({
                        category,
                        dates: dailyAvailability
                    });
                }
            }

        } else if (listing.propertyType === "villa") {

            villa = await Villa.findOne({
                listing: listing._id
            });
        }

        res.render("show.ejs", {
            listing,
            hotel,
            villa,
            roomCategories,
            availabilityDates,
            roomAvailability
        });

    } catch (err) {
        console.log(err);
        req.flash("error", "Something went wrong");
        res.redirect("/listings");
    }
};

// Add New Listing
module.exports.addListing = async (req, res, next) => {
    try {
        if (!req.file) {
            req.flash("error", "Please upload an image");
            return res.redirect("/listings/new");
        }

        const newListing = new Listing(req.body.listing);

        newListing.image = {
            url: req.file.path,
            filename: req.file.filename
        };

        newListing.owner = req.user._id;

        // First save the common Listing document
        await newListing.save();

        if (newListing.propertyType === "hotel") {

            // Create Hotel document
            const newHotel = new Hotel({
                ...req.body.hotel,
                listing: newListing._id
            });

            await newHotel.save();

            // Create RoomCategory documents
            for (let category of req.body.roomCategories) {
                const newCategory = new RoomCategory({
                    ...category,
                    hotel: newHotel._id
                });

                await newCategory.save();
            }

        } else if (newListing.propertyType === "villa") {

            // Create Villa document
            const newVilla = new Villa({
                ...req.body.villa,
                listing: newListing._id
            });

            await newVilla.save();
        }

        req.flash("success", "New listing created successfully");
        res.redirect("/listings/allListings");

    } catch (err) {
        next(err);
    }
};

// Render Edit Form``
module.exports.editListing = async (req, res) => {
    try {
        let { id } = req.params;

        let listing = await Listing.findById(id);

        if (!listing) {
            req.flash("error", "Listing does not exist");
            return res.redirect("/listings");
        }

        let hotel = null;
        let villa = null;
        let roomCategories = [];

        if (listing.propertyType === "hotel") {

            hotel = await Hotel.findOne({
                listing: listing._id
            });

            if (hotel) {
                roomCategories = await RoomCategory.find({
                    hotel: hotel._id
                });
            }

        } else if (listing.propertyType === "villa") {

            villa = await Villa.findOne({
                listing: listing._id
            });
        }

        let originalimage = listing.image.url;

        originalimage = originalimage.replace(
            "/upload",
            "/upload/h_300,w_250"
        );

        res.render("edit.ejs", {
            listing,
            hotel,
            villa,
            roomCategories,
            originalimage
        });

    } catch (err) {
        console.log(err);
        req.flash("error", "Something went wrong");
        res.redirect("/listings");
    }
};

// Update Listing
module.exports.updateListing = async (req, res) => {
    let { id } = req.params;
    let listing = await Listing.findByIdAndUpdate(
        id,
        { ...req.body.listing },
        { new: true, runValidators: true }
    );
      if (!listing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }
   if( typeof req.file !=="undefined"){
          let url = req.file.path;
        let filename = req.file.filename;
    listing.image={url,filename};
   await  listing.save();
   }
    if (!listing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }

    req.flash("success", "Listing updated successfully");
    res.redirect("/listings/allListings");
};

// Delete Listing
module.exports.deleteListing = async (req, res) => {
    const { id } = req.params;

    const listing = await Listing.findById(id);

    if (!listing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }

    if (listing.propertyType === "hotel") {
        const hotel = await Hotel.findOne({ listing: id });

        if (hotel) {
            await RoomCategory.deleteMany({ hotel: hotel._id });
            await Hotel.findByIdAndDelete(hotel._id);
        }
    } 
    else if (listing.propertyType === "villa") {
        await Villa.findOneAndDelete({ listing: id });
    }

    await Listing.findByIdAndDelete(id);

    req.flash("success", "Listing deleted successfully");
    res.redirect("/listings/allListings");
};