const mongoose=require("mongoose");
const Schema=mongoose.Schema;
const  listingschema=new mongoose.Schema({
   title: {
    type: String,
    required: true,
    trim: true,
    match: /^(?=.*[a-zA-Z]).+$/
},  
    propertyType: {
        type: String,
        enum: ["hotel", "villa"],
        required: true,
        lowercase: true,
        trim: true
    },
     description: {
        type: String,
        required: true
    },
    image:{
        url:String,
        filename:String,
    },
    location:String,
    country:String,
    reviews:[
        {
            type: Schema.Types.ObjectId,
             ref:"Review"
        },
    ],
     owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
  
})
const Listing=mongoose.model("Listing",listingschema);
module.exports=Listing;
