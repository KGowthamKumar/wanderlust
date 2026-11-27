function selectProperty(type) {

    document.getElementById("propertyType").value = type;

    const hotelForm = document.getElementById("hotelForm");
    const villaForm = document.getElementById("villaForm");

    hotelForm.style.display = type === "hotel" ? "block" : "none";
    villaForm.style.display = type === "villa" ? "block" : "none";

    hotelForm.querySelectorAll("input, select, textarea").forEach(input => {
        input.disabled = type !== "hotel";
    });

    villaForm.querySelectorAll("input, select, textarea").forEach(input => {
        input.disabled = type !== "villa";
    });
}
let categoryCount = 1;

function addRoomCategory() {

    const container = document.getElementById("roomCategories");

    const newCategory = document.createElement("div");

    newCategory.classList.add("room-category", "mb-3");

    newCategory.innerHTML = `
        <hr>

        <label>Category Name</label>
        <select name="roomCategories[${categoryCount}][name]" required>
            <option value="">Select Category</option>
            <option value="standard">Standard</option>
            <option value="luxury">Luxury</option>
            <option value="family">Family</option>
        </select>

        <label>Capacity</label>
        <input
            type="number"
            name="roomCategories[${categoryCount}][capacity]"
            min="1"
            required
        >

        <label>Total Rooms</label>
        <input
            type="number"
            name="roomCategories[${categoryCount}][totalRooms]"
            min="0"
            required
        >

        <label>Price Per Night</label>
        <input
            type="number"
            name="roomCategories[${categoryCount}][pricePerNight]"
            min="0"
            required
        >
    `;

    container.appendChild(newCategory);

    categoryCount++;
}

function addFacility(containerId, inputName) {
    const container = document.getElementById(containerId);

    const input = document.createElement("input");

    input.type = "text";
    input.name = inputName;
    input.placeholder = "Enter facility";

    container.appendChild(input);
}