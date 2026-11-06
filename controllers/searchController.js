const Listing = require("../models/listing");

module.exports.searchListings = async (req, res) => {

    const { q, country, minPrice, maxPrice, sort } = req.body;

    let filter = {};

    // 1. Search text
    if (q) {
        filter.$or = [
            { title: { $regex: q, $options: "i" } },
            { location: { $regex: q, $options: "i" } },
            { country: { $regex: q, $options: "i" } }
        ];
    }

    // 2. Country filter
    if (country) {
        filter.country = country;
    }

    // 3. Minimum price
    if (minPrice) {
        filter.price = {
            ...filter.price,
            $gte: Number(minPrice)
        };
    }

    // 4. Maximum price
    if (maxPrice) {
        filter.price = {
            ...filter.price,
            $lte: Number(maxPrice)
        };
    }

    // 5. Sorting
    let sortOption = {};

    if (sort === "low") {
        sortOption.price = 1;
    }

    if (sort === "high") {
        sortOption.price = -1;
    }

    console.log(filter);
    console.log(sortOption);

    const listings = await Listing
        .find(filter)
        .sort(sortOption);

    res.render("searches.ejs", { listings });
};
module.exports.clearListing=async(req,res)=>{
    const  allListings=await Listing.find({})
    res.render("index.ejs",{allListings});
}