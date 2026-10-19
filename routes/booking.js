const express = require("express");
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../utils/wrapasync.js");
const { isLoggedin, isOwner } = require("../middileware.js");
const routController = require("../controllers/booking.js");

router.route("/:id/place")
  .post(
    isLoggedin,
   wrapAsync(routController.bookings)
  );
  module.exports = router;