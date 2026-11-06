const express=require("express");
const router = express.Router({ mergeParams: true });
const wrapAsync = require("../utils/wrapasync.js");
const { isLoggedin, isOwner } = require("../middileware.js");
const searchController = require("../controllers/searchController.js");
router.route("/search")
  .post(
   wrapAsync(searchController.searchListings)
  );

router.route("/search/clear")
.get(
   searchController.clearListing
)
  module.exports = router;
