import {
    bbox,
    polygon,
    featureCollection,
    intersect,
    area,
    booleanPointInPolygon
} from "@turf/turf";


class PartitionRegionEngine {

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


    createHalfPlane(
        boundary,
        cut,
        side
    ) {

        const boundaryFeature =
            this.normalizeFeature(
                boundary
            );

        const cutFeature =
            this.normalizeFeature(
                cut
            );

        if (
            !boundaryFeature ||
            !cutFeature
        ) {
            return null;
        }

        const bounds =
            bbox(
                boundaryFeature
            );

        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;

        const width =
            maxX - minX;

        const height =
            maxY - minY;

        const padding =
            Math.max(
                width,
                height
            ) * 2;

        const x1 =
            minX - padding;

        const x2 =
            maxX + padding;

        const y1 =
            minY - padding;

        const y2 =
            maxY + padding;

        const coordinates =
            cutFeature
                .geometry
                .coordinates;

        if (
            !coordinates ||
            coordinates.length < 2
        ) {
            return null;
        }

        const start =
            coordinates[0];

        const end =
            coordinates[
                coordinates.length - 1
            ];

        /*
         * Vertical cut.
         */

        if (
            Math.abs(
                start[0] -
                end[0]
            ) <
            Math.abs(
                start[1] -
                end[1]
            )
        ) {

            const x =
                start[0];

            if (
                side === "LEFT"
            ) {

                return polygon([[
                    [x1, y1],
                    [x, y1],
                    [x, y2],
                    [x1, y2],
                    [x1, y1]
                ]]);

            }

            return polygon([[
                [x, y1],
                [x2, y1],
                [x2, y2],
                [x, y2],
                [x, y1]
            ]]);
        }


        /*
         * Horizontal cut.
         */

        const y =
            start[1];

        if (
            side === "BOTTOM"
        ) {

            return polygon([[
                [x1, y1],
                [x2, y1],
                [x2, y],
                [x1, y],
                [x1, y1]
            ]]);

        }

        return polygon([[
            [x1, y],
            [x2, y],
            [x2, y2],
            [x1, y2],
            [x1, y]
        ]]);
    }


    intersectPolygon(
        property,
        cuttingRegion
    ) {

        const propertyFeature =
            this.normalizeFeature(
                property
            );

        if (
            !propertyFeature ||
            !cuttingRegion
        ) {
            return null;
        }

        try {

            return intersect(
                featureCollection([
                    propertyFeature,
                    cuttingRegion
                ])
            );

        } catch {

            return null;

        }
    }


    calculateExcludedArea(
        region,
        otherOwners = []
    ) {

        if (!region) {
            return 0;
        }

        let excludedArea = 0;

        for (
            const owner of otherOwners
        ) {

            const ownerFeature =
                this.normalizeFeature(
                    owner
                );

            if (
                !ownerFeature ||
                !this.isPolygon(
                    ownerFeature
                )
            ) {
                continue;
            }

            try {

                const overlap =
                    intersect(
                        featureCollection([
                            region,
                            ownerFeature
                        ])
                    );

                if (overlap) {

                    excludedArea +=
                        this.areaAcres(
                            overlap
                        );

                }

            } catch {

                continue;

            }
        }

        return excludedArea;
    }


    calculateRegion(
        boundary,
        cuttingRegion,
        otherOwners = []
    ) {

        const rawRegion =
            this.intersectPolygon(
                boundary,
                cuttingRegion
            );

        if (!rawRegion) {

            return {

                geometry: null,

                grossArea: 0,

                excludedArea: 0,

                usableArea: 0

            };

        }

        const grossArea =
            this.areaAcres(
                rawRegion
            );

        const excludedArea =
            this.calculateExcludedArea(
                rawRegion,
                otherOwners
            );

        const usableArea =
            Math.max(
                0,
                grossArea -
                excludedArea
            );

        return {

            geometry:
                rawRegion,

            grossArea,

            excludedArea,

            usableArea

        };
    }


    countResources(
        region,
        resources = []
    ) {

        if (!region) {
            return 0;
        }

        return resources.filter(
            resource => {

                const feature =
                    this.normalizeFeature(
                        resource
                    );

                if (
                    !feature ||
                    feature.geometry?.type !==
                        "Point"
                ) {
                    return false;
                }

                try {

                    return booleanPointInPolygon(
                        feature,
                        region
                    );

                } catch {

                    return false;

                }

            }
        ).length;
    }


    analyzeCut({
        boundary,
        cut,
        otherOwners = [],
        resources = []
    }) {

        if (!boundary || !cut) {

            return {

                valid: false,

                reason:
                    "MISSING_BOUNDARY_OR_CUT"

            };

        }

        const coordinates =
            cut.geometry?.coordinates;

        if (
            !coordinates ||
            coordinates.length < 2
        ) {

            return {

                valid: false,

                reason:
                    "INVALID_CUT_GEOMETRY"

            };

        }

        const start =
            coordinates[0];

        const end =
            coordinates[
                coordinates.length - 1
            ];

        const isVertical =
            Math.abs(
                start[0] -
                end[0]
            ) <
            Math.abs(
                start[1] -
                end[1]
            );

        const sideA =
            isVertical
                ? "LEFT"
                : "BOTTOM";

        const sideB =
            isVertical
                ? "RIGHT"
                : "TOP";

        const halfPlaneA =
            this.createHalfPlane(
                boundary,
                cut,
                sideA
            );

        const halfPlaneB =
            this.createHalfPlane(
                boundary,
                cut,
                sideB
            );

        const regionA =
            this.calculateRegion(
                boundary,
                halfPlaneA,
                otherOwners
            );

        const regionB =
            this.calculateRegion(
                boundary,
                halfPlaneB,
                otherOwners
            );

        if (
            !regionA.geometry ||
            !regionB.geometry
        ) {

            return {

                valid: false,

                reason:
                    "CUT_DID_NOT_CREATE_TWO_REGIONS"

            };

        }

        return {

            valid: true,

            orientation:
                isVertical
                    ? "VERTICAL"
                    : "HORIZONTAL",

            regionA,

            regionB,

            resourceCountA:
                this.countResources(
                    regionA.geometry,
                    resources
                ),

            resourceCountB:
                this.countResources(
                    regionB.geometry,
                    resources
                )

        };
    }


    analyzeCandidates({
        boundary,
        candidates = [],
        otherOwners = [],
        resources = []
    }) {

        return candidates.map(
            candidate => {

                if (
                    !candidate.valid
                ) {

                    return {

                        ...candidate,

                        regionAnalysis: {

                            valid: false,

                            reason:
                                candidate.reason

                        }

                    };

                }

                const analysis =
                    this.analyzeCut({

                        boundary,

                        cut:
                            candidate.geometry,

                        otherOwners,

                        resources

                    });

                return {

                    ...candidate,

                    regionAnalysis:
                        analysis

                };

            }
        );
    }

}


/*
 * IMPORTANT:
 *
 * LandPartitionOptimizer imports this module
 * as a DEFAULT import.
 */

export default new PartitionRegionEngine();