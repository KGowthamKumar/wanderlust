const Listing = require("../models/listing");
const Booking = require("../models/booking.js");
// Home Page
module.exports.index = (req, res) => {
    res.render("home.ejs");
};

// Show All Listings
module.exports.renderNewForm = async (req, res) => {
    try {
        console.log("Connection state:", Listing.db.readyState);
        console.log("Starting listings query...");

        const allListings = await Listing.find({}).maxTimeMS(5000);

        console.log("Listings found:", allListings.length);
        res.render("index.ejs", { allListings });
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

    // Start from today at midnight
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Show the next 7 days
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);

    // Find confirmed bookings that overlap this 7-day window
    const bookings = await Booking.find({
        listing: id,
        status: "confirmed",
        checkIn: { $lt: nextWeek },
        checkOut: { $gt: today }
    }).sort({ checkIn: 1 });

    // Calculate available date ranges
    const availableRanges = [];
    let start = new Date(today);

    for (const booking of bookings) {
        const checkIn = new Date(booking.checkIn);
        const checkOut = new Date(booking.checkOut);

        if (checkIn > start) {
            availableRanges.push({
                from: new Date(start),
                to: new Date(checkIn < nextWeek ? checkIn : nextWeek)
            });
        }

        if (checkOut > start) {
            start = new Date(checkOut);
        }
    }

    if (start < nextWeek) {
        availableRanges.push({
            from: new Date(start),
            to: new Date(nextWeek)
        });
    }

    res.render("show.ejs", {
        listing,
        availableRanges
    });
};

// Add New Listing
module.exports.addListing = async (req, res, next) => {
    try {
        if (!req.file) {
            req.flash("error", "Please upload an image");
            return res.redirect("/listings/new");
        }
        console.log(req);
        let url = req.file.path;
        let filename = req.file.filename;

        const newListing = new Listing(req.body.listing);
        console.log(newListing)
        newListing.image = {
            url,
            filename,
        };
        newListing.owner=req.user._id;
        await newListing.save();
        res.redirect("/listings/allListings");
    } catch (err) {
        next(err);
    }
     req.flash("success", "New listing created successfully");
};

// Render Edit Form``
module.exports.editListing = async (req, res) => {
    let { id } = req.params;
    let listing= await Listing.findById(id);
    if (!listing) {
        req.flash("error", "Listing does not exist");
        return res.redirect("/listings");
    }
   let originalimage = listing.image.url;
originalimage = originalimage.replace(
    "/upload",
    "/upload/h_300,w_250"
);
res.render("edit.ejs", { listing, originalimage });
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