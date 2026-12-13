/* MTA Work Equipment Overtime Call System */
/* OT CALL API */

/* SHARED OT CALL REQUEST */

async function otCallRequest(endpoint, body) {
    const token = getAdminToken();

    if (!token) {
        throw new Error("Administrator login required.");
    }

    const options = {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "apikey": SUPABASE_PUBLISHABLE_KEY,
            "Authorization": `Bearer ${token}`
        }
    };

    if (body !== undefined) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(
        `${SUPABASE_FUNCTIONS_URL}/${endpoint}`,
        options
    );

    const result = await response.json().catch(() => null);

    if (response.status === 401 && getAdminToken() === token) clearAdminSession();
    if (!response.ok || result?.success !== true) {
        throw new Error(
            result?.error || "OT Call request failed."
        );
    }

    return result;
}

/* VALIDATE OT SESSION ID */

function normalizeOtSessionId(sessionId) {
    const id = Number(sessionId);

    if (!Number.isSafeInteger(id) || id <= 0) {
        throw new Error("Invalid OT session ID.");
    }

    return id;
}

/* START OT CALL */

async function startOtCall(scope) {
    const result = await otCallRequest("ot-call-start", { scope });

    return normalizeOtSessionId(result.session_id);
}

/* CANCEL OT CALL */

async function cancelOtCall(sessionId) {
    return await otCallRequest("ot-call-cancel", {
        session_id: normalizeOtSessionId(sessionId)
    });
}

/* COMPLETE OT CALL */

async function completeOtCall(sessionId) {
    return await otCallRequest("ot-call-complete", {
        session_id: normalizeOtSessionId(sessionId)
    });
}
