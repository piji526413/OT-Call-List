/* OTCS NEW JOB PICK ADMINISTRATION */

/* NEW JOB PICK API */

async function newJobPick(department, pin) {

    const token = getAdminToken();

    if (!token) {
        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (!["CI", "Painter"].includes(department)) {
        throw new Error(
            "Please select a valid department."
        );
    }

    if (
        typeof pin !== "string" ||
        !/^\d{4,72}$/.test(pin)
    ) {
        throw new Error(
            "Please enter a PIN of at least four digits."
        );
    }

    const response = await fetch(
        SUPABASE_FUNCTIONS_URL + "/ot-new-job-pick",
        {
            method: "POST",

            headers: {
                "Content-Type": "application/json",
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": "Bearer " + token
            },

            body: JSON.stringify({
                department: department,
                pin: pin
            }),

            cache: "no-store"
        }
    );

    const result = await response.json();

    if (response.status === 401) {

        if (
            result.error ===
            "Incorrect administrator PIN"
        ) {
            throw new Error(
                "Incorrect administrator PIN."
            );
        }

        if (getAdminToken() === token) {
            clearAdminSession();
        }

        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (!response.ok || result.success !== true) {
        throw new Error(
            result.error || "Unable to complete New Job Pick."
        );
    }

    return result;
}

/* END NEW JOB PICK API */
