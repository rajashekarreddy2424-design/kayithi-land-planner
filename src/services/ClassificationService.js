export const FeatureType = {

    BOUNDARY: "BOUNDARY",

    SHARE: "SHARE",

    OTHER_OWNER: "OTHER_OWNER",

    ROAD: "ROAD",

    BOREWELL: "BOREWELL",

    WELL: "WELL",

    TREE: "TREE",

    HOUSE: "HOUSE",

    UNDIVIDED: "UNDIVIDED",

    UNKNOWN: "UNKNOWN"

}

export function classifyFeature(properties = {}) {

    const name = (
        properties.name ||
        properties.Name ||
        ""
    ).toLowerCase()

    if (name.includes("boundary"))
        return FeatureType.BOUNDARY

    if (name.includes("other"))
        return FeatureType.OTHER_OWNER

    if (name.includes("share"))
        return FeatureType.SHARE

    if (name.includes("undivided"))
        return FeatureType.UNDIVIDED

    if (name.includes("road"))
        return FeatureType.ROAD

    if (name.includes("bw"))
        return FeatureType.BOREWELL

    if (name.includes("bore"))
        return FeatureType.BOREWELL

    if (name.includes("well"))
        return FeatureType.WELL

    if (name.includes("tree"))
        return FeatureType.TREE

    if (name.includes("house"))
        return FeatureType.HOUSE

    return FeatureType.UNKNOWN

}