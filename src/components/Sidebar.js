export function createSidebar() {

    return `
        <div id="sidebar">

            <h2>🌾 Kayithi Family Agricultural Planner</h2>

            <hr>

            <h3>Layers</h3>

            <label><input type="checkbox" checked> Boundary</label><br>
            <label><input type="checkbox" checked> Existing Shares</label><br>
            <label><input type="checkbox" checked> Other Owners</label><br>
            <label><input type="checkbox" checked> Roads</label><br>
            <label><input type="checkbox" checked> Wells</label><br>
            <label><input type="checkbox" checked> Borewells</label><br>

            <hr>

            <h3>Land Summary</h3>

            <p><b>Boundary:</b> <span id="totalArea">--</span></p>

            <p><b>Existing Shares:</b> <span id="existingArea">--</span></p>

            <p><b>Undivided:</b> <span id="remainingArea">--</span></p>

            <p><b>Other Owners:</b> <span id="otherArea">--</span></p>

            <p><b>Unknown:</b> <span id="unknownArea">--</span></p>

            <hr>

            <button id="planABtn">Generate Plan A</button>

            <button id="planBBtn">Generate Plan B</button>

        </div>
    `;
}

export function updateSummary(summary) {

    document.getElementById("totalArea").textContent =
        summary.boundary.toFixed(2) + " Acres";

    document.getElementById("existingArea").textContent =
        summary.shares.toFixed(2) + " Acres";

    document.getElementById("remainingArea").textContent =
        summary.undivided.toFixed(2) + " Acres";

    document.getElementById("otherArea").textContent =
        summary.otherOwners.toFixed(2) + " Acres";

    document.getElementById("unknownArea").textContent =
        summary.unknown.toFixed(2) + " Acres";

    console.table(summary.features);
}