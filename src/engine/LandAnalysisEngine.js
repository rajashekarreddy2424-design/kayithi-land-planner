import FeatureRepository
    from "../store/FeatureRepository";

import LandClassifier
    from "./classification/LandClassifier";

import GeometryEngine
    from "./geometry/GeometryEngine";

import RoadAnalysis
    from "./analysis/RoadAnalysis";

import WaterAnalysis
    from "./analysis/WaterAnalysis";

import TopologyEngine
    from "./topology/TopologyEngine";

import ConstraintEngine
    from "./constraints/ConstraintEngine";

import LandPartitionOptimizer
    from "./optimizer/LandPartitionOptimizer";

import RoadNetworkEngine
    from "./road/network/RoadNetworkEngine";   

import RoadCorridorEngine
    from "./road/network/RoadCorridorEngine";

class LandAnalysisEngine {

    analyze() {

        const rawFeatures =
            FeatureRepository.getAll();


        /*
         * ============================================================
         * 1. CLASSIFY ALL FEATURES
         * ============================================================
         */

        const features =
            rawFeatures.map(
                raw => {

                    const type =
                        raw.type ||
                        LandClassifier.classify(raw);

                    const calculatedArea =
                        this.calculateArea(
                            raw,
                            type
                        );

                    return {

                        ...raw,

                        type,

                        calculatedArea

                    };

                }
            );


        /*
         * ============================================================
         * 2. SEPARATE FEATURES
         * ============================================================
         */

        const boundary =
            features.filter(
                f => f.type === "BOUNDARY"
            );

        const shares =
            features.filter(
                f => f.type === "SHARE"
            );

        const undivided =
            features.filter(
                f => f.type === "UNDIVIDED"
            );

        const otherOwners =
            features.filter(
                f => f.type === "OTHER_OWNER"
            );

        const roads =
            features.filter(
                f => f.type === "ROAD"
            );

        const wells =
            features.filter(
                f =>
                    f.type === "WELL" ||
                    f.type === "BOREWELL"
            );

        const borewells =
            features.filter(
                f =>
                    f.type === "BOREWELL"
            );

        const trees =
            features.filter(
                f => f.type === "TREE"
            );

        const houses =
            features.filter(
                f => f.type === "HOUSE"
            );


        /*
         * ============================================================
         * 3. CALCULATE LAND TOTALS
         * ============================================================
         */

        const totalBoundaryArea =
            this.sumArea(boundary);

        const existingShareArea =
            this.sumArea(shares);

        const undividedArea =
            this.sumArea(undivided);

        const otherOwnerArea =
            this.sumArea(otherOwners);


        /*
         * Family usable land.
         *
         * Other-owner land is excluded.
         */

        const familyArea =
            Math.max(
                0,
                totalBoundaryArea -
                otherOwnerArea
            );


        /*
         * Reconciliation.
         */

        const accountedArea =
            existingShareArea +
            undividedArea +
            otherOwnerArea;

        const difference =
            totalBoundaryArea -
            accountedArea;


        /*
         * ============================================================
         * 4. CREATE PARCEL RECORDS
         * ============================================================
         *
         * IMPORTANT:
         * We explicitly preserve "type" here because the topology
         * engine needs to know that these are SHARE polygons.
         */

        const parcelRecords =
            shares.map(
                share => ({

                    id:
                        share.id,

                    name:
                        share.name,

                    type:
                        share.type,

                    feature:
                        share

                })
            );


        /*
         * ============================================================
         * 5. ROAD ACCESS ANALYSIS
         * ============================================================
         */

        const roadRecords =
            roads.map(
                road => ({

                    id:
                        road.id,

                    name:
                        road.name,

                    type:
                        road.type,

                    feature:
                        road

                })
            );


        const roadAccess =
            RoadAnalysis.analyzeParcels(
                parcelRecords,
                roadRecords
            );


        /*
         * ============================================================
         * 6. WATER RESOURCE ANALYSIS
         * ============================================================
         */

        const waterResources =
            wells.map(
                well => ({

                    id:
                        well.id,

                    name:
                        well.name,

                    type:
                        well.type,

                    feature:
                        well

                })
            );


        const waterAccess =
            WaterAnalysis.analyzeParcels(
                parcelRecords,
                waterResources
            );


        /*
         * ============================================================
         * 7. TOPOLOGY
         * ============================================================
         */

        const topology =
            TopologyEngine.buildTopology({

                parcels:
                    parcelRecords,

                roads:
                    roadRecords,

                resources:
                    waterResources

            });


        /*
         * ============================================================
         * 8. TOPOLOGY DIAGNOSTIC
         * ============================================================
         *
         * This tells us exactly what geometry is reaching the
         * topology engine.
         *
         * We need this information before implementing the
         * six-way land partition algorithm.
         */

        console.log(
            "========== TOPOLOGY DIAGNOSTIC =========="
        );

        console.log(
            "Total parcels:",
            parcelRecords.length
        );

        console.log(
            "Valid polygon parcels:",
            topology.parcelCount
        );

        console.log(
            "Ignored parcels:",
            topology.ignoredParcelCount
        );

        console.table(
            parcelRecords.map(
                parcel => ({

                    name:
                        parcel.name,

                    type:
                        parcel.type,

                    geometry:
                        parcel.feature
                            ?.geometry
                            ?.type,

                    validPolygon:
                        TopologyEngine.isPolygon(
                            parcel
                        )

                })
            )
        );


        /*
         * ============================================================
         * 9. CONSTRAINT ENGINE
         * ============================================================
         */

        const constraints =
            ConstraintEngine.buildConstraints({

                boundary,

                shares,

                undivided,

                otherOwners,

                roads,

                resources:
                    wells,

                trees,

                houses,

                roadAnalysis:
                    roadAccess

            });


        /*
         * ============================================================
         * 10. FINAL ANALYSIS OBJECT
         * ============================================================
         */

        const analysis = {

            version:
                "2.0",

            generatedAt:
                new Date().toISOString(),


            /*
             * Raw / classified features
             */

            features,

            boundary,

            shares,

            undivided,

            otherOwners,

            roads,

            wells,

            borewells,

            trees,

            houses,


            /*
             * Area calculations
             */

            totals: {

                totalBoundaryArea,

                familyArea,

                existingShareArea,

                undividedArea,

                otherOwnerArea,

                accountedArea,

                difference

            },


            /*
             * Road analysis
             */

            roadAnalysis: {

                parcels:
                    roadAccess,

                connectedCount:
                    roadAccess.filter(
                        r =>
                            r.roadConnected
                    ).length,

                disconnectedCount:
                    roadAccess.filter(
                        r =>
                            !r.roadConnected
                    ).length

            },


            /*
             * Water analysis
             */

            waterAnalysis: {

                parcels:
                    waterAccess

            },


            /*
             * Topology
             */

            topology,


            /*
             * Constraints
             */

            constraints,


            /*
             * Planner input
             */

            plannerInputs: {

                familyArea,

                existingShareArea,

                undividedArea,

                otherOwnerArea,

                existingShares:
                    shares,

                availableUndividedLand:
                    undivided,

                existingRoads:
                    roads,

                waterResources:
                    wells,

                trees,

                houses

            }

        };
    const optimizationModel =
        LandPartitionOptimizer.optimize(
        analysis
    );


        analysis.optimizer =
            optimizationModel;

        return analysis;
    }


