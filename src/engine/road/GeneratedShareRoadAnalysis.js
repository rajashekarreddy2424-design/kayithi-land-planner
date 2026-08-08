import {
    booleanIntersects,
    centroid,
    nearestPointOnLine,
    distance
} from "@turf/turf";


class GeneratedShareRoadAnalysis {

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
                properties: item.properties || {},
                geometry: item.geometry
            };
        }

        return null;
    }


    isPolygon(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return false;
        }

        return (
            feature.geometry.type === "Polygon" ||
            feature.geometry.type === "MultiPolygon"
        );
    }


    isRoad(item) {

        const feature =
            this.normalizeFeature(item);

        if (!feature) {
            return false;
        }

        return (
            feature.geometry.type === "LineString" ||
            feature.geometry.type === "MultiLineString"
        );
    }


    hasDirectRoadConnection(
        region,
        road
    ) {

        const regionFeature =
            this.normalizeFeature(region);

        const roadFeature =
            this.normalizeFeature(road);

        if (
            !regionFeature ||
            !roadFeature
        ) {
            return false;
        }

        if (
            !this.isPolygon(regionFeature) ||
            !this.isRoad(roadFeature)
        ) {
            return false;
        }

        try {

            return booleanIntersects(
                regionFeature,
                roadFeature
            );

        } catch (error) {

            return false;

        }
    }


    distanceToRoad(
        region,
        road
    ) {

        const regionFeature =
            this.normalizeFeature(region);

        const roadFeature =
            this.normalizeFeature(road);

        if (
            !regionFeature ||
            !roadFeature
        ) {
            return Infinity;
        }

        try {

            const center =
                centroid(
                    regionFeature
                );

            const nearest =
                nearestPointOnLine(
                    roadFeature,
                    center
                );

            return distance(
                center,
                nearest,
                {
                    units: "kilometers"
                }
            );

        } catch (error) {

            return Infinity;

        }
    }


    findNearestRoad(
        region,
        roads = []
    ) {

        let bestRoad = null;

        let bestDistance =
            Infinity;

        let directlyConnected =
            false;


        for (
            const road of roads
        ) {

            if (
                !this.isRoad(road)
            ) {
                continue;
            }


            const connected =
                this.hasDirectRoadConnection(
                    region,
                    road
                );


            const distanceKm =
                this.distanceToRoad(
                    region,
                    road
                );


            /*
             * Direct road connection
             * always gets priority.
             */

            if (connected) {

                if (
                    !directlyConnected ||
                    distanceKm <
                        bestDistance
                ) {

                    bestRoad =
                        road;

                    bestDistance =
                        distanceKm;

                    directlyConnected =
                        true;
                }

                continue;
            }


            /*
             * Once a directly connected
             * road is found, ignore
             * non-connected roads.
             */

            if (
                directlyConnected
            ) {
                continue;
            }


            if (
                distanceKm <
                bestDistance
            ) {

                bestRoad =
                    road;

                bestDistance =
                    distanceKm;
            }
        }


        return {

            road:
                bestRoad,

            distanceKm:
                Number.isFinite(
                    bestDistance
                )
                    ? bestDistance
                    : null,

            directlyConnected

        };
    }


    calculateAccessScore(
        directlyConnected,
        distanceKm
    ) {

        if (
            directlyConnected
        ) {
            return 100;
        }

        if (
            distanceKm === null ||
            distanceKm === undefined
        ) {
            return 0;
        }


        const meters =
            distanceKm * 1000;


        if (
            meters <= 100
        ) {
            return 90;
        }

        if (
            meters <= 250
        ) {
            return 75;
        }

        if (
            meters <= 500
        ) {
            return 50;
        }

        if (
            meters <= 1000
        ) {
            return 25;
        }

        return 0;
    }


    analyzeShare(
        region,
        index,
        roads = []
    ) {

        const roadResult =
            this.findNearestRoad(
                region,
                roads
            );


        const accessScore =
            this.calculateAccessScore(
                roadResult.directlyConnected,
                roadResult.distanceKm
            );


        return {

            share:
                index + 1,

            regionId:
                region.id || null,

            acres:
                Number(
                    region.usableArea ||
                    region.acres ||
                    region.area ||
                    0
                ),

            roadConnected:
                roadResult.directlyConnected,

            nearestRoadId:
                roadResult.road?.id ||
                null,

            nearestRoadName:
                roadResult.road?.name ||
                null,

            distanceToRoadKm:
                roadResult.distanceKm,

            distanceToRoadMeters:
                roadResult.distanceKm !== null
                    ? roadResult.distanceKm * 1000
                    : null,

            accessScore
        };
    }


    analyzePlan(
        plan,
        roads = []
    ) {

        if (
            !plan ||
            !Array.isArray(
                plan.regions
            )
        ) {

            return {

                valid: false,

                reason:
                    "NO_PLAN_REGIONS",

                shares: [],

                connectedCount: 0,

                disconnectedCount: 0,

                landlockedCount: 0,

                averageAccessScore: 0

            };
        }


        const shares =
            plan.regions.map(
                (
                    region,
                    index
                ) =>
                    this.analyzeShare(
                        region,
                        index,
                        roads
                    )
            );


        const connectedCount =
            shares.filter(
                share =>
                    share.roadConnected
            ).length;


        const disconnectedCount =
            shares.length -
            connectedCount;


        const landlockedCount =
            shares.filter(
                share =>
                    share.accessScore === 0
            ).length;


        const averageAccessScore =
            shares.length > 0
                ? shares.reduce(
                    (
                        total,
                        share
                    ) =>
                        total +
                        share.accessScore,
                    0
                ) /
                    shares.length
                : 0;


        return {

            valid: true,

            shares,

            connectedCount,

            disconnectedCount,

            landlockedCount,

            averageAccessScore,

            allConnected:
                disconnectedCount === 0,

            noLandlockedShares:
                landlockedCount === 0

        };
    }


    scorePlan(
        roadAnalysis
    ) {

        if (
            !roadAnalysis?.valid
        ) {
            return 0;
        }


        let score =
            roadAnalysis
                .averageAccessScore;


        /*
         * Strong penalty for
         * completely landlocked shares.
         */

        score -=
            roadAnalysis.landlockedCount *
            20;


        /*
         * Smaller penalty for
         * shares without direct access.
         */

        score -=
            roadAnalysis.disconnectedCount *
            5;


        return Math.max(
            0,
            Math.min(
                100,
                score
            )
        );
    }
}


/*
 * IMPORTANT:
 * RecursivePartitionEngine imports
 * this module as a DEFAULT import.
 */

export default
    new GeneratedShareRoadAnalysis();