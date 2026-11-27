const Listing = require("../models/listing");
const Villa = require("../models/villa");
const RoomCategory = require("../models/roomcategory");
const getPriceByListingId = require("../utils/priceUtil");
const Hotel = require("../models/hotel");
// const Booking = require("../models/booking.js");
// Home Page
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

        res.render("show.ejs", {
            listing,
            hotel,
            villa,
            roomCategories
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
   if( typeof req.file !=="undefined"){
          let url = req.file.path;
        let filename = req.file.filename;
    listing.image={url,filename};
    listing.save();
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
    let { id } = req.params;

    let deletedListing = await Listing.findByIdAndDelete(id);

    if (!deletedListing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }

    req.flash("success", "Listing deleted successfully");
    res.redirect("/listings/allListings");
};