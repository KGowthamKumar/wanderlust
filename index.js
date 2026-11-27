
require("dotenv").config();

const dns = require("node:dns");
dns.setServers(["1.1.1.1", "8.8.8.8"]);

const dbUrl = process.env.ATLAS_DB;

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const { data } = require("./init/data.js")


console.log("ATLAS_DB loaded:", !!dbUrl);

// Database connection
mongoose.connect(dbUrl)
    .then(() => {
        console.log("MongoDB connected successfully");
        console.log("Mongoose connection state:", mongoose.connection.readyState);
        console.log("Listing uses default connection:", Listing.db === mongoose.connection);
    })
    .catch(err => console.log("MongoDB connection failed:", err.message));

const Listing = require("./models/listing.js");
const Review = require("./models/review");
const User = require("./models/User.js");
const bookingRoutes=require("./routes/bookingRoutes.js");
const ejsMate = require("ejs-mate");
const methodOverride = require("method-override");
const session = require("express-session");
const MongoStore = require("connect-mongo").default;
const flash = require("connect-flash");

const passport = require("passport");
const LocalStrategy = require("passport-local");

const ExpressError = require("./utils/ExpressError.js");

const listingsRouter = require("./routes/listing.js");
const reviewsRouter = require("./routes/reviews.js");
const userRouter = require("./routes/user.js");
const searchRouter = require("./routes/searchRouter.js");

// NEW: Booking router


const { isLoggedin } = require("./middileware.js");

const app = express();

// Middleware
app.use(methodOverride("_method"));
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: true }));

app.engine("ejs", ejsMate);

app.use(express.static(path.join(__dirname, "/public")));

// Session store
const store = MongoStore.create({
    mongoUrl: dbUrl,
    crypto: {
        secret: process.env.SECRET,
    },
    touchAfter: 24 * 3600,
});

store.on("error", (err) => {
    console.log("error in mongo session", err);
});

const sessionOptions = {
    store,
    secret: process.env.SECRET,
    resave: false,
    saveUninitialized: true,
    cookie: {
        expires: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        maxAge: 7 * 24 * 60 * 60 * 1000,
        httpOnly: true,
    },
};

app.use(session(sessionOptions));
app.use(flash());

// Passport
app.use(passport.initialize());
app.use(passport.session());
app.use("/booking", bookingRoutes);
passport.use(new LocalStrategy(User.authenticate()));

passport.serializeUser(User.serializeUser());
passport.deserializeUser(User.deserializeUser());

// Local variables
app.use((req, res, next) => {
    res.locals.success = req.flash("success");
    res.locals.error = req.flash("error");
    res.locals.currUser = req.user;
    next();
});

// Main routes
app.use("/", userRouter);

app.get("/", (req, res) => {
    res.redirect("/listings");
});

app.get("/wonderlust", (req, res) => {
    res.render("user.ejs");
});

app.use("/selected", searchRouter);

app.get("/search", async (req, res) => {

    const listings = await Listing.find({});

    res.render("searches.ejs", { listings });

});

// Listings router
app.use("/listings", listingsRouter);

// NEW: Booking router
// app.use("/booking", bookingsRouter);

// Wishlist
app.post("/listings/:id/wishlist", isLoggedin, async (req, res) => {

    const { id } = req.params;

    const user = await User.findById(req.user._id);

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
    });

    console.log(user.wishlist);
});

app.post("/listings/:id/deletewishlist", isLoggedin, async (req, res) => {

    try {

        const { id } = req.params;

        const user = await User.findById(req.user._id);

        user.wishlist.pull(id);

        await user.save();

        req.flash("success", "Listing removed from wishlist");

        res.redirect("/wishlist");

    } catch (err) {

        console.log(err);

        req.flash("error", "Something went wrong");

        res.redirect("/wishlist");

    }

});

// Review routes
app.use("/listings/:id/reviews", reviewsRouter);

// 404 handler
app.use((req, res, next) => {
    next(new ExpressError(404, "Page not found"));
});

// Error handler
app.use((err, req, res, next) => {

    let {
        status = 500,
        message = "something went wrong"
    } = err;

    res.status(status).send(message);

});

// Server start
app.listen(7070, () => {
    console.log("server is listening on port 7070");
});
