import {
    area,
    bbox,
    lineString,
    buffer,
    booleanIntersects
} from "@turf/turf";


class GeometryPartitionEngine {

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

        if (
            item.type === "Polygon" ||
            item.type === "MultiPolygon"
        ) {
            return {
                type: "Feature",
                properties: {},
                geometry: item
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


    areaAcres(item) {

        const feature =
            this.normalizeFeature(item);

        if (
            !feature ||
            !this.isPolygon(feature)
        ) {
            return 0;
        }

        try {

            return (
                area(feature) /
                4046.8564224
            );

        } catch {

            return 0;

        }
    }


    getValidPolygons(
        features = []
    ) {

        return features
            .map(
                feature =>
                    this.normalizeFeature(
                        feature
                    )
            )
            .filter(
                feature =>
                    feature &&
                    this.isPolygon(feature)
            );

    }


    getBoundingBox(feature) {

        const normalized =
            this.normalizeFeature(
                feature
            );

        if (!normalized) {
            return null;
        }

        try {

            return bbox(
                normalized
            );

        } catch {

            return null;

        }

    }


    createCutLine(
        boundary,
        position,
        orientation = "vertical"
    ) {

        const bounds =
            this.getBoundingBox(
                boundary
            );

        if (!bounds) {
            return null;
        }

        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;


        /*
         * Extend slightly beyond the property.
         */

        const padding = 0.01;


        if (
            orientation === "horizontal"
        ) {

            return lineString([
                [
                    minX - padding,
                    position
                ],
                [
                    maxX + padding,
                    position
                ]
            ]);

        }


        return lineString([
            [
                position,
                minY - padding
            ],
            [
                position,
                maxY + padding
            ]
        ]);

    }


    generatePositions(
        boundary,
        count = 12,
        orientation = "vertical"
    ) {

        const bounds =
            this.getBoundingBox(
                boundary
            );

        if (!bounds) {
            return [];
        }

        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;


        const start =
            orientation === "horizontal"
                ? minY
                : minX;

        const end =
            orientation === "horizontal"
                ? maxY
                : maxX;


        const positions = [];


        for (
            let i = 1;
            i <= count;
            i++
        ) {

            const ratio =
                i /
                (count + 1);


            positions.push(
                start +
                (
                    end - start
                ) *
                ratio
            );

        }


        return positions;

    }


    generateCutCandidates({
        boundary,
        sampleCount = 12
    }) {

        const candidates = [];


        [
            "vertical",
            "horizontal"
        ].forEach(
            orientation => {

                const positions =
                    this.generatePositions(
                        boundary,
                        sampleCount,
                        orientation
                    );


                positions.forEach(
                    position => {

                        const cut =
                            this.createCutLine(
                                boundary,
                                position,
                                orientation
                            );


                        if (!cut) {
                            return;
                        }


                        candidates.push({

                            orientation,

                            position,

                            geometry:
                                cut

                        });

                    }
                );

            }
        );


        return candidates;

    }


    intersectsBoundary(
        cut,
        boundary
    ) {

        const cutFeature =
            this.normalizeFeature(
                cut
            );

        const boundaryFeature =
            this.normalizeFeature(
                boundary
            );


        if (
            !cutFeature ||
            !boundaryFeature
        ) {
            return false;
        }


        try {

            return booleanIntersects(
                cutFeature,
                boundaryFeature
            );

        } catch {

            return false;

        }

    }


    intersectsProtectedFeatures(
        cut,
        protectedFeatures = [],
        protectionMeters = 10
    ) {

        const cutFeature =
            this.normalizeFeature(
                cut
            );

        if (!cutFeature) {
            return false;
        }


        for (
            const item of protectedFeatures
        ) {

            const feature =
                this.normalizeFeature(
                    item
                );

            if (!feature) {
                continue;
            }


            try {

                const protectedArea =
                    buffer(
                        feature,
                        protectionMeters,
                        {
                            units: "meters"
                        }
                    );


                if (
                    protectedArea &&
                    booleanIntersects(
                        cutFeature,
                        protectedArea
                    )
                ) {

                    return true;

                }

            } catch {

                continue;

            }

        }


        return false;

    }


    scoreCut({
        cut,
        boundary,
        protectedFeatures = []
    }) {

        if (
            !this.intersectsBoundary(
                cut,
                boundary
            )
        ) {

            return {

                valid: false,

                score: 0,

                reason:
                    "CUT_DOES_NOT_INTERSECT_BOUNDARY"

            };

        }


        if (
            this.intersectsProtectedFeatures(
                cut,
                protectedFeatures
            )
        ) {

            return {

                valid: false,

                score: 0,

                reason:
                    "CUT_INTERSECTS_PROTECTED_FEATURE"

            };

        }


        return {

            valid: true,

            score: 100,

            reason:
                "VALID"

        };

    }


    generateCandidates({
        boundary,
        houses = [],
        sampleCount = 12
    }) {

        const candidates =
            this.generateCutCandidates({

                boundary,

                sampleCount

            });


        return candidates.map(
            candidate => {

                const result =
                    this.scoreCut({

                        cut:
                            candidate.geometry,

                        boundary,

                        protectedFeatures:
                            houses

                    });


                return {

                    ...candidate,

                    valid:
                        result.valid,

                    score:
                        result.score,

                    reason:
                        result.reason

                };

            }
        );

    }

}


/*
 * IMPORTANT:
 *
 * LandPartitionOptimizer imports this module
 * using a DEFAULT import.
 */

export default new GeometryPartitionEngine();