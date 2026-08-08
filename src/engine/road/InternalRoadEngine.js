import {
    lineString,
    centroid,
    nearestPointOnLine,
    distance,
    length,
    booleanIntersects
} from "@turf/turf";


class InternalRoadEngine {

    normalizeFeature(item) {

        if (!item) {
            return null;
        }

        if (
            item.type === "Feature" &&
            item.geometry
        ) {
            return item;
        }

        if (
            item.feature &&
            item.feature.type === "Feature" &&
            item.feature.geometry
        ) {
            return item.feature;
        }

        if (
            item.geometry &&
            item.geometry.type
        ) {
            return {
                type: "Feature",
                properties:
                    item.properties || {},
                geometry:
                    item.geometry
            };
        }

        return null;
    }


    isLine(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return false;
        }

        return (
            feature.geometry.type ===
                "LineString" ||
            feature.geometry.type ===
                "MultiLineString"
        );
    }


    isPolygon(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return false;
        }

        return (
            feature.geometry.type ===
                "Polygon" ||
            feature.geometry.type ===
                "MultiPolygon"
        );
    }


    getRegionCenter(region) {

        const feature =
            this.normalizeFeature(region);

        if (!feature) {
            return null;
        }

        try {
            return centroid(feature);
        } catch {
            return null;
        }
    }


    findRoadEntry(
        region,
        road
    ) {

        const regionFeature =
            this.normalizeFeature(region);

        const roadFeature =
            this.normalizeFeature(road);

        if (
            !regionFeature ||
            !roadFeature ||
            !this.isLine(roadFeature)
        ) {
            return null;
        }

        const center =
            this.getRegionCenter(
                regionFeature
            );

        if (!center) {
            return null;
        }

        try {

            const entry =
                nearestPointOnLine(
                    roadFeature,
                    center
                );

            return {

                start:
                    entry,

                destination:
                    center,

                distanceKm:
                    distance(
                        entry,
                        center,
                        {
                            units:
                                "kilometers"
                        }
                    )

            };

        } catch {
            return null;
        }
    }


    createStraightRoad(
        start,
        destination,
        shareId
    ) {

        const startCoord =
            start?.geometry?.coordinates;

        const destinationCoord =
            destination?.geometry?.coordinates;

        if (
            !startCoord ||
            !destinationCoord
        ) {
            return null;
        }

        return lineString(
            [
                startCoord,
                destinationCoord
            ],
            {
                type:
                    "INTERNAL_ROAD",

                shareId,

                generated:
                    true
            }
        );
    }


   roadLengthKm(road) {

    if (!road) {
        return 0;
    }

    try {

        return length(
            road,
            {
                units: "kilometers"
            }
        );

    } catch {
        return 0;
    }
}


    intersectsProtectedFeature(
        road,
        feature
    ) {

        if (
            !road ||
            !feature
        ) {
            return false;
        }

        try {

            return booleanIntersects(
                road,
                feature
            );

        } catch {
            return false;
        }
    }


    calculateProtectedPenalty(
        road,
        houses = [],
        otherOwners = []
    ) {

        let penalty = 0;


        for (
            const house of houses
        ) {

            if (
                this.intersectsProtectedFeature(
                    road,
                    house
                )
            ) {
                penalty += 100;
            }
        }


        for (
            const owner of otherOwners
        ) {

            if (
                this.intersectsProtectedFeature(
                    road,
                    owner
                )
            ) {
                penalty += 100;
            }
        }


        return penalty;
    }


    calculateRegionPenalty(
        road,
        regions = []
    ) {

        let crossedRegions = 0;


        for (
            const region of regions
        ) {

            const feature =
                this.normalizeFeature(
                    region.geometry ||
                    region
                );

            if (
                !feature ||
                !this.isPolygon(feature)
            ) {
                continue;
            }


            try {

                if (
                    booleanIntersects(
                        road,
                        feature
                    )
                ) {
                    crossedRegions++;
                }

            } catch {
                continue;
            }
        }


        return Math.max(
            0,
            crossedRegions - 1
        ) * 2;
    }


    calculateRoadScore({
        lengthKm,
        protectedPenalty,
        regionPenalty
    }) {

        const lengthPenalty =
            lengthKm * 10;

        const totalPenalty =
            lengthPenalty +
            protectedPenalty +
            regionPenalty;

        return Math.max(
            0,
            100 - totalPenalty
        );
    }


    generateCandidate({
        region,
        road,
        houses = [],
        otherOwners = [],
        allRegions = []
    }) {

        const regionId =
            region.id || null;


        const entry =
            this.findRoadEntry(
                region.geometry ||
                region,
                road
            );

        if (!entry) {
            return null;
        }


        const internalRoad =
            this.createStraightRoad(
                entry.start,
                entry.destination,
                regionId
            );

        if (!internalRoad) {
            return null;
        }


        const lengthKm =
            this.roadLengthKm(
                internalRoad
            );


        const protectedPenalty =
            this.calculateProtectedPenalty(
                internalRoad,
                houses,
                otherOwners
            );


        const regionPenalty =
            this.calculateRegionPenalty(
                internalRoad,
                allRegions
            );


        const score =
            this.calculateRoadScore({

                lengthKm,

                protectedPenalty,

                regionPenalty

            });


        return {

            type:
                "INTERNAL_ROAD_CANDIDATE",

            shareId:
                regionId,

            geometry:
                internalRoad,

            start:
                entry.start,

            destination:
                entry.destination,

            lengthKm,

            lengthMeters:
                lengthKm * 1000,

            protectedPenalty,

            regionPenalty,

            score,

            valid:
                protectedPenalty === 0

        };
    }


    findBestExistingRoad(
        region,
        roads = [],
        houses = [],
        otherOwners = [],
        allRegions = []
    ) {

        let best = null;


        for (
            const road of roads
        ) {

            if (
                !this.isLine(road)
            ) {
                continue;
            }


            const candidate =
                this.generateCandidate({

                    region,

                    road,

                    houses,

                    otherOwners,

                    allRegions

                });


            if (!candidate) {
                continue;
            }


            if (
                !best ||
                candidate.score >
                    best.score
            ) {
                best =
                    candidate;
            }
        }


        return best;
    }


    generateForPlan({
        plan,
        roads = [],
        houses = [],
        otherOwners = []
    }) {

        if (
            !plan ||
            !Array.isArray(
                plan.regions
            )
        ) {

            return {

                valid: false,

                roads: [],

                rejectedRoads: [],

                totalLengthKm: 0,

                totalLengthMeters: 0,

                averageScore: 0

            };
        }


        const generatedRoads = [];


        for (
            const region of plan.regions
        ) {

            const candidate =
                this.findBestExistingRoad(
                    region,
                    roads,
                    houses,
                    otherOwners,
                    plan.regions
                );


            if (!candidate) {
                continue;
            }


            generatedRoads.push(
                candidate
            );
        }


        const validRoads =
            generatedRoads.filter(
                road =>
                    road.valid
            );


        const rejectedRoads =
            generatedRoads.filter(
                road =>
                    !road.valid
            );


        const totalLengthKm =
            validRoads.reduce(
                (
                    total,
                    road
                ) =>
                    total +
                    road.lengthKm,
                0
            );


        const averageScore =
            validRoads.length > 0
                ? validRoads.reduce(
                    (
                        total,
                        road
                    ) =>
                        total +
                        road.score,
                    0
                ) /
                    validRoads.length
                : 0;


        return {

            valid: true,

            roads:
                validRoads,

            rejectedRoads,

            totalLengthKm,

            totalLengthMeters:
                totalLengthKm * 1000,

            averageScore

        };
    }
}


/*
 * IMPORTANT:
 *
 * RecursivePartitionEngine.js uses:
 *
 * import InternalRoadEngine
 *     from "../../road/InternalRoadEngine";
 *
 * Therefore this module MUST provide
 * a default export.
 */

export default
    new InternalRoadEngine();