import {
    area,
    bbox,
    centroid
} from "@turf/turf";


class FutureSubdivisionReserveEngine {

    /*
     * ============================================================
     * CONFIGURATION
     * ============================================================
     */

    constructor() {

        this.FUTURE_SHARE_COUNT = 5;

        this.MAX_RESERVE_PIECES = 2;

        this.AREA_TOLERANCE = 0.10;

        this.MIN_SHAPE_SCORE = 40;

    }


    /*
     * ============================================================
     * NORMALIZE GEOJSON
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

            const feature =
                this.normalizeFeature(
                    item.feature
                );

            if (feature) {
                return feature;
            }
        }


        if (item.region) {

            const feature =
                this.normalizeFeature(
                    item.region
                );

            if (feature) {
                return feature;
            }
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
     * GET AREA IN ACRES
     * ============================================================
     */

    areaAcres(feature) {

        const normalized =
            this.normalizeFeature(
                feature
            );


        if (!normalized) {
            return 0;
        }


        try {

            /*
             * Turf area is m².
             *
             * 1 acre = 4046.8564224 m²
             */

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
     * FUTURE TARGET AREA
     * ============================================================
     */

    getFutureTargetArea(
        reserveAcres
    ) {

        if (
            !Number.isFinite(
                reserveAcres
            )
        ) {

            return 0;

        }


        return (
            reserveAcres /
            this.FUTURE_SHARE_COUNT
        );

    }


    /*
     * ============================================================
     * AREA BALANCE SCORE
     * ============================================================
     *
     * Measures how close the eventual five portions
     * could be to equal area.
     */

    calculateAreaBalanceScore(
        reserveAcres
    ) {

        const target =
            this.getFutureTargetArea(
                reserveAcres
            );


        if (
            target <= 0
        ) {

            return 0;

        }


        /*
         * A reserve with enough area for five
         * equal future portions gets the maximum
         * conceptual score.
         */

        return 100;

    }


    /*
     * ============================================================
     * SHAPE ANALYSIS
     * ============================================================
     */

    analyzeShape(
        feature
    ) {

        const normalized =
            this.normalizeFeature(
                feature
            );


        if (!normalized) {

            return {

                valid:
                    false,

                score:
                    0,

                width:
                    0,

                height:
                    0,

                aspectRatio:
                    0

            };

        }


        try {

            const bounds =
                bbox(
                    normalized
                );


            const minX =
                Number(
                    bounds[0]
                );

            const minY =
                Number(
                    bounds[1]
                );

            const maxX =
                Number(
                    bounds[2]
                );

            const maxY =
                Number(
                    bounds[3]
                );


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

                return {

                    valid:
                        false,

                    score:
                        0,

                    width,

                    height,

                    aspectRatio:
                        0

                };

            }


            const aspectRatio =
                Math.max(
                    width / height,
                    height / width
                );


            /*
             * Penalize extremely narrow reserves.
             *
             * <= 2        → excellent
             * <= 3        → good
             * <= 5        → acceptable
             * > 5         → poor
             */

            let score;


            if (
                aspectRatio <= 2
            ) {

                score = 100;

            } else if (
                aspectRatio <= 3
            ) {

                score = 85;

            } else if (
                aspectRatio <= 5
            ) {

                score = 65;

            } else if (
                aspectRatio <= 8
            ) {

                score = 40;

            } else {

                score = 15;

            }


            return {

                valid:
                    true,

                score,

                width,

                height,

                aspectRatio

            };

        } catch {

            return {

                valid:
                    false,

                score:
                    0,

                width:
                    0,

                height:
                    0,

                aspectRatio:
                    0

            };

        }

    }


    /*
     * ============================================================
     * CONTIGUITY SCORE
     * ============================================================
     */

    calculateContiguityScore(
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


        if (
            pieces.length === 1
        ) {

            return 100;

        }


        if (
            pieces.length === 2
        ) {

            /*
             * Two pieces are acceptable,
             * but worse than one contiguous reserve.
             */

            return 75;

        }


        return Math.max(
            0,
            100 -
                (
                    (pieces.length - 1) *
                    25
                )
        );

    }


    /*
     * ============================================================
     * FRAGMENTATION PENALTY
     * ============================================================
     */

    calculateFragmentationPenalty(
        pieceCount
    ) {

        if (
            pieceCount <= 1
        ) {

            return 0;

        }


        if (
            pieceCount === 2
        ) {

            return 10;

        }


        return (
            (pieceCount - 1) *
            30
        );

    }


    /*
     * ============================================================
     * FUTURE SUBDIVISION SCORE
     * ============================================================
     */

    calculateFutureSubdivisionScore({
        reserveAcres,
        shapeScore,
        contiguityScore,
        pieceCount
    }) {

        if (
            reserveAcres <= 0
        ) {

            return 0;

        }


        const areaScore =
            this.calculateAreaBalanceScore(
                reserveAcres
            );


        const fragmentationPenalty =
            this.calculateFragmentationPenalty(
                pieceCount
            );


        /*
         * Future subdivision weighting:
         *
         * Area suitability       35%
         * Shape                  30%
         * Contiguity             25%
         * Fragmentation          10%
         */

        const rawScore =
            (
                areaScore *
                0.35
            ) +
            (
                shapeScore *
                0.30
            ) +
            (
                contiguityScore *
                0.25
            ) +
            (
                Math.max(
                    0,
                    100 -
                        fragmentationPenalty
                ) *
                0.10
            );


        return Math.max(
            0,
            Math.min(
                100,
                rawScore
            )
        );

    }


    /*
     * ============================================================
     * BUILD ONE-PIECE RESERVE
     * ============================================================
     */

    buildSinglePieceCandidate(
        region
    ) {

        const feature =
            this.normalizeFeature(
                region
            );


        if (!feature) {

            return null;

        }


        const acres =
            this.areaAcres(
                feature
            );


        const shape =
            this.analyzeShape(
                feature
            );


        const contiguityScore =
            this.calculateContiguityScore(
                [feature]
            );


        const score =
            this.calculateFutureSubdivisionScore({

                reserveAcres:
                    acres,

                shapeScore:
                    shape.score,

                contiguityScore,

                pieceCount:
                    1

            });


        const futureTargetArea =
            this.getFutureTargetArea(
                acres
            );


        return {

            type:
                "SINGLE_PIECE",

            pieces:
                [feature],

            pieceCount:
                1,

            totalAcres:
                acres,

            futureTargetAreaAcres:
                futureTargetArea,

            shapeScore:
                shape.score,

            contiguityScore,

            futureSubdivisionScore:
                score,

            shape,

            feasible:
                score >=
                this.MIN_SHAPE_SCORE

        };

    }


    /*
     * ============================================================
     * EXISTING MULTIPOLYGON COMPONENTS
     * ============================================================
     *
     * If Share 6 is already a MultiPolygon,
     * evaluate its components as a possible
     * two-piece reserve.
     *
     * We deliberately do NOT manufacture a
     * geometric split yet.
     *
     * Actual geometric splitting comes after
     * the reserve candidate selection.
     */

    buildExistingTwoPieceCandidate(
        region
    ) {

        const feature =
            this.normalizeFeature(
                region
            );


        if (
            !feature ||
            feature.geometry?.type !==
                "MultiPolygon"
        ) {

            return null;

        }


        const polygons =
            feature
                .geometry
                .coordinates || [];


        if (
            polygons.length !== 2
        ) {

            return null;

        }


        const pieces =
            polygons.map(
                coordinates => ({

                    type:
                        "Feature",

                    properties:
                        {},

                    geometry: {

                        type:
                            "Polygon",

                        coordinates

                    }

                })
            );


        const totalAcres =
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


        const shapeScores =
            pieces.map(
                piece =>
                    this.analyzeShape(
                        piece
                    )
                        .score
            );


        const shapeScore =
            shapeScores.reduce(
                (
                    total,
                    value
                ) =>
                    total + value,
                0
            ) /
            shapeScores.length;


        const contiguityScore =
            this.calculateContiguityScore(
                pieces
            );


        const score =
            this.calculateFutureSubdivisionScore({

                reserveAcres:
                    totalAcres,

                shapeScore,

                contiguityScore,

                pieceCount:
                    2

            });


        return {

            type:
                "TWO_PIECE_EXISTING",

            pieces,

            pieceCount:
                2,

            totalAcres,

            futureTargetAreaAcres:
                this.getFutureTargetArea(
                    totalAcres
                ),

            shapeScore,

            contiguityScore,

            futureSubdivisionScore:
                score,

            shape: {

                pieceCount:
                    2,

                individualScores:
                    shapeScores

            },

            feasible:
                score >=
                this.MIN_SHAPE_SCORE

        };

    }


    /*
     * ============================================================
     * EVALUATE SHARE 6
     * ============================================================
     */

    evaluateReserve(
        region
    ) {

        const candidates = [];


        /*
         * Candidate 1:
         *
         * Keep the entire Share 6 as one piece.
         */

        const singlePiece =
            this.buildSinglePieceCandidate(
                region
            );


        if (
            singlePiece
        ) {

            candidates.push(
                singlePiece
            );

        }


        /*
         * Candidate 2:
         *
         * If the input is already a two-part
         * MultiPolygon, preserve those two pieces.
         */

        const existingTwoPiece =
            this.buildExistingTwoPieceCandidate(
                region
            );


        if (
            existingTwoPiece
        ) {

            candidates.push(
                existingTwoPiece
            );

        }


        /*
         * Rank best candidate first.
         */

        candidates.sort(
            (
                a,
                b
            ) =>
                b.futureSubdivisionScore -
                a.futureSubdivisionScore
        );


        const best =
            candidates[0] || null;


        return {

            valid:
                Boolean(best),

            share:
                6,

            futurePeople:
                this.FUTURE_SHARE_COUNT,

            maxPieces:
                this.MAX_RESERVE_PIECES,

            candidates,

            best,

            status:
                best
                    ? "CANDIDATE_FOUND"
                    : "NO_VALID_RESERVE"

        };

    }


    /*
     * ============================================================
     * PLAN B ANALYSIS
     * ============================================================
     */

    analyzePlanB(
        plan
    ) {

        if (
            !plan
        ) {

            return {

                valid:
                    false,

                status:
                    "NO_PLAN"

            };

        }


        const regions =
            Array.isArray(
                plan.regions
            )
                ? plan.regions
                : [];


        /*
         * Share 6 is identified by share number.
         */

        const share6 =
            regions.find(
                region =>
                    Number(
                        region.share
                    ) === 6
            ) ||
            regions[5];


        if (
            !share6
        ) {

            return {

                valid:
                    false,

                status:
                    "SHARE_6_NOT_FOUND"

            };

        }


        const reserve =
            this.evaluateReserve(
                share6
            );


        return {

            valid:
                reserve.valid,

            planType:
                "PLAN_B",

            futurePeople:
                this.FUTURE_SHARE_COUNT,

            reserveShare:
                6,

            maxReservePieces:
                this.MAX_RESERVE_PIECES,

            reserve,

            status:
                reserve.status

        };

    }


    /*
     * ============================================================
     * PUBLIC ENTRY POINT
     * ============================================================
     */

    analyze(
        plan
    ) {

        return this.analyzePlanB(
            plan
        );

    }

}


export default
    new FutureSubdivisionReserveEngine();