import {
    area,
    bbox,
    lineString,
    polygon,
    featureCollection,
    intersect,
    bboxPolygon
} from "@turf/turf";


class FutureSubdivisionSimulator {

    constructor() {

        this.PARTITION_COUNT = 5;

        this.AREA_TOLERANCE = 0.10;

    }


    /*
     * ============================================================
     * NORMALIZE FEATURE
     * ============================================================
     */

    normalizeFeature(item) {

        if (!item) {
            return null;
        }


        if (
            item.type === "Feature" &&
            item.geometry
        ) {

            if (
                item.geometry.type ===
                    "Feature"
            ) {

                return this.normalizeFeature(
                    item.geometry
                );

            }

            return item;
        }


        if (item.feature) {

            return this.normalizeFeature(
                item.feature
            );

        }


        if (item.region) {

            return this.normalizeFeature(
                item.region
            );

        }


        if (
            item.geometry &&
            item.geometry.type
        ) {

            if (
                item.geometry.type ===
                    "Feature"
            ) {

                return this.normalizeFeature(
                    item.geometry
                );

            }


            return {

                type:
                    "Feature",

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

                type:
                    "Feature",

                properties:
                    {},

                geometry:
                    item

            };

        }


        return null;

    }


    /*
     * ============================================================
     * AREA
     * ============================================================
     */

    areaAcres(
        feature
    ) {

        const normalized =
            this.normalizeFeature(
                feature
            );


        if (!normalized) {
            return 0;
        }


        try {

            return (
                area(normalized) /
                4046.8564224
            );

        } catch {

            return 0;

        }

    }


    /*
     * ============================================================
     * BOUNDING BOX
     * ============================================================
     */

