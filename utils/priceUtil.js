// Villa: Stores the villa's pricePerNight directly.
// Hotel: Finds the minimum pricePerNight among all room categories belonging to that hotel.
const Villa = require("../models/villa");
const RoomCategory = require("../models/roomcategory");

async function getPriceByListingId() {

    const villas = await Villa.find({})
        .select("listing pricePerNight");

    const roomCategories = await RoomCategory.find({})
        .populate("hotel", "listing");

    const priceByListingId = {};

    // Store villa prices
    for (const villa of villas) {
        if (!villa.listing) continue;

        priceByListingId[villa.listing.toString()] =
            villa.pricePerNight;
    }

    // Store the lowest room price for each hotel
    for (const category of roomCategories) {
        if (!category.hotel || !category.hotel.listing) continue;

        const listingId = category.hotel.listing.toString();
        const price = category.pricePerNight;

        if (
            priceByListingId[listingId] === undefined ||
            price < priceByListingId[listingId]
        ) {
            priceByListingId[listingId] = price;
        }
    }

    return priceByListingId;
}

module.exports = getPriceByListingId;
