export function normalizeCityText(text) {
    return String(text || "")
        .toLowerCase()
        .replace(/hubballi/g, "hubli");
}

export function clinicMatchesQuery(clinic, rawQuery) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!q) return true;
    const servicesText = Array.isArray(clinic.serviceNames) ? clinic.serviceNames.join(" ") : "";
    const haystack = `${clinic.name} ${clinic.address} ${clinic.district} ${servicesText}`.toLowerCase();
    if (haystack.includes(q)) return true;
    return normalizeCityText(haystack).includes(normalizeCityText(q));
}

export function extractUniqueLocations(clinics, includeAllAddressParts = false) {
    const seen = new Set();
    const primary = [];
    const secondary = [];

    const addIfNew = (target, raw) => {
        const label = String(raw || "").trim();
        if (!label) return;
        const key = normalizeCityText(label);
        if (seen.has(key)) return;
        seen.add(key);
        target.push(label);
    };

    for (const c of clinics || []) {
        const parts = String(c.address || "")
            .split(",")
            .map((p) => p.trim())
            .filter(Boolean);

        if (parts.length) {
            addIfNew(primary, parts[parts.length - 1]);
        }
        addIfNew(primary, c.district);

        if (parts.length > 1) {
            const clinicNameNorm = normalizeCityText(c.name || "");
            for (const part of parts.slice(0, -1)) {
                if (clinicNameNorm.includes(normalizeCityText(part))) {
                    addIfNew(primary, part);
                } else if (includeAllAddressParts) {
                    addIfNew(secondary, part);
                }
            }
        }
    }

    return includeAllAddressParts ? [...primary, ...secondary] : primary;
}

export function extractUniqueServices(clinics, services) {
    const seen = new Set();
    const list = [];
    const addService = (raw) => {
        const name = String(raw || "").trim();
        if (!name) return;
        const key = name.toLowerCase();
        if (seen.has(key)) return;
        seen.add(key);
        list.push(name);
    };

    for (const s of services || []) {
        addService(typeof s === "string" ? s : s?.name);
    }
    for (const c of clinics || []) {
        for (const name of c.serviceNames || []) {
            addService(name);
        }
    }
    return list;
}

export function buildDropdownSuggestions(clinics, services, rawQuery) {
    const q = String(rawQuery || "").trim();
    const qNorm = normalizeCityText(q);
    const qLower = q.toLowerCase();

    const uniqueClinics = [];
    const seenClinics = new Set();
    for (const c of clinics || []) {
        const key = String(c.clinic_id ?? c.name ?? "").toLowerCase();
        if (!key || seenClinics.has(key)) continue;
        seenClinics.add(key);
        uniqueClinics.push(c);
    }

    const allLocations = extractUniqueLocations(uniqueClinics, Boolean(q));
    const allServiceNames = extractUniqueServices(uniqueClinics, services);

    if (!q) {
        return {
            locations: allLocations.slice(0, 8),
            services: allServiceNames,
            clinics: uniqueClinics
        };
    }

    return {
        locations: allLocations.filter((loc) => normalizeCityText(loc).includes(qNorm)),
        services: allServiceNames.filter((svc) => svc.toLowerCase().includes(qLower)),
        clinics: uniqueClinics.filter((c) => clinicMatchesQuery(c, q))
    };
}

export function computeFilteredOptions(clinics, services, { query, district, clinicId, service }) {
    const baseClinics = clinics.filter((c) => {
        const matchesQ = clinicMatchesQuery(c, query);
        const matchesD = !district || c.district === district;
        return matchesQ && matchesD;
    });

    const selectedClinicId =
        clinicId && baseClinics.some((c) => String(c.clinic_id) === String(clinicId))
            ? String(clinicId)
            : "";

    const serviceSourceClinics = selectedClinicId
        ? baseClinics.filter((c) => String(c.clinic_id) === selectedClinicId)
        : baseClinics;

    const availableServiceSet = new Set(serviceSourceClinics.flatMap((c) => c.serviceNames || []));
    const availableServices = (services || [])
        .map((s) => (typeof s === "string" ? s : s.name))
        .filter((name) => availableServiceSet.has(name));

    const selectedService = service && availableServiceSet.has(service) ? service : "";

    const results = baseClinics.filter((c) => {
        const matchesC = !selectedClinicId || String(c.clinic_id) === selectedClinicId;
        const matchesS = !selectedService || (c.serviceNames || []).includes(selectedService);
        return matchesC && matchesS;
    });

    return {
        baseClinics,
        selectedClinicId,
        availableServices,
        selectedService,
        results
    };
}
