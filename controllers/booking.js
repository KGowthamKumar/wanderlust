const Listing = require("../models/listing");

module.exports.bookings=async(req,res)=>{
    let {id}=req.params;
    console.log(id);
    const listing= await Listing.findById(id);
    console.log(listing);
    res.render("bookings/bookingform.ejs",{listing});
}