    /*
     * ================================================================
     * AREA CALCULATION
     * ================================================================
     */

    calculateArea(
        feature,
        type
    ) {

        /*
         * These features do NOT represent agricultural land.
         */

        const nonLandTypes = [

            "ROAD",

            "WELL",

            "BOREWELL",

            "TREE",

            "HOUSE",

            "UNKNOWN_POINT"

        ];


        if (
            nonLandTypes.includes(type)
        ) {
            return 0;
        }


        /*
         * Prefer area already supplied by the KML loader.
         */

        if (
            feature.area !== undefined &&
            feature.area !== null &&
            Number(feature.area) > 0
        ) {

            return Number(
                feature.area
            );

        }


        /*
         * Only polygons should be passed
         * to Turf area().
         */

        const geometryType =
            feature?.geometry?.type;


        const polygonTypes = [

            "Polygon",

            "MultiPolygon"

        ];


        if (
            !polygonTypes.includes(
                geometryType
            )
        ) {
            return 0;
        }


        return Number(
            GeometryEngine.areaAcres(
                feature
            ) || 0
        );

    }


    /*
     * ================================================================
     * SUM AREAS
     * ================================================================
     */

    sumArea(features) {

        return features.reduce(
            (
                total,
                feature
            ) => {

                return total +
                    Number(
                        feature.calculatedArea ||
                        0
                    );

            },
            0
        );

    }


