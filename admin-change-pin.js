/* OTCS CHANGE ADMIN PIN ADMINISTRATION */

/* CHANGE ADMIN PIN API */

async function changeAdminPin(currentPin, newPin, confirmPin) {
    const token = getAdminToken();

    if (!token) {
        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (
        !/^[0-9]{4,72}$/.test(currentPin) ||
        !/^[0-9]{4,72}$/.test(newPin) ||
        !/^[0-9]{4,72}$/.test(confirmPin)
    ) {
        throw new Error("PIN must contain 4 to 72 digits.");
    }

    if (newPin !== confirmPin) {
        throw new Error(
            "New PIN and confirmation do not match."
        );
    }

    if (currentPin === newPin) {
        throw new Error(
            "New PIN must be different from current PIN."
        );
    }

    const response = await fetch(
        SUPABASE_FUNCTIONS_URL + "/admin-change-pin",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": SUPABASE_PUBLISHABLE_KEY
            },
            body: JSON.stringify({
                token: token,
                current_pin: currentPin,
                new_pin: newPin,
                confirm_pin: confirmPin
            }),
            cache: "no-store"
        }
    );

    const result = await response.json();

    if (
        response.status === 401 &&
        result.error === "Unauthorized"
    ) {
        if (getAdminToken() === token) {
            clearAdminSession();
        }

        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (!response.ok || result.success !== true) {
        throw new Error(
            result.error || "Unable to change administrator PIN."
        );
    }

    if (getAdminToken() === token) {
        clearAdminSession();
    }

    return result;
}

/* END CHANGE ADMIN PIN API */
