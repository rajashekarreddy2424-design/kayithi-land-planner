import TargetShareEngine
    from "./TargetShareEngine";

import ShareScore
    from "./scoring/ShareScore";
import GeometryPartitionEngine
    from "./partition/GeometryPartitionEngine";
import PartitionRegionEngine
    from "./partition/PartitionRegionEngine"; 
import RecursivePartitionEngine
    from "./partition/RecursivePartitionEngine";

class LandPartitionOptimizer {

    /**
     * Prepare the optimizer input.
     */
    prepare(analysis) {

        const familyArea =
            Number(
                analysis?.totals?.familyArea || 0
            );

        const target =
            TargetShareEngine.calculate({

                familyArea,

                shareCount: 6

            });

        const existingShares =
            analysis?.shares || [];

        const undividedLand =
            analysis?.undivided || [];

        const roads =
            analysis?.roads || [];

        const wells =
            analysis?.wells || [];

        const houses =
            analysis?.houses || [];

        const trees =
            analysis?.trees || [];


        return {

            version: "2.0",

            target,

            existingShares,

            undividedLand,

            roads,

            wells,

            houses,

            trees,

            constraints:
                analysis?.constraints || {},

            topology:
                analysis?.topology || {}

        };

    }
    generateGeometryCandidates(
    analysis
) {

    const boundary =
        analysis?.boundary?.[0];

    if (!boundary) {

        return {

            status:
                "NO_BOUNDARY",

            candidates: []

        };

    }


    const houses =
        analysis?.houses || [];


    const candidates =
        GeometryPartitionEngine
            .generateCandidates({

                boundary,

                houses,

                sampleCount: 12

            });


    const validCandidates =
        candidates.filter(
            candidate =>
                candidate.valid
        );


    return {

        status:
            "CANDIDATES_GENERATED",

        totalCandidates:
            candidates.length,

        validCandidates:
            validCandidates.length,

        candidates

    };

}
generateRecursivePlans(
    analysis,
    targetArea
) {

    const boundary =
        analysis?.boundary?.[0];

    if (!boundary) {

        return {

            status:
                "NO_BOUNDARY",

            plans: []

        };

    }


    const houses =
        analysis?.houses || [];


    const otherOwners =
        analysis?.otherOwners || [];


    const wells =
        analysis?.wells || [];


    return RecursivePartitionEngine
    .generatePlans({

        boundary,

        targetArea,

        houses,

        otherOwners,

        wells,

        roads:
            analysis?.roads || []

    });

}
evaluateGeometryCandidates(
    analysis,
    candidates,
    targetArea
) {

    const boundary =
        analysis?.boundary?.[0];

    const otherOwners =
        analysis?.otherOwners || [];

    const resources =
        analysis?.wells || [];


    /*
     * We have six final shares.
     *
     * A first cut can represent:
     *
     * 1 + 5 shares
     * 2 + 4 shares
     * 3 + 3 shares
     * 4 + 2 shares
     * 5 + 1 shares
     *
     * Therefore we evaluate the two regions against
     * the number of shares they are expected to contain.
     */

    const SHARE_COUNT = 6;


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


            /*
             * Calculate the two regions.
             */

            const regionResult =
                PartitionRegionEngine
                    .analyzeCut({

                        boundary,

                        cut:
                            candidate.geometry,

                        otherOwners,

                        resources

                    });


            if (
                !regionResult.valid
            ) {

                return {

                    ...candidate,

                    regionAnalysis:
                        regionResult

                };

            }


            const regionA =
                regionResult.regionA;

            const regionB =
                regionResult.regionB;


            /*
             * Find the best possible distribution of
             * the six final shares between the two regions.
             */

            let bestOption = null;


            for (
                let sharesA = 1;
                sharesA < SHARE_COUNT;
                sharesA++
            ) {

                const sharesB =
                    SHARE_COUNT -
                    sharesA;


                const targetA =
                    targetArea *
                    sharesA;

                const targetB =
                    targetArea *
                    sharesB;


                const differenceA =
                    Math.abs(
                        regionA.usableArea -
                        targetA
                    );


                const differenceB =
                    Math.abs(
                        regionB.usableArea -
                        targetB
                    );


                const percentageA =
                    targetA > 0
                        ? (
                            differenceA /
                            targetA
                        ) * 100
                        : 100;


                const percentageB =
                    targetB > 0
                        ? (
                            differenceB /
                            targetB
                        ) * 100
                        : 100;


                const totalError =
                    percentageA +
                    percentageB;


                if (
                    !bestOption ||
                    totalError <
                        bestOption.totalError
                ) {

                    bestOption = {

                        sharesA,

                        sharesB,

                        targetA,

                        targetB,

                        differenceA,

                        differenceB,

                        percentageA,

                        percentageB,

                        totalError

                    };

                }

            }


            /*
             * Convert error into a score.
             */

            const balanceScore =
                Math.max(
                    0,
                    100 -
                    bestOption.totalError
                );


            return {

                ...candidate,

                regionAnalysis: {

                    ...regionResult,

                    targetArea,

                    regionAArea:
                        regionA.usableArea,

                    regionBArea:
                        regionB.usableArea,

                    bestSplit:
                        bestOption,

                    balanceScore

                }

            };

        }
    );

}

    /**
     * Create six target share slots.
     *
     * These are planning targets only.
     * We are NOT creating geometry yet.
     */
    createShareSlots(target) {

        const slots = [];

        for (
            let i = 0;
            i < target.shareCount;
            i++
        ) {

            slots.push({

                id:
                    `PLAN_SHARE_${String(
                        i + 1
                    ).padStart(2, "0")}`,

                shareNumber:
                    i + 1,

                targetArea:
                    target.targetArea,

                actualArea:
                    0,

                areaDifference:
                    0,

                roadAccess:
                    false,

                waterResources:
                    [],

                houses:
                    [],

                trees:
                    [],

                sourceParcels:
                    [],

                score:
                    null

            });

        }

        return slots;

    }


    /**
     * Evaluate a candidate share.
     */
    evaluateCandidate({

        area = 0,

        targetArea = 0,

        roadAccess = false,

        waterResources = 0,

        houses = 0,

        trees = 0,

        fragmentation = 0

    }) {

        return ShareScore.calculate({

            area,

            targetArea,

            roadAccess,

            waterResources,

            houses,

            trees,

            fragmentation

        });

    }


    /**
     * Prepare the first optimization model.
     *
     * This does not cut land yet.
     */
    optimize(analysis) {

        const model =
            this.prepare(
                analysis
            );

        const slots =
            this.createShareSlots(
                model.target
            );
        const geometryCandidates =
            this.generateGeometryCandidates(
                analysis
            );
        const evaluatedCandidates =
            this.evaluateGeometryCandidates(

                analysis,

                geometryCandidates.candidates,

                model.target.targetArea

            );  
            const recursivePlans =
    this.generateRecursivePlans(
        analysis,
        model.target.targetArea
    );   

    return {

    version:
        "2.2",

    status:
        "RECURSIVE_PARTITION_READY",

    target:
        model.target,

    slots,

    geometryCandidates: {

        ...geometryCandidates,

        evaluated:
            evaluatedCandidates

    },

    recursivePlans,

    sourceData: {

        existingShareCount:
            model.existingShares.length,

        undividedParcelCount:
            model.undividedLand.length,

        roadCount:
            model.roads.length,

        waterResourceCount:
            model.wells.length,

        houseCount:
            model.houses.length,

        treeCount:
            model.trees.length

    },

    constraints:
        model.constraints,

    topology:
        model.topology

};

    }

}


/*
 * IMPORTANT:
 * LandAnalysisEngine imports this module as a default import.
 */

export default new LandPartitionOptimizer();