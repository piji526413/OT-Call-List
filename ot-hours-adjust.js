/* OTCS ADJUST OT HOURS ADMINISTRATION */

/* ADJUST OT HOURS API */

async function adjustOtHours(employeeId, adjustmentHours) {
    const token = getAdminToken();

    if (!token) {
        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (!Number.isSafeInteger(employeeId) || employeeId <= 0) {
        throw new Error("Invalid employee ID.");
    }

    if (
        !Number.isSafeInteger(adjustmentHours) ||
        adjustmentHours === 0
    ) {
        throw new Error("Invalid adjustment hours.");
    }

    const response = await fetch(
        SUPABASE_FUNCTIONS_URL + "/ot-hours-adjust",
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "apikey": SUPABASE_PUBLISHABLE_KEY,
                "Authorization": "Bearer " + token
            },
            body: JSON.stringify({
                employee_id: employeeId,
                adjustment_hours: adjustmentHours
            }),
            cache: "no-store"
        }
    );

    const result = await response.json();

    if (response.status === 401) {
        if (getAdminToken() === token) {
            clearAdminSession();
        }

        throw new Error(
            "Administrator session expired. Please log in again."
        );
    }

    if (!response.ok || result.success !== true) {
        throw new Error(
            result.error || "Unable to adjust OT hours."
        );
    }

    return result;
}

/* END ADJUST OT HOURS API */

/* ADJUSTMENT HISTORY API */

/* END ADJUSTMENT HISTORY API */