    /*
     * ================================================================
     * PRINT ANALYSIS REPORT
     * ================================================================
     */

    printReport(analysis) {

        console.log(
            "======================================"
        );

        console.log(
            "KAYITHI LAND ANALYSIS"
        );

        console.log(
            "======================================"
        );


        /*
         * Area report
         */

        console.table({

            "Boundary Acres":
                Number(
                    analysis.totals
                        .totalBoundaryArea
                ).toFixed(3),

            "Family Acres":
                Number(
                    analysis.totals
                        .familyArea
                ).toFixed(3),

            "Existing Share Acres":
                Number(
                    analysis.totals
                        .existingShareArea
                ).toFixed(3),

            "Undivided Acres":
                Number(
                    analysis.totals
                        .undividedArea
                ).toFixed(3),

            "Other Owner Acres":
                Number(
                    analysis.totals
                        .otherOwnerArea
                ).toFixed(3),

            "Accounted Acres":
                Number(
                    analysis.totals
                        .accountedArea
                ).toFixed(3),

            "Difference Acres":
                Number(
                    analysis.totals
                        .difference
                ).toFixed(3)

        });

        /*
        geometry-candidate
        */


        console.log(
    "======================================"
);

console.log(
    "GEOMETRY PARTITION CANDIDATES"
);

console.log(
    "======================================"
);

console.table({

    "Total Candidates":
        analysis.optimizer
            .geometryCandidates
            .totalCandidates,

    "Valid Candidates":
        analysis.optimizer
            .geometryCandidates
            .validCandidates,

    Status:
        analysis.optimizer
            .geometryCandidates
            .status

});


console.table(

    analysis
        .optimizer
        .geometryCandidates
        .evaluated
        .filter(
            candidate =>
                candidate
                    .regionAnalysis
                    ?.valid
        )
        .map(
            candidate => {

                const result =
                    candidate
                        .regionAnalysis;

                const split =
                    result.bestSplit;


                return {

                    orientation:
                        candidate.orientation,

                    position:
                        Number(
                            candidate.position
                        ).toFixed(6),

                    regionA:
                        Number(
                            result.regionAArea
                        ).toFixed(3),

                    regionB:
                        Number(
                            result.regionBArea
                        ).toFixed(3),

                    sharesA:
                        split.sharesA,

                    sharesB:
                        split.sharesB,

                    targetA:
                        Number(
                            split.targetA
                        ).toFixed(3),

                    targetB:
                        Number(
                            split.targetB
                        ).toFixed(3),

                    error:
                        Number(
                            split.totalError
                        ).toFixed(2),

                    score:
                        Number(
                            result.balanceScore
                        ).toFixed(2)

                };

            }
        )

);

console.log(
    "======================================"
);

console.log(
    "PARTITION REGION ANALYSIS"
);

console.log(
    "======================================"
);


console.table(

    analysis
        .optimizer
        .geometryCandidates
        .evaluated
        .filter(
            candidate =>
                candidate
                    .regionAnalysis
                    ?.valid
        )
        .map(
            candidate => {

                const result =
                    candidate.regionAnalysis;

                const split =
                    result.bestSplit;


                return {

                    orientation:
                        candidate.orientation,

                    position:
                        Number(
                            candidate.position
                        ).toFixed(6),


                    /*
                     * Actual areas created by this cut
                     */

                    regionA:
                        Number(
                            result.regionAArea
                        ).toFixed(3),

                    regionB:
                        Number(
                            result.regionBArea
                        ).toFixed(3),


                    /*
                     * How many of the final six shares
                     * this region could represent.
                     */

                    sharesA:
                        split?.sharesA ?? "-",

                    sharesB:
                        split?.sharesB ?? "-",


                    /*
                     * Expected area for each side.
                     */

                    targetA:
                        Number(
                            split?.targetA ?? 0
                        ).toFixed(3),

                    targetB:
                        Number(
                            split?.targetB ?? 0
                        ).toFixed(3),


                    /*
                     * Area error.
                     */

                    differenceA:
                        Number(
                            split?.differenceA ?? 0
                        ).toFixed(3),

                    differenceB:
                        Number(
                            split?.differenceB ?? 0
                        ).toFixed(3),


                    /*
                     * Combined percentage error.
                     */

                    error:
                        Number(
                            split?.totalError ?? 0
                        ).toFixed(2),


                    /*
                     * Final balance score.
                     */

                    balanceScore:
                        Number(
                            result.balanceScore ?? 0
                        ).toFixed(2)

                };

            }
        )

);

/*
RECURSIVE 6-SHARE PARTITION"
* */
console.log(
    "======================================"
);

console.log(
    "RECURSIVE 6-SHARE PARTITION"
);

console.log(
    "======================================"
);


const recursivePlans =
    analysis
        ?.optimizer
        ?.recursivePlans;


console.log(
    "Status:",
    recursivePlans?.status
);


console.log(
    "States Evaluated:",
    recursivePlans?.statesEvaluated
);


console.log(
    "Total Complete Plans:",
    recursivePlans?.totalPlans
);


if (
    recursivePlans?.plans?.length
) {

    console.table(

        recursivePlans.plans
            .slice(0, 10)
            .map(
                (plan, index) => ({

                    rank:
                        index + 1,

                    finalScore:
                        Number(
                            plan.finalScore
                        ).toFixed(2),

                    regions:
                        plan.regions.length,

                    depth:
                        plan.depth,

                    steps:
                        plan.history.length

                })
            )

    );


    const bestPlan =
        recursivePlans.plans[0];


    console.log(
        "BEST 6-SHARE PLAN:",
        bestPlan
    );
    console.log(
    "======================================"
);

console.log(
    "FINAL SIX SHARE VALIDATION"
);

console.log(
    "======================================"
);


const finalRegions =
    bestPlan?.regions || [];


const targetArea =
    analysis
        ?.optimizer
        ?.target
        ?.targetArea || 0;


console.table(

    finalRegions.map(
        (region, index) => {

            const actualArea =
                Number(
                    region.usableArea || 0
                );

            const difference =
                actualArea -
                targetArea;

            const percentageError =
                targetArea > 0
                    ? (
                        Math.abs(
                            difference
                        ) /
                        targetArea
                    ) * 100
                    : 0;


            return {

                share:
                    index + 1,

                acres:
                    actualArea.toFixed(3),

                target:
                    Number(
                        targetArea
                    ).toFixed(3),

                difference:
                    difference.toFixed(3),

                errorPercent:
                    percentageError.toFixed(2),

                status:
                    percentageError <= 1
                        ? "EXCELLENT"
                        : percentageError <= 3
                            ? "GOOD"
                            : percentageError <= 5
                                ? "ACCEPTABLE"
                                : "NEEDS IMPROVEMENT"

            };

        }
    )

);
const totalFinalArea =
    finalRegions.reduce(
        (
            total,
            region
        ) =>
            total +
            Number(
                region.usableArea || 0
            ),
        0
    );


console.log(
    "Final six-share total acres:",
    totalFinalArea.toFixed(3)
);

console.log(
    "Expected family acres:",
    Number(
        analysis
            ?.optimizer
            ?.target
            ?.familyArea || 0
    ).toFixed(3)
);

console.log(
    "Final area difference:",
    (
        totalFinalArea -
        Number(
            analysis
                ?.optimizer
                ?.target
                ?.familyArea || 0
        )
    ).toFixed(3)
);
    console.table(

        bestPlan.regions.map(
            (region, index) => ({

                share:
                    index + 1,

                acres:
                    Number(
                        region.usableArea
                    ).toFixed(3),

                target:
                    Number(
                        region.targetArea
                    ).toFixed(3),

                difference:
                    Number(
                        Math.abs(
                            region.usableArea -
                            region.targetArea
                        )
                    ).toFixed(3)

            })
        )

    );

}
/*
 * ============================================================
 * V2.3 ROAD ACCESS ANALYSIS
 * ============================================================
 */

console.log(
    "======================================"
);


console.log(
    "V2.3 ROAD ACCESS ANALYSIS"
);

console.log(
    "======================================"
);

console.log(
    "V2.3 INTERNAL ROAD CANDIDATES"
);

console.log(
    "======================================"
);


/*
 * Get the best plan again here.
 *
 * We cannot use v23BestPlan from the previous
 * block because that variable is block-scoped.
 */

const internalRoadPlans =
    analysis
        ?.optimizer
        ?.recursivePlans;


const internalRoadBestPlan =
    internalRoadPlans
        ?.plans?.[0];


const internalRoadAnalysis =
    internalRoadBestPlan
        ?.internalRoadAnalysis;


if (
    !internalRoadAnalysis
) {

    console.warn(
        "No internal road analysis available"
    );

} else {

    console.log(
        "Candidate Roads:",
        internalRoadAnalysis
            .roads
            ?.length || 0
    );


    console.log(
        "Rejected Roads:",
        internalRoadAnalysis
            .rejectedRoads
            ?.length || 0
    );


    console.log(
        "Total Road Length:",
        Number(
            internalRoadAnalysis
                .totalLengthMeters || 0
        ).toFixed(1),
        "meters"
    );


    console.log(
        "Average Road Score:",
        Number(
            internalRoadAnalysis
                .averageScore || 0
        ).toFixed(2)
    );


    console.table(

        (
            internalRoadAnalysis
                .roads || []
        ).map(
            road => ({

                share:
                    road.shareId,

                lengthMeters:
                    Number(
                        road.lengthMeters || 0
                    ).toFixed(1),

                score:
                    Number(
                        road.score || 0
                    ).toFixed(2),

                protectedPenalty:
                    road.protectedPenalty,

                regionPenalty:
                    road.regionPenalty,

                valid:
                    road.valid

            })
        )

    );

}

/**
 * V2.4 ROAD ENTRY POINT ANALYSIS
 */
console.log(
    "======================================"
);

console.log(
    "V2.4 ROAD ENTRY POINT ANALYSIS"
);

console.log(
    "======================================"
);


const v24Plan =
    analysis
        ?.optimizer
        ?.recursivePlans
        ?.plans?.[0];


let v24RoadEntryAnalysis = null;


if (!v24Plan) {

    console.warn(
        "V2.4: No six-share plan available"
    );

} else {

    v24RoadEntryAnalysis =
        RoadNetworkEngine.analyzePlan({

            plan:
                v24Plan,

            roads:
                analysis
                    ?.plannerInputs
                    ?.existingRoads || []

        });


    console.log(
        "Regions:",
        v24RoadEntryAnalysis
            ?.regionCount
    );


    console.log(
        "Total Entry Candidates:",
        v24RoadEntryAnalysis
            ?.totalCandidates
    );


    console.log(
        "Average Candidates / Region:",
        Number(
            v24RoadEntryAnalysis
                ?.totalCandidates || 0
        ) /
        Math.max(
            1,
            v24RoadEntryAnalysis
                ?.regionCount || 1
        )
    );


    console.table(

        (
            v24RoadEntryAnalysis
                ?.regions || []
        ).map(
            region => ({

                share:
                    region.share,

                candidates:
                    region.candidateCount,

                nearestDistanceMeters:
                    region.candidates?.[0]
                        ?.distanceToRegionMeters !== null &&
                    region.candidates?.[0]
                        ?.distanceToRegionMeters !== undefined
                        ? Number(
                            region.candidates[0]
                                .distanceToRegionMeters
                        ).toFixed(1)
                        : "N/A"

            })
        )

    );

}


/**
 * ROAD CORRIDOR ANALYSIS
 */

console.log(
    "======================================"
);

console.log(
    "V2.4 ROAD CORRIDOR ANALYSIS"
);

console.log(
    "======================================"
);


if (
    !v24RoadEntryAnalysis?.valid
) {

    console.warn(
        "V2.4: Road entry analysis unavailable"
    );

} else {

    /*
     * Attach region geometry to the analysis
     * because the entry analysis contains the
     * candidate points but not the complete
     * region feature.
     */

    const corridorInput = {

        ...v24RoadEntryAnalysis,

        regions:
            v24RoadEntryAnalysis.regions.map(
                (
                    item,
                    index
                ) => ({

                    ...item,

                    region:
                        v24Plan
                            .regions?.[index]

                })
            )

    };


    const corridorAnalysis =
        RoadCorridorEngine
            .generateForAnalysis(
                corridorInput
            );


    const reducedCorridors =
        RoadCorridorEngine
            .reduceCandidates(
                corridorAnalysis,
                5
            );


    console.log(
        "Regions:",
        reducedCorridors
            ?.regionCount
    );


    console.log(
        "Total Candidate Corridors:",
        reducedCorridors
            ?.totalCorridors
    );


    console.table(

        (
            reducedCorridors
                ?.regions || []
        ).map(
            region => {

                const best =
                    region
                        .corridors?.[0];


                return {

                    share:
                        region.share,

                    corridors:
                        region.corridorCount,

                    bestLengthMeters:
                        best
                            ? Number(
                                best.lengthMeters
                            ).toFixed(1)
                            : "N/A",

                    bestScore:
                        best
                            ? Number(
                                best.score
                            ).toFixed(2)
                            : "N/A"

                };

            }
        )

    );


    /*
     * Keep this available for the next V2.4
     * stage.
     */

    analysis.v24RoadCorridorAnalysis =
        reducedCorridors;

}
        /*
         * Feature counts
         */

        console.log(
            "======================================"
        );

        console.log(
            "FEATURE COUNTS"
        );

        console.log(
            "======================================"
        );

        console.table({

            Boundary:
                analysis.boundary.length,

            Shares:
                analysis.shares.length,

            Undivided:
                analysis.undivided.length,

            OtherOwners:
                analysis.otherOwners.length,

            Roads:
                analysis.roads.length,

            Wells:
                analysis.wells.length,

            Borewells:
                analysis.borewells.length,

            Trees:
                analysis.trees.length,

            Houses:
                analysis.houses.length

        });

        console.log(
    "======================================"
);

console.log(
    "LAND PARTITION OPTIMIZER"
);

console.log(
    "======================================"
);

console.table({

    Status:
        analysis.optimizer.status,

    "Family Area":
        analysis.optimizer
            .target
            .familyArea
            .toFixed(3),

    "Target Share":
        analysis.optimizer
            .target
            .targetArea
            .toFixed(3),

    "Share Count":
        analysis.optimizer
            .target
            .shareCount,

    "Existing Shares":
        analysis.optimizer
            .sourceData
            .existingShareCount,

    "Undivided Parcels":
        analysis.optimizer
            .sourceData
            .undividedParcelCount,

    "Roads":
        analysis.optimizer
            .sourceData
            .roadCount,

    "Wells/Borewells":
        analysis.optimizer
            .sourceData
            .waterResourceCount,

    "Houses":
        analysis.optimizer
            .sourceData
            .houseCount,

    "Trees":
        analysis.optimizer
            .sourceData
            .treeCount

});


        /*
         * Road access
         */

        console.log(
            "======================================"
        );

        console.log(
            "ROAD ACCESS"
        );

        console.log(
            "======================================"
        );

        console.table(
            analysis.roadAnalysis.parcels
        );
        console.table(
            analysis.optimizer.slots
        );


        /*
         * Water resources
         */

        console.log(
            "======================================"
        );

        console.log(
            "WATER RESOURCES"
        );

        console.log(
            "======================================"
        );

        console.table(
            analysis.waterAnalysis.parcels
        );


        /*
         * Topology
         */

        console.log(
            "======================================"
        );

        console.log(
            "TOPOLOGY"
        );

        console.log(
            "======================================"
        );

        console.table(

            Object.values(
                analysis.topology
                    .adjacencyGraph
            ).map(
                item => ({

                    parcel:
                        item.name,

                    adjacentCount:
                        item.adjacent.length,

                    adjacent:
                        item.adjacent.join(", ")

                })
            )

        );


        /*
         * Constraints
         */

        console.log(
            "======================================"
        );

        console.log(
            "CONSTRAINTS"
        );

        console.log(
            "======================================"
        );

        console.table({

            "Fixed Boundary":
                analysis.constraints
                    .fixed
                    .boundary
                    .length,

            "Other Owner Areas":
                analysis.constraints
                    .fixed
                    .otherOwners
                    .length,

            "Existing Roads":
                analysis.constraints
                    .fixed
                    .roads
                    .length,

            "Existing Shares":
                analysis.constraints
                    .existingShares
                    .length,

            "Optimizable Undivided":
                analysis.constraints
                    .optimizableLand
                    .length,

            "Water Resources":
                analysis.constraints
                    .waterResources
                    .length,

            "Trees":
                analysis.constraints
                    .treeConstraints
                    .length,

            "Houses":
                analysis.constraints
                    .houseConstraints
                    .length,

            "Landlocked Shares":
                analysis.constraints
                    .landlocked
                    .length

        });


        /*
         * Full object for debugging.
         */

        console.log(
            "======================================"
        );

        console.log(
            "FULL LAND ANALYSIS"
        );

        console.log(
            "======================================"
        );

        console.log(
            analysis
        );

    }

}


export default new LandAnalysisEngine();