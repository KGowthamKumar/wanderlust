
const Listing = require("../models/listing");
const Villa = require("../models/villa");
const RoomCategory = require("../models/roomcategory");
const getPriceByListingId = require("../utils/priceUtil");

module.exports.searchListings = async (req, res) => {
    try {

        // Get search form data
        const {
            q,
            country,
            minPrice,
            maxPrice,
            sort,
            checkIn,
            checkOut,
            guests,
            propertyType
        } = req.body;

        let filter = {};

        // 1. Search text
        if (q && q.trim()) {
            filter.$or = [
                { title: { $regex: q.trim(), $options: "i" } },
                { location: { $regex: q.trim(), $options: "i" } },
                { country: { $regex: q.trim(), $options: "i" } }
            ];
        }

        // 2. Country filter
        if (country) {
            filter.country = country;
        }

        // 3. Property type filter
        if (propertyType) {
            filter.propertyType = propertyType;
        }

        // 4. Fetch hotel room categories
        const roomCategories = await RoomCategory.find()
            .populate("hotel", "listing");

        // 5. Calculate minimum price for every hotel
        const hotelPrices = new Map();

        for (const category of roomCategories) {

            if (!category.hotel || !category.hotel.listing) {
                continue;
            }

            const listingId =
                category.hotel.listing.toString();

            const price = category.pricePerNight;

            if (!hotelPrices.has(listingId)) {
                hotelPrices.set(listingId, price);
            } else {
                hotelPrices.set(
                    listingId,
                    Math.min(hotelPrices.get(listingId), price)
                );
            }
        }

        // 6. Retrieve villa prices
        const villasForPrices = await Villa.find()
            .select("listing pricePerNight");

        const villaPrices = new Map();

        for (const villa of villasForPrices) {

            if (!villa.listing) {
                continue;
            }

            const listingId = villa.listing.toString();

            villaPrices.set(
                listingId,
                villa.pricePerNight
            );
        }

        // 7. Combine hotel and villa prices
        const priceMap = new Map([
            ...hotelPrices,
            ...villaPrices
        ]);

        // 8. Maintain eligible Listing IDs
        // This allows date and price filters to work together.
        let eligibleListingIds = null;

        // 9. Date availability filtering
        const datesSelected = Boolean(checkIn || checkOut);

        if (datesSelected) {

            // Validate dates and guests
            if (!checkIn || !checkOut) {
                return res.status(400).send(
                    "Please select both check-in and check-out dates."
                );
            }

            const startDate = new Date(checkIn);
            const endDate = new Date(checkOut);

            if (
                isNaN(startDate.getTime()) ||
                isNaN(endDate.getTime()) ||
                startDate >= endDate
            ) {
                return res.status(400).send("Invalid dates.");
            }

            const guestCount = Number(guests);

            if (
                !Number.isInteger(guestCount) ||
                guestCount < 1
            ) {
                return res.status(400).send(
                    "Please select a valid number of guests."
                );
            }

            const now = new Date();

            // Find overlapping bookings
            const existingBookings = await Booking.find({
                $or: [
                    {
                        bookingStatus: "confirmed",
                        items: {
                            $elemMatch: {
                                checkIn: { $lt: endDate },
                                checkOut: { $gt: startDate },
                                status: "confirmed"
                            }
                        }
                    },
                    {
                        bookingStatus: "pending_payment",
                        expiresAt: { $gt: now },
                        items: {
                            $elemMatch: {
                                checkIn: { $lt: endDate },
                                checkOut: { $gt: startDate },
                                status: "held"
                            }
                        }
                    }
                ]
            }).select("items bookingStatus expiresAt");

            // Calculate occupied hotel rooms
            const occupiedRooms = {};

            for (const booking of existingBookings) {

                for (const item of booking.items) {

                    const overlaps =
                        item.checkIn < endDate &&
                        item.checkOut > startDate;

                    const activeItem =
                        (
                            booking.bookingStatus === "confirmed" &&
                            item.status === "confirmed"
                        ) ||
                        (
                            booking.bookingStatus === "pending_payment" &&
                            booking.expiresAt > now &&
                            item.status === "held"
                        );

                    if (!overlaps || !activeItem) {
                        continue;
                    }

                    if (
                        item.propertyType === "hotel" &&
                        item.roomAllocation
                    ) {

                        const listingId = item.listing.toString();

                        const categoryId =
                            item.roomAllocation.roomCategory.toString();

                        const quantity =
                            item.roomAllocation.quantity;

                        if (!occupiedRooms[listingId]) {
                            occupiedRooms[listingId] = {};
                        }

                        if (!occupiedRooms[listingId][categoryId]) {
                            occupiedRooms[listingId][categoryId] = 0;
                        }

                        occupiedRooms[listingId][categoryId] += quantity;
                    }
                }
            }

            // Check hotel room availability
            const availableHotelListingIds = new Set();

            for (const category of roomCategories) {

                if (!category.hotel || !category.hotel.listing) {
                    continue;
                }

                const listingId =
                    category.hotel.listing.toString();

                const categoryId =
                    category._id.toString();

                const occupied =
                    occupiedRooms[listingId]?.[categoryId] || 0;

                const available =
                    category.totalRooms - occupied;

                const requiredRooms = Math.ceil(
                    guestCount / category.capacity
                );

                if (available >= requiredRooms) {
                    availableHotelListingIds.add(listingId);
                }
            }

            // Find unavailable villas
            const unavailableVillaIds = new Set();

            for (const booking of existingBookings) {

                for (const item of booking.items) {

                    const overlaps =
                        item.checkIn < endDate &&
                        item.checkOut > startDate;

                    const activeItem =
                        (
                            booking.bookingStatus === "confirmed" &&
                            item.status === "confirmed"
                        ) ||
                        (
                            booking.bookingStatus === "pending_payment" &&
                            booking.expiresAt > now &&
                            item.status === "held"
                        );

                    if (
                        overlaps &&
                        activeItem &&
                        item.propertyType === "villa"
                    ) {
                        unavailableVillaIds.add(
                            item.listing.toString()
                        );
                    }
                }
            }

            // Find available villas based on guest capacity
            const availableVillas = await Villa.find({
                maxGuestCapacity: { $gte: guestCount },
                listing: {
                    $nin: [...unavailableVillaIds]
                }
            }).select("listing");

            const availableVillaListingIds = availableVillas.map(
                villa => villa.listing.toString()
            );

            // Combine available hotel and villa IDs
            const availableListingIds = [
                ...availableHotelListingIds,
                ...availableVillaListingIds
            ];

            eligibleListingIds = new Set(availableListingIds);
        }

        // 10. Validate price filters
        const hasMinPrice =
            minPrice !== undefined && minPrice !== "";

        const hasMaxPrice =
            maxPrice !== undefined && maxPrice !== "";

        const min = hasMinPrice ? Number(minPrice) : null;
        const max = hasMaxPrice ? Number(maxPrice) : null;

        if (
            (hasMinPrice && (!Number.isFinite(min) || min < 0)) ||
            (hasMaxPrice && (!Number.isFinite(max) || max < 0))
        ) {
            return res.status(400).send("Invalid price range.");
        }

        if (
            hasMinPrice &&
            hasMaxPrice &&
            min > max
        ) {
            return res.status(400).send(
                "Minimum price cannot exceed maximum price."
            );
        }

        // 11. Apply price filtering
        if (hasMinPrice || hasMaxPrice) {

            const matchingListingIds = new Set();

            for (const [listingId, price] of priceMap) {

                const matchesMin =
                    min === null || price >= min;

                const matchesMax =
                    max === null || price <= max;

                if (matchesMin && matchesMax) {
                    matchingListingIds.add(listingId);
                }
            }

            // Intersect price IDs with date-available IDs
            if (eligibleListingIds === null) {

                eligibleListingIds = matchingListingIds;

            } else {

                eligibleListingIds = new Set(
                    [...eligibleListingIds].filter(
                        id => matchingListingIds.has(id)
                    )
                );
            }
        }

        // 12. Apply combined ID filter
        if (eligibleListingIds !== null) {
            filter._id = {
                $in: [...eligibleListingIds]
            };
        }

        // 13. Fetch matching listings
        const listings = await Listing.find(filter);

        // 14. Sort using priceMap
        if (sort === "low" || sort === "high") {

            listings.sort((a, b) => {

                const priceA =
                    priceMap.get(a._id.toString());

                const priceB =
                    priceMap.get(b._id.toString());

                // Listings without a price go last
                if (priceA === undefined && priceB === undefined) {
                    return 0;
                }

                if (priceA === undefined) {
                    return 1;
                }

                if (priceB === undefined) {
                    return -1;
                }

                if (sort === "low") {
                    return priceA - priceB;
                }

                return priceB - priceA;
            });
        }

        // 15. Prepare prices for EJS
        const priceByListingId = Object.fromEntries(priceMap);

        res.render("searches.ejs", {
            listings,
            priceByListingId
        });

    } catch (err) {
        console.error(err);
        res.status(500).send(
            "Something went wrong while searching."
        );
    }
};


// Clear search

module.exports.clearListing = async (req, res) => {
    try {
        const allListings = await Listing.find({});

        const priceByListingId = await getPriceByListingId();

        res.render("index.ejs", {
            allListings,
            priceByListingId
        });

    } catch (err) {
        console.error(err);
        res.status(500).send("Something went wrong.");

    }
};