    getBounds(
        feature
    ) {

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


    /*
     * ============================================================
     * CREATE STRIP POLYGONS
     * ============================================================
     *
     * Creates five equal-width clipping bands
     * across the reserve bounding box.
     *
     * The bands are subsequently clipped against
     * the actual reserve geometry.
     */

    createVerticalCuts(
        bounds
    ) {

        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;


        const width =
            maxX - minX;


        const step =
            width /
            this.PARTITION_COUNT;


        const strips = [];


        for (
            let i = 0;
            i < this.PARTITION_COUNT;
            i++
        ) {

            const x1 =
                minX +
                (
                    step * i
                );


            const x2 =
                minX +
                (
                    step *
                    (i + 1)
                );


            strips.push(

                polygon([

                    [
                        [x1, minY],
                        [x2, minY],
                        [x2, maxY],
                        [x1, maxY],
                        [x1, minY]
                    ]

                ])

            );

        }


        return strips;

    }


    /*
     * ============================================================
     * HORIZONTAL CUTS
     * ============================================================
     */

    createHorizontalCuts(
        bounds
    ) {

        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;


        const height =
            maxY - minY;


        const step =
            height /
            this.PARTITION_COUNT;


        const strips = [];


        for (
            let i = 0;
            i < this.PARTITION_COUNT;
            i++
        ) {

            const y1 =
                minY +
                (
                    step * i
                );


            const y2 =
                minY +
                (
                    step *
                    (i + 1)
                );


            strips.push(

                polygon([

                    [
                        [minX, y1],
                        [maxX, y1],
                        [maxX, y2],
                        [minX, y2],
                        [minX, y1]
                    ]

                ])

            );

        }


        return strips;

    }


    /*
     * ============================================================
     * CLIP STRIPS AGAINST RESERVE
     * ============================================================
     */

    clipStrips(
        reserve,
        strips
    ) {

        const clipped = [];


        for (
            const strip
            of strips
        ) {

            try {

                const result =
                    intersect(
                        featureCollection([
                            reserve,
                            strip
                        ])
                    );


                if (
                    result &&
                    result.geometry
                ) {

                    const acres =
                        this.areaAcres(
                            result
                        );


                    if (
                        acres > 0
                    ) {

                        clipped.push(
                            result
                        );

                    }

                }

            } catch {

                /*
                 * Some Turf versions expect
                 * intersect differently.
                 *
                 * Skip invalid intersections.
                 */

            }

        }


        return clipped;

    }


    /*
     * ============================================================
     * AREA BALANCE SCORE
     * ============================================================
     */

    calculateAreaScore(
        pieces,
        targetArea
    ) {

        if (
            !Array.isArray(
                pieces
            ) ||
            pieces.length !==
                this.PARTITION_COUNT
        ) {

            return 0;

        }


        if (
            targetArea <= 0
        ) {

            return 0;

        }


        const deviations =
            pieces.map(
                piece => {

                    const pieceArea =
                        this.areaAcres(
                            piece
                        );


                    return Math.abs(
                        pieceArea -
                        targetArea
                    ) /
                    targetArea;

                }
            );


        const averageDeviation =
            deviations.reduce(
                (
                    total,
                    value
                ) =>
                    total + value,
                0
            ) /
            deviations.length;


        /*
         * 0 deviation = 100
         *
         * 10% deviation = 90
         *
         * 25% deviation = 75
         */

        return Math.max(
            0,
            Math.min(
                100,
                100 -
                    (
                        averageDeviation *
                        100
                    )
            )
        );

    }


    /*
     * ============================================================
     * SHAPE SCORE
     * ============================================================
     */

    calculatePieceShapeScore(
        piece
    ) {

        const bounds =
            this.getBounds(
                piece
            );


        if (!bounds) {
            return 0;
        }


        const [
            minX,
            minY,
            maxX,
            maxY
        ] = bounds;


        const width =
            Math.abs(
                maxX - minX
            );


        const height =
            Math.abs(
                maxY - minY
            );


        if (
            width <= 0 ||
            height <= 0
        ) {

            return 0;

        }


        const ratio =
            Math.max(
                width / height,
                height / width
            );


        if (
            ratio <= 2
        ) {

            return 100;

        }


        if (
            ratio <= 3
        ) {

            return 85;

        }


        if (
            ratio <= 5
        ) {

            return 65;

        }


        if (
            ratio <= 8
        ) {

            return 40;

        }


        return 15;

    }


    /*
     * ============================================================
     * OVERALL SHAPE SCORE
     * ============================================================
     */

    calculateShapeScore(
        pieces
    ) {

        if (
            !Array.isArray(
                pieces
            ) ||
            pieces.length === 0
        ) {

            return 0;

        }


        const scores =
            pieces.map(
                piece =>
                    this.calculatePieceShapeScore(
                        piece
                    )
            );


        return (
            scores.reduce(
                (
                    total,
                    value
                ) =>
                    total + value,
                0
            ) /
            scores.length
        );

    }


    /*
     * ============================================================
     * COMPLETENESS SCORE
     * ============================================================
     */

    calculateCompletenessScore(
        pieces,
        reserveAcres
    ) {

        if (
            !Array.isArray(
                pieces
            ) ||
            pieces.length === 0 ||
            reserveAcres <= 0
        ) {

            return 0;

        }


        const generatedArea =
            pieces.reduce(
                (
                    total,
                    piece
                ) =>
                    total +
                    this.areaAcres(
                        piece
                    ),
                0
            );


        const difference =
            Math.abs(
                generatedArea -
                reserveAcres
            ) /
            reserveAcres;


        return Math.max(
            0,
            Math.min(
                100,
                100 -
                    (
                        difference *
                        100
                    )
            )
        );

    }


    /*
     * ============================================================
     * SCORE CANDIDATE
     * ============================================================
     */

    scoreCandidate({
        pieces,
        reserveAcres
    }) {

        if (
            !Array.isArray(
                pieces
            ) ||
            pieces.length !==
                this.PARTITION_COUNT
        ) {

            return {

                score:
                    0,

                areaScore:
                    0,

                shapeScore:
                    0,

                completenessScore:
                    0

            };

        }


        const targetArea =
            reserveAcres /
            this.PARTITION_COUNT;


        const areaScore =
            this.calculateAreaScore(
                pieces,
                targetArea
            );


        const shapeScore =
            this.calculateShapeScore(
                pieces
            );


        const completenessScore =
            this.calculateCompletenessScore(
                pieces,
                reserveAcres
            );


        /*
         * Future subdivision weights:
         *
         * Area equality     50%
         * Shape             30%
         * Completeness      20%
         */

        const score =
            (
                areaScore *
                0.50
            ) +
            (
                shapeScore *
                0.30
            ) +
            (
                completenessScore *
                0.20
            );


        return {

            score,

            areaScore,

            shapeScore,

            completenessScore

        };

    }


    /*
     * ============================================================
     * GENERATE ORIENTATION CANDIDATES
     * ============================================================
     */

    generateCandidates(
        reserve
    ) {

        const bounds =
            this.getBounds(
                reserve
            );


        if (!bounds) {
            return [];
        }


        const candidates = [];


        /*
         * Vertical
         */

        candidates.push({

            orientation:
                "VERTICAL",

            strips:
                this.createVerticalCuts(
                    bounds
                )

        });


        /*
         * Horizontal
         */

        candidates.push({

            orientation:
                "HORIZONTAL",

            strips:
                this.createHorizontalCuts(
                    bounds
                )

        });


        return candidates;

    }


    /*
     * ============================================================
     * SIMULATE
     * ============================================================
     */

    simulate(
        reserve
    ) {

        const feature =
            this.normalizeFeature(
                reserve
            );


        if (!feature) {

            return {

                valid:
                    false,

                status:
                    "INVALID_RESERVE",

                candidates:
                    []

            };

        }


        const reserveAcres =
            this.areaAcres(
                feature
            );


        if (
            reserveAcres <= 0
        ) {

            return {

                valid:
                    false,

                status:
                    "ZERO_AREA_RESERVE",

                candidates:
                    []

            };

        }


        const targetArea =
            reserveAcres /
            this.PARTITION_COUNT;


        const orientationCandidates =
            this.generateCandidates(
                feature
            );


        const results = [];


        orientationCandidates.forEach(
            candidate => {

                const pieces =
                    this.clipStrips(
                        feature,
                        candidate.strips
                    );


                /*
                 * We need exactly five
                 * valid pieces.
                 */

                if (
                    pieces.length !==
                        this.PARTITION_COUNT
                ) {

                    return;

                }


                const score =
                    this.scoreCandidate({

                        pieces,

                        reserveAcres

                    });


                results.push({

                    orientation:
                        candidate.orientation,

                    pieceCount:
                        pieces.length,

                    pieces,

                    reserveAcres,

                    targetAreaAcres:
                        targetArea,

                    ...score

                });

            }
        );


        results.sort(
            (
                a,
                b
            ) =>
                b.score -
                a.score
        );


        return {

            valid:
                results.length > 0,

            status:
                results.length > 0
                    ? "SIMULATION_COMPLETE"
                    : "NO_VALID_5_WAY_LAYOUT",

            reserveAcres,

            futurePeople:
                this.PARTITION_COUNT,

            targetAreaAcres:
                targetArea,

            candidates:
                results,

            best:
                results[0] || null

        };

    }

}


export default
    new FutureSubdivisionSimulator();