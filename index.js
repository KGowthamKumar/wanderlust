const dns = require("node:dns");
dns.setServers(["1.1.1.1", "8.8.8.8"]);
if(process.env.NODE_ENV!="production"){
    require('dotenv').config();
}
const express=require("express");
const mongoose=require("mongoose");
const path=require("path");
const Listing = require("./models/listing.js");
const ejsMate=require("ejs-mate");
const app=express();
const methodOverride=require("method-override");
const Review = require("./models/review");
const ExpressError=require("./utils/ExpressError.js");
const listingsRouter=require("./routes/listing.js");
const reviewsRouter=require("./routes/reviews.js")
const bookingRouter=require("./routes/booking.js");
const session=require("express-session");
const MongoStore = require('connect-mongo').default;
const flash=require("connect-flash");
const multer=require("multer");
const initData=require("./init/data.js");
app.use(methodOverride("_method"));
app.set("view engine","ejs");
app.set("views",path.join(__dirname,"views"));
app.use(express.urlencoded({extended:true}));
app.engine("ejs",ejsMate);
app.use(express.static(path.join(__dirname,"/public")));
const passport=require("passport");
const LocalStrategy=require("passport-local");
const userRouter=require("./routes/user.js");
const searchRouter=require("./routes/searchRouter.js")
const User=require("./models/User.js")
const dbUrl=process.env.ATLAS_DB;
const { isLoggedin } = require("./middileware.js");
// 'mongodb://127.0.0.1:27017/hotel'
const store=MongoStore.create({
    mongoUrl:dbUrl,
    crypto:{
        secret:process.env.SECRET,
    },
    touchAfter:24*3600,
});
store.on("error",(err)=>{
    console.log("error in monngo session",err);
})
const sessionOptions={
    store,
    secret:process.env.SECRET,
    resave:false,
    saveUninitialized:true,
    cookie:{
    expires: new Date(Date.now() + 7*24*60*60*1000),
    maxAge: 7*24*60*60*1000,
    httpOnly:true,
}
};
app.use(session(sessionOptions));
app.use(flash());
app.use(passport.initialize());
app.use(passport.session());
passport.use(new LocalStrategy(User.authenticate()))
passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());
app.use((req,res,next)=>{
    res.locals.success=req.flash("success");
    res.locals.error=req.flash("error");
    res.locals.currUser=req.user;
    next();
})
app.use("/", userRouter);
app.get("/",(req,res)=>{
    res.redirect("/listings");
});
app.get("/wonderlust",(req,res)=>{
    res.render("user.ejs");
})
app.use("/selected",searchRouter);
app.get("/search", async (req, res) => {

    const listings = await Listing.find({});

    res.render("searches.ejs", { listings });

});
app.use("/listings",listingsRouter);
app.post("/listings/:id/wishlist", isLoggedin, async (req, res) => {
    const { id } = req.params;

    const user = await User.findById(req.user._id);

    // Prevent duplicates
    if (!user.wishlist.includes(id)) {
        user.wishlist.push(id);
        await user.save();
    }

    req.flash("success", "Added to Wishlist!");

    res.redirect("/listings/allListings");
});
app.get("/wishlist", isLoggedin, async (req, res) => {

    const user = await User.findById(req.user._id)
                           .populate("wishlist");

    res.render("wishlist.ejs", {
        listings: user.wishlist
    }
   );
  console.log(user.wishlist);
});
app.post("/listings/:id/deletewishlist", isLoggedin, async (req, res) => {

    try {
        const { id } = req.params;

        // Find the logged-in user
        const user = await User.findById(req.user._id);

        // Remove the listing ID from the wishlist
        user.wishlist.pull(id);

        // Save the updated user document
        await user.save();

        req.flash("success", "Listing removed from wishlist");

        res.redirect("/wishlist");

    } catch (err) {
        console.log(err);
        req.flash("error", "Something went wrong");
        res.redirect("/wishlist");
    }

});
app.use("/listings/:id/reviews",reviewsRouter);
app.use("/bookings",bookingRouter)
app.use((req, res, next) => {
    next(new ExpressError(404, "Page not found"));
});
app.use((err,req,res,next)=>{
    let {status=500,message="something went wrong"}=err;
    res.status(status).send(message);
})
// sever start
app.listen(7070,()=>{
    console.log("server is listening");
})

